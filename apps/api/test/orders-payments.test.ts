import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { books, orders, payments } from '../src/db/schema.js';
import { ProviderError } from '../src/modules/payments/provider.js';
import { sign } from '../src/modules/webhooks/signature.js';
import { setup, StubProvider, WEBHOOK_SECRET, type Context } from './helpers.js';

let ctx: Context;
let customer: Awaited<ReturnType<Context['userAgent']>>;
let admin: typeof customer;
let bookId: string;
beforeAll(async () => {
  ctx = await setup();
  [customer, admin] = [await ctx.userAgent(), await ctx.userAgent('admin')];
  bookId = (await ctx.book({ priceCents: 1990 })).id;
});
afterAll(() => ctx.close());
beforeEach(() => {
  const fresh = new StubProvider();
  ctx.provider.charges = [];
  ctx.provider.onCreate = fresh.onCreate;
  ctx.provider.onSimulate = fresh.onSimulate;
});

const detail = async (id: string) => (await customer.get(`/api/v1/orders/${id}`).expect(200)).body;
const simulate = (id: string, outcome: string) => admin.post(`/api/v1/admin/payments/${id}/simulate`).send({ outcome });

describe('pedidos', () => {
  it('calcula o total no servidor e congela o preço', async () => {
    const book = await ctx.book({ priceCents: 1050 });
    const order = await ctx.order(customer, book.id, 3);
    expect(order).toMatchObject({ totalCents: 3150, status: 'pending_payment' });
    await ctx.db.update(books).set({ priceCents: 9999 }).where(eq(books.id, book.id));
    expect((await detail(order.id)).items[0].unitPriceCents).toBe(1050);
  });

  it('rejeita valores enviados pelo navegador e quantidades inválidas', async () => {
    const send = (body: object) => customer.post('/api/v1/orders').set('Idempotency-Key', randomUUID()).send(body);
    await send({ items: [{ bookId, quantity: 1 }], totalCents: 1 }).expect(400);
    await send({ items: [{ bookId, quantity: 1, unitPriceCents: 1 }] }).expect(400);
    for (const quantity of [0, -1, 1.5, 21]) await send({ items: [{ bookId, quantity }] }).expect(400);
    await send({ items: [{ bookId, quantity: 1 }, { bookId, quantity: 2 }] }).expect(400);
    await customer.post('/api/v1/orders').send({ items: [{ bookId, quantity: 1 }] }).expect(400);
  });

  it('recusa livro inativo', async () => {
    const book = await ctx.book({ active: false });
    await customer.post('/api/v1/orders').set('Idempotency-Key', randomUUID())
      .send({ items: [{ bookId: book.id, quantity: 1 }] }).expect(409);
  });

  it('requisições simultâneas com a mesma chave criam um único pedido', async () => {
    const key = randomUUID();
    const send = (quantity = 1) =>
      customer.post('/api/v1/orders').set('Idempotency-Key', key).send({ items: [{ bookId, quantity }] });
    const results = await Promise.all(Array.from({ length: 8 }, () => send()));
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 200, 200, 200, 201]);
    expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
    expect(await ctx.db.select().from(orders).where(eq(orders.idempotencyKey, key))).toHaveLength(1);
    await send(2).expect(409);
  });

  it('pedido alheio responde 404', async () => {
    const order = await ctx.order(customer, bookId);
    const other = await ctx.userAgent();
    await other.get(`/api/v1/orders/${order.id}`).expect(404);
    await other.post(`/api/v1/orders/${order.id}/payment`).expect(404);
    expect((await other.get('/api/v1/orders').expect(200)).body.total).toBe(0);
    await admin.get(`/api/v1/admin/orders/${order.id}`).expect(200);
  });
});

