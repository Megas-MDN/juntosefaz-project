import { z } from 'zod';

export const ORDER_STATUSES = ['pending_payment', 'payment_failed', 'paid'] as const;
export const PAYMENT_STATUSES = ['creating', 'pending', 'unknown', 'approved', 'declined', 'failed'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type Role = 'customer' | 'admin';

// Campos desconhecidos são rejeitados: o navegador nunca define preço, total ou papel.
export const credentialsSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(10).max(128),
});

export const bookInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).default(''),
  priceCents: z.int().min(1).max(1_000_000),
  coverUrl: z.url({ protocol: /^https$/ }).max(500).nullable().default(null),
  active: z.boolean().default(true),
});

export const bookPatchSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(200),
    author: z.string().trim().min(1).max(200),
    description: z.string().trim().max(2000),
    priceCents: z.int().min(1).max(1_000_000),
    coverUrl: z.url({ protocol: /^https$/ }).max(500).nullable(),
    active: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo');

export const createOrderSchema = z.strictObject({
  items: z
    .array(z.strictObject({ bookId: z.uuid(), quantity: z.int().min(1).max(20) }))
    .min(1)
    .max(50)
    .refine((items) => new Set(items.map((i) => i.bookId)).size === items.length, 'Livro repetido no pedido'),
});

export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});
export const bookQuerySchema = pageSchema.extend({ search: z.string().trim().max(100).default('') });
export const adminOrderQuerySchema = pageSchema.extend({ status: z.enum(ORDER_STATUSES).optional() });

export const simulateSchema = z.strictObject({ outcome: z.enum(['approve', 'decline']) });
export const resolveSchema = z.strictObject({ reason: z.string().trim().min(3).max(300) });

export const webhookSchema = z.strictObject({
  eventId: z.string().min(1).max(100),
  type: z.enum(['payment.approved', 'payment.declined']),
  gatewayPaymentId: z.string().min(1).max(200),
  amountCents: z.int().positive(),
  occurredAt: z.iso.datetime(),
});

export type BookInput = z.infer<typeof bookInputSchema>;
export type BookPatch = z.infer<typeof bookPatchSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type WebhookPayload = z.infer<typeof webhookSchema>;

export interface User { id: string; email: string; role: Role }
/** Conta pública de avaliação, exposta só em modo de demonstração. */
export interface DemoAccount { role: Role; email: string; password: string }
export interface Book {
  id: string; title: string; author: string; description: string;
  priceCents: number; coverUrl: string | null; active: boolean;
}
export interface Page<T> { data: T[]; page: number; pageSize: number; total: number }
export interface Payment {
  id: string; status: PaymentStatus; amountCents: number; pixCode: string | null;
  providerId: string | null; errorCode: string | null; createdAt: string;
}
export interface OrderSummary {
  id: string; status: OrderStatus; totalCents: number; createdAt: string; customerEmail?: string;
}
export interface OrderDetail extends OrderSummary {
  items: { bookId: string; title: string; unitPriceCents: number; quantity: number }[];
  history: { fromStatus: OrderStatus | null; toStatus: OrderStatus; reason: string; createdAt: string }[];
  payments: Payment[];
}
export interface ApiErrorBody { error: { code: string; message: string; correlationId: string } }
