import type { OrderDetail, Payment } from '@livraria/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api';
import { useDemo } from '../demo';
import { ErrorBox, formatDate, formatMoney, Loading, OrderBadge, orderLabel, PaymentBadge, useTitle } from '../ui';

function PixCode({ code, orderId }: { code: string; orderId: string }) {
  const demo = useDemo();
  const admin = demo.find('admin');
  const [message, setMessage] = useState('');
  const copy = () =>
    navigator.clipboard.writeText(code).then(() => setMessage('Código copiado'), () => setMessage('Selecione e copie o código'));
  return (
    <>
      <label>Código Pix de teste<input readOnly value={code} onFocus={(e) => e.target.select()} /></label>
      <button type="button" className="secondary" onClick={() => void copy()}>Copiar código</button>
      <span className="muted" role="status">{message}</span>
      <p className="alert info">Este Pix é simulado e não pode ser pago. Um administrador confirma o pagamento no painel, e esta página atualiza sozinha.</p>
      {demo.login.error && <ErrorBox error={demo.login.error} />}
      {admin && (
        <button
          type="button" className="wide" disabled={demo.login.isPending}
          onClick={() => demo.login.mutate({ account: admin, to: `/admin/pedidos/${orderId}` })}
        >Continuar como admin</button>
      )}
    </>
  );
}

function CustomerPayment({ order, payment, refresh }: { order: OrderDetail; payment?: Payment; refresh: () => Promise<void> }) {
  const pay = useMutation({
    mutationFn: () => api<Payment>(`/orders/${order.id}/payment`, { method: 'POST' }),
    onSettled: refresh,
  });
  if (order.status === 'paid') return <p className="alert success" role="status">Pagamento confirmado. Obrigado pela compra!</p>;
  const button = (label: string) => (
    <>
      {pay.error && <ErrorBox error={pay.error} />}
      <button type="button" className="wide" disabled={pay.isPending} onClick={() => pay.mutate()}>
        {pay.isPending ? 'Gerando Pix…' : label}
      </button>
    </>
  );
  if (payment?.status === 'pending' && payment.pixCode) return <PixCode code={payment.pixCode} orderId={order.id} />;
  if (payment?.status === 'unknown' || payment?.status === 'creating') {
    return <p className="alert info" role="status">Não recebemos a resposta do gateway. Estamos verificando para não cobrar duas vezes.</p>;
  }
  if (payment) {
    return <><p className="alert error" role="status">{payment.status === 'declined' ? 'O pagamento foi recusado.' : 'Não foi possível gerar a cobrança.'} Você pode tentar de novo.</p>{button('Tentar novamente')}</>;
  }
  return <><p>Gere o código para pagar com Pix.</p>{button('Pagar com Pix')}</>;
}

/** Volta ao pedido como cliente, só quando ele é da conta de avaliação. */
function BackToCustomer({ order }: { order: OrderDetail }) {
  const demo = useDemo();
  const customer = demo.find('customer');
  if (!customer || customer.email !== order.customerEmail) return null;
  return (
    <>
      {demo.login.error && <ErrorBox error={demo.login.error} />}
      <button
        type="button" className="secondary wide" disabled={demo.login.isPending}
        onClick={() => demo.login.mutate({ account: customer, to: `/pedidos/${order.id}` })}
      >Ver como cliente</button>
    </>
  );
}

function AdminPayment({ payment, refresh }: { payment?: Payment; refresh: () => Promise<void> }) {
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) =>
      api<Payment>(`/admin/payments/${payment?.id}/${path}`, { method: 'POST', body }),
    onSettled: refresh,
  });
  if (!payment) return <p>O cliente ainda não gerou a cobrança.</p>;
  return (
    <>
      <p className="row"><span>Cobrança atual</span><PaymentBadge status={payment.status} /></p>
      {act.error && <ErrorBox error={act.error} />}
      {payment.status === 'pending' && (
        <div className="actions">
          <button type="button" disabled={act.isPending} onClick={() => act.mutate({ path: 'simulate', body: { outcome: 'approve' } })}>Simular aprovação</button>
          <button type="button" className="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: 'simulate', body: { outcome: 'decline' } })}>Simular recusa</button>
        </div>
      )}
      {(payment.status === 'unknown' || payment.status === 'creating') && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            act.mutate({ path: 'resolve', body: { reason: String(new FormData(e.currentTarget).get('reason')) } });
          }}
        >
          <p>Resultado incerto{payment.errorCode && ` (${payment.errorCode})`}. Encerre para liberar nova tentativa.</p>
          <label>Motivo<input name="reason" required minLength={3} maxLength={300} /></label>
          <button disabled={act.isPending}>Encerrar cobrança</button>
        </form>
      )}
    </>
  );
}

export function OrderPage({ admin = false }: { admin?: boolean }) {
  const { id = '' } = useParams();
  useTitle(`Pedido ${id.slice(0, 8)}`);
  const client = useQueryClient();
  const { data: order, error, isPending, refetch } = useQuery({
    queryKey: ['order', admin, id],
    queryFn: () => api<OrderDetail>(`${admin ? '/admin' : ''}/orders/${encodeURIComponent(id)}`),
    refetchInterval: (query) => (query.state.data?.status === 'pending_payment' ? 3000 : false),
  });
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['order'] }),
      client.invalidateQueries({ queryKey: ['orders'] }),
    ]);
  };
  if (isPending) return <Loading />;
  if (!order) return <ErrorBox error={error!} retry={() => void refetch()} />;
  const payment = order.payments[0];
  return (
    <>
      <Link to={admin ? '/admin/pedidos' : '/pedidos'}>← Pedidos</Link>
      <div className="row heading"><h1>Pedido {order.id.slice(0, 8)}</h1><OrderBadge status={order.status} /></div>
      <p className="muted">{formatDate(order.createdAt)}{order.customerEmail && ` · ${order.customerEmail}`}</p>
      {error && <ErrorBox error={error} retry={() => void refetch()} />}
      <div className="split payment-first">
        <div>
          <h2>Itens</h2>
          <ul className="lines">
            {order.items.map((item) => (
              <li key={item.bookId}>
                <div><strong>{item.title}</strong><span className="muted">{item.quantity} × {formatMoney(item.unitPriceCents)}</span></div>
                <span className="price">{formatMoney(item.quantity * item.unitPriceCents)}</span>
              </li>
            ))}
          </ul>
          <h2>Histórico</h2>
          <ol className="history">
            {order.history.map((h, i) => (
              <li key={i}><strong>{orderLabel(h.toStatus)}</strong><span>{h.reason}</span><time className="muted" dateTime={h.createdAt}>{formatDate(h.createdAt)}</time></li>
            ))}
          </ol>
        </div>
        <aside className="panel form">
          <h2>Pagamento</h2>
          <p className="row"><span>Total</span><strong className="total">{formatMoney(order.totalCents)}</strong></p>
          {admin
            ? <><AdminPayment payment={payment} refresh={refresh} /><BackToCustomer order={order} /></>
            : <CustomerPayment order={order} payment={payment} refresh={refresh} />}
        </aside>
      </div>
    </>
  );
}
