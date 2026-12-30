import type { OrderStatus, PaymentStatus } from '@livraria/shared';
import { useEffect, type ReactNode } from 'react';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const formatMoney = (cents: number) => money.format(cents / 100);
export const formatDate = (iso: string) => dateTime.format(new Date(iso));

export function useTitle(title: string) {
  useEffect(() => { document.title = `${title} | Estante`; }, [title]);
}

export function Loading({ label = 'Carregando…' }: { label?: string }) {
  return <p className="state" role="status"><span className="spinner" aria-hidden="true" />{label}</p>;
}
export function ErrorBox({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div className="alert error" role="alert">
      <span>{error.message}</span>
      {retry && <button type="button" className="link" onClick={retry}>Tentar de novo</button>}
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="state">{children}</div>;
}

const orderLabels: Record<OrderStatus, [string, string]> = {
  pending_payment: ['Aguardando pagamento', 'wait'],
  payment_failed: ['Pagamento não concluído', 'bad'],
  paid: ['Pago', 'good'],
};
const paymentLabels: Record<PaymentStatus, [string, string]> = {
  creating: ['Em criação', 'wait'], pending: ['Pendente', 'wait'], unknown: ['Em verificação', 'wait'],
  approved: ['Aprovado', 'good'], declined: ['Recusado', 'bad'], failed: ['Falhou', 'bad'],
};
export const orderLabel = (status: OrderStatus) => orderLabels[status][0];
export function OrderBadge({ status }: { status: OrderStatus }) {
  const [label, tone] = orderLabels[status];
  return <span className={`badge ${tone}`}>{label}</span>;
}
export function PaymentBadge({ status }: { status: PaymentStatus }) {
  const [label, tone] = paymentLabels[status];
  return <span className={`badge ${tone}`}>{label}</span>;
}

export function Pager({ page, pageSize, total, onChange }: {
  page: number; pageSize: number; total: number; onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1) return null;
  return (
    <nav className="pager" aria-label="Paginação">
      <button type="button" className="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Anterior</button>
      <span>Página {page} de {pages}</span>
      <button type="button" className="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>Próxima</button>
    </nav>
  );
}

/** Capa gerada a partir do título, usada quando o livro não tem imagem. */
export function Cover({ title, author, url }: { title: string; author: string; url?: string | null }) {
  if (url) return <img className="cover" src={url} alt="" loading="lazy" />;
  const tone = [...title].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 5;
  return <div className={`cover tone-${tone}`} aria-hidden="true"><strong>{title}</strong><span>{author}</span></div>;
}
