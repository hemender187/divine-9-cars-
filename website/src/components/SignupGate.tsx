import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Logo } from './Logo';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/api/site';
import { isSupabaseConfigured } from '@/lib/supabase';

// Pages a visitor can open without an account (signing up needs these).
const OPEN_PATHS = ['/login', '/signup', '/forgot-password', '/reset-password', '/auth/confirm', '/delete-account', '/terms', '/privacy', '/refund-policy'];

/**
 * Sign-up popup shown to visitors who are not signed in, when
 * "Ask visitors to sign up" is on in Admin › Website › Homepage text.
 * It blocks the page behind it until the visitor signs up or logs in.
 * (A browsing gate for the website; data protection itself is done by Supabase security rules.)
 */
export function SignupGate() {
  const { user, loading } = useAuth();
  const settings = useSiteSettings();
  const { pathname } = useLocation();
  const box = useRef<HTMLDivElement>(null);
  const show = isSupabaseConfigured && !loading && !user && settings.require_login === true && !OPEN_PATHS.includes(pathname);

  useEffect(() => {
    if (!show) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.querySelector<HTMLElement>('a')?.focus();
    return () => { document.body.style.overflow = prev; };
  }, [show]);

  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-navy/60 px-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="gate-title">
      <div ref={box} className="w-full max-w-md rounded-card bg-white p-6 text-center shadow-pop sm:p-8">
        <div className="mb-5 flex justify-center"><Logo /></div>
        <h2 id="gate-title" className="text-2xl font-bold tracking-tight">Sign up to explore our cars</h2>
        <p className="mt-2 text-[15px] text-ink-muted">Create a free account to see prices, photos and details of every car, save favourites and contact sellers.</p>
        <div className="mt-6 flex flex-col gap-3">
          <Link to="/signup" state={{ from: pathname }} className="inline-flex h-12 items-center justify-center rounded-xl bg-navy px-6 text-[15px] font-semibold text-white hover:bg-navy-2 focus-visible:shadow-focus focus-visible:outline-none">Create free account</Link>
          <Link to="/login" state={{ from: pathname }} className="inline-flex h-12 items-center justify-center rounded-xl border border-line-strong px-6 text-[15px] font-semibold hover:border-ink focus-visible:shadow-focus focus-visible:outline-none">I already have an account · Log in</Link>
        </div>
        <p className="mt-4 text-xs text-ink-muted">By signing up you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.</p>
      </div>
    </div>
  );
}
