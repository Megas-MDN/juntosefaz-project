import { createHash } from 'node:crypto';
import type { CreateOrderInput, OrderDetail, OrderStatus, OrderSummary } from '@livraria/shared';
import { and, asc, count, desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { orderItems, orders, orderStatusHistory, payments, users } from '../../db/schema.js';
import { conflict, notFound } from '../../lib/errors.js';
import { pageWindow, toPage } from '../../lib/http.js';
import type { BookService } from '../books/service.js';
import { toPayment } from '../payments/mapper.js';

function hashItems(items: CreateOrderInput['items']) {
  const normalized = items.map((i) => `${i.bookId}:${i.quantity}`).sort().join('|');
  return createHash('sha256').update(normalized).digest('hex');
}

export function createOrderService(db: Db, bookService: BookService) {
  async function findByKey(userId: string, key: string, requestHash: string) {
    const [order] = await db
      .select({ id: orders.id, requestHash: orders.requestHash })
      .from(orders)
      .where(and(eq(orders.userId, userId), eq(orders.idempotencyKey, key)));
    if (order && order.requestHash !== requestHash) {
      throw conflict('idempotency_conflict', 'Esta chave já foi usada com outro conteúdo');
    }
    return order?.id;
  }

  /** Sem `userId`, busca qualquer pedido (uso administrativo). */
  async function get(id: string, userId?: string): Promise<OrderDetail> {
    const [order] = await db
      .select({ order: orders, email: users.email })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.userId))
      .where(and(eq(orders.id, id), userId ? eq(orders.userId, userId) : undefined));
    if (!order) throw notFound('Pedido');
    const [items, history, attempts] = await Promise.all([
      db.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.title)),
      db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, id)).orderBy(asc(orderStatusHistory.id)),
      db.select().from(payments).where(eq(payments.orderId, id)).orderBy(desc(payments.createdAt)),
    ]);
    return {
      id: order.order.id,
      status: order.order.status,
      totalCents: order.order.totalCents,
      createdAt: order.order.createdAt.toISOString(),
      ...(userId ? {} : { customerEmail: order.email }),
      items: items.map(({ bookId, title, unitPriceCents, quantity }) => ({ bookId, title, unitPriceCents, quantity })),
      history: history.map((h) => ({
        fromStatus: h.fromStatus, toStatus: h.toStatus, reason: h.reason, createdAt: h.createdAt.toISOString(),
      })),
      payments: attempts.map(toPayment),
    };
  }

  return {
    get,

    async create(userId: string, key: string, input: CreateOrderInput) {
      const requestHash = hashItems(input.items);
      const previous = await findByKey(userId, key, requestHash);
      if (previous) return { order: await get(previous, userId), created: false };

      const found = new Map((await bookService.findActive(input.items.map((i) => i.bookId))).map((b) => [b.id, b]));
      const lines = input.items.map(({ bookId, quantity }) => {
        const book = found.get(bookId);
        if (!book) throw conflict('book_unavailable', 'Um dos livros não está mais disponível');
        return { bookId, quantity, title: book.title, unitPriceCents: book.priceCents };
      });
      const totalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);

      const id = await db.transaction(async (tx) => {
        const [order] = await tx
          .insert(orders)
          .values({ userId, totalCents, idempotencyKey: key, requestHash })
          .onConflictDoNothing({ target: [orders.userId, orders.idempotencyKey] })
          .returning({ id: orders.id });
        if (!order) return null;
        await tx.insert(orderItems).values(lines.map((l) => ({ ...l, orderId: order.id })));
        await tx.insert(orderStatusHistory).values({
          orderId: order.id, toStatus: 'pending_payment', reason: 'Pedido criado', actor: `user:${userId}`,
        });
        return order.id;
      });
      if (id) return { order: await get(id, userId), created: true };

      // Outra requisição com a mesma chave venceu a corrida.
      const winner = await findByKey(userId, key, requestHash);
      if (!winner) throw conflict('idempotency_conflict', 'Não foi possível criar o pedido. Tente novamente.');
      return { order: await get(winner, userId), created: false };
    },

    async list(query: { page: number; pageSize: number; status?: OrderStatus }, userId?: string) {
      const where = and(
        userId ? eq(orders.userId, userId) : undefined,
        query.status ? eq(orders.status, query.status) : undefined,
      );
      const { limit, offset } = pageWindow(query);
      const [rows, [total]] = await Promise.all([
        db
          .select({ order: orders, email: users.email })
          .from(orders)
          .innerJoin(users, eq(users.id, orders.userId))
          .where(where)
          .orderBy(desc(orders.createdAt), asc(orders.id))
          .limit(limit)
          .offset(offset),
        db.select({ value: count() }).from(orders).where(where),
      ]);
      const data = rows.map(({ order, email }): OrderSummary => ({
        id: order.id, status: order.status, totalCents: order.totalCents, createdAt: order.createdAt.toISOString(),
        ...(userId ? {} : { customerEmail: email }),
      }));
      return toPage(data, total?.value ?? 0, query);
    },
  };
}
export type OrderService = ReturnType<typeof createOrderService>;
