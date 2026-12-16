import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Mail, MessageCircle, Phone, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Spinner } from '@/components/ui';
import { addNote, deleteEnquiry, deleteNote, listEnquiriesAdmin, listFinanceAdmin, listNotes, setEnquiryStatusAdmin } from '@/api/admin';
import { waHref } from '@/api/site';
import { formatINR, formatPrice } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import type { Enquiry, EnquiryStatus, FinanceEnquiry } from '@/lib/types';
import { ConfirmDialog, Drawer, ENQ_STATUS, FilterSelect, LoadingRows, PageHeader, Pagination, SearchBox, TableShell, td, th, useAsync, useDebounced } from './kit';

type Row = { table: 'enquiries'; e: Enquiry & { cars?: (Enquiry['cars'] & { seller_name?: string; price?: number }) | null } } | { table: 'finance_enquiries'; e: FinanceEnquiry };
const fmtDate = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

function StatusSelect({ value, onChange, id }: { value: EnquiryStatus; onChange: (s: EnquiryStatus) => void; id: string }) {
  return (
    <>
      <label htmlFor={id} className="sr-only">Enquiry status</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as EnquiryStatus)} className="h-9 rounded-lg border border-line-strong bg-white px-2 text-sm">
        {ENQ_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
    </>
  );
}

