import { ORDER_STATUSES, type OrderSummary, type Page } from '@livraria/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { Empty, ErrorBox, formatDate, formatMoney, Loading, OrderBadge, orderLabel, Pager, useTitle } from '../ui';

export function OrdersPage({ admin = false }: { admin?: boolean }) {
  const title = admin ? 'Todos os pedidos' : 'Meus pedidos';
  useTitle(title);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['orders', admin, page, status],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(page), ...(status && { status }) });
      return api<Page<OrderSummary>>(`${admin ? '/admin' : ''}/orders?${query}`);
    },
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <div className="row heading">
        <h1>{title}</h1>
        {admin && (
          <label className="inline">Status
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">Todos</option>
              {ORDER_STATUSES.map((s) => <option key={s} value={s}>{orderLabel(s)}</option>)}
            </select>
          </label>
        )}
      </div>
      {isPending && <Loading />}
      {error && <ErrorBox error={error} retry={() => void refetch()} />}
      {data?.data.length === 0 && <Empty><p>Nenhum pedido por aqui.</p>{!admin && <Link to="/">Ver livros</Link>}</Empty>}
      {data && data.data.length > 0 && (
        <>
          <ul className="orders">
            {data.data.map((order) => (
              <li key={order.id}>
                <Link to={`${admin ? '/admin' : ''}/pedidos/${order.id}`}>
                  <span><strong>Pedido {order.id.slice(0, 8)}</strong><span className="muted">{formatDate(order.createdAt)}</span></span>
                  {admin && <span className="muted email">{order.customerEmail}</span>}
                  <OrderBadge status={order.status} />
                  <strong className="price">{formatMoney(order.totalCents)}</strong>
                </Link>
              </li>
            ))}
          </ul>
          <Pager {...data} onChange={setPage} />
        </>
      )}
    </>
  );
}
