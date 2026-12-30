import { hash } from '@node-rs/argon2';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { users } from '../src/db/schema.js';
import { DEMO_ACCOUNTS } from '../src/demo.js';
import { ORIGIN, setup, type Context } from './helpers.js';

let on: Context;
let off: Context;
beforeAll(async () => {
  [on, off] = await Promise.all([setup({ demoMode: true }), setup()]);
  // As contas existem nos dois bancos: desligar o modo precisa bastar para bloqueá-las.
  for (const { email, password, role } of DEMO_ACCOUNTS) {
    const row = { email, role, passwordHash: await hash(password) };
    await Promise.all([on.db.insert(users).values(row), off.db.insert(users).values(row)]);
  }
});
afterAll(() => Promise.all([on.close(), off.close()]));

const login = (ctx: Context, account: { email: string; password: string }) =>
  request(ctx.app).post('/api/v1/auth/login').set('Origin', ORIGIN).send({ email: account.email, password: account.password });

it('em modo de demonstração, publica as contas e aceita o login', async () => {
  const { body } = await request(on.app).get('/api/v1/auth/demo').expect(200);
  expect(body.map((a: { role: string }) => a.role)).toEqual(['customer', 'admin']);
  for (const account of body) expect((await login(on, account).expect(200)).body.role).toBe(account.role);
});

it('fora dele, não publica nem aceita as contas', async () => {
  expect((await request(off.app).get('/api/v1/auth/demo').expect(200)).body).toEqual([]);
  for (const account of DEMO_ACCOUNTS) await login(off, account).expect(401);
});

it('o modo de demonstração vem desligado', () => {
  const secret = 's'.repeat(32);
  const env = { APP_ORIGIN: ORIGIN, DATABASE_URL: 'x', JWT_SECRET: secret, WEBHOOK_SECRET: secret };
  expect(loadConfig(env).DEMO_MODE).toBe(false);
});
