import {
  adminOrderQuerySchema, bookInputSchema, bookPatchSchema, bookQuerySchema, createOrderSchema, credentialsSchema,
  ORDER_STATUSES, pageSchema, PAYMENT_STATUSES, resolveSchema, simulateSchema, webhookSchema,
} from '@livraria/shared';
import { z } from 'zod';

type Json = Record<string, unknown>;
// Requisições vêm dos mesmos schemas Zod que validam a API.
const input = (schema: z.ZodType) => {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Json;
  delete json.$schema;
  return json;
};
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const content = (schema: Json, example?: unknown) => ({ 'application/json': { schema, ...(example ? { example } : {}) } });
const page = (name: string): Json => ({
  type: 'object',
  properties: { data: { type: 'array', items: ref(name) }, page: { type: 'integer' }, pageSize: { type: 'integer' }, total: { type: 'integer' } },
});
const object = (properties: Record<string, Json>): Json => ({ type: 'object', required: Object.keys(properties), properties });
const str = { type: 'string' };
const int = { type: 'integer' };
const uuid = { type: 'string', format: 'uuid' };
const date = { type: 'string', format: 'date-time' };
const nullable = { type: ['string', 'null'] };

const idParam = { name: 'id', in: 'path', required: true, schema: uuid };
const query = (schema: z.ZodObject) =>
  Object.entries((input(schema) as { properties: Record<string, Json> }).properties).map(([name, s]) => ({
    name, in: 'query', required: false, schema: s,
  }));

const messages: Record<number, string> = {
  400: 'Dados inválidos', 401: 'Não autenticado', 403: 'Sem permissão', 404: 'Não encontrado',
  409: 'Conflito com o estado atual', 429: 'Muitas tentativas', 502: 'Gateway não confirmou a operação',
};
interface Op {
  tag: string; summary: string; ok: Record<number, Json | null>; errors?: number[]; auth?: boolean;
  body?: z.ZodType; example?: unknown; parameters?: Json[]; description?: string;
}
const op = ({ tag, summary, description, ok, errors = [], auth, body, example, parameters }: Op) => ({
  tags: [tag], summary, description, parameters,
  ...(auth ? { security: [{ session: [] }] } : {}),
  ...(body ? { requestBody: { required: true, content: content(input(body), example) } } : {}),
  responses: Object.fromEntries([
    ...Object.entries(ok).map(([status, schema]) => [status, { description: 'Sucesso', ...(schema ? { content: content(schema) } : {}) }]),
    ...errors.map((status) => [status, { description: messages[status], content: content(ref('Error')) }]),
  ]),
});
const bookExample = { title: 'Dom Casmurro', author: 'Machado de Assis', priceCents: 3490 };

