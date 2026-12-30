import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { openapi } from '../src/openapi.js';
import { setup, type Context } from './helpers.js';

let ctx: Context;
beforeAll(async () => { ctx = await setup(); });
afterAll(() => ctx.close());

it('toda rota documentada existe na API', async () => {
  const methods = ['get', 'post', 'patch'] as const;
  let checked = 0;
  for (const [path, item] of Object.entries(openapi.paths)) {
    for (const method of methods.filter((m) => m in item)) {
      const url = `/api/v1${path.replace('{id}', '00000000-0000-4000-8000-000000000000')}`;
      const res = await request(ctx.app)[method](url);
      expect(res.body?.error?.code, `${method} ${path}`).not.toBe('route_not_found');
      checked++;
    }
  }
  expect(checked).toBe(20);
});

it('publica a especificação e a interface', async () => {
  expect((await request(ctx.app).get('/api/openapi.json').expect(200)).body.openapi).toBe('3.1.0');
  await request(ctx.app).get('/api/docs/').expect(200);
});
