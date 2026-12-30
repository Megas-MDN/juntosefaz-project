import { adminOrderQuerySchema, createOrderSchema, pageSchema } from '@livraria/shared';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { paramId } from '../../lib/http.js';
import { currentUser } from '../auth/middleware.js';
import type { PaymentService } from '../payments/service.js';
import type { OrderService } from './service.js';

const keySchema = z.string().regex(/^[\w-]{8,100}$/);

export function orderRoutes(orders: OrderService, payments: PaymentService) {
  const router = Router();
  router.post('/', async (req, res) => {
    const key = keySchema.safeParse(req.get('idempotency-key'));
    if (!key.success) {
      throw new AppError(400, 'idempotency_key_required', 'Envie Idempotency-Key com 8 a 100 letras, números, _ ou -');
    }
    const { order, created } = await orders.create(currentUser(req).id, key.data, createOrderSchema.parse(req.body));
    res.status(created ? 201 : 200).json(order);
  });
  router.get('/', async (req, res) => {
    res.json(await orders.list(pageSchema.parse(req.query), currentUser(req).id));
  });
  router.get('/:id', async (req, res) => {
    res.json(await orders.get(paramId(req.params), currentUser(req).id));
  });
  router.post('/:id/payment', async (req, res) => {
    const { payment, created } = await payments.create(paramId(req.params), currentUser(req).id, req.log);
    res.status(created ? 201 : 200).json(payment);
  });
  return router;
}

export function adminOrderRoutes(orders: OrderService) {
  const router = Router();
  router.get('/', async (req, res) => {
    res.json(await orders.list(adminOrderQuerySchema.parse(req.query)));
  });
  router.get('/:id', async (req, res) => {
    res.json(await orders.get(paramId(req.params)));
  });
  return router;
}
