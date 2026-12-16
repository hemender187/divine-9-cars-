import { Link } from 'react-router-dom';
import { Alert, Badge, ButtonLink } from '@/components/ui';
import { getMonthly, getStats, listActivity, listCarsAdmin } from '@/api/admin';
import { formatPrice, timeAgo } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { Card, PageHeader, StatCard, useAsync } from './kit';

const SERIES = [
  { key: 'listed', label: 'Listed', color: '#22346F' },
  { key: 'approved', label: 'Approved', color: '#6B83C9' },
  { key: 'sold', label: 'Sold', color: '#A9B2C3' },
] as const;

function MonthlyChart({ data }: { data: { month: string; listed: number; approved: number; sold: number }[] }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.listed, d.approved, d.sold]));
  const H = 180, groupW = 100 / data.length;
  const label = (m: string) => new Date(m + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short' });
  const total = data.reduce((s, d) => s + d.listed, 0);
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-ink-muted">
        {SERIES.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</span>)}
      </div>
      <div className="relative" style={{ height: H }}>
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" role="img"
          aria-label={`Listings per month for the last ${data.length} months. ${total} listed in total.`}>
          {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="0" x2="100" y1={H - f * H} y2={H - f * H} stroke="#E2E6F1" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />)}
          {data.map((d, i) => SERIES.map((s, j) => {
            const v = d[s.key]; const h = (v / max) * (H - 8);
            const bw = groupW / 4.2;
            return <rect key={`${i}-${s.key}`} x={i * groupW + groupW * 0.12 + j * bw} y={H - h} width={bw * 0.9} height={Math.max(h, v ? 1 : 0)} fill={s.color} rx="0.4">
              <title>{`${label(d.month)}: ${v} ${s.label.toLowerCase()}`}</title></rect>;
          }))}
        </svg>
      </div>
      <div className="mt-2 grid text-center text-[11px] text-ink-muted" style={{ gridTemplateColumns: `repeat(${data.length}, 1fr)` }}>
        {data.map((d) => <span key={d.month}>{label(d.month)}</span>)}
      </div>
      <p className="mt-2 text-xs text-ink-muted">Max per month: {max}. Hover a bar for exact numbers.</p>
    </div>
  );
}

export default function Dashboard() {
  const { profile, can } = useAuth();
  const stats = useAsync(getStats, []);
  const monthly = useAsync(() => getMonthly(12), []);
  const activity = useAsync(() => listActivity(10), []);
  const pending = useAsync(() => listCarsAdmin({ status: 'pending', sort: 'oldest' }), []);
  const s = stats.data;

  return (
    <>
      <PageHeader title={`Welcome${profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}`} sub="Live numbers from your database."
        action={can('cars') && <ButtonLink to="/admin/cars/new">Add car</ButtonLink>} />
      {stats.error && <Alert kind="error" className="mb-4">{stats.error}</Alert>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total listed cars" value={s?.total_cars ?? '–'} to="/admin/cars" />
        <StatCard label="Active listings" value={s?.active ?? '–'} to="/admin/cars?status=approved" />
        <StatCard label="Pending approvals" value={s?.pending ?? '–'} to="/admin/approvals" tone="alert" />
        <StatCard label="Sold cars" value={s?.sold ?? '–'} to="/admin/cars?status=sold" />
        <StatCard label="Registered customers" value={s?.customers ?? '–'} hint={s ? `+${s.customers_30d} in 30 days` : undefined} to={can('customers') ? '/admin/customers' : undefined} />
        <StatCard label="New enquiries" value={s ? s.enquiries_new + s.finance_new : '–'} hint={s ? `${s.enquiries_open} open in total` : undefined} to="/admin/enquiries" tone="alert" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Monthly listing statistics">
          {monthly.error ? <Alert kind="error">{monthly.error}</Alert> : monthly.data ? <MonthlyChart data={monthly.data} /> : <div className="h-52 animate-pulse rounded-xl bg-surface-sunken" />}
        </Card>
        <Card title="Waiting for approval" action={<Link to="/admin/approvals" className="text-sm font-semibold text-link">Review all</Link>}>
          {pending.error && <Alert kind="error">{pending.error}</Alert>}
          {pending.data && pending.data.rows.length === 0 && <p className="text-sm text-ink-muted">Nothing waiting. New customer listings appear here.</p>}
          <ul className="flex flex-col divide-y divide-line">
            {pending.data?.rows.slice(0, 5).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0"><p className="truncate font-semibold">{c.year} {c.make} {c.model}</p><p className="text-xs text-ink-muted">{c.seller_name} · {c.city} · {timeAgo(c.created_at)}</p></div>
                <span className="font-semibold">{formatPrice(c.price)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Recent activity" className="mt-6">
        {activity.error && <Alert kind="error">{activity.error}</Alert>}
        {activity.data && activity.data.length === 0 && <p className="text-sm text-ink-muted">No activity yet. Sign-ups, listings, approvals and enquiries will show here.</p>}
        <ul className="flex flex-col divide-y divide-line">
          {activity.data?.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
              <div className="flex min-w-0 items-start gap-2.5">
                <Badge tone={a.action.startsWith('car') ? 'navy' : a.action.startsWith('enquiry') ? 'warning' : a.action.startsWith('website') ? 'gold' : 'neutral'} className="mt-0.5 flex-none capitalize">{a.action.split('.')[0]}</Badge>
                <span className="min-w-0">{a.summary}</span>
              </div>
              <time className="flex-none text-xs text-ink-muted" dateTime={a.created_at}>{timeAgo(a.created_at)}</time>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
