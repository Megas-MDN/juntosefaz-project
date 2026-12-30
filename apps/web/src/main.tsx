import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { ApiError } from './api';
import { App } from './App';
import { CartProvider } from './cart';
import './styles.css';

const client = new QueryClient({
  defaultOptions: {
    queries: {
      // Erros 4xx não melhoram repetindo; escritas nunca repetem sozinhas.
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <CartProvider>
        <BrowserRouter><App /></BrowserRouter>
      </CartProvider>
    </QueryClientProvider>
  </StrictMode>,
);
