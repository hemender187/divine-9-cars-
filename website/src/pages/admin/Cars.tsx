import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pencil, Star, Trash2 } from 'lucide-react';
import { ReportButton } from '@/components/cars/ReportButton';
import clsx from 'clsx';
import { Alert, Badge, Button, ButtonLink, STATUS_META } from '@/components/ui';
import { CarPhoto } from '@/components/cars/CarCard';
import { deleteCarAdmin, listCarsAdmin, listPriceCategoriesAdmin, setCarFeatured, setCarPrice, setCarStatusAdmin, type CarQuery } from '@/api/admin';
import { BODY_TYPES, FUELS, MAKE_NAMES } from '@/lib/constants';
import { formatINR, formatKm, timeAgo } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import type { Car, CarStatus } from '@/lib/types';
import { ConfirmDialog, FilterSelect, LoadingRows, PageHeader, Pagination, SearchBox, TableShell, td, th, useAsync, useDebounced } from './kit';

const STATUSES: CarStatus[] = ['draft', 'pending', 'approved', 'paused', 'rejected', 'sold'];

function PriceCell({ car, onSaved }: { car: Car; onSaved: () => void }) {
  const { notify } = useApp();
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState(String(car.price));
  const [busy, setBusy] = useState(false);
  async function save() {
    const n = Number(val);
    if (!Number.isInteger(n) || n < 10000 || n > 500000000) { notify('Price must be between ₹10,000 and ₹50 crore', 'error'); return; }
    if (n === car.price) { setEdit(false); return; }
    setBusy(true);
    try { await setCarPrice(car.id, n); notify('Price updated'); setEdit(false); onSaved(); }
    catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(false); }
  }
  if (!edit) return <button type="button" onClick={() => setEdit(true)} className="font-semibold hover:text-link" title="Change price">{formatINR(car.price)}</button>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="flex items-center gap-1">
      <label className="sr-only" htmlFor={`p-${car.id}`}>Price in rupees</label>
      <input id={`p-${car.id}`} autoFocus inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value.replace(/\D/g, ''))}
        onKeyDown={(e) => e.key === 'Escape' && setEdit(false)} className="h-9 w-28 rounded-lg border border-line-strong px-2 text-sm" />
      <Button size="sm" type="submit" loading={busy}>Save</Button>
    </form>
  );
}

