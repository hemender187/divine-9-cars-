import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { ChevronDown, Clock, Mail, Phone, Facebook, Instagram, Linkedin, MessageCircle, Twitter, LayoutDashboard, LogOut, MapPin, Menu, Search, Shield, ShoppingBag, X, Youtube } from 'lucide-react';
import { Logo } from '../Logo';
import { NewsletterBand } from '../Newsletter';
import { ConsentGate } from '../ConsentGate';
import { buttonClass, Container, Spinner } from '../ui';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { BRAND, CITIES } from '@/lib/constants';
import { isSupabaseConfigured } from '@/lib/supabase';
import { AnnouncementBar, useContact } from '../SiteContent';
import { SignupGate } from '../SignupGate';
import { telHref, waHref } from '@/api/site';

const NAV = [
  { to: '/cars', label: 'Buy Car' },
  { to: '/sell', label: 'Sell Car' },
  { to: '/valuation', label: 'Car Valuation' },
];

function HeaderSearch({ onDone, className, glass }: { onDone?: () => void; className?: string; glass?: boolean }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    navigate(q.trim() ? `/cars?q=${encodeURIComponent(q.trim())}` : '/cars');
    onDone?.();
  }
  return (
    <form role="search" onSubmit={submit} className={clsx('flex h-11 min-w-0 items-center gap-2 rounded-full px-4 transition-colors duration-300 focus-within:shadow-focus', glass ? 'bg-white/15 backdrop-blur' : 'bg-surface-sunken', className)}>
      <Search className={clsx('h-[18px] w-[18px] flex-none', glass ? 'text-white/80' : 'text-ink-muted')} aria-hidden />
      <label htmlFor="site-search" className="sr-only">Search cars</label>
      <input id="site-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by brand, model or keyword"
        className={clsx('min-w-0 flex-1 bg-transparent text-sm focus:outline-none', glass ? 'text-white placeholder:text-white/75' : 'text-ink placeholder:text-ink-muted')} />
    </form>
  );
}

function CitySelect({ glass }: { glass?: boolean } = {}) {
  const { city, setCity } = useApp();
  return (
    <label className={clsx('relative flex h-10 items-center gap-1.5 rounded-full border pl-3 pr-2 text-sm font-medium transition-colors duration-300 focus-within:shadow-focus', glass ? 'border-white/30 bg-white/10 text-white backdrop-blur' : 'border-line-strong bg-white')}>
      <MapPin className={clsx('h-4 w-4', glass ? 'text-white/80' : 'text-ink-muted')} aria-hidden />
      <span className="sr-only">Your city</span>
      <select value={city} onChange={(e) => setCity(e.target.value)} className="cursor-pointer appearance-none bg-transparent pr-5 focus:outline-none">
        <option className="text-ink">All India</option>
        {CITIES.map((c) => <option key={c} className="text-ink">{c}</option>)}
      </select>
      <ChevronDown className={clsx('pointer-events-none absolute right-2 h-4 w-4', glass ? 'text-white/80' : 'text-ink-muted')} aria-hidden />
    </label>
  );
}

