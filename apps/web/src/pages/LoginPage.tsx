import type { User } from '@livraria/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { api } from '../api';
import { useSession } from '../session';
import { ErrorBox, useTitle } from '../ui';

export function LoginPage() {
  const [register, setRegister] = useState(false);
  useTitle(register ? 'Criar conta' : 'Entrar');
  const [params] = useSearchParams();
  const { data: user } = useSession();
  const client = useQueryClient();
  const submit = useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      api<User>(register ? '/auth/register' : '/auth/login', { method: 'POST', body }),
    onSuccess: (data) => client.setQueryData(['me'], data),
  });

  if (user) {
    // Aceita apenas caminhos internos, para não redirecionar a outro site.
    const next = params.get('next') ?? '/';
    return <Navigate to={/^\/(?![/\\])/.test(next) ? next : '/'} replace />;
  }
  return (
    <section className="panel narrow">
      <h1>{register ? 'Criar conta' : 'Entrar'}</h1>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          submit.mutate({ email: String(form.get('email')), password: String(form.get('password')) });
        }}
      >
        <label>E-mail<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
        <label>
          Senha
          <input
            name="password" type="password" required minLength={10} maxLength={128} aria-describedby="senha-dica"
            autoComplete={register ? 'new-password' : 'current-password'}
          />
        </label>
        <p id="senha-dica" className="muted">Mínimo de 10 caracteres.</p>
        {submit.error && <ErrorBox error={submit.error} />}
        <button className="wide" disabled={submit.isPending}>
          {submit.isPending ? 'Enviando…' : register ? 'Criar conta' : 'Entrar'}
        </button>
      </form>
      <button type="button" className="link" onClick={() => { setRegister(!register); submit.reset(); }}>
        {register ? 'Já tenho conta' : 'Criar uma conta'}
      </button>
    </section>
  );
}
