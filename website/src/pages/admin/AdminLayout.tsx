import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  BarChart3, Car as CarIcon, CheckSquare, ExternalLink, Flag, Globe, Inbox, Layers, LogOut, Menu, Package, Settings, Users, X, Target, TrendingUp, EyeOff } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Toasts } from '@/components/layout/Layout';
import { ROLE_LABEL, useAuth, type Permission } from '@/context/AuthContext';
import { RequireStaff } from './guard';
import { getStats } from '@/api/admin';

export const ADMIN_NAV: { to: string; label: string; icon: typeof BarChart3; perm?: Permission; badge?: 'pending' | 'enquiries' }[] = [
  { to: '/admin', label: 'Dashboard', icon: BarChart3 },
  { to: '/admin/sales', label: 'Sales dashboard', icon: TrendingUp, perm: 'enquiries' },
  { to: '/admin/crm', label: 'CRM', icon: Target, perm: 'enquiries' },
  { to: '/admin/cars', label: 'Cars', icon: CarIcon, perm: 'cars' },
  { to: '/admin/approvals', label: 'Approvals', icon: CheckSquare, perm: 'cars', badge: 'pending' },
  { to: '/admin/plates', label: 'Number plates', icon: EyeOff, perm: 'cars' },
  { to: '/admin/categories', label: 'Categories', icon: Layers, perm: 'categories' },
  { to: '/admin/customers', label: 'Customers', icon: Users, perm: 'customers' },
  { to: '/admin/enquiries', label: 'Enquiries', icon: Inbox, perm: 'enquiries', badge: 'enquiries' },
  { to: '/admin/website', label: 'Website', icon: Globe, perm: 'website' },
  { to: '/admin/parts', label: 'Car parts', icon: Package, perm: 'cars' },
  { to: '/admin/reports', label: 'Reports', icon: Flag, perm: 'cars' },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

function Sidebar({ onNavigate, counts }: { onNavigate?: () => void; counts: { pending: number; enquiries: number } }) {
  const { can } = useAuth();
  return (
    <nav aria-label="Admin sections" className="flex flex-col gap-1">
      {ADMIN_NAV.filter((n) => !n.perm || can(n.perm)).map((n) => {
        const badge = n.badge ? counts[n.badge] : 0;
        return (
          <NavLink key={n.to} to={n.to} end={n.to === '/admin'} onClick={onNavigate}
            className={({ isActive }) => clsx('flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition',
              isActive ? 'bg-white text-navy' : 'text-[#D9DEEC] hover:bg-white/10 hover:text-white')}>
            <n.icon className="h-[18px] w-[18px] flex-none" aria-hidden />
            <span className="flex-1">{n.label}</span>
            {badge > 0 && <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-navy" aria-label={`${badge} waiting`}>{badge}</span>}
          </NavLink>
        );
      })}
    </nav>
  );
}

let platesRan = false;

export default function AdminLayout() {
  const { profile, user, signOut, isStaff } = useAuth();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState({ pending: 0, enquiries: 0 });
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!isStaff) return;
    let on = true;
    const load = () => getStats().then((s) => on && setCounts({ pending: s.pending, enquiries: s.enquiries_new })).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => { on = false; clearInterval(t); };
  }, [isStaff, location.pathname]);

  useEffect(() => { document.title = 'Control Room | THE DIVINE 9 CARS'; }, [location.pathname]);

  // Automatically put the DIVINE 9 CARS plate on any listed photo not checked yet (runs in the background).
  const [plates, setPlates] = useState<{ text: string; done?: boolean } | null>(null);
  useEffect(() => {
    if (!isStaff || platesRan) return;
    platesRan = true;
    let on = true;
    import('@/lib/plates').then(({ brandAllCars }) => brandAllCars((text) => on && setPlates({ text })))
      .then((r) => { if (!on) return; setPlates(r.photos ? { text: `DIVINE 9 CARS plate added on ${r.photos} photo${r.photos > 1 ? 's' : ''}. Refresh to see them.`, done: true } : null); })
      .catch(() => on && setPlates(null));
    return () => { on = false; platesRan = false; };
  }, [isStaff]);

  async function logout() { await signOut(); navigate('/admin/login', { replace: true }); }

  const side = (
    <div className="flex h-full flex-col gap-6 bg-navy p-4">
      <Link to="/admin" className="px-1"><Logo onNavy /></Link>
      <p className="px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-silver">Control Room</p>
      <Sidebar counts={counts} onNavigate={() => setOpen(false)} />
      <div className="mt-auto flex flex-col gap-1 border-t border-white/10 pt-4">
        <a href="/" target="_blank" rel="noreferrer" className="flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[#D9DEEC] hover:bg-white/10"><ExternalLink className="h-4 w-4" aria-hidden />View website</a>
        <button type="button" onClick={logout} className="flex h-10 items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[#D9DEEC] hover:bg-white/10"><LogOut className="h-4 w-4" aria-hidden />Sign out</button>
      </div>
    </div>
  );

  return (
    <RequireStaff>
      <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[256px_1fr]">
        <aside className="sticky top-0 hidden h-dvh lg:block">{side}</aside>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <button type="button" aria-label="Close menu" className="absolute inset-0 bg-navy/50" onClick={() => setOpen(false)} />
            <div className="relative h-full w-72 max-w-[85vw]">{side}
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-3 top-4 grid h-9 w-9 place-items-center rounded-lg text-white hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
          </div>
        )}
        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6">
            <button type="button" onClick={() => setOpen(true)} className="grid h-10 w-10 place-items-center rounded-lg hover:bg-surface-sunken lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <p className="flex-1 truncate text-sm font-semibold text-ink-muted lg:hidden">Control Room</p>
            <div className="ml-auto flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm font-semibold leading-tight">{profile?.full_name || user?.email}</p>
                <p className="text-xs text-ink-muted">{profile ? ROLE_LABEL[profile.role] : ''}</p>
              </div>
              <Link to="/admin/settings" aria-label="Your profile" className="grid h-10 w-10 place-items-center rounded-full bg-navy text-sm font-bold text-white">
                {(profile?.full_name || user?.email || '?').slice(0, 1).toUpperCase()}
              </Link>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 sm:py-8"><Outlet /></main>
          {plates && (
            <div role="status" className="fixed bottom-4 right-4 z-[60] flex max-w-sm items-center gap-3 rounded-xl bg-[#0B1433] px-4 py-3 text-sm text-white shadow-pop">
              {!plates.done && <span className="h-4 w-4 flex-none animate-spin rounded-full border-2 border-[#D9BC78] border-t-transparent" aria-hidden />}
              <span>{plates.text}</span>
              {plates.done && <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-[#D9BC78] px-2.5 py-1 font-semibold text-[#0B1433]">Refresh</button>}
            </div>
          )}
        </div>
      </div>
      <Toasts />
    </RequireStaff>
  );
}
