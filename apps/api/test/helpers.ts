import { randomUUID } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import type { Book, OrderDetail, Payment } from '@livraria/shared';
import pg from 'pg';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { migrate } from '../src/db/migrate.js';
import { books, users } from '../src/db/schema.js';
import { createLogger } from '../src/lib/logger.js';
import type { Charge, CreateChargeInput, Outcome, PaymentProvider } from '../src/modules/payments/provider.js';

export const ORIGIN = 'http://localhost:5173';
export const WEBHOOK_SECRET = 'w'.repeat(32);
const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://livraria:livraria@localhost:5432/postgres';

async function admin(sql: string) {
  const client = new pg.Client({ connectionString: ADMIN_URL });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

/** Provedor controlável: cada teste substitui o comportamento que precisa. */
export class StubProvider implements PaymentProvider {
  charges: CreateChargeInput[] = [];
  onCreate: (input: CreateChargeInput) => Promise<Charge> = async () => {
    const id = randomUUID();
    return { providerId: `stub_${id}`, pixCode: `pix_${id}` };
  };
  onSimulate: (id: string, outcome: Outcome) => Promise<void> = async () => {};
  createCharge(input: CreateChargeInput) {
    this.charges.push(input);
    return this.onCreate(input);
  }
  simulate(id: string, outcome: Outcome) {
    return this.onSimulate(id, outcome);
  }
}

/** Sobe a API contra um banco PostgreSQL exclusivo do arquivo de teste. */
export async function setup({ demoMode = false } = {}) {
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  await admin(`CREATE DATABASE ${name}`);
  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  await migrate(url.href);
  const { db, pool } = createDb(url.href);
  const provider = new StubProvider();
  const logs: string[] = [];
  const app = createApp({
    config: { NODE_ENV: 'test', APP_ORIGIN: ORIGIN, JWT_SECRET: 'j'.repeat(32), WEBHOOK_SECRET, DEMO_MODE: demoMode },
    db,
    logger: createLogger('info', { write: (line: string) => void logs.push(line) }),
    provider,
  });

  const passwordHash = await hash('senha-de-teste');
  async function userAgent(role: 'customer' | 'admin' = 'customer') {
    const email = `${randomUUID()}@teste.com`;
    await db.insert(users).values({ email, passwordHash, role });
    const agent = request.agent(app).set('Origin', ORIGIN);
    await agent.post('/api/v1/auth/login').send({ email, password: 'senha-de-teste' }).expect(200);
    return agent;
  }
  type Agent = Awaited<ReturnType<typeof userAgent>>;

  return {
    app, db, pool, provider, logs, databaseUrl: url.href, userAgent,
    async book(values: Partial<Book> = {}) {
      const [row] = await db.insert(books).values({ title: 'Livro', author: 'Autora', priceCents: 1990, ...values }).returning();
      return row!;
    },
    async order(agent: Agent, bookId: string, quantity = 1): Promise<OrderDetail> {
      const res = await agent
        .post('/api/v1/orders').set('Idempotency-Key', randomUUID()).send({ items: [{ bookId, quantity }] }).expect(201);
      return res.body;
    },
    async pay(agent: Agent, orderId: string): Promise<Payment> {
      return (await agent.post(`/api/v1/orders/${orderId}/payment`).expect(201)).body;
    },
    async close() {
      await pool.end();
      await admin(`DROP DATABASE ${name}`);
    },
  };
}
export type Context = Awaited<ReturnType<typeof setup>>;
