import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Input, Select, Spinner } from '@/components/ui';
import { adminUsers, changePassword, getAppSettings, listCustomers, saveAppSettings, setRole, updateOwnProfile } from '@/api/admin';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import { ROLE_LABEL, useAuth } from '@/context/AuthContext';
import type { AppSettings, Role } from '@/lib/types';
import { Card, ConfirmDialog, PageHeader, TableShell, td, th, useAsync } from './kit';

function ProfileCard() {
  const { profile, refreshProfile } = useAuth();
  const { notify } = useApp();
  const [f, setF] = useState({ full_name: profile?.full_name ?? '', phone: profile?.phone ?? '', city: profile?.city ?? '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (f.full_name.trim().length < 2) { setErr('Enter your name'); return; }
    if (f.phone && !/^\+?[0-9]{10,13}$/.test(f.phone)) { setErr('Phone: 10–13 digits, optional +'); return; }
    setErr(''); setBusy(true);
    try { await updateOwnProfile(profile.id, { full_name: f.full_name.trim(), phone: f.phone || null, city: f.city.trim() || null }); await refreshProfile(); notify('Profile saved'); }
    catch (x) { notify(friendlyError(x), 'error'); } finally { setBusy(false); }
  }
  return (
    <Card title="Your profile">
      <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
        {err && <Alert kind="error" className="sm:col-span-2">{err}</Alert>}
        <Input label="Full name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
        <Input label="Email" value={profile?.email ?? ''} disabled hint="Contact a super admin to change your sign-in email." />
        <Input label="Phone" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/[^\d+]/g, '') })} />
        <Input label="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
        <p className="text-sm text-ink-muted">Role: <Badge tone="navy">{profile ? ROLE_LABEL[profile.role] : ''}</Badge></p>
        <div className="sm:col-span-2"><Button type="submit" loading={busy}>Save profile</Button></div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const { user } = useAuth();
  const { notify } = useApp();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (f.next.length < 10 || !/[A-Za-z]/.test(f.next) || !/\d/.test(f.next)) { setErr('Use at least 10 characters with letters and numbers.'); return; }
    if (f.next !== f.confirm) { setErr('The new passwords do not match.'); return; }
    setErr(''); setBusy(true);
    try { await changePassword(user!.email!, f.current, f.next); setF({ current: '', next: '', confirm: '' }); notify('Password changed'); }
    catch (x) { setErr(friendlyError(x)); } finally { setBusy(false); }
  }
  return (
    <Card title="Password">
      <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-3">
        {err && <Alert kind="error" className="sm:col-span-3">{err}</Alert>}
        <Input label="Current password" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
        <Input label="New password" type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} hint="10+ characters, letters and numbers" />
        <Input label="Confirm new password" type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />
        <div className="sm:col-span-3"><Button type="submit" loading={busy}>Change password</Button></div>
      </form>
    </Card>
  );
}

function TeamCard() {
  const { notify } = useApp();
  const { user } = useAuth();
  const staff = useAsync(() => listCustomers({ role: 'staff' }), []);
  const [invite, setInvite] = useState({ email: '', role: 'editor' as Role });
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ id: string; name: string; role: Role } | null>(null);
  async function sendInvite(e: FormEvent) {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(invite.email)) { notify('Enter a valid email', 'error'); return; }
    setBusy(true);
    try { const r = await adminUsers({ action: 'invite', email: invite.email.trim(), role: invite.role }); notify(r.message ?? 'Invitation sent'); setInvite({ email: '', role: 'editor' }); staff.reload(); }
    catch (x) { notify(friendlyError(x), 'error'); } finally { setBusy(false); }
  }
  return (
    <Card title="Team and roles">
      <dl className="mb-4 grid gap-2 text-sm sm:grid-cols-3">
        <div className="rounded-xl bg-surface p-3"><dt className="font-semibold">Editor</dt><dd className="text-ink-muted">Cars, photos, approvals, enquiries, website content.</dd></div>
        <div className="rounded-xl bg-surface p-3"><dt className="font-semibold">Admin</dt><dd className="text-ink-muted">Everything an editor can do, plus customers, categories and site configuration.</dd></div>
        <div className="rounded-xl bg-surface p-3"><dt className="font-semibold">Super admin</dt><dd className="text-ink-muted">Everything, plus managing staff roles.</dd></div>
      </dl>
      {staff.error && <Alert kind="error">{staff.error}</Alert>}
      {!staff.data ? <Spinner /> : (
        <TableShell minWidth={560}>
          <thead><tr><th className={th}>Name</th><th className={th}>Email</th><th className={th}>Role</th></tr></thead>
          <tbody>{staff.data.rows.map((s) => (
            <tr key={s.id} className="border-t border-line">
              <td className={td}>{s.full_name || '—'} {s.status === 'suspended' && <Badge tone="danger">Suspended</Badge>}</td>
              <td className={td}>{s.email}</td>
              <td className={td}>{s.id === user?.id ? <Badge tone="navy">{ROLE_LABEL[s.role]} (you)</Badge> : (
                <select aria-label={`Role for ${s.email}`} value={s.role} className="h-9 rounded-lg border border-line-strong px-2"
                  onChange={(e) => setPending({ id: s.id, name: s.full_name || s.email || '', role: e.target.value as Role })}>
                  {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{r === 'user' ? 'Customer (remove access)' : ROLE_LABEL[r]}</option>)}
                </select>
              )}</td>
            </tr>
          ))}</tbody>
        </TableShell>
      )}
      <form onSubmit={sendInvite} noValidate className="mt-5 grid gap-3 border-t border-line pt-5 sm:grid-cols-[1fr_180px_auto] sm:items-end">
        <Input label="Invite a team member by email" type="email" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })}
          hint="Existing accounts get the role straight away; new people receive a Supabase invitation email." />
        <Select label="Role" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value as Role })}>
          <option value="editor">Editor</option><option value="admin">Admin</option><option value="super_admin">Super admin</option>
        </Select>
        <Button type="submit" loading={busy} className="sm:mb-6">Send invite</Button>
      </form>
      <ConfirmDialog open={!!pending} tone="primary" confirmLabel="Change role" title={`Change ${pending?.name}’s role?`}
        body={pending && (pending.role === 'user' ? 'They will lose all access to the Control Room.' : `They will become ${ROLE_LABEL[pending.role]}.`)}
        onClose={() => setPending(null)}
        onConfirm={async () => { if (!pending) return; try { await setRole(pending.id, pending.role); notify('Role updated'); setPending(null); staff.reload(); } catch (e) { notify(friendlyError(e), 'error'); } }} />
    </Card>
  );
}

