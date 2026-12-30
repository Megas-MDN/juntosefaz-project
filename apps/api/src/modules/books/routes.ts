import { bookInputSchema, bookPatchSchema, bookQuerySchema } from '@livraria/shared';
import { Router } from 'express';
import { paramId } from '../../lib/http.js';
import type { BookService } from './service.js';

export function bookRoutes(service: BookService) {
  const router = Router();
  router.get('/', async (req, res) => {
    res.json(await service.list(bookQuerySchema.parse(req.query)));
  });
  router.get('/:id', async (req, res) => {
    res.json(await service.getActive(paramId(req.params)));
  });
  return router;
}

export function adminBookRoutes(service: BookService) {
  const router = Router();
  router.get('/', async (req, res) => {
    res.json(await service.list(bookQuerySchema.parse(req.query), true));
  });
  router.post('/', async (req, res) => {
    res.status(201).json(await service.create(bookInputSchema.parse(req.body)));
  });
  router.patch('/:id', async (req, res) => {
    res.json(await service.update(paramId(req.params), bookPatchSchema.parse(req.body)));
  });
  return router;
}