export default function Cars() {
  const { notify } = useApp();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const dq = useDebounced(q);
  const status = (sp.get('status') ?? '') as CarStatus | '';
  const make = sp.get('make') ?? '', body = sp.get('body') ?? '', fuel = sp.get('fuel') ?? '', cat = sp.get('cat') ?? '';
  const sort = (sp.get('sort') ?? 'recent') as CarQuery['sort'];
  const featured = sp.get('featured') === '1';
  const page = Number(sp.get('page') ?? 1) || 1;
  const cats = useAsync(listPriceCategoriesAdmin, []);
  const pc = cats.data?.find((c) => c.slug === cat);

  function set(k: string, v: string) {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v); else n.delete(k);
    if (k !== 'page') n.delete('page');
    setSp(n, { replace: true });
  }
  useEffect(() => { if ((sp.get('q') ?? '') !== dq) set('q', dq); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [dq]);

  const list = useAsync(() => listCarsAdmin({ q: dq, status, make, body, fuel, featured, sort, page,
    minPrice: pc?.min_price, maxPrice: pc?.max_price ?? undefined }), [dq, status, make, body, fuel, featured, sort, page, pc?.id]);
  const [del, setDel] = useState<Car | null>(null);
  const [busy, setBusy] = useState(false);

  async function act(fn: () => Promise<void>, ok: string) {
    try { await fn(); notify(ok); list.reload(); } catch (e) { notify(friendlyError(e), 'error'); }
  }

  return (
    <>
      <PageHeader title="Cars" sub="Every listing in the database, including customer listings." action={<ButtonLink to="/admin/cars/new">Add car</ButtonLink>} />
      <div className="rounded-card border border-line bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <SearchBox value={q} onChange={setQ} placeholder="Search make, model, city, seller" />
          <FilterSelect label="Status" value={status} onChange={(v) => set('status', v)}>
            <option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </FilterSelect>
          <FilterSelect label="Category" value={cat} onChange={(v) => set('cat', v)}>
            <option value="">All price categories</option>{cats.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </FilterSelect>
          <FilterSelect label="Brand" value={make} onChange={(v) => set('make', v)}>
            <option value="">All brands</option>{MAKE_NAMES.map((m) => <option key={m}>{m}</option>)}
          </FilterSelect>
          <FilterSelect label="Body type" value={body} onChange={(v) => set('body', v)}>
            <option value="">All body types</option>{BODY_TYPES.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
          </FilterSelect>
          <FilterSelect label="Fuel" value={fuel} onChange={(v) => set('fuel', v)}>
            <option value="">All fuels</option>{FUELS.map((f) => <option key={f}>{f}</option>)}
          </FilterSelect>
          <FilterSelect label="Sort" value={sort ?? 'recent'} onChange={(v) => set('sort', v === 'recent' ? '' : v)}>
            <option value="recent">Newest first</option><option value="oldest">Oldest first</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
          </FilterSelect>
          <label className="flex h-10 items-center gap-2 px-1 text-sm font-medium"><input type="checkbox" checked={featured} onChange={(e) => set('featured', e.target.checked ? '1' : '')} />Featured only</label>
        </div>
        {list.error && <Alert kind="error" className="m-4">{list.error}</Alert>}
        <TableShell minWidth={980}>
          <thead><tr><th className={th}>Car</th><th className={th}>Price</th><th className={th}>Status</th><th className={th}>Seller</th><th className={th}>Added</th><th className={th}><span className="sr-only">Featured</span></th><th className={clsx(th, 'text-right')}>Actions</th></tr></thead>
          <tbody>
            {list.loading && !list.data ? <LoadingRows cols={7} /> : list.data?.rows.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-12 text-center text-ink-muted">No cars match these filters.</td></tr>
            ) : list.data?.rows.map((c) => (
              <tr key={c.id} className={clsx('border-t border-line', list.loading && 'opacity-60')}>
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-16 flex-none overflow-hidden rounded-lg bg-surface-sunken"><CarPhoto car={c} /></div>
                    <div className="min-w-0">
                      <Link to={`/admin/cars/${c.id}`} className="font-semibold hover:text-link">{c.year} {c.make} {c.model}</Link>
                      <p className="truncate text-xs text-ink-muted">{c.variant} · {formatKm(c.km)} · {c.fuel} · {c.city}</p>
                    </div>
                  </div>
                </td>
                <td className={td}><PriceCell car={c} onSaved={list.reload} /></td>
                <td className={td}>
                  <label className="sr-only" htmlFor={`s-${c.id}`}>Status</label>
                  <select id={`s-${c.id}`} value={c.status} className="h-9 rounded-lg border border-line-strong bg-white px-2 text-sm"
                    onChange={(e) => act(() => setCarStatusAdmin(c.id, e.target.value as CarStatus), `Status changed to ${STATUS_META[e.target.value].label}`)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
                  </select>
                </td>
                <td className={td}><span className="text-sm">{c.seller_name}</span></td>
                <td className={td}><span className="text-xs text-ink-muted">{timeAgo(c.created_at)}</span></td>
                <td className={td}>
                  <button type="button" aria-pressed={c.is_featured} aria-label={c.is_featured ? 'Remove from featured' : 'Feature on homepage'}
                    title={c.is_featured ? 'Featured on homepage' : 'Feature on homepage'}
                    onClick={() => act(() => setCarFeatured(c.id, !c.is_featured), c.is_featured ? 'Removed from featured' : 'Featured on homepage')}
                    className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface-sunken">
                    <Star className={clsx('h-5 w-5', c.is_featured ? 'fill-navy text-navy' : 'text-ink-muted')} />
                  </button>
                </td>
                <td className={clsx(td, 'whitespace-nowrap text-right')}>
                  {c.status !== 'sold' && <Button size="sm" variant="ghost" onClick={() => act(() => setCarStatusAdmin(c.id, 'sold'), 'Marked as sold')}>Mark sold</Button>}
                  <ReportButton carId={c.id} label="" variant="ghost" />
                  <ButtonLink size="sm" variant="ghost" to={`/admin/cars/${c.id}`} aria-label={`Edit ${c.make} ${c.model}`}><Pencil className="h-4 w-4" /></ButtonLink>
                  <Button size="sm" variant="ghost" className="text-danger" aria-label={`Delete ${c.make} ${c.model}`} onClick={() => setDel(c)}><Trash2 className="h-4 w-4" /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
        <Pagination page={page} total={list.data?.total ?? 0} onPage={(p) => set('page', String(p))} />
      </div>
      {status === '' && list.data && <p className="mt-3 text-xs text-ink-muted"><Badge tone="success">Live</Badge> cars are the only ones visible on the public website.</p>}

      <ConfirmDialog open={!!del} busy={busy} title="Delete this car?" onClose={() => setDel(null)}
        body={del && <>“{del.year} {del.make} {del.model}” and its {del.car_images?.length ?? 0} photos will be removed permanently. Enquiries keep their history without the car link.</>}
        onConfirm={async () => {
          if (!del) return; setBusy(true);
          try { await deleteCarAdmin(del); notify('Car deleted'); setDel(null); list.reload(); }
          catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(false); }
        }} />
    </>
  );
}
