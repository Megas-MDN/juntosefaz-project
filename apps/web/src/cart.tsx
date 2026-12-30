import type { Book } from '@livraria/shared';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface CartItem { bookId: string; title: string; author: string; priceCents: number; quantity: number }
interface Stored { items: CartItem[]; key: string }

const STORAGE = 'estante:carrinho';
export const MAX_QUANTITY = 20;
const empty = (): Stored => ({ items: [], key: crypto.randomUUID() });

function load(): Stored {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE) ?? 'null') as Stored | null;
    if (value && Array.isArray(value.items) && typeof value.key === 'string') return value;
  } catch {
    // Conteúdo corrompido: começa um carrinho novo.
  }
  return empty();
}

function useCartState() {
  const [cart, setCart] = useState(load);
  useEffect(() => localStorage.setItem(STORAGE, JSON.stringify(cart)), [cart]);
  return useMemo(() => {
    // A chave de idempotência acompanha o conteúdo: repetir o envio usa a mesma, mudar o carrinho gera outra.
    const change = (update: (items: CartItem[]) => CartItem[]) =>
      setCart((c) => ({ items: update(c.items), key: crypto.randomUUID() }));
    return {
      items: cart.items,
      idempotencyKey: cart.key,
      count: cart.items.reduce((n, i) => n + i.quantity, 0),
      totalCents: cart.items.reduce((n, i) => n + i.quantity * i.priceCents, 0),
      add: (book: Book) =>
        change((items) =>
          items.some((i) => i.bookId === book.id)
            ? items.map((i) => (i.bookId === book.id ? { ...i, quantity: Math.min(i.quantity + 1, MAX_QUANTITY) } : i))
            : [...items, { bookId: book.id, title: book.title, author: book.author, priceCents: book.priceCents, quantity: 1 }],
        ),
      setQuantity: (id: string, quantity: number) =>
        change((items) => items.map((i) => (i.bookId === id ? { ...i, quantity } : i))),
      remove: (id: string) => change((items) => items.filter((i) => i.bookId !== id)),
      clear: () => setCart(empty()),
    };
  }, [cart]);
}

const CartContext = createContext<ReturnType<typeof useCartState> | null>(null);
export function CartProvider({ children }: { children: ReactNode }) {
  return <CartContext value={useCartState()}>{children}</CartContext>;
}
export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('CartProvider ausente');
  return cart;
}
