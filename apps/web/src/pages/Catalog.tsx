import type { Book, Page } from '@livraria/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../api';
import { useCart } from '../cart';
import { Cover, Empty, ErrorBox, formatMoney, Loading, Pager, useTitle } from '../ui';

export function Catalog() {
  useTitle('Livros');
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const search = params.get('q') ?? '';
  const cart = useCart();
  const [added, setAdded] = useState('');
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: ['books', page, search],
    queryFn: () => api<Page<Book>>(`/books?${new URLSearchParams({ page: String(page), search })}`),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <section className="hero">
        <h1>Clássicos brasileiros, prontos para a sua estante.</h1>
        <form
          key={search}
          role="search"
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get('q')).trim();
            setParams(q ? { q } : {});
          }}
        >
          <label className="sr" htmlFor="q">Buscar por título ou autor</label>
          <input id="q" name="q" type="search" maxLength={100} defaultValue={search} placeholder="Título ou autor" />
          <button>Buscar</button>
        </form>
      </section>
      <p className="sr" role="status">{added}</p>
      {isPending && <Loading label="Carregando livros…" />}
      {error && <ErrorBox error={error} retry={() => void refetch()} />}
      {data?.data.length === 0 && <Empty><p>Nenhum livro encontrado{search && ` para “${search}”`}.</p></Empty>}
      {data && (
        <>
          <ul className="grid" aria-busy={isPlaceholderData}>
            {data.data.map((book) => {
              const inCart = cart.items.find((i) => i.bookId === book.id)?.quantity;
              return (
                <li key={book.id} className="book">
                  <Cover title={book.title} author={book.author} url={book.coverUrl} />
                  <h2>{book.title}</h2>
                  <p className="muted">{book.author}</p>
                  <p className="description">{book.description}</p>
                  <div className="row">
                    <strong>{formatMoney(book.priceCents)}</strong>
                    <button
                      type="button"
                      aria-label={`Adicionar ${book.title} ao carrinho`}
                      onClick={() => { cart.add(book); setAdded(`${book.title} adicionado ao carrinho`); }}
                    >
                      {inCart ? `Adicionar (${inCart})` : 'Adicionar'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pager {...data} onChange={(next) => setParams({ ...(search && { q: search }), page: String(next) })} />
        </>
      )}
    </>
  );
}