describe('cobranças', () => {
  it('requisições simultâneas geram uma única cobrança', async () => {
    const order = await ctx.order(customer, bookId);
    const results = await Promise.all(
      Array.from({ length: 6 }, () => customer.post(`/api/v1/orders/${order.id}/payment`)),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
    expect(ctx.provider.charges).toEqual([{ reference: results[0]!.body.id, amountCents: 1990 }]);
  });

  it('aprovação confirmada marca o pedido como pago uma única vez', async () => {
    const order = await ctx.order(customer, bookId);
    const payment = await ctx.pay(customer, order.id);
    expect(payment).toMatchObject({ status: 'pending', amountCents: 1990 });
    await Promise.all([simulate(payment.id, 'approve').expect(200), simulate(payment.id, 'approve').expect(200)]);
    const after = await detail(order.id);
    expect(after.status).toBe('paid');
    expect(after.history.map((h: { toStatus: string }) => h.toStatus)).toEqual(['pending_payment', 'paid']);
    await simulate(payment.id, 'decline').expect(409);
    expect((await customer.post(`/api/v1/orders/${order.id}/payment`).expect(200)).body.id).toBe(payment.id);
  });

  it('recusa permite nova tentativa', async () => {
    const order = await ctx.order(customer, bookId);
    const first = await ctx.pay(customer, order.id);
    await simulate(first.id, 'decline').expect(200);
    expect((await detail(order.id)).status).toBe('payment_failed');
    const second = await ctx.pay(customer, order.id);
    expect(second.id).not.toBe(first.id);
    expect((await detail(order.id)).status).toBe('pending_payment');
  });

  it('timeout vira unknown, sem repetir, até o admin encerrar', async () => {
    ctx.provider.onCreate = async () => { throw new ProviderError('uncertain', 'timeout'); };
    const order = await ctx.order(customer, bookId);
    const payment = await ctx.pay(customer, order.id);
    expect(payment).toMatchObject({ status: 'unknown', errorCode: 'timeout' });
    await customer.post(`/api/v1/orders/${order.id}/payment`).expect(200);
    expect(ctx.provider.charges).toHaveLength(1);
    await simulate(payment.id, 'approve').expect(409);

    ctx.provider.onCreate = new StubProvider().onCreate;
    await admin.post(`/api/v1/admin/payments/${payment.id}/resolve`).send({ reason: 'Conferido' }).expect(200);
    expect((await ctx.pay(customer, order.id)).status).toBe('pending');
  });

  it('rejeição clara vira failed', async () => {
    ctx.provider.onCreate = async () => { throw new ProviderError('rejected', 'http_422'); };
    const order = await ctx.order(customer, bookId);
    expect(await ctx.pay(customer, order.id)).toMatchObject({ status: 'failed', errorCode: 'http_422' });
    expect((await detail(order.id)).status).toBe('payment_failed');
  });

  it('falha ao aprovar mantém pendente e pode ser repetida', async () => {
    const order = await ctx.order(customer, bookId);
    const payment = await ctx.pay(customer, order.id);
    ctx.provider.onSimulate = async () => { throw new ProviderError('uncertain', 'timeout'); };
    await simulate(payment.id, 'approve').expect(502);
    expect((await detail(order.id)).status).toBe('pending_payment');
    ctx.provider.onSimulate = async () => {};
    await simulate(payment.id, 'approve').expect(200);
  });

  it('só encerra cobrança em criação depois de um minuto', async () => {
    const order = await ctx.order(customer, bookId);
    const [stuck] = await ctx.db.insert(payments).values({ orderId: order.id, amountCents: 1990 }).returning();
    const resolve = () => admin.post(`/api/v1/admin/payments/${stuck!.id}/resolve`).send({ reason: 'Processo caiu' });
    await resolve().expect(409);
    await ctx.db.update(payments).set({ createdAt: new Date(Date.now() - 61_000) }).where(eq(payments.id, stuck!.id));
    await resolve().expect(200);
  });

  it('não registra o código Pix nos logs', async () => {
    const payment = await ctx.pay(customer, (await ctx.order(customer, bookId)).id);
    expect(payment.pixCode).toBeTruthy();
    expect(ctx.logs.join('')).not.toContain(payment.pixCode);
  });
});

describe('webhook', () => {
  const now = () => String(Math.floor(Date.now() / 1000));
  function send(payload: object, { timestamp = now(), secret = WEBHOOK_SECRET, tamper = '' } = {}) {
    const body = JSON.stringify(payload);
    return request(ctx.app).post('/api/v1/webhooks/payments')
      .set('Content-Type', 'application/json').set('X-Webhook-Timestamp', timestamp)
      .set('X-Webhook-Signature', sign(secret, timestamp, body)).send(body + tamper);
  }
  async function pending() {
    const order = await ctx.order(customer, bookId);
    const payment = await ctx.pay(customer, order.id);
    const event = {
      eventId: randomUUID(), type: 'payment.approved', gatewayPaymentId: payment.providerId,
      amountCents: 1990, occurredAt: new Date().toISOString(),
    };
    return { order, event };
  }

  it('processa evento válido uma única vez, mesmo em paralelo', async () => {
    const { order, event } = await pending();
    const results = await Promise.all([send(event), send(event), send(event)]);
    expect(results.map((r) => r.body.result).sort()).toEqual(['duplicate', 'duplicate', 'processed']);
    const after = await detail(order.id);
    expect(after.status).toBe('paid');
    expect(after.history).toHaveLength(2);
    await send({ ...event, eventId: randomUUID(), type: 'payment.declined' }).expect(409);
  });

  it('recusa notificações inválidas sem alterar o pedido', async () => {
    const { order, event } = await pending();
    await send(event, { secret: 'x'.repeat(32) }).expect(401);
    await send(event, { tamper: ' ' }).expect(401);
    await send(event, { timestamp: String(Number(now()) - 301) }).expect(401);
    await request(ctx.app).post('/api/v1/webhooks/payments').send(event).expect(401);
    await send({ ...event, amountCents: 1 }).expect(409);
    await send({ ...event, gatewayPaymentId: 'inexistente' }).expect(404);
    await send({ ...event, type: 'outro' }).expect(400);
    expect((await detail(order.id)).status).toBe('pending_payment');
    // As recusas não consomem o ID do evento.
    expect((await send(event).expect(200)).body.result).toBe('processed');
  });
});
