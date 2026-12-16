import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Bookmark, ChevronLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import clsx from 'clsx';
import { Alert, Button, Chip, Container, EmptyState, useSeo } from '@/components/ui';
import { CarGrid, CarGridSkeleton } from '@/components/cars/CarCard';
import { listCars, PAGE_SIZE } from '@/api/cars';
import { saveSearch } from '@/api/misc';
import { BODY_TYPES, BUDGETS, CITIES, FUELS, MAKES, MAKE_NAMES, OWNERSHIP, SORTS, TRANSMISSIONS } from '@/lib/constants';
import { slugify } from '@/lib/format';
import { friendlyError, isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import type { Car, CarFilters } from '@/lib/types';

const selCls = 'h-11 w-full rounded-lg border border-line-strong bg-white px-3 text-sm focus:outline-none focus:shadow-focus';

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="flex flex-col gap-2.5 border-0 p-0"><legend className="mb-2 text-sm font-semibold">{title}</legend>{children}</fieldset>;
}

export default function BuyCars({ condition: fixedCondition }: { condition?: 'new' | 'used' } = {}) {
  const params = useParams();
  const [sp, setSp] = useSearchParams();
  const { city: headerCity, setCity, notify } = useApp();
  const { user } = useAuth();
  const [result, setResult] = useState<{ cars: Car[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const routeMake = params.make ? MAKE_NAMES.find((m) => slugify(m) === params.make) : undefined;
  const filters: CarFilters = useMemo(() => ({
    q: sp.get('q') || undefined,
    make: routeMake || sp.get('make') || undefined,
    model: sp.get('model') || undefined,
    body: params.body || sp.get('body') || undefined,
    budget: params.budget || sp.get('budget') || undefined,
    minPrice: sp.get('minPrice') ? Number(sp.get('minPrice')) : undefined,
    maxPrice: sp.get('maxPrice') ? Number(sp.get('maxPrice')) : undefined,
    minYear: sp.get('minYear') ? Number(sp.get('minYear')) : undefined,
    maxKm: sp.get('maxKm') ? Number(sp.get('maxKm')) : undefined,
    fuel: sp.get('fuel') || undefined,
    transmission: sp.get('transmission') || undefined,
    ownership: sp.get('ownership') ? Number(sp.get('ownership')) : undefined,
    city: sp.get('city') || (headerCity !== 'All India' ? headerCity : undefined),
    condition: fixedCondition || (sp.get('condition') === 'new' || sp.get('condition') === 'used' ? sp.get('condition') as 'new' | 'used' : undefined),
    sort: sp.get('sort') || 'recent',
    page: Number(sp.get('page') || 1),
  }), [sp, params.body, params.budget, routeMake, headerCity, fixedCondition]);

  const bodyName = BODY_TYPES.find((b) => b.slug === filters.body)?.name;
  const budgetName = BUDGETS.find((b) => b.slug === filters.budget)?.label;
  const subject = [filters.make, filters.model].filter(Boolean).join(' ') || bodyName;
  const kind = filters.condition === 'new' ? 'New' : filters.condition === 'used' ? 'Used' : '';
  const title = `${kind ? `${kind} ` : ''}${subject ? `${subject} cars` : kind ? 'cars' : 'Cars'}${budgetName ? ` ${budgetName.replace(/^Under/, 'under').replace(/^Above/, 'above').replace(/^₹/, 'at ₹')}` : ''}${filters.city ? ` in ${filters.city}` : ''}`;
  useSeo(title, `Browse ${title.toLowerCase()} on THE DIVINE 9 CARS. Filter by price, year, fuel, transmission and more.`);

  useEffect(() => {
    let live = true;
    setResult(null); setError('');
    listCars(filters).then((r) => live && setResult(r)).catch((e) => live && (setError(friendlyError(e)), setResult({ cars: [], total: 0 })));
    return () => { live = false; };
  }, [filters]);

  function set(key: string, value: string | number | undefined) {
    const next = new URLSearchParams(sp);
    if (value === undefined || value === '') next.delete(key); else next.set(key, String(value));
    if (key === 'make') next.delete('model');
    if (key === 'city' && !value) setCity('All India');
    if (key !== 'page') next.delete('page');
    setSp(next);
  }
  function clearAll() { setCity('All India'); setSp(sp.get('q') ? new URLSearchParams({ q: sp.get('q')! }) : new URLSearchParams()); }

  async function onSaveSearch() {
    if (!user) { notify('Sign in to save searches.', 'info'); return; }
    try { await saveSearch(title.slice(0, 80), window.location.pathname + window.location.search); notify('Search saved to your dashboard'); }
    catch (e) { notify(friendlyError(e), 'error'); }
  }

  const pages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 1;
  const currentYear = new Date().getFullYear();
  const lockedMake = Boolean(routeMake), lockedBody = Boolean(params.body), lockedBudget = Boolean(params.budget);

  const active: [string, string][] = [];
  if (filters.q) active.push(['q', `“${filters.q}”`]);
  if (filters.make && !lockedMake) active.push(['make', filters.make]);
  if (filters.model) active.push(['model', filters.model]);
  if (filters.body && !lockedBody) active.push(['body', bodyName ?? filters.body]);
  if (filters.budget && !lockedBudget) active.push(['budget', budgetName ?? filters.budget]);
  if (filters.fuel) active.push(['fuel', filters.fuel]);
  if (filters.transmission) active.push(['transmission', filters.transmission]);
  if (filters.city) active.push(['city', filters.city]);

  const panel = (
    <div className="flex flex-col gap-6">
      {!lockedMake && (
        <Group title="Brand">
          <label className="sr-only" htmlFor="f-make">Brand</label>
          <select id="f-make" className={selCls} value={filters.make ?? ''} onChange={(e) => set('make', e.target.value)}>
            <option value="">All brands</option>{MAKE_NAMES.map((m) => <option key={m}>{m}</option>)}
          </select>
        </Group>
      )}
      {filters.make && MAKES[filters.make] && (
        <Group title="Model">
          <label className="sr-only" htmlFor="f-model">Model</label>
          <select id="f-model" className={selCls} value={filters.model ?? ''} onChange={(e) => set('model', e.target.value)}>
            <option value="">All models</option>{MAKES[filters.make].map((m) => <option key={m}>{m}</option>)}
          </select>
        </Group>
      )}
      {!lockedBody && (
        <Group title="Body type">
          <div className="flex flex-wrap gap-2">{BODY_TYPES.map((b) => <Chip key={b.slug} selected={filters.body === b.slug} onClick={() => set('body', filters.body === b.slug ? '' : b.slug)}>{b.name}</Chip>)}</div>
        </Group>
      )}
      {!lockedBudget && (
        <Group title="Budget">
          <div className="flex flex-wrap gap-2">{BUDGETS.map((b) => <Chip key={b.slug} selected={filters.budget === b.slug} onClick={() => set('budget', filters.budget === b.slug ? '' : b.slug)}>{b.label}</Chip>)}</div>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <label className="text-xs text-ink-muted">Min (₹)<input inputMode="numeric" className={selCls} defaultValue={filters.minPrice ?? ''} onBlur={(e) => set('minPrice', e.target.value.replace(/\D/g, ''))} placeholder="0" /></label>
            <label className="text-xs text-ink-muted">Max (₹)<input inputMode="numeric" className={selCls} defaultValue={filters.maxPrice ?? ''} onBlur={(e) => set('maxPrice', e.target.value.replace(/\D/g, ''))} placeholder="Any" /></label>
          </div>
        </Group>
      )}
      <Group title="Model year (from)">
        <select className={selCls} aria-label="Minimum model year" value={filters.minYear ?? ''} onChange={(e) => set('minYear', e.target.value)}>
          <option value="">Any year</option>{Array.from({ length: 16 }, (_, i) => currentYear - i).map((y) => <option key={y} value={y}>{y} or newer</option>)}
        </select>
      </Group>
      <Group title="Kilometres driven">
        <select className={selCls} aria-label="Maximum kilometres" value={filters.maxKm ?? ''} onChange={(e) => set('maxKm', e.target.value)}>
          <option value="">Any</option>{[10000, 30000, 50000, 75000, 100000, 150000].map((k) => <option key={k} value={k}>Under {k.toLocaleString('en-IN')} km</option>)}
        </select>
      </Group>
      <Group title="Fuel type">
        <div className="flex flex-wrap gap-2">{FUELS.map((f) => <Chip key={f} selected={filters.fuel === f} onClick={() => set('fuel', filters.fuel === f ? '' : f)}>{f}</Chip>)}</div>
      </Group>
      <Group title="Transmission">
        <div className="flex flex-wrap gap-2">{TRANSMISSIONS.map((t) => <Chip key={t} selected={filters.transmission === t} onClick={() => set('transmission', filters.transmission === t ? '' : t)}>{t}</Chip>)}</div>
      </Group>
      {!fixedCondition && (
        <Group title="Condition">
          <div className="flex flex-wrap gap-2">{(['new', 'used'] as const).map((c) => <Chip key={c} selected={filters.condition === c} onClick={() => set('condition', filters.condition === c ? '' : c)}>{c === 'new' ? 'New' : 'Used'}</Chip>)}</div>
        </Group>
      )}
      <Group title="Ownership">
        <select className={selCls} aria-label="Ownership" value={filters.ownership ?? ''} onChange={(e) => set('ownership', e.target.value)}>
          <option value="">Any</option>{OWNERSHIP.slice(0, 3).map((o) => <option key={o.value} value={o.value}>{o.value === 1 ? '1st owner only' : `Up to ${o.label}`}</option>)}
        </select>
      </Group>
      <Group title="City">
        <select className={selCls} aria-label="City" value={filters.city ?? ''} onChange={(e) => set('city', e.target.value)}>
          <option value="">All India</option>{CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Group>
    </div>
  );

  return (
    <Container className="py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-[13px] text-ink-muted">
        <Link to="/" className="text-link">Home</Link> › <Link to="/cars" className="text-link">Used cars</Link>
        {routeMake && <> › <Link to="/brands" className="text-link">Brands</Link> › {routeMake}</>}
        {bodyName && lockedBody && <> › {bodyName}</>}{budgetName && lockedBudget && <> › {budgetName}</>}
      </nav>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-1 text-[15px] text-ink-muted">{result ? `${result.total.toLocaleString('en-IN')} car${result.total === 1 ? '' : 's'} found` : 'Searching…'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSupabaseConfigured && <Button variant="ghost" size="sm" onClick={onSaveSearch}><Bookmark className="h-4 w-4" aria-hidden />Save search</Button>}
          <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setShowFilters(true)}><SlidersHorizontal className="h-4 w-4" aria-hidden />Filters</Button>
          <label htmlFor="sort" className="text-sm font-semibold">Sort</label>
          <select id="sort" className={clsx(selCls, 'w-auto')} value={filters.sort} onChange={(e) => set('sort', e.target.value)}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {active.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {active.map(([k, label]) => (
            <button key={k} type="button" onClick={() => set(k, '')} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-navy px-3 text-[13px] font-medium text-white">
              {label}<X className="h-3.5 w-3.5" aria-label={`Remove ${label} filter`} />
            </button>
          ))}
          <button type="button" onClick={clearAll} className="px-2 text-sm font-semibold text-link">Clear all</button>
        </div>
      )}

      <div className="flex gap-6">
        <aside aria-label="Filters" className="hidden w-[280px] flex-none self-start rounded-card border border-line bg-white p-5 lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
          <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-bold">Filters</h2><button type="button" onClick={clearAll} className="text-sm font-semibold text-link">Clear all</button></div>
          {panel}
        </aside>

        {showFilters && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
            <button type="button" className="absolute inset-0 bg-navy/60" aria-label="Close filters" onClick={() => setShowFilters(false)} />
            <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-card bg-white p-5">
              <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-bold">Filters</h2><button type="button" onClick={() => setShowFilters(false)} className="grid h-11 w-11 place-items-center" aria-label="Close filters"><X className="h-6 w-6" aria-hidden /></button></div>
              {panel}
              <Button className="mt-6 w-full" onClick={() => setShowFilters(false)}>Show {result?.total ?? ''} cars</Button>
            </div>
          </div>
        )}

        <section aria-label="Results" className="min-w-0 flex-1">
          {result?.cars.some((c) => c.is_demo) && <Alert kind="warning" className="mb-4">Demo inventory — these sample cars are badged and are not for sale.</Alert>}
          {error && <Alert kind="error" className="mb-4">{error}</Alert>}
          {!result ? <CarGridSkeleton n={6} /> : result.cars.length === 0 ? (
            <EmptyState title="No cars match these filters" body="Try widening your budget, another brand, or remove a filter." action={<Button variant="outline" onClick={clearAll}>Clear filters</Button>} />
          ) : (
            <>
              <div className="[&>div]:xl:grid-cols-3"><CarGrid cars={result.cars} /></div>
              {pages > 1 && (
                <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-2">
                  <Button variant="outline" size="sm" disabled={filters.page! <= 1} onClick={() => set('page', filters.page! - 1)}><ChevronLeft className="h-4 w-4" aria-hidden />Previous</Button>
                  <span className="px-3 text-sm text-ink-muted">Page {filters.page} of {pages}</span>
                  <Button variant="outline" size="sm" disabled={filters.page! >= pages} onClick={() => set('page', filters.page! + 1)}>Next<ChevronRight className="h-4 w-4" aria-hidden /></Button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </Container>
  );
}
