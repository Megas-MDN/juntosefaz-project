import type { Role } from '@livraria/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router';
import { api } from './api';
import { useCart } from './cart';
import { AdminBooks } from './pages/AdminBooks';
import { CartPage } from './pages/CartPage';
import { Catalog } from './pages/Catalog';
import { LoginPage } from './pages/LoginPage';
import { OrderPage } from './pages/OrderPage';
import { OrdersPage } from './pages/OrdersPage';
import { useSession } from './session';
import { Empty, ErrorBox, Loading } from './ui';

function Private({ role, children }: { role?: Role; children: ReactNode }) {
  const { data: user, isPending, error, refetch } = useSession();
  const { pathname } = useLocation();
  if (isPending) return <Loading />;
  if (error) return <ErrorBox error={error} retry={() => void refetch()} />;
  if (!user) return <Navigate to={`/entrar?next=${encodeURIComponent(pathname)}`} replace />;
  if (role && user.role !== role) return <Empty><h1>Acesso restrito</h1><p>Esta área é só para administradores.</p></Empty>;
  return children;
}

function Header() {
  const { data: user } = useSession();
  const { count } = useCart();
  const client = useQueryClient();
  const navigate = useNavigate();
  const logout = useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      client.clear();
      client.setQueryData(['me'], null);
      void navigate('/');
    },
  });
  return (
    <header className="topbar">
      <a className="skip" href="#conteudo">Pular para o conteúdo</a>
      <div className="wrap">
        <Link to="/" className="brand">Estante</Link>
        <nav aria-label="Principal">
          <NavLink to="/" end>Livros</NavLink>
          {user && <NavLink to="/pedidos">Meus pedidos</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin/pedidos">Admin: pedidos</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin/livros">Admin: livros</NavLink>}
          <NavLink to="/carrinho">Carrinho{count > 0 && <span className="count">{count}<span className="sr"> itens</span></span>}</NavLink>
          {user
            ? <button type="button" className="link" disabled={logout.isPending} onClick={() => logout.mutate()}>Sair</button>
            : <NavLink to="/entrar">Entrar</NavLink>}
        </nav>
      </div>
    </header>
  );
}

export function App() {
  return (
    <>
      <Header />
      <main id="conteudo" className="wrap" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Catalog />} />
          <Route path="/carrinho" element={<CartPage />} />
          <Route path="/entrar" element={<LoginPage />} />
          <Route path="/pedidos" element={<Private><OrdersPage key="own" /></Private>} />
          <Route path="/pedidos/:id" element={<Private><OrderPage key="own" /></Private>} />
          <Route path="/admin/pedidos" element={<Private role="admin"><OrdersPage key="admin" admin /></Private>} />
          <Route path="/admin/pedidos/:id" element={<Private role="admin"><OrderPage key="admin" admin /></Private>} />
          <Route path="/admin/livros" element={<Private role="admin"><AdminBooks /></Private>} />
          <Route path="*" element={<Empty><h1>Página não encontrada</h1><Link to="/">Voltar aos livros</Link></Empty>} />
        </Routes>
      </main>
      <footer className="wrap">Projeto de demonstração. Os pagamentos são simulados e nada é cobrado.</footer>
    </>
  );
}
