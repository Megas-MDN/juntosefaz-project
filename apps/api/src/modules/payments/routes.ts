import { resolveSchema, simulateSchema } from '@livraria/shared';
import { Router } from 'express';
import { paramId } from '../../lib/http.js';
import { currentUser } from '../auth/middleware.js';
import type { PaymentService } from './service.js';

export function adminPaymentRoutes(payments: PaymentService) {
  const router = Router();
  router.post('/:id/simulate', async (req, res) => {
    const { outcome } = simulateSchema.parse(req.body);
    res.json(await payments.simulate(paramId(req.params), outcome, currentUser(req).id, req.log));
  });
  router.post('/:id/resolve', async (req, res) => {
    const { reason } = resolveSchema.parse(req.body);
    res.json(await payments.resolve(paramId(req.params), reason, currentUser(req).id));
  });
  return router;
}
