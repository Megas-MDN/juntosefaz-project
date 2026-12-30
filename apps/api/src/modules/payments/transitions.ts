import type { OrderStatus, PaymentStatus } from '@livraria/shared';
import { eq } from 'drizzle-orm';
import type { Tx } from '../../db/client.js';
import { orders, orderStatusHistory, payments } from '../../db/schema.js';
import { conflict, notFound } from '../../lib/errors.js';

const allowed: Record<PaymentStatus, readonly PaymentStatus[]> = {
  creating: ['pending', 'unknown', 'failed'],
  unknown: ['failed'],
  pending: ['approved', 'declined'],
  approved: [],
  declined: [],
  failed: [],
};
export const canTransition = (from: PaymentStatus, to: PaymentStatus) => allowed[from].includes(to);

const orderStatusFor: Partial<Record<PaymentStatus, OrderStatus>> = {
  approved: 'paid',
  declined: 'payment_failed',
  failed: 'payment_failed',
};

/** Trava sempre o pedido antes da cobrança, para não haver deadlock. */
export async function lockPayment(tx: Tx, paymentId: string) {
  const [ref] = await tx.select({ orderId: payments.orderId }).from(payments).where(eq(payments.id, paymentId));
  if (!ref) throw notFound('Pagamento');
  const [order] = await tx.select().from(orders).where(eq(orders.id, ref.orderId)).for('update');
  const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for('update');
  return { order: order!, payment: payment! };
}

export async function setOrderStatus(
  tx: Tx,
  order: { id: string; status: OrderStatus },
  to: OrderStatus,
  meta: { reason: string; actor: string },
) {
  if (order.status === to) return;
  await tx.update(orders).set({ status: to, updatedAt: new Date() }).where(eq(orders.id, order.id));
  await tx.insert(orderStatusHistory).values({ orderId: order.id, fromStatus: order.status, toStatus: to, ...meta });
}

/** Único caminho para mudar uma cobrança e, com ela, o pedido. Repetir o mesmo destino não tem efeito. */
export async function transitionPayment(
  tx: Tx,
  paymentId: string,
  to: PaymentStatus,
  meta: { reason: string; actor: string },
  fields: { providerId?: string; pixCode?: string; errorCode?: string } = {},
) {
  const { order, payment } = await lockPayment(tx, paymentId);
  if (payment.status === to) return payment;
  if (!canTransition(payment.status, to)) {
    throw conflict('invalid_transition', `Pagamento não pode ir de ${payment.status} para ${to}`);
  }
  const [updated] = await tx
    .update(payments)
    .set({ status: to, updatedAt: new Date(), ...fields })
    .where(eq(payments.id, paymentId))
    .returning();
  const orderStatus = orderStatusFor[to];
  if (orderStatus) await setOrderStatus(tx, order, orderStatus, meta);
  return updated!;
}
