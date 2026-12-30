import type { Payment } from '@livraria/shared';
import type { payments } from '../../db/schema.js';

export const toPayment = (p: typeof payments.$inferSelect): Payment => ({
  id: p.id, status: p.status, amountCents: p.amountCents, providerId: p.providerId,
  // O código só interessa enquanto a cobrança pode ser paga.
  pixCode: p.status === 'pending' ? p.pixCode : null,
  errorCode: p.errorCode, createdAt: p.createdAt.toISOString(),
});
