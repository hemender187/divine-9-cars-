import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Container, Input, useSeo } from '@/components/ui';
import { BackendNeeded } from '@/components/layout/Layout';
import { Logo } from '@/components/Logo';
import { useAuth } from '@/context/AuthContext';
import { emailSchema, fieldErrors, phoneSchema, signUpSchema, toE164 } from '@/lib/validation';
import { friendlyError, isSupabaseConfigured, supabase } from '@/lib/supabase';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';

/** Phone OTP sign-in. Works once an SMS provider is enabled in Supabase → Authentication → Providers → Phone. */
function PhoneLogin({ onDone }: { onDone: () => void }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go(e: FormEvent) {
    e.preventDefault(); setErr('');
    const p = phoneSchema.safeParse(phone);
    if (!p.success) { setErr('Enter a valid 10-digit mobile number'); return; }
    setBusy(true);
    try {
      if (!sent) {
        const { error } = await supabase!.auth.signInWithOtp({ phone: toE164(p.data) });
        if (error) throw error;
        setSent(true);
      } else {
        const { error } = await supabase!.auth.verifyOtp({ phone: toE164(p.data), token: code, type: 'sms' });
        if (error) throw error;
        onDone();
      }
    } catch (e2) {
      const t = friendlyError(e2);
      setErr(/provider|sms|disabled|not enabled/i.test(t) ? 'Mobile OTP sign-in is not enabled yet. Please use email and password.' : t);
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={go} noValidate className="mt-6 flex flex-col gap-4">
      <Input label="Mobile number" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" disabled={sent} />
      {sent && <Input label="6-digit OTP" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />}
      {err && <Alert kind="error">{err}</Alert>}
      <Button type="submit" size="lg" loading={busy} disabled={sent && code.length !== 6}>{sent ? 'Verify and sign in' : 'Send OTP'}</Button>
    </form>
  );
}

export default function Auth({ mode }: { mode: Mode }) {
  const { user, signIn, signUp, sendPasswordReset, updatePassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';
  const titles: Record<Mode, string> = { login: 'Sign in', signup: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' };
  useSeo(titles[mode]);

  const [form, setForm] = useState({ full_name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [recoveryReady, setRecoveryReady] = useState(mode !== 'reset');
  const [usePhone, setUsePhone] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown((c) => c - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  // The reset link signs the user in with a recovery session.
  useEffect(() => {
    if (mode !== 'reset' || !supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') setRecoveryReady(true); });
    supabase.auth.getSession().then(({ data: s }) => s.session && setRecoveryReady(true));
    return () => data.subscription.unsubscribe();
  }, [mode]);

  useEffect(() => { setErrors({}); setMsg(null); }, [mode]);

  if (!isSupabaseConfigured) return <Container className="py-16"><BackendNeeded what="Sign in" /></Container>;
  if (user && (mode === 'login' || mode === 'signup')) return <Navigate to={from} replace />;

  const upd = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault(); setMsg(null); setErrors({});
    setBusy(true);
    try {
      if (mode === 'login') {
        const em = emailSchema.safeParse(form.email);
        if (!em.success || !form.password) { setErrors({ email: em.success ? '' : 'Enter a valid email', password: form.password ? '' : 'Enter your password' }); return; }
        await signIn(em.data, form.password);
        navigate(from, { replace: true });
      } else if (mode === 'signup') {
        const r = signUpSchema.safeParse(form);
        if (!r.success) { setErrors(fieldErrors(r.error)); return; }
        const { needsConfirmation, alreadyRegistered } = await signUp(r.data.email, r.data.password, r.data.full_name);
        if (alreadyRegistered) setMsg({ kind: 'error', text: `An account with ${r.data.email} already exists. Sign in with your existing password, or use “Forgot password?” to set a new one.` });
        else if (needsConfirmation) setMsg({ kind: 'success', text: `We've sent a confirmation link to ${r.data.email}. Open it to activate your account, then sign in.` });
        else navigate(from, { replace: true });
      } else if (mode === 'forgot') {
        const em = emailSchema.safeParse(form.email);
        if (!em.success) { setErrors({ email: 'Enter a valid email' }); return; }
        await sendPasswordReset(em.data);
        setSentTo(em.data); setCooldown(60);
        setMsg({ kind: 'success', text: `If an account exists for ${em.data}, we've emailed a reset link and a 6-digit code. Check Inbox and Spam.` });
      } else {
        const r = signUpSchema.innerType().pick({ password: true }).safeParse(form);
        if (!r.success) { setErrors(fieldErrors(r.error)); return; }
        if (form.password !== form.confirm) { setErrors({ confirm: 'Passwords do not match' }); return; }
        await updatePassword(form.password);
        setMsg({ kind: 'success', text: 'Password updated. Redirecting to your dashboard…' });
        setTimeout(() => navigate('/dashboard'), 1200);
      }
    } catch (err) {
      const t = friendlyError(err);
      const wait = /after (\d+) seconds|rate limit|too many/i.exec(t);
      setMsg({ kind: 'error', text: wait ? `Please wait ${wait[1] ? `${wait[1]} seconds` : 'a minute'} before asking for another email.` : t });
    }
    finally { setBusy(false); }
  }

  return (
    <Container className="flex justify-center py-12">
      <div className="w-full max-w-md rounded-card border border-line bg-white p-8 shadow-card">
        <Logo className="mb-6" />
        <h1 className="text-2xl font-bold">{titles[mode]}</h1>
        {mode === 'signup' && <p className="mt-1 text-sm text-ink-muted">Buy, sell and save cars with one account.</p>}
        {mode === 'forgot' && <p className="mt-1 text-sm text-ink-muted">Enter your email and we'll send you a reset link and a 6-digit code.</p>}

        {mode === 'login' && (
          <div className="mt-5 grid grid-cols-2 rounded-xl bg-surface-sunken p-1 text-sm font-semibold" role="tablist">
            <button type="button" role="tab" aria-selected={!usePhone} onClick={() => setUsePhone(false)} className={!usePhone ? 'h-10 rounded-lg bg-white shadow-card' : 'h-10 text-ink-muted'}>Email</button>
            <button type="button" role="tab" aria-selected={usePhone} onClick={() => setUsePhone(true)} className={usePhone ? 'h-10 rounded-lg bg-white shadow-card' : 'h-10 text-ink-muted'}>Mobile OTP</button>
          </div>
        )}
        {mode === 'login' && usePhone ? <PhoneLogin onDone={() => navigate(from, { replace: true })} /> : mode === 'reset' && !recoveryReady ? (
          <Alert kind="warning" className="mt-6">Open this page from the link in your password-reset email. <Link to="/forgot-password" className="font-semibold underline">Send a new link</Link></Alert>
        ) : (
          <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-4">
            {mode === 'signup' && <Input label="Full name" required value={form.full_name} onChange={upd('full_name')} error={errors.full_name} autoComplete="name" />}
            {mode !== 'reset' && <Input label="Email" required type="email" value={form.email} onChange={upd('email')} error={errors.email} autoComplete="email" />}
            {mode !== 'forgot' && (
              <Input label={mode === 'reset' ? 'New password' : 'Password'} required type={showPw ? 'text' : 'password'} value={form.password} onChange={upd('password')} error={errors.password}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'} hint={mode !== 'login' ? 'At least 8 characters with a letter and a number.' : undefined} />
            )}
            {(mode === 'signup' || mode === 'reset') && <Input label="Confirm password" required type={showPw ? 'text' : 'password'} value={form.confirm} onChange={upd('confirm')} error={errors.confirm} autoComplete="new-password" />}
            {mode !== 'forgot' && (
              <label className="-mt-2 flex items-center gap-2 text-sm font-medium text-ink-muted">
                <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />Show password
              </label>
            )}
            {mode === 'login' && <Link to="/forgot-password" className="-mt-2 self-end text-sm font-semibold text-link">Forgot password?</Link>}
            {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
            <Button type="submit" size="lg" loading={busy} disabled={mode === 'forgot' && cooldown > 0}>{mode === 'forgot' && cooldown > 0 ? `Send again in ${cooldown}s` : { login: 'Sign in', signup: 'Create account', forgot: sentTo ? 'Send again' : 'Send reset link', reset: 'Update password' }[mode]}</Button>
            {mode === 'forgot' && sentTo && <Link to={`/reset-password?email=${encodeURIComponent(sentTo)}`} className="text-center text-sm font-semibold text-link">I have the 6-digit code →</Link>}
          </form>
        )}

        <p className="mt-6 text-center text-sm text-ink-muted">
          {mode === 'login' && <>New here? <Link to="/signup" state={location.state} className="font-semibold text-link">Create an account</Link></>}
          {mode === 'signup' && <>Already registered? <Link to="/login" state={location.state} className="font-semibold text-link">Sign in</Link></>}
          {(mode === 'forgot' || mode === 'reset') && <Link to="/login" className="font-semibold text-link">Back to sign in</Link>}
        </p>
        {mode === 'signup' && <p className="mt-4 text-center text-xs text-ink-muted">By creating an account you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.</p>}
      </div>
    </Container>
  );
}