function ConfigCard() {
  const { notify } = useApp();
  const s = useAsync(getAppSettings, []);
  const [f, setF] = useState<AppSettings | null>(null);
  const [emails, setEmails] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (s.data) { setF(s.data); setEmails(s.data.notification_emails.join(', ')); } }, [s.data]);
  if (s.error) return <Alert kind="error">{s.error}</Alert>;
  if (!f) return <Spinner />;
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    const list = emails.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean);
    const bad = list.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (bad) { notify(`“${bad}” is not a valid email`, 'error'); return; }
    if (!(f.max_photos >= 1 && f.max_photos <= 60)) { notify('Photos per listing must be 1–60', 'error'); return; }
    setBusy(true);
    try { await saveAppSettings({ ...f, notification_emails: list }); notify('Settings saved'); s.reload(); }
    catch (x) { notify(friendlyError(x), 'error'); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <Card title="Website configuration">
        <label className="mb-4 flex items-start gap-3 rounded-xl border border-line bg-surface p-4">
          <input type="checkbox" className="mt-1" checked={!!f.auto_approve_listings} onChange={(e) => setF({ ...f, auto_approve_listings: e.target.checked })} />
          <span><span className="block font-semibold">Publish customers’ cars automatically</span>
            <span className="block text-sm text-ink-muted">When on, a car goes live on the website as soon as the customer submits it on the Sell page. Turn off to review each car in Approvals first. You can pause or delete any car from Admin › Cars.</span></span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Maximum photos per listing" inputMode="numeric" value={String(f.max_photos)} onChange={(e) => setF({ ...f, max_photos: Number(e.target.value.replace(/\D/g, '')) || 0 })}
            hint="Stored for the sell form; the current photo uploader allows up to 12." />
        </div>
      </Card>
      <Card title="Notification settings">
        <Alert kind="warning" className="mb-4" title="Email sending is not connected yet">These preferences are saved, but no emails are sent until an email service (for example Resend) is connected to a Supabase Edge Function. New items always appear in the Dashboard and sidebar counts.</Alert>
        <div className="flex flex-col gap-3 text-sm">
          {([['notify_new_listing', 'New listing submitted for approval'], ['notify_new_enquiry', 'New buyer, parts or finance enquiry'], ['notify_new_customer', 'New customer registration']] as const).map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 font-medium"><input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />{l}</label>
          ))}
          <Input label="Send notifications to" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="sales@yourdomain.in, owner@yourdomain.in" hint="Separate addresses with commas." />
        </div>
      </Card>
      <div><Button type="submit" loading={busy}>Save settings</Button></div>
    </form>
  );
}

export default function Settings() {
  const { can } = useAuth();
  return (
    <>
      <PageHeader title="Settings" />
      <div className="flex flex-col gap-6">
        <ProfileCard />
        <PasswordCard />
        {can('roles') && <TeamCard />}
        {can('config') && <ConfigCard />}
      </div>
    </>
  );
}
