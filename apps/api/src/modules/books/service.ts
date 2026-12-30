import type { Book, BookInput, BookPatch } from '@livraria/shared';
import { and, asc, count, eq, ilike, inArray, or } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { books } from '../../db/schema.js';
import { notFound } from '../../lib/errors.js';
import { pageWindow, toPage } from '../../lib/http.js';

type Row = typeof books.$inferSelect;
const toBook = (b: Row): Book => ({
  id: b.id, title: b.title, author: b.author, description: b.description,
  priceCents: b.priceCents, coverUrl: b.coverUrl, active: b.active,
});

export function createBookService(db: Db) {
  return {
    async list(query: { page: number; pageSize: number; search: string }, includeInactive = false) {
      const term = `%${query.search.replace(/[\\%_]/g, '\\$&')}%`;
      const where = and(
        includeInactive ? undefined : eq(books.active, true),
        query.search ? or(ilike(books.title, term), ilike(books.author, term)) : undefined,
      );
      const { limit, offset } = pageWindow(query);
      const [rows, [total]] = await Promise.all([
        db.select().from(books).where(where).orderBy(asc(books.title), asc(books.id)).limit(limit).offset(offset),
        db.select({ value: count() }).from(books).where(where),
      ]);
      return toPage(rows.map(toBook), total?.value ?? 0, query);
    },
    async getActive(id: string) {
      const [book] = await db.select().from(books).where(and(eq(books.id, id), eq(books.active, true)));
      if (!book) throw notFound('Livro');
      return toBook(book);
    },
    async findActive(ids: string[]) {
      return (await db.select().from(books).where(and(inArray(books.id, ids), eq(books.active, true)))).map(toBook);
    },
    async create(input: BookInput) {
      const [book] = await db.insert(books).values(input).returning();
      return toBook(book!);
    },
    async update(id: string, patch: BookPatch) {
      const [book] = await db.update(books).set({ ...patch, updatedAt: new Date() }).where(eq(books.id, id)).returning();
      if (!book) throw notFound('Livro');
      return toBook(book);
    },
  };
}
export type BookService = ReturnType<typeof createBookService>;
