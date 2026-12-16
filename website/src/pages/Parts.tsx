import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Minus, Package, Plus, Search, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, ButtonLink, Chip, Container, EmptyState, Input, Spinner, Textarea, useSeo } from '@/components/ui';
import { getPart, listParts, sendPartsEnquiry } from '@/api/misc';
import { PART_CATEGORIES } from '@/lib/constants';
import { formatINR } from '@/lib/format';
import { enquirySchema, fieldErrors } from '@/lib/validation';
import { friendlyError, isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import type { CarPart } from '@/lib/types';

const STOCK: Record<CarPart['stock_status'], { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  in_stock: { label: 'In stock', tone: 'success' }, low_stock: { label: 'Low stock', tone: 'warning' },
  out_of_stock: { label: 'Out of stock', tone: 'danger' }, on_request: { label: 'On request', tone: 'neutral' },
};
const catName = (slug: string) => PART_CATEGORIES.find((c) => c.slug === slug)?.name ?? slug;

function PartImage({ part, className = '' }: { part: CarPart; className?: string }) {
  return part.image_url
    ? <img src={part.image_url} alt={part.name} loading="lazy" className={`h-full w-full object-cover ${className}`} />
    : <div className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-sunken text-navy-2 ${className}`}><Package className="h-10 w-10" aria-hidden /><span className="text-xs font-semibold text-ink-muted">{part.is_demo ? 'Demo product' : 'Image coming soon'}</span></div>;
}

function PartCard({ part }: { part: CarPart }) {
  const { addToCart } = useApp();
  return (
    <article className="relative flex flex-col overflow-hidden rounded-card border border-line bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover">
      <div className="relative aspect-[4/3]"><PartImage part={part} />{part.is_demo && <Badge tone="warning" className="absolute left-3 top-3">Demo product</Badge>}</div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-gold-ink">{catName(part.category_slug)}</p>
        <h3 className="font-semibold"><Link to={`/parts/${part.id}`} className="after:absolute after:inset-0">{part.name}</Link></h3>
        {part.compatible_with && <p className="text-[13px] text-ink-muted">Fits: {part.compatible_with}</p>}
        <div className="mt-auto flex items-center justify-between pt-3">
          <p className="text-xl font-extrabold">{formatINR(part.price)}</p>
          <Badge tone={STOCK[part.stock_status].tone}>{STOCK[part.stock_status].label}</Badge>
        </div>
        <Button size="sm" variant="outline" className="relative z-10 mt-2" disabled={part.is_demo || part.stock_status === 'out_of_stock'} onClick={() => addToCart(part)}>
          {part.is_demo ? 'Demo — not for sale' : 'Add to enquiry'}
        </Button>
      </div>
    </article>
  );
}

function PartsList() {
  useSeo('Car parts & accessories', 'Engine parts, accessories, tyres, batteries, lighting, brakes, suspension, infotainment and car care.');
  const [sp, setSp] = useSearchParams();
  const [parts, setParts] = useState<CarPart[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState(sp.get('q') ?? '');
  const category = sp.get('category') ?? '';
  const maxPrice = Number(sp.get('max')) || undefined;
  const sort = sp.get('sort') ?? 'recent';

  useEffect(() => {
    let live = true; setParts(null); setError('');
    listParts({ q: sp.get('q') ?? undefined, category: category || undefined, maxPrice, sort }).then((p) => live && setParts(p)).catch((e) => live && (setError(friendlyError(e)), setParts([])));
    return () => { live = false; };
  }, [sp, category, maxPrice, sort]);

  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n); };

  return (
    <Container className="py-10">
      <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.12em] text-gold-ink">Car parts marketplace</p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{category ? catName(category) : 'Car parts & accessories'}</h1>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <form role="search" onSubmit={(e) => { e.preventDefault(); set('q', q.trim()); }} className="flex h-11 min-w-[260px] flex-1 items-center gap-2 rounded-full border border-line-strong bg-white px-4 focus-within:shadow-focus">
          <Search className="h-5 w-5 text-ink-muted" aria-hidden /><label htmlFor="pq" className="sr-only">Search parts</label>
          <input id="pq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search parts or your car model" className="flex-1 bg-transparent focus:outline-none" />
        </form>
        <label className="flex items-center gap-2 text-sm font-semibold">Max price
          <select value={maxPrice ?? ''} onChange={(e) => set('max', e.target.value)} className="h-11 rounded-lg border border-line-strong bg-white px-3 font-normal">
            <option value="">Any</option>{[1000, 2500, 5000, 10000, 25000].map((p) => <option key={p} value={p}>Up to {formatINR(p)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">Sort
          <select value={sort} onChange={(e) => set('sort', e.target.value)} className="h-11 rounded-lg border border-line-strong bg-white px-3 font-normal">
            <option value="recent">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
          </select>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Chip selected={!category} onClick={() => set('category', '')}>All</Chip>
        {PART_CATEGORIES.map((c) => <Chip key={c.slug} selected={category === c.slug} onClick={() => set('category', c.slug)}>{c.name}</Chip>)}
      </div>
      {parts?.some((p) => p.is_demo) && <Alert kind="warning" className="mt-6">Demo catalogue — these sample products show how the parts marketplace works and are not real inventory.</Alert>}
      {error && <Alert kind="error" className="mt-6">{error}</Alert>}
      <div className="mt-6">
        {!parts ? <Spinner /> : parts.length === 0 ? <EmptyState title="No parts found" body="Try another category or search term." /> : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{parts.map((p) => <PartCard key={p.id} part={p} />)}</div>
        )}
      </div>
    </Container>
  );
}

function PartDetail() {
  const { id = '' } = useParams();
  const { addToCart } = useApp();
  const [part, setPart] = useState<CarPart | null | undefined>(undefined);
  const [qty, setQty] = useState(1);
  useEffect(() => { getPart(id).then(setPart).catch(() => setPart(null)); }, [id]);
  useSeo(part ? part.name : 'Part');
  if (part === undefined) return <Spinner />;
  if (!part) return <Container className="py-16"><EmptyState title="Part not found" action={<ButtonLink to="/parts" variant="outline">Back to parts</ButtonLink>} /></Container>;
  return (
    <Container className="py-10">
      <nav aria-label="Breadcrumb" className="mb-4 text-[13px] text-ink-muted"><Link to="/parts" className="text-link">Car parts</Link> › <Link to={`/parts?category=${part.category_slug}`} className="text-link">{catName(part.category_slug)}</Link> › {part.name}</nav>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="aspect-[4/3] overflow-hidden rounded-card border border-line"><PartImage part={part} /></div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">{part.is_demo && <Badge tone="warning">Demo product</Badge>}<Badge tone={STOCK[part.stock_status].tone}>{STOCK[part.stock_status].label}</Badge></div>
          <h1 className="text-3xl font-bold tracking-tight">{part.name}</h1>
          <p className="text-3xl font-extrabold">{formatINR(part.price)}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-muted">Category</dt><dd className="font-semibold">{catName(part.category_slug)}</dd>
            {part.brand && <><dt className="text-ink-muted">Brand</dt><dd className="font-semibold">{part.brand}</dd></>}
            {part.compatible_with && <><dt className="text-ink-muted">Compatible with</dt><dd className="font-semibold">{part.compatible_with}</dd></>}
          </dl>
          <p className="leading-7 text-ink-muted">{part.description}</p>
          {!part.is_demo && part.stock_status !== 'out_of_stock' && (
            <div className="flex items-center gap-3">
              <div className="flex items-center rounded-xl border border-line-strong">
                <button type="button" className="grid h-11 w-11 place-items-center" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity"><Minus className="h-4 w-4" aria-hidden /></button>
                <span className="w-8 text-center font-semibold" aria-live="polite">{qty}</span>
                <button type="button" className="grid h-11 w-11 place-items-center" onClick={() => setQty((q) => Math.min(99, q + 1))} aria-label="Increase quantity"><Plus className="h-4 w-4" aria-hidden /></button>
              </div>
              <Button size="lg" onClick={() => addToCart(part, qty)}>Add to enquiry</Button>
            </div>
          )}
          <Alert kind="info">Online payment is not enabled yet. Add parts to your enquiry list and our team will confirm price, availability and fitting.</Alert>
        </div>
      </div>
    </Container>
  );
}

function PartsEnquiry() {
  useSeo('Parts enquiry');
  const { cart, updateQty, clearCart } = useApp();
  const { user, profile } = useAuth();
  const [f, setF] = useState({ name: profile?.full_name ?? '', phone: profile?.phone ?? '', email: user?.email ?? '', message: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [msg, setMsg] = useState('');
  const total = cart.reduce((n, i) => n + i.qty * i.part.price, 0);

  async function submit(e: FormEvent) {
    e.preventDefault(); setMsg('');
    const p = enquirySchema.safeParse(f);
    if (!p.success) { setErrors(fieldErrors(p.error)); return; }
    setErrors({}); setState('busy');
    try {
      await sendPartsEnquiry({ ...p.data, email: p.data.email || undefined, items: cart.map((i) => ({ part_id: i.part.id, name: i.part.name, qty: i.qty, price: i.part.price })) });
      clearCart(); setState('sent');
    } catch (err) { setMsg(friendlyError(err)); setState('idle'); }
  }

  if (state === 'sent') return <Container className="py-16"><Alert kind="success" title="Enquiry sent">Our parts team will contact you to confirm availability, price and delivery or fitting.</Alert></Container>;
  return (
    <Container className="py-10">
      <h1 className="text-3xl font-bold tracking-tight">Your parts enquiry</h1>
      {cart.length === 0 ? <div className="mt-6"><EmptyState title="Your enquiry list is empty" action={<ButtonLink to="/parts" variant="outline">Browse parts</ButtonLink>} /></div> : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <ul className="flex flex-col gap-3">
            {cart.map(({ part, qty }) => (
              <li key={part.id} className="flex items-center gap-4 rounded-card border border-line bg-white p-4">
                <div className="h-16 w-20 flex-none overflow-hidden rounded-lg"><PartImage part={part} /></div>
                <div className="min-w-0 flex-1"><p className="font-semibold">{part.name}</p><p className="text-sm text-ink-muted">{formatINR(part.price)} each</p></div>
                <input type="number" min={1} max={99} value={qty} onChange={(e) => updateQty(part.id, Number(e.target.value))} aria-label={`Quantity of ${part.name}`} className="h-10 w-16 rounded-lg border border-line-strong px-2 text-center" />
                <button type="button" onClick={() => updateQty(part.id, 0)} aria-label={`Remove ${part.name}`} className="grid h-10 w-10 place-items-center rounded-lg text-danger hover:bg-danger-soft"><Trash2 className="h-4 w-4" aria-hidden /></button>
              </li>
            ))}
            <li className="flex justify-between px-2 text-lg font-bold"><span>Estimated total</span><span>{formatINR(total)}</span></li>
          </ul>
          <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-card border border-line bg-white p-6">
            <h2 className="text-lg font-semibold">Your details</h2>
            {!isSupabaseConfigured && <Alert kind="warning">Enquiries are available once the backend is connected.</Alert>}
            <Input label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={errors.name} />
            <Input label="Mobile number" required type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} error={errors.phone} />
            <Input label="Email (optional)" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={errors.email} />
            <Textarea label="Car model and notes" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} rows={3} placeholder="e.g. 2020 Hyundai Creta SX, need fitting in Pune" />
            {msg && <Alert kind="error">{msg}</Alert>}
            <Button type="submit" loading={state === 'busy'} disabled={!isSupabaseConfigured}>Send enquiry</Button>
            <p className="text-xs text-ink-muted">No payment is taken online. Prices are confirmed by our team.</p>
          </form>
        </div>
      )}
    </Container>
  );
}

export default function Parts({ view }: { view?: 'detail' | 'enquiry' }) {
  if (view === 'detail') return <PartDetail />;
  if (view === 'enquiry') return <PartsEnquiry />;
  return <PartsList />;
}
