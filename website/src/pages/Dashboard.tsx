import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { Eye, Heart, Plus, Search, Settings, User, Car as CarIcon, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { Alert, Badge, Button, ButtonLink, EmptyState, Input, Select, Spinner, STATUS_META, Container, useSeo } from '@/components/ui';
import { CarGrid, CarPhoto } from '@/components/cars/CarCard';
import { ReportButton } from '@/components/cars/ReportButton';
import { deleteCar, listMyCars, setCarStatus } from '@/api/cars';
import { deleteSavedSearch, listFavouriteCars, listMyEnquiries, listSavedSearches, setEnquiryStatus, updateProfile } from '@/api/misc';
import { CITIES } from '@/lib/constants';
import { formatPrice, formatKm, timeAgo } from '@/lib/format';
import { friendlyError, requireSupabase } from '@/lib/supabase';
import { phoneSchema } from '@/lib/validation';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import type { Car, Enquiry, SavedSearch } from '@/lib/types';

function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    setError('');
    fn().then(setData).catch((e) => { setError(friendlyError(e)); setData(null); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload, setData };
}

function MyListings() {
  const { user } = useAuth();
  const { notify } = useApp();
  const { data: cars, error, reload } = useLoad(() => listMyCars(user!.id), [user?.id]);
  const [busy, setBusy] = useState<string | null>(null);

  async function act(car: Car, fn: () => Promise<void>, ok: string) {
    setBusy(car.id);
    try { await fn(); notify(ok); reload(); } catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(null); }
  }

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!cars) return <Spinner />;
  const count = (s: string) => cars.filter((c) => c.status === s).length;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Live', count('approved')], ['Pending review', count('pending')], ['Total views', cars.reduce((a, c) => a + c.views, 0)], ['Sold', count('sold')]].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-white p-4"><p className="text-[13px] text-ink-muted">{k}</p><p className="text-2xl font-extrabold">{Number(v).toLocaleString('en-IN')}</p></div>
        ))}
      </div>
      {cars.length === 0 ? (
        <EmptyState title="You haven't listed a car yet" body="List your car in six steps. It goes live after a quick review." action={<ButtonLink to="/sell" variant="accent">Sell your car</ButtonLink>} />
      ) : (
        <ul className="flex flex-col gap-3">
          {cars.map((c) => {
            const meta = STATUS_META[c.status];
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-4 rounded-card border border-line bg-white p-4">
                <div className="h-20 w-28 flex-none overflow-hidden rounded-xl"><CarPhoto car={c} /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{c.year} {c.make} {c.model}</h3><Badge tone={meta.tone}>{meta.label}</Badge>{c.is_featured && <Badge tone="gold">Featured</Badge>}</div>
                  <p className="text-[13px] text-ink-muted">{[c.variant, formatKm(c.km), c.fuel, c.city].filter(Boolean).join(' · ')}</p>
                  <p className="mt-1 text-[13px] text-ink-muted"><Eye className="mr-1 inline h-3.5 w-3.5" aria-hidden />{c.views} views · listed {timeAgo(c.created_at)}</p>
                  {c.status === 'rejected' && c.rejection_reason && <p className="mt-1 text-[13px] text-danger">Reason: {c.rejection_reason}</p>}
                </div>
                <p className="text-xl font-extrabold">{formatPrice(c.price)}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Link to={`/cars/${c.id}`} className="inline-flex h-9 items-center rounded-lg border border-line-strong px-3 text-[13px] font-semibold">View</Link>
                  <ReportButton carId={c.id} label="Car report" />
                  {c.status !== 'sold' && <Link to={`/sell/edit/${c.id}`} className="inline-flex h-9 items-center rounded-lg border border-line-strong px-3 text-[13px] font-semibold">{c.status === 'rejected' ? 'Edit & resubmit' : 'Edit'}</Link>}
                  {c.status === 'approved' && <Button size="sm" variant="outline" disabled={busy === c.id} onClick={() => act(c, () => setCarStatus(c.id, 'paused'), 'Listing paused — hidden from search')}>Pause</Button>}
                  {c.status === 'paused' && <Button size="sm" variant="outline" disabled={busy === c.id} onClick={() => act(c, () => setCarStatus(c.id, 'approved'), 'Listing is live again')}>Resume</Button>}
                  {(c.status === 'approved' || c.status === 'paused') && <Button size="sm" variant="outline" disabled={busy === c.id} onClick={() => act(c, () => setCarStatus(c.id, 'sold'), 'Marked as sold')}>Mark sold</Button>}
                  <Button size="sm" variant="danger" disabled={busy === c.id} onClick={() => { if (confirm(`Delete the ${c.year} ${c.make} ${c.model} listing and its photos? This cannot be undone.`)) void act(c, () => deleteCar(c), 'Listing deleted'); }}><Trash2 className="h-4 w-4" aria-hidden /><span className="sr-only">Delete</span></Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[13px] text-ink-muted">Use <strong>Car report</strong> to download a PDF of your car’s details, condition and photos.</p>
    </div>
  );
}

function Favourites() {
  const { user } = useAuth();
  const { favourites } = useApp();
  const { data, error } = useLoad(() => listFavouriteCars(user!.id), [user?.id, favourites.size]);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;
  const visible = data.filter((c) => favourites.has(c.id));
  return visible.length ? <CarGrid cars={visible} /> : <EmptyState title="No favourites yet" body="Tap the heart on any car to keep it here." action={<ButtonLink to="/cars" variant="outline">Browse cars</ButtonLink>} />;
}

function SavedSearches() {
  const { notify } = useApp();
  const { data, error, reload } = useLoad<SavedSearch[]>(listSavedSearches, []);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;
  if (!data.length) return <EmptyState title="No saved searches" body="On the Buy page, set your filters and choose “Save search” to come back to them in one tap." action={<ButtonLink to="/cars" variant="outline">Search cars</ButtonLink>} />;
  return (
    <ul className="flex flex-col gap-3">
      {data.map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3 rounded-card border border-line bg-white p-4">
          <div><Link to={s.query} className="font-semibold text-link">{s.name}</Link><p className="text-[13px] text-ink-muted">Saved {timeAgo(s.created_at)}</p></div>
          <Button size="sm" variant="ghost" onClick={async () => { try { await deleteSavedSearch(s.id); reload(); } catch (e) { notify(friendlyError(e), 'error'); } }}>Remove</Button>
        </li>
      ))}
    </ul>
  );
}

/** Customer enquiries list (not shown in the dashboard menu any more; kept for later use). */
export function Enquiries() {
  const { user } = useAuth();
  const { notify } = useApp();
  const { data, error, reload } = useLoad<Enquiry[]>(listMyEnquiries, []);
  const [tab, setTab] = useState<'received' | 'sent'>('received');
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;
  const received = data.filter((e) => e.cars?.seller_id === user!.id);
  const sent = data.filter((e) => e.buyer_id === user!.id);
  const list = tab === 'received' ? received : sent;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        {(['received', 'sent'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={tab === t} className={clsx('h-9 rounded-full px-4 text-sm font-semibold', tab === t ? 'bg-navy text-white' : 'border border-line-strong bg-white')}>
            {t === 'received' ? `On my cars (${received.length})` : `Sent by me (${sent.length})`}
          </button>
        ))}
      </div>
      {list.length === 0 ? <EmptyState title="No enquiries here yet" /> : (
        <ul className="flex flex-col gap-3">
          {list.map((e) => (
            <li key={e.id} className="flex flex-col gap-2 rounded-card border border-line bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{e.cars ? <Link to={`/cars/${e.cars.id}`} className="text-link">{e.cars.year} {e.cars.make} {e.cars.model}</Link> : e.kind === 'parts' ? 'Parts enquiry' : 'Listing removed'}</p>
                <Badge tone={e.status === 'new' ? 'gold' : e.status === 'contacted' ? 'success' : 'neutral'}>{e.status}</Badge>
              </div>
              {tab === 'received' && <p className="text-sm"><strong>{e.name}</strong> · <a href={`tel:${e.phone}`} className="text-link">{e.phone}</a>{e.email && <> · <a href={`mailto:${e.email}`} className="text-link">{e.email}</a></>}</p>}
              {e.message && <p className="text-sm text-ink-muted">“{e.message}”</p>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] text-ink-muted">{timeAgo(e.created_at)}</p>
                {tab === 'received' && (
                  <select aria-label="Enquiry status" value={e.status} className="h-9 rounded-lg border border-line-strong px-2 text-sm"
                    onChange={async (ev) => { try { await setEnquiryStatus(e.id, ev.target.value as Enquiry['status']); reload(); } catch (er) { notify(friendlyError(er), 'error'); } }}>
                    <option value="new">New</option><option value="contacted">Contacted</option><option value="closed">Closed</option>
                  </select>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Profile() {
  const { user, profile, refreshProfile } = useAuth();
  const { notify } = useApp();
  const [f, setF] = useState({ full_name: profile?.full_name ?? '', phone: profile?.phone ?? '', city: profile?.city ?? '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (profile) setF({ full_name: profile.full_name ?? '', phone: profile.phone ?? '', city: profile.city ?? '' }); }, [profile]);
  async function save(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (f.full_name.trim().length < 2) errs.full_name = 'Enter your name';
    const ph = f.phone ? phoneSchema.safeParse(f.phone) : null;
    if (ph && !ph.success) errs.phone = 'Enter a valid 10-digit mobile number';
    setErr(errs); if (Object.keys(errs).length) return;
    setBusy(true);
    try { await updateProfile(user!.id, { full_name: f.full_name.trim(), phone: ph?.success ? ph.data : null, city: f.city || null }); await refreshProfile(); notify('Profile saved'); }
    catch (e2) { notify(friendlyError(e2), 'error'); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={save} noValidate className="grid max-w-2xl gap-4 rounded-card border border-line bg-white p-6 sm:grid-cols-2">
      <Input label="Full name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} error={err.full_name} />
      <Input label="Email" value={user?.email ?? ''} disabled hint="Contact support to change your email." />
      <div className="flex flex-col gap-1.5">
        <Input label="Mobile number" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} error={err.phone} />
        {profile?.phone_verified ? <Badge tone="success" className="self-start">Verified</Badge> : <p className="text-[13px] text-ink-muted">Verify with OTP during the Sell flow.</p>}
      </div>
      <Select label="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}><option value="">Select city</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select>
      <div className="sm:col-span-2"><Button type="submit" loading={busy}>Save profile</Button></div>
    </form>
  );
}

function AccountSettings() {
  const { updatePassword, signOut } = useAuth();
  const { notify } = useApp();
  const navigate = useNavigate();
  const [pw, setPw] = useState({ a: '', b: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function change(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (pw.a.length < 8 || !/[A-Za-z]/.test(pw.a) || !/\d/.test(pw.a)) { setErr('Use at least 8 characters with a letter and a number.'); return; }
    if (pw.a !== pw.b) { setErr('Passwords do not match.'); return; }
    setBusy(true);
    try { await updatePassword(pw.a); setPw({ a: '', b: '' }); notify('Password changed'); } catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  async function deleteAccount() {
    if (!confirm('Delete your account, listings and photos permanently?')) return;
    try {
      const { error } = await requireSupabase().functions.invoke('delete-account', { method: 'POST' });
      if (error) throw error;
      await signOut(); navigate('/'); notify('Your account has been deleted');
    } catch (e) { notify(`${friendlyError(e)} — the delete-account function may not be deployed yet (see README).`, 'error'); }
  }
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <form onSubmit={change} noValidate className="flex flex-col gap-4 rounded-card border border-line bg-white p-6">
        <h2 className="text-lg font-semibold">Change password</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="New password" type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
          <Input label="Confirm new password" type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
        </div>
        {err && <Alert kind="error">{err}</Alert>}
        <Button type="submit" className="self-start" loading={busy}>Update password</Button>
      </form>
      <div className="flex flex-col gap-3 rounded-card border border-danger/30 bg-white p-6">
        <h2 className="text-lg font-semibold">Delete account</h2>
        <p className="text-sm text-ink-muted">Removes your profile, listings, photos, favourites and saved searches.</p>
        <Button variant="danger" className="self-start" onClick={deleteAccount}>Delete my account</Button>
      </div>
    </div>
  );
}

const TABS = [
  { to: '', label: 'My Listings', icon: CarIcon, el: <MyListings /> },
  { to: 'favourites', label: 'Favourites', icon: Heart, el: <Favourites /> },
  { to: 'saved', label: 'Saved Cars & Searches', icon: Search, el: <SavedSearches /> },
  { to: 'profile', label: 'Profile', icon: User, el: <Profile /> },
  { to: 'settings', label: 'Account Settings', icon: Settings, el: <AccountSettings /> },
];

export default function Dashboard() {
  useSeo('My dashboard');
  const { profile, user } = useAuth();
  return (
    <Container className="py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-3xl font-bold tracking-tight">Hello{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}</h1><p className="text-sm text-ink-muted">{user?.email}</p></div>
        <ButtonLink to="/sell" variant="accent"><Plus className="h-4 w-4" aria-hidden />List a car</ButtonLink>
      </div>
      <div className="flex flex-col gap-6 lg:flex-row">
        <nav aria-label="Dashboard" className="flex gap-1 overflow-x-auto rounded-card border border-line bg-white p-2 lg:w-64 lg:flex-none lg:flex-col lg:self-start">
          {TABS.map((t) => (
            <NavLink key={t.label} to={t.to ? `/dashboard/${t.to}` : '/dashboard'} end
              className={({ isActive }) => clsx('flex h-11 flex-none items-center gap-2.5 rounded-xl px-3 text-[15px] font-semibold', isActive ? 'bg-navy text-white' : 'text-ink hover:bg-surface-sunken')}>
              <t.icon className="h-[18px] w-[18px]" aria-hidden />{t.label}
            </NavLink>
          ))}
        </nav>
        <section className="min-w-0 flex-1">
          <Routes>
            {TABS.map((t) => {
              const el = <><h2 className="mb-4 text-xl font-bold">{t.label}</h2>{t.el}</>;
              return t.to ? <Route key={t.label} path={t.to} element={el} /> : <Route key={t.label} index element={el} />;
            })}
            {/* Old link: Enquiries is no longer shown to customers */}
            <Route path="enquiries" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </section>
      </div>
    </Container>
  );
}
