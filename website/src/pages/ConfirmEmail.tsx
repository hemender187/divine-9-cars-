import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { Alert, Button, Container, useSeo } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { friendlyError, supabase } from '@/lib/supabase';

/** Email confirmation that survives link scanners: the token is used only when the person taps the button. */
export default function ConfirmEmail() {
  useSeo('Confirm your email');
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const tokenHash = sp.get('token_hash');
  const type = (sp.get('type') ?? 'signup') as 'signup' | 'email' | 'email_change' | 'invite';
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(tokenHash ? '' : 'This confirmation link is incomplete. Open the latest link from your email.');

  async function confirm() {
    setErr(''); setBusy(true);
    try {
      const { error } = await supabase!.auth.verifyOtp({ token_hash: tokenHash!, type });
      if (error) throw error;
      setDone(true);
      setTimeout(() => navigate('/dashboard', { replace: true }), 1500);
    } catch (e) {
      const t = friendlyError(e);
      setErr(/expired|invalid|not found/i.test(t) ? 'This link has expired or was already used. If your email is already confirmed, just sign in.' : t);
    } finally { setBusy(false); }
  }

  return (
    <Container className="flex justify-center py-12">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-card border border-line bg-white p-8 shadow-card">
        <Logo className="mb-2" />
        {done ? (
          <div className="flex flex-col items-center gap-3 text-center" role="status">
            <CheckCircle2 className="h-12 w-12 text-success" aria-hidden />
            <h1 className="text-2xl font-bold">Email confirmed</h1>
            <p className="text-sm text-ink-muted">Welcome to THE DIVINE 9 CARS. Taking you to your account…</p>
          </div>
        ) : (
          <>
            <MailCheck className="h-10 w-10 text-navy" aria-hidden />
            <h1 className="text-2xl font-bold">Confirm your email</h1>
            <p className="text-sm text-ink-muted">Tap the button to activate your account.</p>
            {err && <Alert kind="error">{err}</Alert>}
            {tokenHash && <Button size="lg" loading={busy} onClick={() => void confirm()}>Confirm my email</Button>}
            <p className="text-center text-sm"><Link to="/login" className="font-semibold text-link">Go to sign in</Link></p>
          </>
        )}
      </div>
    </Container>
  );
}