function AccountMenu({ glass }: { glass?: boolean } = {}) {
  const { user, profile, isStaff, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link to="/login" className={clsx(buttonClass('outline', 'sm'), glass && '!border-white/50 !bg-white/10 !text-white backdrop-blur hover:!bg-white/20')}>Login</Link>
        <Link to="/signup" className={clsx(buttonClass('primary', 'sm'), glass && '!bg-white !text-navy hover:!bg-white/90')}>Sign Up</Link>
      </div>
    );
  }
  const initials = (profile?.full_name || user.email || '?').split(/\s+/).map((s) => s[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className={clsx('flex h-10 items-center gap-2 rounded-full border pl-1 pr-3 text-sm font-semibold transition-colors duration-300 focus-visible:outline-none focus-visible:shadow-focus', glass ? 'border-white/30 bg-white/10 text-white backdrop-blur' : 'border-line-strong bg-white')}>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-navy text-xs font-bold text-white">{initials}</span>
        Account <ChevronDown className="h-4 w-4" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-40 w-56 rounded-xl border border-line bg-white p-1.5 text-ink shadow-pop">
          <Link role="menuitem" to="/dashboard" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-surface-sunken"><LayoutDashboard className="h-4 w-4" aria-hidden />My dashboard</Link>
          {isStaff && <Link role="menuitem" to="/admin" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-surface-sunken"><Shield className="h-4 w-4" aria-hidden />Control Room</Link>}
          <button role="menuitem" type="button" onClick={async () => { setOpen(false); await signOut(); navigate('/'); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-surface-sunken"><LogOut className="h-4 w-4" aria-hidden />Sign out</button>
        </div>
      )}
    </div>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { cart } = useApp();
  const { user, isStaff, signOut } = useAuth();
  const location = useLocation();
  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', esc); };
  }, [open]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; }, [open]);
  const cartCount = cart.reduce((n, i) => n + i.qty, 0);
  const { heroVideo } = useContact();
  // See-through header over the homepage video until the visitor scrolls.
  const glass = location.pathname === '/' && !!heroVideo && !scrolled && !open;

  return (
    <header className={clsx('sticky top-0 z-30 border-b backdrop-blur transition-[background-color,border-color,box-shadow] duration-300', glass ? 'border-white/10 bg-transparent text-white' : 'border-line bg-white/95', scrolled && 'shadow-card-hover')}>
      <Container className="flex h-[72px] items-center gap-4">
        <Link to="/" aria-label="THE DIVINE 9 CARS — home" className="relative flex-none">{FESTIVE && <SantaHat />}<Logo onNavy={glass} /></Link>
        <div className="hidden md:block"><CitySelect glass={glass} /></div>
        <HeaderSearch className="hidden flex-1 lg:flex" glass={glass} />
        <nav aria-label="Main" className="hidden items-center xl:flex">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => clsx('nav-link relative rounded-lg px-3 py-2 text-sm font-semibold transition', glass ? 'text-white hover:bg-white/10' : 'hover:bg-surface-sunken', isActive ? clsx(!glass && 'text-navy', 'is-active') : !glass && 'text-ink')}>{n.label}</NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {cartCount > 0 && (
            <Link to="/parts/enquiry" className="relative grid h-10 w-10 place-items-center rounded-full hover:bg-surface-sunken" aria-label={`Parts enquiry list, ${cartCount} items`}>
              <ShoppingBag className="h-5 w-5" aria-hidden />
              <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-navy">{cartCount}</span>
            </Link>
          )}
          <div className="hidden sm:block"><AccountMenu glass={glass} /></div>
          <button type="button" className={clsx('grid h-11 w-11 place-items-center rounded-lg xl:hidden', glass ? 'text-white hover:bg-white/10' : 'hover:bg-surface-sunken')} aria-label="Open menu" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen(true)}>
            <Menu className="h-6 w-6" aria-hidden />
          </button>
        </div>
      </Container>
      {FESTIVE && <FairyLights />}

      {open && createPortal(
        <div className="fixed inset-0 z-[70] xl:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" className="absolute inset-0 bg-navy/60" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div id="mobile-menu" className="absolute right-0 top-0 flex h-full w-[86%] max-w-sm flex-col gap-5 overflow-y-auto bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink shadow-pop">
            <div className="flex items-center justify-between"><Logo /><button type="button" onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-surface-sunken" aria-label="Close menu"><X className="h-6 w-6" aria-hidden /></button></div>
            <HeaderSearch onDone={() => setOpen(false)} />
            <CitySelect />
            <nav aria-label="Mobile" className="flex flex-col">
              {NAV.map((n) => <NavLink key={n.to} to={n.to} className="rounded-lg px-3 py-3 text-base font-semibold hover:bg-surface-sunken">{n.label}</NavLink>)}
              <NavLink to="/brands" className="rounded-lg px-3 py-3 text-base font-semibold hover:bg-surface-sunken">All brands</NavLink>
            </nav>
            <div className="mt-auto flex flex-col gap-2 border-t border-line pt-4">
              {user ? (
                <>
                  <Link to="/dashboard" className={buttonClass('primary')}>My account</Link>
                  <div className="grid grid-cols-2 gap-2">
                    <Link to="/dashboard/favourites" className={buttonClass('outline', 'sm')}>Shortlist</Link>
                    <Link to="/sell" className={buttonClass('outline', 'sm')}>Sell a car</Link>
                  </div>
                  {isStaff && <Link to="/admin" className={buttonClass('outline')}>Control Room</Link>}
                  <button type="button" className={buttonClass('ghost')} onClick={() => void signOut()}>Sign out</button>
                </>
              ) : (
                <>
                  <Link to="/login" className={buttonClass('outline')}>Login</Link>
                  <Link to="/signup" className={buttonClass('primary')}>Sign Up</Link>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </header>
  );
}

function Footer() {
  const c = useContact();
  const col = (title: string, links: [string, string][]) => (
    <nav aria-label={title} className="flex flex-col gap-2.5">
      <h2 className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-[#9FB2F0]">{title}</h2>
      {links.map(([to, label]) => <Link key={label} to={to} className="group inline-flex w-fit items-center gap-1 text-sm text-[#C9D2E3] transition hover:text-white"><span className="h-px w-0 bg-white transition-all duration-300 group-hover:w-3" aria-hidden />{label}</Link>)}
    </nav>
  );
  const real = (v?: string | null) => !!v && !/^\[.*\]$/.test(v.trim());
  const mapQuery = real(c.address) && c.address !== BRAND.address ? c.address : '';
  return (
    <footer className="relative isolate mt-20 overflow-clip bg-[#070D24] text-[#C9D2E3]">
      <span className="glow-orb -z-10 h-80 w-80 bg-[#2A4392] left-[-8rem] top-[-8rem] opacity-40" aria-hidden />
      <span className="glow-orb -z-10 h-72 w-72 bg-[#3F5AB0] right-[-6rem] bottom-[-8rem] opacity-30 [animation-delay:-8s]" aria-hidden />
      {/* Call-to-action band */}
      <Container className="pt-14">
        <div data-reveal className="gold-border rounded-card p-[2px] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.8)]"><div className="relative isolate flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-[18px] bg-gradient-to-r from-[#16255E] via-[#1E2D5C] to-[#2A4392] p-8 sm:p-10"><GoldDust density={25} className="-z-[5]" />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#9FB2F0]">Find your drive. Make your move.</p>
            <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl"><span className="gold-shimmer">Ready for your next luxury car?</span></h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/cars" className={clsx(buttonClass('outline', 'lg'), 'shine border-transparent')}>Browse cars</Link>
            {c.whatsapp
              ? <a href={waHref(c.whatsapp)} target="_blank" rel="noreferrer" className={clsx(buttonClass('primary', 'lg'), 'shine !bg-[#25D366] !text-[#073B1D] hover:!bg-[#2EE06F]')}><MessageCircle className="h-5 w-5" aria-hidden />Chat on WhatsApp</a>
              : <Link to="/sell" className={clsx(buttonClass('accent', 'lg'), 'shine')}>Sell your car</Link>}
          </div>
        </div></div>
      </Container>

      <Container className="pt-8"><NewsletterBand source="footer" /></Container>
      <Container className="flex flex-col gap-10 py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1.2fr]">
          <div className="flex flex-col gap-4">
            <Logo onNavy size={64} />
            <p className="max-w-xs text-sm leading-relaxed">{BRAND.tagline} Buy and sell luxury, new and used cars across India.</p>
            <ul className="flex flex-col gap-2.5 text-sm">
              {real(c.phone) && <li><a href={telHref(c.phone)} className="inline-flex items-center gap-2.5 hover:text-white"><span className="grid h-8 w-8 place-items-center rounded-full bg-white/10"><Phone className="h-4 w-4" aria-hidden /></span>{c.phone}</a></li>}
              {c.whatsapp && <li><a href={waHref(c.whatsapp)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2.5 hover:text-white"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#25D366]/20 text-[#25D366]"><MessageCircle className="h-4 w-4" aria-hidden /></span>WhatsApp {c.whatsapp}</a></li>}
              {real(c.email) && <li><a href={`mailto:${c.email}`} className="inline-flex items-center gap-2.5 break-all hover:text-white"><span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-white/10"><Mail className="h-4 w-4" aria-hidden /></span>{c.email}</a></li>}
              {c.hours && <li className="inline-flex items-center gap-2.5"><span className="grid h-8 w-8 place-items-center rounded-full bg-white/10"><Clock className="h-4 w-4" aria-hidden /></span>{c.hours}</li>}
            </ul>
          </div>
          {col('Marketplace', [['/cars', 'Buy Cars'], ['/sell', 'Sell Your Car'], ['/compare', 'Compare Cars'], ['/valuation', 'Car Valuation'], ['/brands', 'All Brands']])}
          {col('Company', [['/about', 'About Us'], ['/contact', 'Contact Us'], ['/faqs', 'FAQs'], ['/terms', 'Terms'], ['/privacy', 'Privacy Policy'], ['/refund-policy', 'Refund Policy']])}
          <div className="flex flex-col gap-3">
            <h2 className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-[#9FB2F0]">Visit us</h2>
            {mapQuery ? (
              <>
                <div className="aspect-[4/3] overflow-hidden rounded-xl border border-white/10">
                  <iframe title="Our location on Google Maps" src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed`} className="h-full w-full grayscale-[40%] invert-[90%] hue-rotate-180" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
                </div>
                <address className="flex items-start gap-2 text-sm not-italic"><MapPin className="mt-0.5 h-4 w-4 flex-none" aria-hidden />{c.address}</address>
              </>
            ) : real(c.address) ? <address className="flex items-start gap-2 text-sm not-italic"><MapPin className="mt-0.5 h-4 w-4 flex-none" aria-hidden />{c.address}</address> : <p className="text-sm">Showroom visits by appointment. <Link to="/contact" className="font-semibold text-white underline underline-offset-4">Contact us</Link></p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
          <p className="text-[13px]">© {new Date().getFullYear()} {BRAND.name}. All rights reserved.</p>
          <div className="flex gap-2">
            {([['instagram', Instagram, 'Instagram'], ['facebook', Facebook, 'Facebook'], ['youtube', Youtube, 'YouTube'], ['x', Twitter, 'X'], ['linkedin', Linkedin, 'LinkedIn']] as const)
              .filter(([k]) => c.social[k]).map(([k, I, label]) => (
                <a key={k} href={c.social[k]} target="_blank" rel="noreferrer" aria-label={label} className="grid h-10 w-10 place-items-center rounded-full border border-white/15 text-white transition duration-300 hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/10"><I className="h-[18px] w-[18px]" aria-hidden /></a>
              ))}
          </div>
        </div>
      </Container>
    </footer>
  );
}

/** Floating WhatsApp chat button (uses the WhatsApp number from Admin › Website). */
function WhatsAppFab() {
  const c = useContact();
  const { pathname } = useLocation();
  const comparing = useCompare().length > 0;
  if (!c.whatsapp || pathname.startsWith('/cars/')) return null; // car pages have their own sticky bar with WhatsApp
  const text = 'Hi THE DIVINE 9 CARS, I would like to know more about your cars.';
  return (
    <a href={`${waHref(c.whatsapp)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp"
      className={clsx('wa-ring group fixed right-4 z-40', comparing ? 'bottom-[150px] lg:bottom-24' : 'bottom-[84px] lg:bottom-6', ' grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_12px_28px_-8px_rgba(37,211,102,0.7)] transition hover:scale-105 lg:right-6')}>
      <svg viewBox="0 0 32 32" className="h-7 w-7" fill="currentColor" aria-hidden><path d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.2.6 4.4 1.7 6.3L3.2 28.8l7.1-1.9c1.8 1 3.8 1.5 5.8 1.5 7 0 12.7-5.7 12.7-12.7S23 3 16 3Zm0 23.1c-1.8 0-3.6-.5-5.2-1.4l-.4-.2-4.2 1.1 1.1-4.1-.2-.4c-1-1.6-1.6-3.5-1.6-5.4C5.5 9.9 10.2 5.2 16 5.2s10.5 4.7 10.5 10.5S21.8 26.1 16 26.1Zm5.8-7.8c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.6-1.9-1.7-2.2-.2-.3 0-.5.1-.6l.5-.6c.2-.2.2-.3.3-.6.1-.2.1-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.5c.2.2 2.4 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4Z" /></svg>
      <span className="pointer-events-none absolute right-16 hidden whitespace-nowrap rounded-lg bg-[#0B1433] px-3 py-1.5 text-sm font-semibold text-white opacity-0 shadow-pop transition group-hover:opacity-100 lg:block">Chat with us</span>
    </a>
  );
}

export function Toasts() {
  const { toasts, dismiss } = useApp();
  return (
    <div className="fixed bottom-4 left-1/2 z-[60] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={clsx('flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium shadow-pop',
          t.kind === 'error' ? 'bg-danger text-white' : t.kind === 'info' ? 'bg-navy-2 text-white' : 'bg-navy text-white')}>
          <span>{t.text}</span>
          <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss"><X className="h-4 w-4" aria-hidden /></button>
        </div>
      ))}
    </div>
  );
}

import { BottomNav, CompareTray, InstallBanner } from './AppShell';
import { useCompare } from '@/lib/localLists';
import { FairyLights, FestiveBar, GoldDust, SantaHat, ScrollProgress, Snowfall, isFestiveSeason } from '@/components/effects';
const FESTIVE = isFestiveSeason();

import { useScrollReveal } from '@/lib/useScrollReveal';

export function Layout() {
  useScrollReveal();
  // The page the visitor landed on shows instantly; later page changes fade in.
  const firstPage = useRef<string | null>(null);
  if (firstPage.current === null) firstPage.current = window.location.pathname;
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-pop">Skip to content</a>
      {!isSupabaseConfigured && (
        <div className="bg-warning-soft px-4 py-2 text-center text-[13px] font-medium text-warning">
          Preview mode: the backend is not connected, so you are seeing demo inventory and forms cannot be submitted. See README → “Connect Supabase”.
        </div>
      )}
      {FESTIVE && <FestiveBar />}
      <AnnouncementBar />
      <Header />
      <main id="main" className="flex-1">
        <div key={pathname} className={firstPage.current === pathname ? undefined : 'page-enter'}><Outlet /></div>
      </main>
      <div className="pb-16 lg:pb-0"><Footer /></div>
      <Toasts />
      <CompareTray />
      <ScrollProgress />
      <ConsentGate />
      {FESTIVE && <Snowfall />}
      <WhatsAppFab />
      <BottomNav />
      <InstallBanner />
      <SignupGate />
    </div>
  );
}

/** Client-side guard for signed-in pages. Data is still protected server-side by RLS. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (!isSupabaseConfigured) return <Container className="py-16"><BackendNeeded /></Container>;
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

/** Hides admin UI from non-admins. Real enforcement: RLS policies + is_admin() in SQL. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, isAdmin, profile } = useAuth();
  return <RequireAuth>{user && !profile ? <Spinner label="Checking access" /> : isAdmin ? <>{children}</> :<Container className="py-16"><h1 className="text-2xl font-bold">Not authorised</h1><p className="mt-2 text-ink-muted">This area is for administrators only.</p></Container>}</RequireAuth>;
}

export function BackendNeeded({ what = 'This feature' }: { what?: string }) {
  return (
    <div className="mx-auto max-w-xl rounded-card border border-line bg-white p-8 text-center">
      <h1 className="text-xl font-bold">{what} needs the backend</h1>
      <p className="mt-2 text-[15px] text-ink-muted">Accounts, listings, uploads and enquiries are stored in Supabase. Add your project URL and anon key to <code className="rounded bg-surface-sunken px-1">.env.local</code> and run the SQL in <code className="rounded bg-surface-sunken px-1">supabase/migrations</code> — the README walks through it.</p>
    </div>
  );
}
