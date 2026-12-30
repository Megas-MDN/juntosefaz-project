import type { OrderStatus, PaymentStatus, Role } from '@livraria/shared';
import { bigint, boolean, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

// Espelha migrations/*.sql, que é a fonte da verdade para restrições e índices.
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
const id = () => uuid('id').primaryKey().defaultRandom();

export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<Role>().notNull().default('customer'),
  createdAt: createdAt(),
});

export const books = pgTable('books', {
  id: id(),
  title: text('title').notNull(),
  author: text('author').notNull(),
  description: text('description').notNull().default(''),
  priceCents: integer('price_cents').notNull(),
  coverUrl: text('cover_url'),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const orders = pgTable('orders', {
  id: id(),
  userId: uuid('user_id').notNull(),
  status: text('status').$type<OrderStatus>().notNull().default('pending_payment'),
  totalCents: integer('total_cents').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  requestHash: text('request_hash').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const orderItems = pgTable(
  'order_items',
  {
    orderId: uuid('order_id').notNull(),
    bookId: uuid('book_id').notNull(),
    title: text('title').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
    quantity: integer('quantity').notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.bookId] })],
);

export const orderStatusHistory = pgTable('order_status_history', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  orderId: uuid('order_id').notNull(),
  fromStatus: text('from_status').$type<OrderStatus>(),
  toStatus: text('to_status').$type<OrderStatus>().notNull(),
  reason: text('reason').notNull(),
  actor: text('actor').notNull(),
  createdAt: createdAt(),
});

export const payments = pgTable('payments', {
  id: id(),
  orderId: uuid('order_id').notNull(),
  providerId: text('provider_id'),
  amountCents: integer('amount_cents').notNull(),
  status: text('status').$type<PaymentStatus>().notNull().default('creating'),
  pixCode: text('pix_code'),
  errorCode: text('error_code'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const webhookEvents = pgTable('webhook_events', {
  eventId: text('event_id').primaryKey(),
  paymentId: uuid('payment_id').notNull(),
  type: text('type').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
});
