import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Alert, Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { requireSupabase, friendlyError } from '@/lib/supabase';
import { CONSENT_TEXT, CONSENT_VERSION } from '@/lib/consent';

export async function recordConsent() {
  const { error } = await requireSupabase().rpc('record_consent', { p_version: CONSENT_VERSION });
  if (error) throw error;
}

/** Shown once to every signed-in user who has not yet given the current consent. */
export function ConsentGate() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const needs = !!user && !!profile && profile.consent_version !== CONSENT_VERSION;
  const ticketAtSignup = user?.user_metadata?.consent_version === CONSENT_VERSION;

  // Ticked on the sign-up form: save it quietly on first sign-in.
  useEffect(() => {
    if (needs && ticketAtSignup) recordConsent().then(refreshProfile).catch(() => undefined);
  }, [needs, ticketAtSignup]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!needs || ticketAtSignup) return;
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = o; };
  }, [needs, ticketAtSignup]);

  if (!needs || ticketAtSignup) return null;

  async function agree() {
    if (!ticked) return setErr('Please tick the box to continue.');
    setBusy(true); setErr('');
    try { await recordConsent(); await refreshProfile(); }
    catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="consent-title" className="fixed inset-0 z-[130] grid place-items-center bg-[#05091A]/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-card bg-white p-6 text-ink shadow-pop sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#F3E9CF] to-[#D9BC78] text-[#0B1433]"><ShieldCheck className="h-6 w-6" aria-hidden /></span>
        <h2 id="consent-title" className="mt-4 text-2xl font-extrabold tracking-tight">Your consent</h2>
        <p className="mt-1 text-sm text-ink-muted">Before you continue, please confirm how we may use your information.</p>
        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-4 text-[15px] leading-6">
          <input type="checkbox" checked={ticked} onChange={(e) => { setTicked(e.target.checked); setErr(''); }} className="mt-1 h-5 w-5 flex-none accent-[#22346F]" />
          <span>{CONSENT_TEXT}</span>
        </label>
        <p className="mt-3 text-xs text-ink-muted">Read our <Link to="/privacy" target="_blank" className="font-semibold text-link">Privacy Policy</Link> and <Link to="/terms" target="_blank" className="font-semibold text-link">Terms</Link>. You can withdraw consent anytime by writing to customercare@divine9cars.com.</p>
        {err && <Alert kind="error" className="mt-4">{err}</Alert>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={agree} loading={busy} disabled={!ticked} className="flex-1">I agree, continue</Button>
          <Button variant="outline" onClick={async () => { await signOut(); navigate('/'); }}>Sign out</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
