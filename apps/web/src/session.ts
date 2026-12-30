import type { User } from '@livraria/shared';
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from './api';

export function useSession() {
  return useQuery({
    queryKey: ['me'],
    staleTime: 60_000,
    queryFn: () =>
      api<User>('/auth/me').catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }),
  });
}
