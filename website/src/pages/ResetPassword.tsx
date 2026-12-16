import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound, MailCheck } from 'lucide-react';
import { Alert, Button, Container, Input, useSeo } from '@/components/ui';
import { BackendNeeded } from '@/components/layout/Layout';
import { Logo } from '@/components/Logo';
import { emailSchema, fieldErrors, signUpSchema } from '@/lib/validation';
import { friendlyError, isSupabaseConfigured, supabase } from '@/lib/supabase';

type Stage = 'checking' | 'confirm-link' | 'code' | 'new-password' | 'done';

/**
 * Password reset that survives email link scanners (Gmail, Outlook):
 * - Link from the email (token_hash) only opens this page; the one-time token is used when the person taps the button.
 * - Or the person types the 6-digit code from the email.
 * - Older "#access_token" links still work.
 */
export default function ResetPassword() {
  useSeo('Reset your password');
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const tokenHash = sp.get('token_hash');
  const [stage, setStage] = useState<Stage>('checking');
  const [email, setEmail] = useState(sp.get('email') ?? '');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState({ password: '', confirm: '' });
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let done = false;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') { done = true; setStage('new-password'); }
    });
    const hashErr = new URLSearchParams(window.location.hash.slice(1)).get('error_description');
    if (tokenHash) setStage('confirm-link');
    else if (window.location.hash.includes('access_token')) {
      // Old-style link: supabase-js signs in from the URL hash and fires PASSWORD_RECOVERY.
      setTimeout(() => { if (!done) void supabase!.auth.getSession().then(({ data: s }) => setStage(s.session ? 'new-password' : 'code')); }, 800);
    } else {
      if (hashErr) setErr('That reset link has already been used or has expired. Enter the code from the same email instead, or request a new one.');
      setStage('code');
    }
    return () => data.subscription.unsubscribe();
  }, [tokenHash]);

  async function openLink() {
    setErr(''); setBusy(true);
    try {
      const { error } = await supabase!.auth.verifyOtp({ token_hash: tokenHash!, type: 'recovery' });
      if (error) throw error;
      setStage('new-password');
    } catch (e) {
      setErr(/expired|invalid|not found/i.test(friendlyError(e)) ? 'This link has expired or was already used. Enter the code from the email, or request a new link.' : friendlyError(e));
      setStage('code');
    } finally { setBusy(false); }
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault(); setErr(''); setErrors({});
    const em = emailSchema.safeParse(email);
    const errs: Record<string, string> = {};
    if (!em.success) errs.email = 'Enter the email you signed up with';
    if (!/^\d{6,10}$/.test(code)) errs.code = 'Enter the code from the email';
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setBusy(true);
    try {
      const { error } = await supabase!.auth.verifyOtp({ email: em.data!, token: code, type: 'recovery' });
      if (error) throw error;
      setStage('new-password');
    } catch (e2) {
      setErr(/expired|invalid|not found/i.test(friendlyError(e2)) ? 'That code is wrong or has expired. Check the latest email, or request a new code.' : friendlyError(e2));
    } finally { setBusy(false); }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault(); setErr(''); setErrors({});
    const r = signUpSchema.innerType().pick({ password: true }).safeParse(pw);
    if (!r.success) { setErrors(fieldErrors(r.error)); return; }
    if (pw.password !== pw.confirm) { setErrors({ confirm: 'Passwords do not match' }); return; }
    setBusy(true);
    try {
      const { error } = await supabase!.auth.updateUser({ password: pw.password });
      if (error) throw error;
      setStage('done');
      setTimeout(() => navigate('/dashboard', { replace: true }), 1800);
    } catch (e2) {
      const t = friendlyError(e2);
      setErr(/different from the old|same password/i.test(t) ? 'Choose a password different from your old one.' : t);
    } finally { setBusy(false); }
  }

  if (!isSupabaseConfigured) return <Container className="py-16"><BackendNeeded what="Password reset" /></Container>;

  return (
    <Container className="flex justify-center py-12">
      <div className="w-full max-w-md rounded-card border border-line bg-white p-8 shadow-card">
        <Logo className="mb-6" />
        {stage === 'checking' && <p className="text-ink-muted">Checking your link…</p>}

        {stage === 'confirm-link' && (
          <div className="flex flex-col gap-4">
            <MailCheck className="h-10 w-10 text-navy" aria-hidden />
            <h1 className="text-2xl font-bold">Reset your password</h1>
            <p className="text-sm text-ink-muted">Tap the button to continue and choose a new password.</p>
            {err && <Alert kind="error">{err}</Alert>}
            <Button size="lg" loading={busy} onClick={() => void openLink()}>Continue</Button>
          </div>
        )}

        {stage === 'code' && (
          <form onSubmit={verifyCode} noValidate className="flex flex-col gap-4">
            <KeyRound className="h-10 w-10 text-navy" aria-hidden />
            <h1 className="text-2xl font-bold">Enter your reset code</h1>
            <p className="text-sm text-ink-muted">We emailed you a code with your reset link. Enter it below.</p>
            {err && <Alert kind="error">{err}</Alert>}
            <Input label="Email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
            <Input label="Code from the email" required inputMode="numeric" autoComplete="one-time-code" maxLength={10} hint="Use the code from the newest email — each new email replaces the old code." value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} error={errors.code} />
            <Button type="submit" size="lg" loading={busy}>Verify code</Button>
            <p className="text-center text-sm text-ink-muted">No email? <Link to="/forgot-password" className="font-semibold text-link">Send a new code</Link></p>
          </form>
        )}

        {stage === 'new-password' && (
          <form onSubmit={savePassword} noValidate className="flex flex-col gap-4">
            <h1 className="text-2xl font-bold">Choose a new password</h1>
            {err && <Alert kind="error">{err}</Alert>}
            <Input label="New password" required type={showPw ? 'text' : 'password'} autoComplete="new-password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} error={errors.password} hint="At least 8 characters with a letter and a number." />
            <Input label="Confirm new password" required type={showPw ? 'text' : 'password'} autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} error={errors.confirm} />
            <label className="-mt-2 flex items-center gap-2 text-sm font-medium text-ink-muted"><input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />Show password</label>
            <Button type="submit" size="lg" loading={busy}>Update password</Button>
          </form>
        )}

        {stage === 'done' && (
          <div className="flex flex-col items-center gap-3 text-center" role="status">
            <CheckCircle2 className="h-12 w-12 text-success" aria-hidden />
            <h1 className="text-2xl font-bold">Password updated</h1>
            <p className="text-sm text-ink-muted">You're signed in. Taking you to your account…</p>
          </div>
        )}

        <p className="mt-6 text-center text-sm"><Link to="/login" className="font-semibold text-link">Back to sign in</Link></p>
      </div>
    </Container>
  );
}