export const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'Livraria: pedidos e pagamentos', version: '1.0.0',
    description: 'Valores em centavos. Sessão por cookie httpOnly. Os pagamentos são simulados.',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/health': { get: op({ tag: 'Operação', summary: 'Saúde da API e do banco', ok: { 200: object({ status: str }) } }) },
    '/auth/register': { post: op({ tag: 'Sessão', summary: 'Criar conta', body: credentialsSchema, ok: { 201: ref('User') }, errors: [400, 409, 429] }) },
    '/auth/login': { post: op({ tag: 'Sessão', summary: 'Entrar', body: credentialsSchema, ok: { 200: ref('User') }, errors: [400, 401, 429] }) },
    '/auth/logout': { post: op({ tag: 'Sessão', summary: 'Sair', ok: { 204: null } }) },
    '/auth/demo': { get: op({ tag: 'Sessão', summary: 'Contas de avaliação (vazio sem DEMO_MODE)', ok: { 200: { type: 'array', items: object({ role: str, email: str, password: str }) } } }) },
    '/auth/me': { get: op({ tag: 'Sessão', summary: 'Usuário atual', auth: true, ok: { 200: ref('User') }, errors: [401] }) },
    '/books': { get: op({ tag: 'Livros', summary: 'Listar catálogo', parameters: query(bookQuerySchema), ok: { 200: page('Book') }, errors: [400] }) },
    '/books/{id}': { get: op({ tag: 'Livros', summary: 'Consultar livro', parameters: [idParam], ok: { 200: ref('Book') }, errors: [400, 404] }) },
    '/orders': {
      get: op({ tag: 'Pedidos', summary: 'Listar meus pedidos', auth: true, parameters: query(pageSchema), ok: { 200: page('OrderSummary') }, errors: [401] }),
      post: op({
        tag: 'Pedidos', summary: 'Criar pedido', auth: true, body: createOrderSchema,
        description: 'Repetir a chave com o mesmo conteúdo devolve o pedido existente (200). O total é calculado no servidor.',
        example: { items: [{ bookId: '06f02da8-3564-444f-a0c2-eb5f37508e9f', quantity: 2 }] },
        parameters: [{ name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', pattern: '^[\\w-]{8,100}$' } }],
        ok: { 201: ref('OrderDetail'), 200: ref('OrderDetail') }, errors: [400, 401, 409],
      }),
    },
    '/orders/{id}': { get: op({ tag: 'Pedidos', summary: 'Consultar meu pedido', auth: true, parameters: [idParam], ok: { 200: ref('OrderDetail') }, errors: [401, 404] }) },
    '/orders/{id}/payment': {
      post: op({
        tag: 'Pagamentos', summary: 'Criar ou recuperar a cobrança ativa', auth: true, parameters: [idParam],
        description: 'Confira o status: falhas do gateway retornam a cobrança como `failed` ou `unknown`.',
        ok: { 201: ref('Payment'), 200: ref('Payment') }, errors: [401, 404],
      }),
    },
    '/admin/books': {
      get: op({ tag: 'Admin', summary: 'Listar livros, inclusive inativos', auth: true, parameters: query(bookQuerySchema), ok: { 200: page('Book') }, errors: [401, 403] }),
      post: op({ tag: 'Admin', summary: 'Cadastrar livro', auth: true, body: bookInputSchema, example: bookExample, ok: { 201: ref('Book') }, errors: [400, 401, 403] }),
    },
    '/admin/books/{id}': { patch: op({ tag: 'Admin', summary: 'Editar livro', auth: true, parameters: [idParam], body: bookPatchSchema, example: { active: false }, ok: { 200: ref('Book') }, errors: [400, 401, 403, 404] }) },
    '/admin/orders': { get: op({ tag: 'Admin', summary: 'Listar todos os pedidos', auth: true, parameters: query(adminOrderQuerySchema), ok: { 200: page('OrderSummary') }, errors: [401, 403] }) },
    '/admin/orders/{id}': { get: op({ tag: 'Admin', summary: 'Consultar qualquer pedido', auth: true, parameters: [idParam], ok: { 200: ref('OrderDetail') }, errors: [401, 403, 404] }) },
    '/admin/payments/{id}/simulate': { post: op({ tag: 'Admin', summary: 'Simular aprovação ou recusa', auth: true, parameters: [idParam], body: simulateSchema, example: { outcome: 'approve' }, ok: { 200: ref('Payment') }, errors: [400, 401, 403, 404, 409, 502] }) },
    '/admin/payments/{id}/resolve': { post: op({ tag: 'Admin', summary: 'Encerrar cobrança incerta', auth: true, parameters: [idParam], body: resolveSchema, example: { reason: 'Conferido no gateway' }, ok: { 200: ref('Payment') }, errors: [400, 401, 403, 404, 409] }) },
    '/webhooks/payments': {
      post: op({
        tag: 'Webhook', summary: 'Receber notificação de pagamento', body: webhookSchema,
        description: 'Contrato próprio deste projeto, não do gateway. Assinatura: HMAC-SHA256 hexadecimal de `timestamp.corpo`.',
        parameters: [
          { name: 'X-Webhook-Timestamp', in: 'header', required: true, schema: str, description: 'Segundos Unix; tolerância de 5 minutos' },
          { name: 'X-Webhook-Signature', in: 'header', required: true, schema: str },
        ],
        ok: { 200: object({ result: { enum: ['processed', 'duplicate'] } }) }, errors: [400, 401, 404, 409],
      }),
    },
  },
  components: {
    securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'session' } },
    schemas: {
      Error: object({ error: object({ code: str, message: str, correlationId: str }) }),
      User: object({ id: uuid, email: str, role: { enum: ['customer', 'admin'] } }),
      Book: object({ id: uuid, title: str, author: str, description: str, priceCents: int, coverUrl: nullable, active: { type: 'boolean' } }),
      Payment: object({ id: uuid, status: { enum: PAYMENT_STATUSES }, amountCents: int, pixCode: nullable, providerId: nullable, errorCode: nullable, createdAt: date }),
      OrderSummary: object({ id: uuid, status: { enum: ORDER_STATUSES }, totalCents: int, createdAt: date }),
      OrderDetail: object({
        id: uuid, status: { enum: ORDER_STATUSES }, totalCents: int, createdAt: date,
        items: { type: 'array', items: object({ bookId: uuid, title: str, unitPriceCents: int, quantity: int }) },
        history: { type: 'array', items: object({ fromStatus: nullable, toStatus: { enum: ORDER_STATUSES }, reason: str, createdAt: date }) },
        payments: { type: 'array', items: ref('Payment') },
      }),
    },
  },
};
