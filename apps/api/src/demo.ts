import type { DemoAccount } from '@livraria/shared';

/** Credenciais públicas de propósito: só são criadas e aceitas com DEMO_MODE=true. */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { role: 'customer', email: 'cliente@estante.test', password: 'demo-cliente-2026' },
  { role: 'admin', email: 'admin-demo@estante.test', password: 'demo-admin-2026' },
];
export const isDemoEmail = (email: string) => DEMO_ACCOUNTS.some((a) => a.email === email);
