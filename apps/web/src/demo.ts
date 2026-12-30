import type { DemoAccount, Role, User } from '@livraria/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api } from './api';

/** Contas de avaliação. A lista vem vazia quando o servidor não está em modo de demonstração. */
export function useDemo() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { data: accounts = [] } = useQuery({
    queryKey: ['demo'],
    staleTime: Infinity,
    queryFn: () => api<DemoAccount[]>('/auth/demo'),
  });
  const login = useMutation({
    mutationFn: ({ account }: { account: DemoAccount; to?: string }) =>
      api<User>('/auth/login', { method: 'POST', body: { email: account.email, password: account.password } }),
    onSuccess: (user, { to }) => {
      // Nada da conta anterior pode continuar em cache.
      client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'demo' && queryKey[0] !== 'me' });
      client.setQueryData(['me'], user);
      if (to) void navigate(to);
    },
  });
  return { find: (role: Role) => accounts.find((a) => a.role === role), login };
}
