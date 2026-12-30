import type { DemoAccount, User } from '@livraria/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { api } from '../api';
import { useDemo } from '../demo';
import { useSession } from '../session';
import { ErrorBox, useTitle } from '../ui';

export function LoginPage() {
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  useTitle(register ? 'Criar conta' : 'Entrar');
  const [params] = useSearchParams();
  const { data: user } = useSession();
  const client = useQueryClient();
  const demo = useDemo();
  const submit = useMutation({
    mutationFn: () => api<User>(register ? '/auth/register' : '/auth/login', { method: 'POST', body: { email, password } }),
    onSuccess: (data) => client.setQueryData(['me'], data),
  });

  if (user) {
    const home = user.role === 'admin' ? '/admin/pedidos' : '/';
    // Aceita apenas caminhos internos, para não redirecionar a outro site.
    const next = params.get('next') ?? home;
    return <Navigate to={/^\/(?![/\\])/.test(next) ? next : home} replace />;
  }

  const customer = demo.find('customer');
  const admin = demo.find('admin');
  const busy = submit.isPending || demo.login.isPending;
  const error = demo.login.error ?? submit.error;
  const enterAs = (account: DemoAccount) => {
    setRegister(false);
    setEmail(account.email);
    setPassword(account.password);
    submit.reset();
    demo.login.mutate({ account });
  };
  return (
    <div className="narrow">
      {customer && admin && (
        <section className="panel demo" aria-labelledby="demo-titulo">
          <h2 id="demo-titulo">Está avaliando o projeto?</h2>
          <p>Entre com uma conta de teste, sem digitar nada.</p>
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => enterAs(customer)}>Entrar como cliente</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => enterAs(admin)}>Entrar como admin</button>
          </div>
        </section>
      )}
      <section className="panel">
        <h1>{register ? 'Criar conta' : 'Entrar'}</h1>
        <form className="form" onSubmit={(e) => { e.preventDefault(); demo.login.reset(); submit.mutate(); }}>
          <label>
            E-mail
            <input
              name="email" type="email" required maxLength={254} autoComplete="email"
              value={email} onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Senha
            <input
              name="password" type="password" required minLength={10} maxLength={128} aria-describedby="senha-dica"
              autoComplete={register ? 'new-password' : 'current-password'}
              value={password} onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <p id="senha-dica" className="muted">Mínimo de 10 caracteres.</p>
          {error && <ErrorBox error={error} />}
          <button className="wide" disabled={busy}>
            {busy ? 'Enviando…' : register ? 'Criar conta' : 'Entrar'}
          </button>
        </form>
        <button type="button" className="link" onClick={() => { setRegister(!register); submit.reset(); demo.login.reset(); }}>
          {register ? 'Já tenho conta' : 'Criar uma conta'}
        </button>
      </section>
    </div>
  );
}
