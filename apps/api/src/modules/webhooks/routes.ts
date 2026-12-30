import { webhookSchema } from '@livraria/shared';
import express, { Router } from 'express';
import { AppError } from '../../lib/errors.js';
import type { PaymentService } from '../payments/service.js';
import { verifySignature } from './signature.js';

export function webhookRoutes(payments: PaymentService, secret: string) {
  const router = Router();
  // A assinatura cobre os bytes recebidos, por isso o corpo é lido sem interpretação.
  router.post('/payments', express.raw({ type: () => true, limit: '32kb' }), async (req, res) => {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const valid = verifySignature({
      secret, body, timestamp: req.get('x-webhook-timestamp'), signature: req.get('x-webhook-signature'),
    });
    if (!valid) throw new AppError(401, 'invalid_signature', 'Assinatura inválida');
    let json: unknown;
    try {
      json = JSON.parse(body.toString('utf8'));
    } catch {
      throw new AppError(400, 'invalid_input', 'JSON inválido');
    }
    const result = await payments.handleWebhook(webhookSchema.parse(json));
    req.log.info({ result }, 'webhook recebido');
    res.json({ result });
  });
  return router;
}
