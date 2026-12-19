import { useState, type FormEvent } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';
import { subscribeNewsletter, type SubscribeSource } from '@/api/misc';
import { friendlyError } from '@/lib/supabase';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** "Get new arrivals first" signup, dark luxury style. */
export function NewsletterBand({ source = 'footer' }: { source?: SubscribeSource }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!EMAIL.test(email.trim())) return setErr('Please enter a valid email address.');
    setState('busy');
    try { await subscribeNewsletter({ email, source }); setState('done'); }
    catch (e2) { setErr(friendlyError(e2)); setState('idle'); }
  }
  return (
    <div data-reveal className="grid items-center gap-6 rounded-card border border-white/10 bg-white/[0.04] p-6 backdrop-blur sm:p-8 lg:grid-cols-[1fr_auto]">
      <div className="flex items-start gap-4">
        <span className="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-gradient-to-br from-[#F3E9CF] to-[#B8913F] text-[#0B1433]"><Mail className="h-6 w-6" aria-hidden /></span>
        <div>
          <h2 className="text-xl font-extrabold text-white sm:text-2xl">Get new luxury arrivals first</h2>
          <p className="mt-1 text-sm text-[#AEB8CF]">Fresh stock, price drops and offers in your inbox. No spam, unsubscribe anytime.</p>
        </div>
      </div>
      {state === 'done' ? (
        <p className="flex items-center gap-2 font-semibold text-[#86EFAC]" role="status"><CheckCircle2 className="h-5 w-5" aria-hidden />You're on the list. Thank you!</p>
      ) : (
        <form onSubmit={submit} noValidate className="flex w-full flex-col gap-2 lg:w-[440px]">
          <div className="flex gap-2">
            <label htmlFor={`nl-${source}`} className="sr-only">Email address</label>
            <input id={`nl-${source}`} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email address"
              aria-invalid={!!err} aria-describedby={err ? `nl-${source}-err` : undefined}
              className="h-12 min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-4 text-white placeholder:text-[#8F9BB8] focus:border-[#D9BC78] focus:outline-none" />
            <button type="submit" disabled={state === 'busy'} className="shine h-12 flex-none rounded-xl bg-gradient-to-r from-[#F3E9CF] via-[#D9BC78] to-[#B8913F] px-5 font-bold text-[#0B1433] transition hover:brightness-105 disabled:opacity-60">
              {state === 'busy' ? 'Joining…' : 'Subscribe'}
            </button>
          </div>
          {err && <p id={`nl-${source}-err`} className="text-sm text-[#FCA5A5]">{err}</p>}
        </form>
      )}
    </div>
  );
}

/** Unticked opt-in checkbox for forms that collect an email. */
export function OptIn({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2.5 text-sm text-ink-muted">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 flex-none accent-[#22346F]" />
      Email me new arrivals and offers from The Divine 9 Cars
    </label>
  );
}
