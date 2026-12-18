import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { CalendarClock, Columns3, List, Mail, MessageCircle, Phone, Plus, Send, Flame } from 'lucide-react';
import { Alert, Button, Input, Select, Spinner, Textarea } from '@/components/ui';
import {
  ACTIVITY, OPEN_STAGES, SOURCES, STAGES, TEMPS, addActivity, createLead, listLeads, listStaff, listTimeline, sourceLabel, stageLabel,
  updateLead, waLink, waTemplates, type Lead, type LeadPatch,
} from '@/api/crm';
import { formatPrice } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import type { ActivityKind, LeadStage, LeadTemp } from '@/lib/types';
import { Drawer, FilterSelect, PageHeader, SearchBox, TableShell, td, th, useAsync, useDebounced } from './kit';

/* ---------- helpers ---------- */
const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export function followState(iso?: string | null): 'overdue' | 'today' | 'later' | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (t < Date.now()) return 'overdue';
  return t < startOfDay().getTime() + 86400000 ? 'today' : 'later';
}
const fmtWhen = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const toLocalInput = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
const at = (daysAhead: number, hour = 11) => { const d = startOfDay(); d.setDate(d.getDate() + daysAhead); d.setHours(hour); return d.toISOString(); };
export const leadCar = (l: Lead) => (l.cars ? `${l.cars.year} ${l.cars.make} ${l.cars.model}` : l.interested_in || (l.kind === 'contact' ? 'Contact form' : l.kind === 'parts' ? 'Car parts order' : ''));
const toNum = (v: string) => { const n = Number(v.replace(/[^\d]/g, '')); return v.trim() && Number.isFinite(n) ? n : null; };

function TempDot({ t }: { t?: LeadTemp }) {
  const m = TEMPS.find((x) => x.value === t) ?? TEMPS[1];
  return <span title={`${m.label} lead`} className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted"><span className="h-2 w-2 rounded-full" style={{ background: m.dot }} />{m.label}</span>;
}
export function FollowChip({ iso }: { iso?: string | null }) {
  const s = followState(iso); if (!s || !iso) return null;
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
      s === 'overdue' ? 'bg-danger-soft text-danger' : s === 'today' ? 'bg-warning-soft text-warning' : 'bg-surface-sunken text-ink-muted')}>
      <CalendarClock className="h-3 w-3" aria-hidden />{s === 'overdue' ? 'Overdue · ' : s === 'today' ? 'Today · ' : ''}{fmtWhen(iso)}
    </span>
  );
}
const iconBtn = 'grid h-8 w-8 place-items-center rounded-lg border border-line-strong bg-white text-ink hover:border-ink';

