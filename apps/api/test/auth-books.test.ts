import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { migrate } from '../src/db/migrate.js';
import { ORIGIN, setup, type Context } from './helpers.js';

let ctx: Context;
beforeAll(async () => { ctx = await setup(); });
afterAll(() => ctx.close());

it('health check consulta o banco e devolve ID de correlação', async () => {
  const res = await request(ctx.app).get('/api/v1/health').set('X-Correlation-Id', 'teste-12345').expect(200);
  expect(res.body).toEqual({ status: 'ok' });
  expect(res.headers['x-correlation-id']).toBe('teste-12345');
});

it('migrações podem ser repetidas', async () => {
  expect(await migrate(ctx.databaseUrl)).toEqual([]);
});

it('configuração inválida não expõe valores', () => {
  const env = { APP_ORIGIN: ORIGIN, DATABASE_URL: 'x', WEBHOOK_SECRET: 'w'.repeat(32), JWT_SECRET: 'curto-demais' };
  expect(() => loadConfig(env)).toThrow(/JWT_SECRET/);
  expect(() => loadConfig(env)).not.toThrow(/curto-demais/);
  expect(() => loadConfig({ ...env, JWT_SECRET: 'j'.repeat(32), PAYMENT_PROVIDER: 'juntosefaz' })).toThrow(/GATEWAY_TOKEN/);
});

it('cadastro cria apenas clientes, com cookie httpOnly', async () => {
  const agent = request.agent(ctx.app).set('Origin', ORIGIN);
  const body = { email: 'Nova@Teste.com', password: 'uma-senha-longa' };
  await agent.post('/api/v1/auth/register').send({ ...body, role: 'admin' }).expect(400);
  const res = await agent.post('/api/v1/auth/register').send(body).expect(201);
  expect(res.body).toMatchObject({ email: 'nova@teste.com', role: 'customer' });
  expect(res.body).not.toHaveProperty('passwordHash');
  expect(res.headers['set-cookie']?.[0]).toMatch(/HttpOnly; SameSite=Lax/);
  await agent.get('/api/v1/auth/me').expect(200);
  await agent.post('/api/v1/auth/register').send(body).expect(409);
  await agent.post('/api/v1/auth/logout').expect(204);
  await agent.get('/api/v1/auth/me').expect(401);
});

it('escrita com origem estranha é recusada', async () => {
  const agent = await ctx.userAgent('admin');
  await agent.post('/api/v1/admin/books').set('Origin', 'https://malicioso.test').send({}).expect(403);
});

it('operações administrativas exigem papel de admin', async () => {
  const customer = await ctx.userAgent();
  const id = '00000000-0000-4000-8000-000000000000';
  const calls = [
    ['get', '/admin/books'], ['post', '/admin/books'], ['patch', `/admin/books/${id}`],
    ['get', '/admin/orders'], ['get', `/admin/orders/${id}`],
    ['post', `/admin/payments/${id}/simulate`], ['post', `/admin/payments/${id}/resolve`],
  ] as const;
  for (const [method, path] of calls) {
    await customer[method](`/api/v1${path}`).expect(403);
    await request(ctx.app)[method](`/api/v1${path}`).expect(401);
  }
});

it('admin cadastra, edita e desativa livros com validação', async () => {
  const admin = await ctx.userAgent('admin');
  await admin.post('/api/v1/admin/books').send({ title: 'X', author: 'Y', priceCents: 0 }).expect(400);
  await admin.post('/api/v1/admin/books').send({ title: 'X', author: 'Y', priceCents: 10.5 }).expect(400);
  const { body: book } = await admin
    .post('/api/v1/admin/books').send({ title: 'Único 100%', author: 'Y', priceCents: 1000 }).expect(201);
  await request(ctx.app).get(`/api/v1/books/${book.id}`).expect(200);
  const found = await request(ctx.app).get('/api/v1/books').query({ search: '100%' }).expect(200);
  expect(found.body).toMatchObject({ total: 1, page: 1 });
  await admin.patch(`/api/v1/admin/books/${book.id}`).send({ active: false }).expect(200);
  await request(ctx.app).get(`/api/v1/books/${book.id}`).expect(404);
  await admin.patch(`/api/v1/admin/books/${book.id}`).send({}).expect(400);
});

it('catálogo é paginado e limita o tamanho da página', async () => {
  for (const n of [1, 2, 3]) await ctx.book({ title: `Pagina ${n}` });
  const res = await request(ctx.app).get('/api/v1/books').query({ search: 'Pagina', page: 2, pageSize: 2 }).expect(200);
  expect(res.body.data.map((b: { title: string }) => b.title)).toEqual(['Pagina 3']);
  await request(ctx.app).get('/api/v1/books').query({ pageSize: 1000 }).expect(400);
});

// Por último: esgota o limite de tentativas deste app.
it('login bloqueia excesso de tentativas e não registra a senha', async () => {
  const attempt = () =>
    request(ctx.app).post('/api/v1/auth/login').send({ email: 'x@teste.com', password: 'senha-secreta-errada' });
  let status = 0;
  for (let i = 0; i < 11 && status !== 429; i++) {
    status = (await attempt()).status;
    expect([401, 429]).toContain(status);
  }
  expect(status).toBe(429);
  expect(ctx.logs.join('')).not.toContain('senha-secreta-errada');
});
