import type { WebhookPayload } from '@livraria/shared';
import { and, eq, inArray } from 'drizzle-orm';
import type { Logger } from 'pino';
import type { Db } from '../../db/client.js';
import { orders, payments, webhookEvents } from '../../db/schema.js';
import { AppError, conflict, notFound } from '../../lib/errors.js';
import { toPayment } from './mapper.js';
import { ProviderError, type Charge, type Outcome, type PaymentProvider } from './provider.js';
import { lockPayment, setOrderStatus, transitionPayment } from './transitions.js';

const STALE_CREATION_MS = 60_000;

export function createPaymentService(db: Db, provider: PaymentProvider) {
  /** Reserva a cobrança antes de chamar o provedor; devolve a ativa, se já houver. */
  async function reserve(orderId: string, userId: string) {
    return db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
        .for('update');
      if (!order) throw notFound('Pedido');
      const [active] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.orderId, orderId), inArray(payments.status, ['creating', 'pending', 'unknown', 'approved'])));
      if (active) return { payment: active, created: false };

      await setOrderStatus(tx, order, 'pending_payment', {
        reason: 'Nova tentativa de pagamento', actor: `user:${userId}`,
      });
      const [payment] = await tx.insert(payments).values({ orderId, amountCents: order.totalCents }).returning();
      return { payment: payment!, created: true };
    });
  }

  return {
    async create(orderId: string, userId: string, log: Logger) {
      const { payment, created } = await reserve(orderId, userId);
      if (!created) return { payment: toPayment(payment), created };

      // Nenhuma transação fica aberta durante a chamada externa.
      const actor = 'system:gateway';
      let charge: Charge;
      try {
        charge = await provider.createCharge({ reference: payment.id, amountCents: payment.amountCents });
      } catch (error) {
        if (!(error instanceof ProviderError)) throw error;
        log.warn({ paymentId: payment.id, kind: error.kind, code: error.code }, 'falha ao criar cobrança');
        const to = error.kind === 'rejected' ? 'failed' : 'unknown';
        const updated = await db.transaction((tx) =>
          transitionPayment(tx, payment.id, to, { reason: `Cobrança não criada (${error.code})`, actor }, { errorCode: error.code }),
        );
        return { payment: toPayment(updated), created };
      }
      const updated = await db.transaction((tx) =>
        transitionPayment(tx, payment.id, 'pending', { reason: 'Cobrança criada', actor }, charge),
      );
      return { payment: toPayment(updated), created };
    },

    async simulate(paymentId: string, outcome: Outcome, adminId: string, log: Logger) {
      const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId));
      if (!payment) throw notFound('Pagamento');
      const target = outcome === 'approve' ? 'approved' : 'declined';
      if (payment.status === target) return toPayment(payment);
      if (payment.status !== 'pending' || !payment.providerId) {
        throw conflict('invalid_transition', 'Só cobranças pendentes podem ser simuladas');
      }
      try {
        await provider.simulate(payment.providerId, outcome);
      } catch (error) {
        if (!(error instanceof ProviderError)) throw error;
        log.warn({ paymentId, kind: error.kind, code: error.code }, 'falha ao simular pagamento');
        throw new AppError(502, 'provider_error', 'O gateway não confirmou a operação. A cobrança continua pendente.');
      }
      const reason = outcome === 'approve' ? 'Pagamento aprovado no gateway' : 'Pagamento recusado no gateway';
      return toPayment(
        await db.transaction((tx) => transitionPayment(tx, paymentId, target, { reason, actor: `admin:${adminId}` })),
      );
    },

    /** Encerra uma cobrança de resultado incerto, liberando nova tentativa. */
    async resolve(paymentId: string, reason: string, adminId: string) {
      const updated = await db.transaction(async (tx) => {
        const { payment } = await lockPayment(tx, paymentId);
        const stale = payment.status === 'creating' && Date.now() - payment.createdAt.getTime() > STALE_CREATION_MS;
        if (payment.status !== 'unknown' && !stale) {
          throw conflict('not_resolvable', 'Só cobranças de resultado incerto podem ser encerradas');
        }
        return transitionPayment(tx, paymentId, 'failed', { reason, actor: `admin:${adminId}` });
      });
      return toPayment(updated);
    },

    async handleWebhook(event: WebhookPayload): Promise<'processed' | 'duplicate'> {
      return db.transaction(async (tx) => {
        const [payment] = await tx.select().from(payments).where(eq(payments.providerId, event.gatewayPaymentId));
        if (!payment) throw notFound('Pagamento');
        if (payment.amountCents !== event.amountCents) {
          throw conflict('amount_mismatch', 'Valor diferente do cobrado');
        }
        const [stored] = await tx
          .insert(webhookEvents)
          .values({ eventId: event.eventId, paymentId: payment.id, type: event.type })
          .onConflictDoNothing()
          .returning();
        if (!stored) return 'duplicate';
        const approved = event.type === 'payment.approved';
        await transitionPayment(tx, payment.id, approved ? 'approved' : 'declined', {
          reason: approved ? 'Pagamento aprovado por notificação' : 'Pagamento recusado por notificação',
          actor: 'system:webhook',
        });
        return 'processed';
      });
    },
  };
}
export type PaymentService = ReturnType<typeof createPaymentService>;
