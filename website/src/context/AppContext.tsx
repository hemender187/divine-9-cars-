import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { listFavouriteIds, setFavourite } from '@/api/misc';
import { isSupabaseConfigured, friendlyError } from '@/lib/supabase';
import type { CarPart } from '@/lib/types';

type Toast = { id: number; kind: 'success' | 'error' | 'info'; text: string };
export interface CartItem { part: CarPart; qty: number }

interface AppState {
  city: string;
  setCity: (c: string) => void;
  favourites: Set<string>;
  toggleFavourite: (carId: string) => Promise<void>;
  cart: CartItem[];
  addToCart: (part: CarPart, qty?: number) => void;
  updateQty: (partId: string, qty: number) => void;
  clearCart: () => void;
  toasts: Toast[];
  notify: (text: string, kind?: Toast['kind']) => void;
  dismiss: (id: number) => void;
}

const AppContext = createContext<AppState | null>(null);

function readLS<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [city, setCityState] = useState<string>(() => readLS('d9.city', 'All India'));
  const [favourites, setFavs] = useState<Set<string>>(new Set());
  const [cart, setCart] = useState<CartItem[]>(() => readLS('d9.cart', []));
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((text: string, kind: Toast['kind'] = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  useEffect(() => {
    if (!user || !isSupabaseConfigured) { setFavs(new Set()); return; }
    listFavouriteIds(user.id).then((ids) => setFavs(new Set(ids))).catch(() => undefined);
  }, [user]);

  useEffect(() => { try { localStorage.setItem('d9.cart', JSON.stringify(cart)); } catch { /* storage unavailable */ } }, [cart]);

  const value = useMemo<AppState>(() => ({
    city,
    setCity(c) { setCityState(c); try { localStorage.setItem('d9.city', JSON.stringify(c)); } catch { /* ignore */ } },
    favourites,
    async toggleFavourite(carId) {
      if (!isSupabaseConfigured) { notify('Favourites need the backend to be connected.', 'info'); return; }
      if (carId.startsWith('demo-')) { notify('Demo listings cannot be saved.', 'info'); return; }
      if (!user) { navigate('/login', { state: { from: location.pathname } }); return; }
      const on = !favourites.has(carId);
      setFavs((s) => { const n = new Set(s); if (on) n.add(carId); else n.delete(carId); return n; });
      try {
        await setFavourite(user.id, carId, on);
        notify(on ? 'Saved to favourites' : 'Removed from favourites');
      } catch (e) {
        setFavs((s) => { const n = new Set(s); if (on) n.delete(carId); else n.add(carId); return n; });
        notify(friendlyError(e), 'error');
      }
    },
    cart,
    addToCart(part, qty = 1) {
      setCart((c) => {
        const found = c.find((i) => i.part.id === part.id);
        return found ? c.map((i) => (i.part.id === part.id ? { ...i, qty: Math.min(99, i.qty + qty) } : i)) : [...c, { part, qty }];
      });
      notify(`${part.name} added to your enquiry list`);
    },
    updateQty(partId, qty) {
      setCart((c) => (qty <= 0 ? c.filter((i) => i.part.id !== partId) : c.map((i) => (i.part.id === partId ? { ...i, qty: Math.min(99, qty) } : i))));
    },
    clearCart() { setCart([]); },
    toasts, notify, dismiss,
  }), [city, favourites, cart, toasts, notify, dismiss, user, navigate, location.pathname]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
