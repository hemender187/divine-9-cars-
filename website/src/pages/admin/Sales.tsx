import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { MessageCircle, Phone } from 'lucide-react';
import { Alert, ButtonLink } from '@/components/ui';
import { OPEN_STAGES, SOURCES, STAGES, TEMPS, listLeads, listStaff, waLink, waTemplates, type Lead } from '@/api/crm';
import { formatPrice } from '@/lib/format';
import { Card, PageHeader, useAsync } from './kit';
import { FollowChip, followState, leadCar } from './Crm';

const NAVY = '#22346F';
type Period = '7' | '30' | 'month' | 'all';
const PERIODS: { v: Period; label: string }[] = [{ v: '7', label: 'Last 7 days' }, { v: '30', label: 'Last 30 days' }, { v: 'month', label: 'This month' }, { v: 'all', label: 'All time' }];
function periodStart(p: Period) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (p === '7') d.setDate(d.getDate() - 6);
  else if (p === '30') d.setDate(d.getDate() - 29);
  else if (p === 'month') d.setDate(1);
  else return 0;
  return d.getTime();
}

function Kpi({ label, value, hint, tone, to }: { label: string; value: string | number; hint?: string; tone?: 'good' | 'alert'; to?: string }) {
  const body = (
    <>
      <p className="text-[13px] font-medium text-ink-muted">{label}</p>
      <p className={clsx('mt-1 text-3xl font-extrabold tracking-tight', tone === 'alert' && Number(value) > 0 ? 'text-danger' : tone === 'good' ? 'text-[#15803D]' : 'text-ink')}>{typeof value === 'number' ? value.toLocaleString('en-IN') : value}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </>
  );
  const cls = 'block rounded-card border border-line bg-white p-5';
  return to ? <Link to={to} className={clsx(cls, 'transition hover:shadow-card-hover')}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** Horizontal bars, one hue; value printed in text ink at the end. */
function HBars({ rows, format = (n: number) => n.toLocaleString('en-IN') }: { rows: { label: string; value: number; sub?: string; color?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-sm" title={`${r.label}: ${format(r.value)}${r.sub ? ` (${r.sub})` : ''}`}>
          <span className="truncate text-ink-muted">{r.label}</span>
          <span className="h-3 rounded-r bg-surface-sunken"><span className="block h-3 rounded-r transition-[width] duration-700" style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? NAVY, minWidth: r.value ? 4 : 0 }} /></span>
          <span className="min-w-[2.5rem] text-right font-semibold tabular-nums">{format(r.value)}{r.sub && <span className="ml-1 text-xs font-normal text-ink-muted">{r.sub}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

/** New leads per day, last 30 days — column chart with hover. */
function DailyChart({ leads }: { leads: Lead[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const days = useMemo(() => {
    const out: { d: Date; n: number }[] = [];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (let i = 29; i >= 0; i--) { const d = new Date(today); d.setDate(d.getDate() - i); out.push({ d, n: 0 }); }
    const first = out[0].d.getTime();
    for (const l of leads) { const t = new Date(l.created_at).getTime(); if (t >= first) { const i = Math.floor((t - first) / 86400000); if (out[i]) out[i].n++; } }
    return out;
  }, [leads]);
  const max = Math.max(1, ...days.map((d) => d.n));
  const total = days.reduce((s, d) => s + d.n, 0);
  const fmt = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return (
    <div>
      <p className="mb-3 text-sm text-ink-muted"><b className="text-ink">{total}</b> new leads in the last 30 days{total > 0 && <> · busiest day had {max}</>}</p>
      <div className="relative flex h-44 items-end gap-[2px] border-b border-line" role="img" aria-label={`New leads per day for the last 30 days, ${total} in total`} onMouseLeave={() => setHover(null)}>
        {days.map((d, i) => (
          <div key={i} className="group relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
            <div className="w-full rounded-t-[4px] transition-colors" style={{ height: `${(d.n / max) * 100}%`, minHeight: d.n ? 3 : 0, background: hover === i ? '#3F5AB0' : NAVY }} />
          </div>
        ))}
        {hover !== null && (
          <div className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white shadow-pop" style={{ left: `${((hover + 0.5) / days.length) * 100}%` }}>
            {fmt(days[hover].d)}: <b>{days[hover].n}</b> lead{days[hover].n === 1 ? '' : 's'}
          </div>
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-ink-muted"><span>{fmt(days[0].d)}</span><span>{fmt(days[14].d)}</span><span>Today</span></div>
    </div>
  );
}

export default function Sales() {
  const leads = useAsync(listLeads, []);
  const staff = useAsync(listStaff, []);
  const [period, setPeriod] = useState<Period>('month');
  const all = leads.data ?? [];

  const m = useMemo(() => {
    const from = periodStart(period);
    const inP = all.filter((l) => new Date(l.created_at).getTime() >= from);
    const closedInP = all.filter((l) => l.closed_at && new Date(l.closed_at).getTime() >= from);
    const won = closedInP.filter((l) => l.stage === 'won');
    const lost = closedInP.filter((l) => l.stage === 'lost');
    const open = all.filter((l) => OPEN_STAGES.includes(l.stage ?? 'new'));
    const due = open.filter((l) => l.next_follow_up && followState(l.next_follow_up) !== 'later');
    const overdue = due.filter((l) => followState(l.next_follow_up) === 'overdue');
    const untouched = open.filter((l) => (l.stage ?? 'new') === 'new' && Date.now() - new Date(l.created_at).getTime() > 86400000);
    return {
      inP, won, lost, open, due, overdue, untouched,
      revenue: won.reduce((s, l) => s + (l.deal_value ?? 0), 0),
      pipeline: open.reduce((s, l) => s + (l.budget ?? 0), 0),
      conv: won.length + lost.length ? Math.round((won.length / (won.length + lost.length)) * 100) : null,
      hot: open.filter((l) => l.temperature === 'hot'),
    };
  }, [all, period]);

  const funnel = STAGES.map((s) => ({ label: s.label, value: m.inP.filter((l) => (l.stage ?? 'new') === s.value).length, color: s.color }));
  const sources = SOURCES.map((s) => ({ label: s.label, value: m.inP.filter((l) => l.source === s.value).length })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const temps = TEMPS.map((t) => ({ label: t.label, value: m.open.filter((l) => l.temperature === t.value).length, color: t.dot }));
  const team = [...(staff.data ?? []).map((s) => ({ id: s.id as string | null, name: s.full_name || s.email || 'Staff' })), { id: null, name: 'Not assigned' }]
    .map((p) => {
      const mine = m.inP.filter((l) => (l.assigned_to ?? null) === p.id);
      const w = m.won.filter((l) => (l.assigned_to ?? null) === p.id);
      return { ...p, leads: mine.length, won: w.length, revenue: w.reduce((s, l) => s + (l.deal_value ?? 0), 0), open: m.open.filter((l) => (l.assigned_to ?? null) === p.id).length };
    }).filter((r) => r.leads || r.open || r.won);
  const todayList = [...m.due].sort((a, b) => new Date(a.next_follow_up!).getTime() - new Date(b.next_follow_up!).getTime()).slice(0, 8);

  return (
    <>
      <PageHeader title="Sales dashboard" sub="Leads, follow-ups and sales at a glance. Numbers update live from your CRM."
        action={<ButtonLink to="/admin/crm">Open CRM</ButtonLink>} />
      {leads.error && <Alert kind="error" className="mb-4">{leads.error}</Alert>}

      <div className="mb-5 flex flex-wrap gap-1 rounded-xl border border-line bg-white p-1 sm:w-fit" role="group" aria-label="Period">
        {PERIODS.map((p) => (
          <button key={p.v} type="button" aria-pressed={period === p.v} onClick={() => setPeriod(p.v)}
            className={clsx('h-9 rounded-lg px-3 text-sm font-semibold', period === p.v ? 'bg-navy text-white' : 'hover:bg-surface-sunken')}>{p.label}</button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="New leads" value={leads.data ? m.inP.length : '–'} hint={PERIODS.find((p) => p.v === period)?.label} />
        <Kpi label="Follow-ups due" value={leads.data ? m.due.length : '–'} hint={m.overdue.length ? `${m.overdue.length} overdue` : 'Today and overdue'} tone="alert" to="/admin/crm" />
        <Kpi label="Hot leads open" value={leads.data ? m.hot.length : '–'} hint={`${m.open.length} open leads in total`} />
        <Kpi label="Cars sold" value={leads.data ? m.won.length : '–'} hint={m.revenue ? `${formatPrice(m.revenue)} in sales` : 'Mark leads as Won'} tone="good" />
        <Kpi label="Win rate" value={m.conv === null ? '–' : `${m.conv}%`} hint={`${m.won.length} won · ${m.lost.length} lost`} />
        <Kpi label="Open pipeline" value={m.pipeline ? formatPrice(m.pipeline) : '–'} hint="Total budget of open leads" />
      </div>

      {m.untouched.length > 0 && (
        <Alert kind="warning" className="mt-5">{m.untouched.length} new lead{m.untouched.length === 1 ? ' has' : 's have'} waited more than a day without a reply. <Link to="/admin/crm" className="font-semibold underline">Contact them now</Link>.</Alert>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card title="New leads per day">{leads.data ? <DailyChart leads={all} /> : <div className="h-52 animate-pulse rounded-xl bg-surface-sunken" />}</Card>
        <Card title="Follow-ups today" action={<Link to="/admin/crm" className="text-sm font-semibold text-link">See all</Link>}>
          {todayList.length === 0 && <p className="text-sm text-ink-muted">Nothing due. Nice work!</p>}
          <ul className="flex flex-col divide-y divide-line">
            {todayList.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <Link to={`/admin/crm?lead=${l.id}`} className="min-w-0"><p className="truncate font-semibold">{l.name}</p><p className="truncate text-xs text-ink-muted">{leadCar(l) || l.phone}</p><FollowChip iso={l.next_follow_up} /></Link>
                <div className="flex flex-none gap-1.5">
                  <a href={`tel:${l.phone}`} aria-label={`Call ${l.name}`} className="grid h-8 w-8 place-items-center rounded-lg border border-line-strong"><Phone className="h-3.5 w-3.5" /></a>
                  <a href={waLink(l.phone, waTemplates(l)[3].text)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${l.name}`} className="grid h-8 w-8 place-items-center rounded-lg border border-line-strong text-[#16A34A]"><MessageCircle className="h-3.5 w-3.5" /></a>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Where leads are now"><HBars rows={funnel} /><p className="mt-3 text-xs text-ink-muted">Leads created in this period, by current stage.</p></Card>
        <Card title="Where leads come from">{sources.length ? <HBars rows={sources} /> : <p className="text-sm text-ink-muted">No leads in this period.</p>}</Card>
        <Card title="Open leads by temperature"><HBars rows={temps} /></Card>
      </div>

      <Card title="Team performance" className="mt-6">
        {team.length === 0 ? <p className="text-sm text-ink-muted">Assign leads to staff in the CRM to see who is closing deals.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="text-left text-[12px] uppercase tracking-wide text-ink-muted"><th className="py-2">Person</th><th>New leads</th><th>Open now</th><th>Sold</th><th>Sales value</th></tr></thead>
              <tbody>{team.map((r) => (
                <tr key={r.id ?? 'none'} className="border-t border-line"><td className="py-2.5 font-semibold">{r.name}</td><td className="tabular-nums">{r.leads}</td><td className="tabular-nums">{r.open}</td><td className="tabular-nums">{r.won}</td><td className="tabular-nums">{r.revenue ? formatPrice(r.revenue) : '—'}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
