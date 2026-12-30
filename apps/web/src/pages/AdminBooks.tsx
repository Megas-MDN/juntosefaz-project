import type { Book, BookInput, Page } from '@livraria/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../api';
import { ErrorBox, formatMoney, Loading, Pager, useTitle } from '../ui';

function readForm(form: HTMLFormElement): BookInput {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name)).trim();
  return {
    title: text('title'), author: text('author'), description: text('description'),
    priceCents: Math.round(Number(text('price')) * 100),
    coverUrl: text('coverUrl') || null,
    active: data.get('active') === 'on',
  };
}

function BookForm({ book, onDone }: { book?: Book; onDone: () => void }) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (input: BookInput) =>
      api<Book>(`/admin/books${book ? `/${book.id}` : ''}`, { method: book ? 'PATCH' : 'POST', body: input }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['admin-books'] }),
        client.invalidateQueries({ queryKey: ['books'] }),
      ]);
      onDone();
    },
  });
  return (
    <form className="form panel" onSubmit={(e) => { e.preventDefault(); save.mutate(readForm(e.currentTarget)); }}>
      <h2>{book ? `Editar ${book.title}` : 'Novo livro'}</h2>
      <label>Título<input name="title" required maxLength={200} defaultValue={book?.title} autoFocus /></label>
      <label>Autor<input name="author" required maxLength={200} defaultValue={book?.author} /></label>
      <label>Preço (R$)<input name="price" type="number" required min="0.01" max="10000" step="0.01" defaultValue={book && (book.priceCents / 100).toFixed(2)} /></label>
      <label>Descrição<textarea name="description" maxLength={2000} rows={3} defaultValue={book?.description} /></label>
      <label>URL da capa (https, opcional)<input name="coverUrl" type="url" pattern="https://.*" maxLength={500} defaultValue={book?.coverUrl ?? ''} /></label>
      <label className="inline"><input name="active" type="checkbox" defaultChecked={book?.active ?? true} />Visível no catálogo</label>
      {save.error && <ErrorBox error={save.error} />}
      <div className="actions">
        <button disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" className="secondary" onClick={onDone}>Cancelar</button>
      </div>
    </form>
  );
}

export function AdminBooks() {
  useTitle('Administrar livros');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Book | 'new' | null>(null);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['admin-books', page],
    queryFn: () => api<Page<Book>>(`/admin/books?page=${page}`),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <div className="row heading"><h1>Livros</h1><button type="button" onClick={() => setEditing('new')}>Novo livro</button></div>
      {editing && (
        <BookForm key={editing === 'new' ? 'new' : editing.id} book={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />
      )}
      {isPending && <Loading />}
      {error && <ErrorBox error={error} retry={() => void refetch()} />}
      {data && (
        <>
          <ul className="lines">
            {data.data.map((book) => (
              <li key={book.id}>
                <div><strong>{book.title}</strong><span className="muted">{book.author}</span></div>
                <span className={`badge ${book.active ? 'good' : 'bad'}`}>{book.active ? 'Visível' : 'Oculto'}</span>
                <span className="price">{formatMoney(book.priceCents)}</span>
                <button type="button" className="link" aria-label={`Editar ${book.title}`} onClick={() => setEditing(book)}>Editar</button>
              </li>
            ))}
          </ul>
          <Pager {...data} onChange={setPage} />
        </>
      )}
    </>
  );
}
