import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Alert, Button, Input } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { getProfile } from '@/api/misc';
import { friendlyError, isSupabaseConfigured, requireSupabase } from '@/lib/supabase';

export default function AdminLogin() {
  const { signIn, signOut, sendPasswordReset, isStaff, user, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/admin';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => { document.title = 'Admin sign in | THE DIVINE 9 CARS'; }, []);

  if (isStaff) return <Navigate to={from} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setError('Enter a valid email address.'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      const { data: { user: u } } = await requireSupabase().auth.getUser();
      const p = u ? await getProfile(u.id) : null;
      if (!p || p.role === 'user') { await signOut(); setError('This account does not have admin access.'); return; }
      if (p.status !== 'active') { await signOut(); setError('This staff account is suspended. Contact a super admin.'); return; }
      navigate(from, { replace: true });
    } catch (er) {
      setError(friendlyError(er));
    } finally { setBusy(false); }
  }

  async function reset() {
    setError(''); setInfo('');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setError('Enter your email above first.'); return; }
    try { await sendPasswordReset(email.trim()); setInfo('If that email has an account, a reset link is on its way.'); }
    catch (er) { setError(friendlyError(er)); }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-navy px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo onNavy /></div>
        <div className="rounded-card bg-white p-6 shadow-pop sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-navy text-white"><Lock className="h-5 w-5" aria-hidden /></span>
            <div><h1 className="text-xl font-bold">Control Room</h1><p className="text-sm text-ink-muted">Staff sign in</p></div>
          </div>
          {!isSupabaseConfigured ? (
            <Alert kind="warning" title="Backend not connected">Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment to use the admin panel.</Alert>
          ) : (
            <form onSubmit={submit} noValidate className="flex flex-col gap-4">
              {user && profile && profile.role === 'user' && <Alert kind="warning">You are signed in as a customer. Sign in with a staff account.</Alert>}
              {error && <Alert kind="error">{error}</Alert>}
              {info && <Alert kind="success">{info}</Alert>}
              <Input label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
              <Input label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button type="submit" size="lg" loading={busy}>Sign in</Button>
              <button type="button" onClick={reset} className="text-sm font-semibold text-link hover:underline">Forgot password?</button>
            </form>
          )}
        </div>
        <p className="mt-6 text-center text-sm text-[#D9DEEC]"><Link to="/" className="hover:text-white">← Back to website</Link></p>
      </div>
    </div>
  );
}
