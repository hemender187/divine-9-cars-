import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { Car, Download, Heart, Home, IndianRupee, Scale, User, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCompare, clearCompare } from '@/lib/localLists';

/** Phone-style bottom tab bar (hidden on large screens). */
export function BottomNav() {
  const { user } = useAuth();
  const tabs = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/cars', label: 'Buy Car', icon: Car },
    { to: '/sell', label: 'Sell Car', icon: IndianRupee },
    { to: user ? '/dashboard/favourites' : '/login', label: 'Shortlist', icon: Heart },
    { to: user ? '/dashboard' : '/login', label: 'Account', icon: User, end: true },
  ];
  return (
    <nav aria-label="App" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] lg:hidden">
      <ul className="grid grid-cols-5">
        {tabs.map((t) => (
          <li key={t.label}>
            <NavLink to={t.to} end={t.end} className={({ isActive }) => clsx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold', isActive ? 'text-navy' : 'text-ink-muted')}>
              {({ isActive }) => (<><t.icon className={clsx('h-[22px] w-[22px]', isActive && 'stroke-[2.4]')} aria-hidden />{t.label}</>)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Floating "Compare (n)" bar while the visitor has cars picked for comparison. */
export function CompareTray() {
  const ids = useCompare();
  const { pathname } = useLocation();
  if (!ids.length || pathname === '/compare') return null;
  return (
    <div className="fixed inset-x-3 bottom-[72px] z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-navy p-2 pl-4 text-white shadow-pop lg:bottom-6">
      <Scale className="h-5 w-5 shrink-0" aria-hidden />
      <span className="flex-1 text-sm font-semibold">{ids.length} car{ids.length > 1 ? 's' : ''} selected to compare</span>
      <button type="button" onClick={clearCompare} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/10" aria-label="Clear compare list"><X className="h-4 w-4" /></button>
      <Link to="/compare" className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-navy">Compare</Link>
    </div>
  );
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "Install the app" banner for Android browsers (uses the browser's own install prompt). */
export function InstallBanner() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('d9.installDismissed') === '1'; } catch { return false; } });
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  if (!evt || hidden) return null;
  const close = () => { setHidden(true); try { localStorage.setItem('d9.installDismissed', '1'); } catch { /* ignore */ } };
  return (
    <div className="fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-pop">
      <img src="/icons/icon-192.png" alt="" className="h-10 w-10 rounded-xl" />
      <div className="flex-1"><p className="text-sm font-bold">Get the Divine 9 Cars app</p><p className="text-xs text-ink-muted">Faster, works like an app on your phone</p></div>
      <button type="button" onClick={async () => { await evt.prompt(); setEvt(null); }} className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-2 text-sm font-bold text-white"><Download className="h-4 w-4" aria-hidden />Install</button>
      <button type="button" onClick={close} aria-label="Dismiss" className="p-1 text-ink-muted"><X className="h-4 w-4" /></button>
    </div>
  );
}
