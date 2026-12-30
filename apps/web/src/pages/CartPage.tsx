import type { OrderDetail } from '@livraria/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { api } from '../api';
import { MAX_QUANTITY, useCart } from '../cart';
import { useSession } from '../session';
import { Empty, ErrorBox, formatMoney, useTitle } from '../ui';

export function CartPage() {
  useTitle('Carrinho');
  const cart = useCart();
  const { data: user } = useSession();
  const navigate = useNavigate();
  const client = useQueryClient();
  const checkout = useMutation({
    // Só livro e quantidade: o preço é sempre calculado no servidor.
    mutationFn: () =>
      api<OrderDetail>('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': cart.idempotencyKey },
        body: { items: cart.items.map(({ bookId, quantity }) => ({ bookId, quantity })) },
      }),
    onSuccess: (order) => {
      cart.clear();
      client.setQueryData(['order', false, order.id], order);
      void client.invalidateQueries({ queryKey: ['orders'] });
      void navigate(`/pedidos/${order.id}`);
    },
  });

  if (cart.items.length === 0) {
    return <Empty><h1>Seu carrinho está vazio</h1><Link className="button" to="/">Ver livros</Link></Empty>;
  }
  return (
    <>
      <h1>Carrinho</h1>
      <div className="split">
        <ul className="lines">
          {cart.items.map((item) => (
            <li key={item.bookId}>
              <div><strong>{item.title}</strong><span className="muted">{item.author}</span></div>
              <label>
                <span className="sr">Quantidade de {item.title}</span>
                <select
                  value={item.quantity}
                  disabled={checkout.isPending}
                  onChange={(e) => cart.setQuantity(item.bookId, Number(e.target.value))}
                >
                  {Array.from({ length: MAX_QUANTITY }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
                </select>
              </label>
              <span className="price">{formatMoney(item.priceCents * item.quantity)}</span>
              <button
                type="button" className="link" disabled={checkout.isPending}
                aria-label={`Remover ${item.title}`} onClick={() => cart.remove(item.bookId)}
              >Remover</button>
            </li>
          ))}
        </ul>
        <aside className="panel">
          <h2>Resumo</h2>
          <p className="row"><span>Total</span><strong className="total">{formatMoney(cart.totalCents)}</strong></p>
          <p className="muted">O valor final é confirmado ao criar o pedido.</p>
          {checkout.error && <ErrorBox error={checkout.error} />}
          {user
            ? <button type="button" className="wide" disabled={checkout.isPending} onClick={() => checkout.mutate()}>
                {checkout.isPending ? 'Criando pedido…' : 'Finalizar pedido'}
              </button>
            : <Link className="button wide" to="/entrar?next=/carrinho">Entrar para finalizar</Link>}
        </aside>
      </div>
    </>
  );
}
