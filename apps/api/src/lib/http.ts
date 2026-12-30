import type { Page } from '@livraria/shared';
import { z } from 'zod';

const idSchema = z.object({ id: z.uuid() });
export const paramId = (params: unknown) => idSchema.parse(params).id;

export function toPage<T>(data: T[], total: number, query: { page: number; pageSize: number }): Page<T> {
  return { data, total, page: query.page, pageSize: query.pageSize };
}
export const pageWindow = (q: { page: number; pageSize: number }) => ({
  limit: q.pageSize,
  offset: (q.page - 1) * q.pageSize,
});