function Detail({ row, onChanged, onDeleted }: { row: Row; onChanged: (s: EnquiryStatus) => void; onDeleted: () => void }) {
  const { notify } = useApp();
  const { user, isAdmin } = useAuth();
  const target = row.table === 'enquiries' ? { enquiry_id: row.e.id } : { finance_enquiry_id: row.e.id };
  const notes = useAsync(() => listNotes(target), [row.e.id]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [status, setStatus] = useState<EnquiryStatus>(row.e.status);
  const e = row.e;

  async function changeStatus(s: EnquiryStatus) {
    const prev = status; setStatus(s);
    try { await setEnquiryStatusAdmin(row.table, e.id, s); notify(`Marked ${ENQ_STATUS.find((x) => x.value === s)?.label}`); onChanged(s); }
    catch (er) { setStatus(prev); notify(friendlyError(er), 'error'); }
  }
  async function add(ev: FormEvent) {
    ev.preventDefault();
    if (!text.trim() || !user) return;
    setBusy(true);
    try { await addNote(target, text, user.id); setText(''); notes.reload(); notify('Note added'); }
    catch (er) { notify(friendlyError(er), 'error'); } finally { setBusy(false); }
  }

  return (
    <>
      <div>
        <p className="text-lg font-bold">{e.name}</p>
        <p className="text-sm text-ink-muted">{fmtDate(e.created_at)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={`tel:${e.phone}`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm font-semibold"><Phone className="h-4 w-4" />{e.phone}</a>
        <a href={waHref(e.phone)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm font-semibold"><MessageCircle className="h-4 w-4" />WhatsApp</a>
        {e.email && <a href={`mailto:${e.email}`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm font-semibold"><Mail className="h-4 w-4" />{e.email}</a>}
      </div>
      <div className="flex items-center gap-3 text-sm font-semibold">Status <StatusSelect id="detail-status" value={status} onChange={changeStatus} /></div>
      {row.table === 'enquiries' ? (
        <>
          <div className="rounded-xl bg-surface p-3 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Related listing</p>
            {row.e.cars ? <Link to={`/admin/cars/${row.e.cars.id}`} className="font-semibold text-link">{row.e.cars.year} {row.e.cars.make} {row.e.cars.model}{row.e.cars.price ? ` · ${formatPrice(row.e.cars.price)}` : ''}</Link>
              : row.e.kind === 'contact' ? <span>Contact form message</span> : row.e.kind === 'parts' ? <ul className="mt-1">{row.e.items?.map((it) => <li key={it.part_id}>{it.qty} × {it.name} ({formatINR(it.price)})</li>)}</ul> : <span>Listing removed</span>}
          </div>
          <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Message</p><p className="whitespace-pre-line text-sm">{row.e.message || '—'}</p></div>
        </>
      ) : (
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-surface p-3 text-sm">
          <div><dt className="text-xs text-ink-muted">Loan amount</dt><dd className="font-semibold">{formatINR(row.e.loan_amount)}</dd></div>
          <div><dt className="text-xs text-ink-muted">City</dt><dd className="font-semibold">{row.e.city}</dd></div>
        </dl>
      )}

      <section>
        <h3 className="mb-2 text-sm font-bold">Internal notes</h3>
        <p className="mb-3 text-xs text-ink-muted">Only staff can see these.</p>
        {notes.error && <Alert kind="error">{notes.error}</Alert>}
        {notes.loading && !notes.data ? <Spinner /> : (
          <ul className="mb-3 flex flex-col gap-2">
            {notes.data?.length === 0 && <li className="text-sm text-ink-muted">No notes yet.</li>}
            {notes.data?.map((n) => (
              <li key={n.id} className="rounded-xl border border-line p-3 text-sm">
                <p className="whitespace-pre-line">{n.body}</p>
                <div className="mt-1 flex items-center justify-between text-xs text-ink-muted">
                  <span>{n.profiles?.full_name || n.profiles?.email || 'Staff'} · {fmtDate(n.created_at)}</span>
                  {(isAdmin || n.author_id === user?.id) && <button type="button" aria-label="Delete note" className="text-danger" onClick={async () => { try { await deleteNote(n.id); notes.reload(); } catch (er) { notify(friendlyError(er), 'error'); } }}><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={add} className="flex flex-col gap-2">
          <label htmlFor="note" className="sr-only">Add a note</label>
          <textarea id="note" value={text} onChange={(ev) => setText(ev.target.value)} maxLength={2000} rows={3} placeholder="e.g. Called, customer will visit Saturday 11 am"
            className="rounded-lg border border-line-strong p-2.5 text-sm focus:shadow-focus focus:outline-none" />
          <Button type="submit" size="sm" loading={busy} disabled={!text.trim()} className="self-start">Add note</Button>
        </form>
      </section>
      {isAdmin && row.table === 'enquiries' && (
        <>
          <Button variant="ghost" size="sm" className="self-start text-danger" onClick={() => setConfirmDel(true)}><Trash2 className="h-4 w-4" />Delete enquiry</Button>
          <ConfirmDialog open={confirmDel} title="Delete this enquiry?" body="The enquiry and its notes are removed permanently." onClose={() => setConfirmDel(false)}
            onConfirm={async () => { try { await deleteEnquiry(e.id); notify('Enquiry deleted'); setConfirmDel(false); onDeleted(); } catch (er) { notify(friendlyError(er), 'error'); } }} />
        </>
      )}
    </>
  );
}

export default function Enquiries() {
  const { notify } = useApp();
  const [tab, setTab] = useState<'car' | 'finance'>('car');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [status, setStatus] = useState<EnquiryStatus | ''>('');
  const [kind, setKind] = useState<'car' | 'parts' | 'contact' | ''>('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Row | null>(null);
  const list = useAsync(async (): Promise<{ rows: Row[]; total: number }> => {
    if (tab === 'car') { const r = await listEnquiriesAdmin({ q: dq, status, kind, page }); return { rows: r.rows.map((e) => ({ table: 'enquiries', e })), total: r.total }; }
    const r = await listFinanceAdmin({ q: dq, status, page }); return { rows: r.rows.map((e) => ({ table: 'finance_enquiries', e })), total: r.total };
  }, [tab, dq, status, kind, page]);

  async function quickStatus(r: Row, s: EnquiryStatus) {
    try { await setEnquiryStatusAdmin(r.table, r.e.id, s); notify(`Marked ${ENQ_STATUS.find((x) => x.value === s)?.label}`); list.reload(); }
    catch (e) { notify(friendlyError(e), 'error'); }
  }

  return (
    <>
      <PageHeader title="Enquiries" sub="Buyer, parts and finance enquiries from the website." />
      <div role="tablist" aria-label="Enquiry type" className="mb-4 inline-flex rounded-xl bg-surface-sunken p-1">
        {([['car', 'Cars & parts'], ['finance', 'Finance']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => { setTab(k); setPage(1); }}
            className={clsx('h-9 rounded-lg px-4 text-sm font-semibold', tab === k ? 'bg-white shadow-card' : 'text-ink-muted')}>{l}</button>
        ))}
      </div>
      <div className="rounded-card border border-line bg-white">
        <div className="flex flex-wrap gap-2 border-b border-line p-4">
          <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search name, phone, email, message" />
          <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v as EnquiryStatus | ''); setPage(1); }}>
            <option value="">All statuses</option>{ENQ_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </FilterSelect>
          {tab === 'car' && <FilterSelect label="Type" value={kind} onChange={(v) => { setKind(v as 'car' | 'parts' | 'contact' | ''); setPage(1); }}>
            <option value="">All enquiries</option><option value="car">Cars only</option><option value="contact">Contact form</option><option value="parts">Parts only</option>
          </FilterSelect>}
        </div>
        {list.error && <Alert kind="error" className="m-4">{list.error}</Alert>}
        <TableShell minWidth={860}>
          <thead><tr><th className={th}>Date</th><th className={th}>Customer</th><th className={th}>{tab === 'car' ? 'Related car' : 'Loan'}</th><th className={th}>Status</th><th className={th}><span className="sr-only">Open</span></th></tr></thead>
          <tbody>
            {list.loading && !list.data ? <LoadingRows cols={5} /> : list.data?.rows.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-ink-muted">No enquiries match.</td></tr>
            ) : list.data?.rows.map((r) => (
              <tr key={r.e.id} className={clsx('border-t border-line', r.e.status === 'new' && 'bg-warning-soft/30', list.loading && 'opacity-60')}>
                <td className={td}><span className="whitespace-nowrap text-xs">{fmtDate(r.e.created_at)}</span></td>
                <td className={td}><p className="font-semibold">{r.e.name}</p><p className="text-xs text-ink-muted">{r.e.phone}{r.e.email ? ` · ${r.e.email}` : ''}</p></td>
                <td className={td}>{r.table === 'enquiries'
                  ? (r.e.cars ? `${r.e.cars.year} ${r.e.cars.make} ${r.e.cars.model}` : r.e.kind === 'parts' ? <Badge>Parts · {r.e.items?.length ?? 0} items</Badge> : r.e.kind === 'contact' ? <Badge>Contact form</Badge> : <span className="text-ink-muted">Listing removed</span>)
                  : `${formatINR(r.e.loan_amount)} · ${r.e.city}`}</td>
                <td className={td}><StatusSelect id={`st-${r.e.id}`} value={r.e.status} onChange={(s) => quickStatus(r, s)} /></td>
                <td className={`${td} text-right`}><Button size="sm" variant="outline" onClick={() => setOpen(r)}>Open</Button></td>
              </tr>
            ))}
          </tbody>
        </TableShell>
        <Pagination page={page} total={list.data?.total ?? 0} onPage={setPage} />
      </div>
      <Drawer open={!!open} title="Enquiry" onClose={() => { setOpen(null); list.reload(); }}>
        {open && <Detail row={open} onChanged={() => {}} onDeleted={() => { setOpen(null); list.reload(); }} />}
      </Drawer>
    </>
  );
}
