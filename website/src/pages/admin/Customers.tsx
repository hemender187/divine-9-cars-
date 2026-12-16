import { useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Alert, Badge, Button, Spinner, STATUS_META } from '@/components/ui';
import { adminUsers, getCustomer, listCustomers, setRole } from '@/api/admin';
import { formatPrice, timeAgo } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import { ROLE_LABEL, useAuth } from '@/context/AuthContext';
import type { CustomerRow, Role } from '@/lib/types';
import { ConfirmDialog, Drawer, ENQ_STATUS, FilterSelect, LoadingRows, PageHeader, Pagination, SearchBox, TableShell, td, th, useAsync, useDebounced } from './kit';

function Profile({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { notify } = useApp();
  const { can, user } = useAuth();
  const data = useAsync(() => getCustomer(id), [id]);
  const [dialog, setDialog] = useState<null | 'suspend' | 'reactivate' | 'delete' | 'reset'>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (data.error) return <Alert kind="error">{data.error}</Alert>;
  if (!data.data?.profile) return <Spinner />;
  const { profile: p, cars, enquiries } = data.data;
  const self = p.id === user?.id;

  async function run() {
    if (!dialog) return;
    setBusy(true);
    try {
      if (dialog === 'reset') { await adminUsers({ action: 'reset_password', user_id: p.id }); notify(`Password reset email sent to ${p.email}`); }
      else if (dialog === 'delete') { await adminUsers({ action: 'delete', user_id: p.id }); notify('Account deleted'); }
      else { await adminUsers({ action: dialog, user_id: p.id, reason }); notify(dialog === 'suspend' ? 'Account suspended' : 'Account reactivated'); }
      setDialog(null); setReason(''); data.reload(); onChanged();
    } catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-navy text-xl font-bold text-white">{(p.full_name || p.email || '?').slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0">
          <p className="text-lg font-bold">{p.full_name || 'No name'}</p>
          <p className="truncate text-sm text-ink-muted">{p.email}</p>
          <div className="mt-1 flex gap-1.5"><Badge tone={p.status === 'active' ? 'success' : 'danger'}>{p.status === 'active' ? 'Active' : 'Suspended'}</Badge>{p.role !== 'user' && <Badge tone="navy">{ROLE_LABEL[p.role]}</Badge>}</div>
        </div>
      </div>
      {p.status === 'suspended' && p.suspended_reason && <Alert kind="warning" title="Suspended">{p.suspended_reason}</Alert>}
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-xs text-ink-muted">Phone</dt><dd className="font-medium">{p.phone ? <a className="text-link" href={`tel:${p.phone}`}>{p.phone}</a> : '—'} {p.phone_verified && <Badge tone="success">Verified</Badge>}</dd></div>
        <div><dt className="text-xs text-ink-muted">City</dt><dd className="font-medium">{p.city || '—'}</dd></div>
        <div><dt className="text-xs text-ink-muted">Registered</dt><dd className="font-medium">{new Date(p.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</dd></div>
        <div><dt className="text-xs text-ink-muted">Listings / enquiries</dt><dd className="font-medium">{cars.length} / {enquiries.length}</dd></div>
      </dl>
      {!self && (
        <div className="flex flex-wrap gap-2">
          {p.status === 'active'
            ? <Button size="sm" variant="danger" onClick={() => setDialog('suspend')}>Suspend account</Button>
            : <Button size="sm" onClick={() => setDialog('reactivate')}>Reactivate account</Button>}
          <Button size="sm" variant="outline" onClick={() => setDialog('reset')}>Send password reset</Button>
          {p.role === 'user' && <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDialog('delete')}>Delete account</Button>}
        </div>
      )}
      {can('roles') && !self && (
        <label className="flex items-center gap-3 text-sm font-semibold">Role
          <select value={p.role} className="h-9 rounded-lg border border-line-strong px-2 font-normal" onChange={async (e) => {
            try { await setRole(p.id, e.target.value as Role); notify('Role updated'); data.reload(); onChanged(); } catch (er) { notify(friendlyError(er), 'error'); }
          }}>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
        </label>
      )}

      <section>
        <h3 className="mb-2 text-sm font-bold">Listings ({cars.length})</h3>
        {cars.length === 0 ? <p className="text-sm text-ink-muted">No listings.</p> : (
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
            {cars.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <Link to={`/admin/cars/${c.id}`} className="font-semibold hover:text-link">{c.year} {c.make} {c.model}</Link>
                <span className="flex items-center gap-2">{formatPrice(c.price)}<Badge tone={STATUS_META[c.status].tone}>{STATUS_META[c.status].label}</Badge></span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="mb-2 text-sm font-bold">Enquiries sent ({enquiries.length})</h3>
        {enquiries.length === 0 ? <p className="text-sm text-ink-muted">No enquiries.</p> : (
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
            {enquiries.map((e) => (
              <li key={e.id} className="px-3 py-2 text-sm">
                <div className="flex justify-between gap-2"><span className="font-semibold">{e.cars ? `${e.cars.year} ${e.cars.make} ${e.cars.model}` : e.kind === 'parts' ? 'Parts enquiry' : 'Car removed'}</span>
                  <Badge tone={ENQ_STATUS.find((s) => s.value === e.status)?.tone}>{ENQ_STATUS.find((s) => s.value === e.status)?.label}</Badge></div>
                <p className="line-clamp-2 text-ink-muted">{e.message || '—'}</p><p className="text-xs text-ink-muted">{timeAgo(e.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog open={!!dialog} busy={busy} onClose={() => setDialog(null)} onConfirm={run}
        tone={dialog === 'suspend' || dialog === 'delete' ? 'danger' : 'primary'}
        title={dialog === 'suspend' ? 'Suspend this account?' : dialog === 'reactivate' ? 'Reactivate this account?' : dialog === 'delete' ? 'Delete this account permanently?' : 'Send a password reset email?'}
        confirmLabel={dialog === 'suspend' ? 'Suspend' : dialog === 'reactivate' ? 'Reactivate' : dialog === 'delete' ? 'Delete account' : 'Send email'}
        body={dialog === 'suspend' ? 'They will be signed out and blocked from signing in, listing cars and sending enquiries.'
          : dialog === 'delete' ? `This removes ${p.email}, their ${cars.length} listings and photos. This cannot be undone.`
          : dialog === 'reset' ? `A reset link goes to ${p.email}.` : 'They will be able to sign in again.'}>
        {dialog === 'suspend' && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Reason (internal)
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="h-10 rounded-lg border border-line-strong px-2.5 font-normal" />
          </label>
        )}
      </ConfirmDialog>
    </>
  );
}

export default function Customers() {
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [status, setStatus] = useState('');
  const [role, setRoleF] = useState('user');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<CustomerRow | null>(null);
  const list = useAsync(() => listCustomers({ q: dq, status, role, page }), [dq, status, role, page]);

  return (
    <>
      <PageHeader title="Customers" sub="Everyone registered on the website." />
      <div className="rounded-card border border-line bg-white">
        <div className="flex flex-wrap gap-2 border-b border-line p-4">
          <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search name, email or phone" />
          <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }}>
            <option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
          </FilterSelect>
          <FilterSelect label="Type" value={role} onChange={(v) => { setRoleF(v); setPage(1); }}>
            <option value="user">Customers</option><option value="staff">Staff</option><option value="">Everyone</option>
          </FilterSelect>
        </div>
        {list.error && <Alert kind="error" className="m-4">{list.error}</Alert>}
        <TableShell minWidth={860}>
          <thead><tr><th className={th}>Name</th><th className={th}>Contact</th><th className={th}>City</th><th className={th}>Listings</th><th className={th}>Enquiries</th><th className={th}>Status</th><th className={th}>Joined</th></tr></thead>
          <tbody>
            {list.loading && !list.data ? <LoadingRows cols={7} /> : list.data?.rows.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-12 text-center text-ink-muted">No one matches.</td></tr>
            ) : list.data?.rows.map((c) => (
              <tr key={c.id} className={clsx('border-t border-line', list.loading && 'opacity-60')}>
                <td className={td}><button type="button" onClick={() => setOpen(c)} className="text-left font-semibold hover:text-link">{c.full_name || 'No name'}</button>
                  {c.role !== 'user' && <Badge tone="navy" className="ml-2">{ROLE_LABEL[c.role]}</Badge>}</td>
                <td className={td}><p>{c.email}</p><p className="text-xs text-ink-muted">{c.phone || '—'}</p></td>
                <td className={td}>{c.city || '—'}</td>
                <td className={td}>{c.listings}</td>
                <td className={td}>{c.enquiries}</td>
                <td className={td}><Badge tone={c.status === 'active' ? 'success' : 'danger'}>{c.status === 'active' ? 'Active' : 'Suspended'}</Badge></td>
                <td className={td}><span className="text-xs text-ink-muted">{timeAgo(c.created_at)}</span></td>
              </tr>
            ))}
          </tbody>
        </TableShell>
        <Pagination page={page} total={list.data?.total ?? 0} onPage={setPage} />
      </div>
      <Drawer open={!!open} title="Customer profile" onClose={() => setOpen(null)}>
        {open && <Profile id={open.id} onChanged={list.reload} />}
      </Drawer>
    </>
  );
}
