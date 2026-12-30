import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createFakeProvider } from '../src/modules/payments/fake-provider.js';
import { createJuntosSeFazProvider } from '../src/modules/payments/juntosefaz-provider.js';
import type { PaymentProvider } from '../src/modules/payments/provider.js';

// Servidor local que reproduz os exemplos da documentação pública do gateway.
interface Seen { url?: string; auth?: string; body: Record<string, unknown> }
type Handler = (seen: Seen, res: ServerResponse) => void;
let handler: Handler;
let last: Seen;
const json = (res: ServerResponse, status: number, body: unknown) =>
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));

const documented: Handler = ({ url, body }, res) => {
  const common = { type: 'payments', environment: 'staging', simulated: true, created_at: '2026-01-01T12:00:00.000Z' };
  const action = /^\/payments\/([^/]+)\/(approve|decline)$/.exec(url ?? '');
  if (action) return json(res, 200, { ...body, ...common, id: action[1], status: `${action[2]}d` });
  json(res, 201, { ...body, ...common, id: 'payments_0123456789abcdef', status: 'pending', pix_code: 'SIMULATED_PIX' });
};
const server = createServer(async (req: IncomingMessage, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  last = { url: req.url, auth: req.headers.authorization, body: JSON.parse(raw) };
  handler(last, res);
});
let gateway: PaymentProvider;
beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  gateway = createJuntosSeFazProvider({ baseUrl: `http://127.0.0.1:${port}`, token: 'segredo', timeoutMs: 200 });
});
afterAll(() => { server.closeAllConnections(); server.close(); });

const input = { reference: 'ref-1', amountCents: 1999 };

it.each(['fake', 'juntosefaz'])('contrato comum: %s cria e simula', async (name) => {
  handler = documented;
  const provider = name === 'fake' ? createFakeProvider() : gateway;
  const charge = await provider.createCharge(input);
  expect(charge.providerId).toBeTruthy();
  expect(charge.pixCode).toBeTruthy();
  await expect(provider.simulate(charge.providerId, 'approve')).resolves.toBeUndefined();
  await expect(provider.simulate(charge.providerId, 'decline')).resolves.toBeUndefined();
});

it('envia token e valor decimal conforme a documentação', async () => {
  handler = documented;
  await gateway.createCharge(input);
  expect(last).toEqual({
    url: '/payments', auth: 'Bearer segredo',
    body: { amount: 19.99, currency: 'BRL', reference: 'ref-1', method: 'pix' },
  });
});

it.each([
  [401, 'rejected'], [422, 'rejected'], [429, 'rejected'], [500, 'uncertain'], [503, 'uncertain'],
])('HTTP %i é %s', async (status, kind) => {
  handler = (_seen, res) => json(res, status, { error: 'x' });
  await expect(gateway.createCharge(input)).rejects.toMatchObject({ kind, code: `http_${status}` });
});

it('timeout e queda de conexão são incertos', async () => {
  handler = () => {};
  await expect(gateway.createCharge(input)).rejects.toMatchObject({ kind: 'uncertain', code: 'timeout' });
  handler = (_seen, res) => res.destroy();
  await expect(gateway.createCharge(input)).rejects.toMatchObject({ kind: 'uncertain', code: 'network_error' });
});

it.each([
  ['valor diferente', { amount: 1 }], ['referência diferente', { reference: 'outra' }],
  ['ambiente de produção', { environment: 'production' }], ['já aprovado', { status: 'approved' }], ['sem id', { id: '' }],
])('recusa criação com %s', async (_name, change) => {
  handler = ({ body }, res) =>
    json(res, 201, { ...body, id: 'p1', status: 'pending', environment: 'staging', pix_code: 'x', ...change });
  await expect(gateway.createCharge(input)).rejects.toMatchObject({ kind: 'uncertain' });
});

it('recusa aprovação de outro pagamento ou com outro status', async () => {
  handler = (_seen, res) => json(res, 200, { id: 'outro', status: 'approved', environment: 'staging' });
  await expect(gateway.simulate('p1', 'approve')).rejects.toMatchObject({ code: 'response_mismatch' });
  handler = (_seen, res) => json(res, 200, { id: 'p1', status: 'declined', environment: 'staging' });
  await expect(gateway.simulate('p1', 'approve')).rejects.toMatchObject({ code: 'response_mismatch' });
  handler = (_seen, res) => res.writeHead(200).end('<html>');
  await expect(gateway.simulate('p1', 'approve')).rejects.toMatchObject({ code: 'invalid_response' });
});