/* ---------- lead card (pipeline) ---------- */
function LeadCard({ l, onOpen, onDragStart }: { l: Lead; onOpen: () => void; onDragStart: (e: React.DragEvent) => void }) {
  return (
    <div draggable onDragStart={onDragStart} onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className="cursor-pointer rounded-xl border border-line bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:shadow-focus focus-visible:outline-none">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 truncate font-semibold">{l.name}</p>
        <TempDot t={l.temperature} />
      </div>
      {leadCar(l) && <p className="mt-0.5 truncate text-xs text-ink-muted">{leadCar(l)}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
        {l.budget ? <span className="font-semibold text-ink">{formatPrice(l.budget)}</span> : null}
        <span className="rounded bg-surface-sunken px-1.5 py-0.5">{sourceLabel(l.source)}</span>
      </div>
      {l.next_follow_up && <div className="mt-2"><FollowChip iso={l.next_follow_up} /></div>}
      <div className="mt-2 flex gap-1.5" onClick={(e) => e.stopPropagation()}>
        <a href={`tel:${l.phone}`} className={iconBtn} aria-label={`Call ${l.name}`}><Phone className="h-3.5 w-3.5" /></a>
        <a href={waLink(l.phone, waTemplates(l)[0].text)} target="_blank" rel="noreferrer" className={clsx(iconBtn, 'text-[#16A34A]')} aria-label={`WhatsApp ${l.name}`}><MessageCircle className="h-3.5 w-3.5" /></a>
      </div>
    </div>
  );
}

/* ---------- lead drawer ---------- */
function LeadDetail({ lead, staff, onSaved }: { lead: Lead; staff: { id: string; full_name: string | null; email: string | null }[]; onSaved: (patch: LeadPatch) => void }) {
  const { notify } = useApp();
  const { user } = useAuth();
  const timeline = useAsync(() => listTimeline(lead.id), [lead.id]);
  const [f, setF] = useState({
    stage: lead.stage ?? 'new', temperature: lead.temperature ?? 'warm', source: lead.source ?? 'website',
    next_follow_up: toLocalInput(lead.next_follow_up), assigned_to: lead.assigned_to ?? '', budget: lead.budget ? String(lead.budget) : '',
    deal_value: lead.deal_value ? String(lead.deal_value) : '', interested_in: lead.interested_in ?? '', city: lead.city ?? '', lost_reason: lead.lost_reason ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [act, setAct] = useState<{ kind: ActivityKind; body: string }>({ kind: 'call', body: '' });
  const [adding, setAdding] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  async function save(extra?: Partial<typeof f>) {
    const v = { ...f, ...extra };
    const patch: LeadPatch = {
      stage: v.stage as LeadStage, temperature: v.temperature as LeadTemp, source: v.source as Lead['source'],
      next_follow_up: fromLocalInput(v.next_follow_up), assigned_to: v.assigned_to || null, budget: toNum(v.budget), deal_value: toNum(v.deal_value),
      interested_in: v.interested_in.trim() || null, city: v.city.trim() || null, lost_reason: v.stage === 'lost' ? v.lost_reason.trim() || null : null,
    };
    setSaving(true);
    try { await updateLead(lead.id, patch); notify('Lead saved'); onSaved(patch); timeline.reload(); }
    catch (e) { notify(friendlyError(e), 'error'); } finally { setSaving(false); }
  }
  async function log(ev?: FormEvent, preset?: { kind: ActivityKind; body: string }) {
    ev?.preventDefault();
    const a = preset ?? act;
    if (!a.body.trim() || !user) return;
    setAdding(true);
    try { await addActivity(lead.id, a.kind, a.body, user.id); if (!preset) setAct({ ...act, body: '' }); timeline.reload(); }
    catch (e) { notify(friendlyError(e), 'error'); } finally { setAdding(false); }
  }

  return (
    <>
      <div>
        <p className="text-xl font-bold">{lead.name}</p>
        <p className="text-sm text-ink-muted">{sourceLabel(lead.source)} lead · {fmtWhen(lead.created_at)}{lead.cars && <> · <Link to={`/cars/${lead.cars.id}`} target="_blank" className="font-semibold text-link">{leadCar(lead)}</Link></>}</p>
        {lead.message && <p className="mt-2 whitespace-pre-line rounded-xl bg-surface p-3 text-sm">{lead.message}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={`tel:${lead.phone}`} onClick={() => log(undefined, { kind: 'call', body: 'Called the customer' })} className="inline-flex h-10 items-center gap-2 rounded-lg bg-navy px-4 text-sm font-semibold text-white"><Phone className="h-4 w-4" />Call {lead.phone}</a>
        {lead.email && <a href={`mailto:${lead.email}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm font-semibold"><Mail className="h-4 w-4" />Email</a>}
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Quick WhatsApp messages</p>
        <div className="flex flex-wrap gap-2">
          {waTemplates(lead).map((t) => (
            <a key={t.label} href={waLink(lead.phone, t.text)} target="_blank" rel="noreferrer" onClick={() => log(undefined, { kind: 'whatsapp', body: `Sent WhatsApp: ${t.label}` })}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#16A34A]/40 bg-[#16A34A]/5 px-3 text-sm font-semibold text-[#15803D] hover:bg-[#16A34A]/10">
              <MessageCircle className="h-4 w-4" />{t.label}
            </a>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-line p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Stage</p>
        <div className="flex flex-wrap gap-1.5">
          {STAGES.map((s) => (
            <button key={s.value} type="button" onClick={() => set('stage', s.value)}
              className={clsx('rounded-full border px-3 py-1.5 text-sm font-semibold transition', f.stage === s.value ? 'border-transparent text-white' : 'border-line-strong bg-white hover:border-ink')}
              style={f.stage === s.value ? { background: s.color } : undefined}>{s.label}</button>
          ))}
        </div>
        {f.stage === 'lost' && <Input className="mt-3" label="Why was it lost?" value={f.lost_reason} onChange={(e) => set('lost_reason', e.target.value)} maxLength={300} placeholder="e.g. Bought elsewhere, budget too low" />}
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-ink-muted">How serious is this buyer?</p>
        <div className="flex gap-1.5">
          {TEMPS.map((t) => (
            <button key={t.value} type="button" onClick={() => set('temperature', t.value)}
              className={clsx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold', f.temperature === t.value ? 'border-ink bg-ink text-white' : 'border-line-strong bg-white')}>
              <span className="h-2 w-2 rounded-full" style={{ background: t.dot }} />{t.label}
            </button>
          ))}
        </div>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-ink-muted">Next follow-up</p>
        <div className="flex flex-wrap items-center gap-2">
          <input type="datetime-local" value={f.next_follow_up} onChange={(e) => set('next_follow_up', e.target.value)} aria-label="Next follow-up date and time"
            className="h-10 rounded-lg border border-line-strong px-2.5 text-sm" />
          {[['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]].map(([l, d]) => (
            <button key={l} type="button" onClick={() => set('next_follow_up', toLocalInput(at(d as number)))} className="h-9 rounded-full border border-line-strong px-3 text-sm font-medium hover:border-ink">{l}</button>
          ))}
          {f.next_follow_up && <button type="button" onClick={() => set('next_follow_up', '')} className="text-sm font-semibold text-link">Clear</button>}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Input label="Looking for" value={f.interested_in} onChange={(e) => set('interested_in', e.target.value)} maxLength={200} placeholder="e.g. BMW 5 Series, white" />
          <Input label="Budget (₹)" inputMode="numeric" value={f.budget} onChange={(e) => set('budget', e.target.value)} placeholder="e.g. 3500000" />
          <Input label="City" value={f.city} onChange={(e) => set('city', e.target.value)} maxLength={80} />
          <Select label="Source" value={f.source} onChange={(e) => set('source', e.target.value as typeof f.source)}>{SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>
          <Select label="Assigned to" value={f.assigned_to} onChange={(e) => set('assigned_to', e.target.value)}>
            <option value="">Nobody</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.full_name || s.email}</option>)}
          </Select>
          <Input label="Deal value (₹)" hint="Final selling price when won" inputMode="numeric" value={f.deal_value} onChange={(e) => set('deal_value', e.target.value)} />
        </div>
        <Button className="mt-4 w-full" loading={saving} onClick={() => save()}>Save lead</Button>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Activity</p>
        <form onSubmit={log} className="flex flex-col gap-2 rounded-xl border border-line p-3">
          <div className="flex flex-wrap gap-1.5">
            {ACTIVITY.map((a) => (
              <button key={a.value} type="button" onClick={() => setAct({ ...act, kind: a.value })}
                className={clsx('rounded-full px-3 py-1 text-xs font-semibold', act.kind === a.value ? 'bg-navy text-white' : 'bg-surface-sunken text-ink')}>{a.label}</button>
            ))}
          </div>
          <Textarea label="What happened?" value={act.body} onChange={(e) => setAct({ ...act, body: e.target.value })} maxLength={2000} className="[&_textarea]:min-h-[80px]" placeholder="e.g. Spoke to him, wants a test drive on Saturday" />
          <Button type="submit" size="sm" loading={adding} disabled={!act.body.trim()} className="self-end"><Send className="h-4 w-4" />Add to timeline</Button>
        </form>
        <ol className="mt-4 flex flex-col gap-3 border-l-2 border-line pl-4">
          {timeline.loading && !timeline.data && <Spinner />}
          {timeline.error && <Alert kind="error">{timeline.error}</Alert>}
          {timeline.data?.length === 0 && <li className="text-sm text-ink-muted">No activity yet.</li>}
          {timeline.data?.map((n) => (
            <li key={n.id} className="relative text-sm">
              <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white bg-navy" />
              <p className="text-xs text-ink-muted"><b className="text-ink">{ACTIVITY.find((a) => a.value === n.kind)?.label ?? (n.kind === 'stage' ? 'Stage' : 'Note')}</b> · {fmtWhen(n.created_at)}{n.profiles?.full_name ? ` · ${n.profiles.full_name}` : ''}</p>
              <p className="whitespace-pre-line">{n.kind === 'stage' ? n.body.replace(/(\w+) → (\w+)/, (_, a, b) => `${stageLabel(a)} → ${stageLabel(b)}`) : n.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

/* ---------- add lead ---------- */
function AddLead({ onDone }: { onDone: (id: string) => void }) {
  const { notify } = useApp();
  const [v, setV] = useState({ name: '', phone: '', email: '', interested_in: '', budget: '', source: 'walk_in', temperature: 'warm', city: '', message: '', follow: toLocalInput(at(1)) });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    const phone = v.phone.replace(/[^\d+]/g, '');
    if (v.name.trim().length < 2) return setErr('Please enter the customer name.');
    if (!/^\+?\d{10,13}$/.test(phone)) return setErr('Please enter a valid mobile number (10 digits).');
    setBusy(true);
    try {
      const r = await createLead({ name: v.name.trim(), phone, email: v.email.trim(), message: v.message.trim(), interested_in: v.interested_in.trim() || null,
        budget: toNum(v.budget), source: v.source as Lead['source'], temperature: v.temperature as LeadTemp, city: v.city.trim() || null, next_follow_up: fromLocalInput(v.follow) });
      notify('Lead added'); onDone(r.id);
    } catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  const s = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      {err && <Alert kind="error" className="sm:col-span-2">{err}</Alert>}
      <Input label="Customer name" required value={v.name} onChange={s('name')} maxLength={120} />
      <Input label="Mobile number" required inputMode="tel" value={v.phone} onChange={s('phone')} placeholder="98xxxxxxxx" />
      <Input label="Email (optional)" type="email" value={v.email} onChange={s('email')} />
      <Input label="City" value={v.city} onChange={s('city')} maxLength={80} />
      <Input label="Looking for" value={v.interested_in} onChange={s('interested_in')} maxLength={200} placeholder="e.g. Mercedes C-Class 2020+" />
      <Input label="Budget (₹)" inputMode="numeric" value={v.budget} onChange={s('budget')} />
      <Select label="Where did the lead come from?" value={v.source} onChange={s('source')}>{SOURCES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</Select>
      <Select label="How serious?" value={v.temperature} onChange={s('temperature')}>{TEMPS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</Select>
      <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">First follow-up
        <input type="datetime-local" value={v.follow} onChange={s('follow')} className="h-11 rounded-lg border border-line-strong px-3 font-normal" />
      </label>
      <Textarea label="Notes" value={v.message} onChange={s('message')} maxLength={2000} className="sm:col-span-2 [&_textarea]:min-h-[80px]" />
      <Button type="submit" loading={busy} className="sm:col-span-2"><Plus className="h-4 w-4" />Add lead</Button>
    </form>
  );
}

/* ---------- page ---------- */
type View = 'pipeline' | 'list' | 'follow';
export default function Crm() {
  const { notify } = useApp();
  const leads = useAsync(listLeads, []);
  const staff = useAsync(listStaff, []);
  const [view, setView] = useState<View>(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'pipeline'));
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [temp, setTemp] = useState('');
  const [source, setSource] = useState('');
  const [owner, setOwner] = useState('');
  const [showClosed, setShowClosed] = useState(true);
  const [openId, setOpenId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('lead'));
  const [adding, setAdding] = useState(false);
  const [dragOver, setDragOver] = useState<LeadStage | null>(null);
  const dragId = useRef<string | null>(null);

  const rows = useMemo(() => {
    const t = dq.trim().toLowerCase();
    return (leads.data ?? []).filter((l) =>
      (!t || [l.name, l.phone, l.email, l.interested_in, l.city, l.message, leadCar(l)].some((x) => x?.toLowerCase().includes(t)))
      && (!temp || l.temperature === temp) && (!source || l.source === source)
      && (!owner || (owner === 'none' ? !l.assigned_to : l.assigned_to === owner)));
  }, [leads.data, dq, temp, source, owner]);
  const open = (leads.data ?? []).find((l) => l.id === openId) ?? null;

  useEffect(() => { // keep ?lead= in the URL so a lead can be linked to
    const u = new URL(window.location.href);
    if (openId) u.searchParams.set('lead', openId); else u.searchParams.delete('lead');
    window.history.replaceState(null, '', u);
  }, [openId]);

  function patchLocal(id: string, patch: LeadPatch) {
    leads.setData((d) => d?.map((l) => (l.id === id ? { ...l, ...patch } : l)) ?? null);
  }
  async function moveTo(id: string, stage: LeadStage) {
    const l = leads.data?.find((x) => x.id === id); if (!l || l.stage === stage) return;
    const prev = l.stage; patchLocal(id, { stage });
    try { await updateLead(id, { stage }); notify(`${l.name} → ${stageLabel(stage)}`); }
    catch (e) { patchLocal(id, { stage: prev }); notify(friendlyError(e), 'error'); }
  }

  const follow = rows.filter((l) => l.next_follow_up && OPEN_STAGES.includes(l.stage ?? 'new'))
    .sort((a, b) => new Date(a.next_follow_up!).getTime() - new Date(b.next_follow_up!).getTime());
  const dueCount = follow.filter((l) => followState(l.next_follow_up) !== 'later').length;
  const stagesShown = showClosed ? STAGES : STAGES.filter((s) => OPEN_STAGES.includes(s.value));
  const tab = (v: View, icon: ReactNode, label: string, badge?: number) => (
    <button type="button" onClick={() => setView(v)} aria-pressed={view === v}
      className={clsx('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold', view === v ? 'bg-navy text-white' : 'text-ink hover:bg-surface-sunken')}>
      {icon}{label}{badge ? <span className="rounded-full bg-danger px-1.5 text-[11px] text-white">{badge}</span> : null}
    </button>
  );

  return (
    <>
      <PageHeader title="CRM" sub="Every enquiry from the website lands here. Move leads along, set follow-ups, call or WhatsApp in one tap."
        action={<><Link to="/admin/sales" className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-white px-4 text-sm font-semibold">Sales dashboard</Link><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add lead</Button></>} />
      {leads.error && <Alert kind="error" className="mb-4">{leads.error}</Alert>}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-xl border border-line bg-white p-1">
          {tab('pipeline', <Columns3 className="h-4 w-4" />, 'Pipeline')}
          {tab('list', <List className="h-4 w-4" />, 'List')}
          {tab('follow', <CalendarClock className="h-4 w-4" />, 'Follow-ups', dueCount)}
        </div>
        <div className="flex basis-full sm:basis-auto"><SearchBox value={q} onChange={setQ} placeholder="Search name, phone, car…" /></div>
        <FilterSelect label="Temperature" value={temp} onChange={setTemp}><option value="">All leads</option>{TEMPS.map((t) => <option key={t.value} value={t.value}>{t.label} only</option>)}</FilterSelect>
        <FilterSelect label="Source" value={source} onChange={setSource}><option value="">All sources</option>{SOURCES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</FilterSelect>
        <FilterSelect label="Assigned" value={owner} onChange={setOwner}><option value="">Everyone</option><option value="none">Not assigned</option>{staff.data?.map((s) => <option key={s.id} value={s.id}>{s.full_name || s.email}</option>)}</FilterSelect>
        {view === 'pipeline' && <label className="ml-auto flex items-center gap-2 text-sm"><input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />Show won &amp; lost</label>}
      </div>

      {leads.loading && !leads.data && <div className="grid h-64 place-items-center"><Spinner /></div>}

      {leads.data && view === 'pipeline' && (
        <div className="-mx-4 overflow-x-auto px-4 pb-4">
          <div className="flex min-w-max gap-3">
            {stagesShown.map((s) => {
              const col = rows.filter((l) => (l.stage ?? 'new') === s.value);
              const value = col.reduce((n, l) => n + (s.value === 'won' ? l.deal_value ?? l.budget ?? 0 : l.budget ?? 0), 0);
              return (
                <section key={s.value} aria-label={s.label}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(s.value); }} onDragLeave={() => setDragOver(null)}
                  onDrop={(e) => { e.preventDefault(); setDragOver(null); if (dragId.current) moveTo(dragId.current, s.value); dragId.current = null; }}
                  className={clsx('flex w-[270px] flex-none flex-col rounded-card border bg-surface-sunken/60 transition', dragOver === s.value ? 'border-navy bg-navy/5' : 'border-line')}>
                  <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
                    <span className="flex items-center gap-2 text-sm font-bold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{s.label}<span className="rounded-full bg-white px-2 text-xs text-ink-muted">{col.length}</span></span>
                    {value > 0 && <span className="text-xs font-semibold text-ink-muted">{formatPrice(value)}</span>}
                  </header>
                  <div className="flex max-h-[68vh] min-h-[120px] flex-col gap-2 overflow-y-auto p-2">
                    {col.map((l) => <LeadCard key={l.id} l={l} onOpen={() => setOpenId(l.id)} onDragStart={(e) => { dragId.current = l.id; e.dataTransfer.effectAllowed = 'move'; }} />)}
                    {col.length === 0 && <p className="p-3 text-center text-xs text-ink-muted">Drag a lead here</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {leads.data && view !== 'pipeline' && (
        <div className="overflow-hidden rounded-card border border-line bg-white">
          <TableShell minWidth={860}>
            <thead className="bg-surface"><tr><th className={th}>Lead</th><th className={th}>Looking for</th><th className={th}>Stage</th><th className={th}>Follow-up</th><th className={th}>Source</th><th className={th}>Contact</th></tr></thead>
            <tbody>
              {(view === 'follow' ? follow : rows).map((l) => (
                <tr key={l.id} className="cursor-pointer border-t border-line hover:bg-surface" onClick={() => setOpenId(l.id)}>
                  <td className={td}><p className="flex items-center gap-2 font-semibold">{l.name}{l.temperature === 'hot' && <Flame className="h-4 w-4 text-danger" aria-label="Hot lead" />}</p><p className="text-xs text-ink-muted">{fmtWhen(l.created_at)}</p></td>
                  <td className={td}><p className="max-w-[220px] truncate">{leadCar(l) || '—'}</p>{l.budget ? <p className="text-xs text-ink-muted">{formatPrice(l.budget)}</p> : null}</td>
                  <td className={td} onClick={(e) => e.stopPropagation()}>
                    <select aria-label={`Stage for ${l.name}`} value={l.stage ?? 'new'} onChange={(e) => moveTo(l.id, e.target.value as LeadStage)} className="h-9 rounded-lg border border-line-strong bg-white px-2 text-sm">
                      {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </td>
                  <td className={td}>{l.next_follow_up ? <FollowChip iso={l.next_follow_up} /> : <span className="text-ink-muted">—</span>}</td>
                  <td className={td}>{sourceLabel(l.source)}</td>
                  <td className={td} onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1.5">
                      <a href={`tel:${l.phone}`} className={iconBtn} aria-label={`Call ${l.name}`}><Phone className="h-3.5 w-3.5" /></a>
                      <a href={waLink(l.phone, waTemplates(l)[view === 'follow' ? 3 : 0].text)} target="_blank" rel="noreferrer" className={clsx(iconBtn, 'text-[#16A34A]')} aria-label={`WhatsApp ${l.name}`}><MessageCircle className="h-3.5 w-3.5" /></a>
                    </div>
                  </td>
                </tr>
              ))}
              {(view === 'follow' ? follow : rows).length === 0 && <tr><td colSpan={6} className="p-8 text-center text-ink-muted">{view === 'follow' ? 'No follow-ups planned. Open a lead and set a date.' : 'No leads match.'}</td></tr>}
            </tbody>
          </TableShell>
        </div>
      )}

      <Drawer open={!!open} title="Lead" onClose={() => setOpenId(null)}>
        {open && <LeadDetail key={open.id} lead={open} staff={staff.data ?? []} onSaved={(p) => patchLocal(open.id, p)} />}
      </Drawer>
      <Drawer open={adding} title="Add a lead" onClose={() => setAdding(false)}>
        <AddLead onDone={(id) => { setAdding(false); leads.reload(); setOpenId(id); }} />
      </Drawer>
    </>
  );
}
