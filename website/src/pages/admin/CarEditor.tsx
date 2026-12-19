import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, Trash2, Upload, X, EyeOff } from 'lucide-react';
import clsx from 'clsx';
import { Alert, Badge, Button, Input, Select, Spinner, STATUS_META, Textarea } from '@/components/ui';
import {
  addCarImages, deleteCarImage, getCarAdmin, reorderCarImages, saveCarAdmin, setCarStatusAdmin, setImageView, type CarFields,
} from '@/api/admin';
import { getSiteSettings } from '@/api/site';
import { replaceCarImage, uploadCarPhoto, validatePhoto } from '@/api/storage';
import { PlateMasker } from '@/components/cars/PlateMasker';
import { BODY_TYPES, CITIES, FUELS, MAKES, MAKE_NAMES, OWNERSHIP, PHOTO_RULES, PHOTO_VIEWS, TRANSMISSIONS, type PhotoView } from '@/lib/constants';
import { compressImage, formatBytes } from '@/lib/image';
import { formatPrice } from '@/lib/format';
import { fieldErrors, toE164 } from '@/lib/validation';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import type { Car, CarImage, CarStatus } from '@/lib/types';
import { Card, ConfirmDialog, PageHeader } from './kit';
import { ReportButton } from '@/components/cars/ReportButton';

const thisYear = new Date().getFullYear();
const schema = z.object({
  make: z.string().trim().min(2, 'Choose or type the brand').max(40),
  model: z.string().trim().min(1, 'Enter the model').max(60),
  variant: z.string().trim().max(80),
  year: z.coerce.number({ invalid_type_error: 'Enter the year' }).int().min(1980, 'Year looks wrong').max(thisYear + 1, 'Year cannot be in the future'),
  registration_year: z.union([z.literal(''), z.coerce.number().int().min(1980).max(thisYear + 1)]),
  price: z.coerce.number({ invalid_type_error: 'Enter the price' }).int().min(10000, 'Minimum ₹10,000').max(500000000, 'Maximum ₹50 crore'),
  km: z.coerce.number({ invalid_type_error: 'Enter kilometres' }).int().min(0).max(1500000),
  fuel: z.enum(FUELS, { errorMap: () => ({ message: 'Choose fuel' }) }),
  transmission: z.enum(TRANSMISSIONS, { errorMap: () => ({ message: 'Choose transmission' }) }),
  body_type: z.string().min(1, 'Choose body type'),
  ownership: z.coerce.number().int().min(1).max(5),
  color: z.string().trim().max(40),
  city: z.string().trim().min(2, 'Enter the location').max(80),
  registration_city: z.string().trim().min(2, 'Enter the registration city').max(80),
  description: z.string().trim().max(4000),
  seller_name: z.string().trim().min(2, 'Enter the seller name').max(120),
  seller_phone: z.string().trim().regex(/^(\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'),
  seller_email: z.string().trim().email('Enter a valid email'),
  registration_number: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/, 'Format like MH12AB1234')]),
  status: z.enum(['draft', 'pending', 'approved', 'rejected', 'paused', 'sold']),
  is_featured: z.boolean(),
  is_new: z.boolean(),
}).refine((v) => v.registration_year === '' || v.registration_year >= v.year, { path: ['registration_year'], message: 'Registration year is before the manufacturing year' });

type Form = Record<keyof z.input<typeof schema>, string | boolean>;
const blank: Form = {
  make: '', model: '', variant: '', year: '', registration_year: '', price: '', km: '', fuel: '', transmission: '', body_type: '',
  ownership: '1', color: '', city: '', registration_city: '', description: '', seller_name: 'THE DIVINE 9 CARS', seller_phone: '',
  seller_email: '', registration_number: '', status: 'draft', is_featured: false, is_new: false,
};

// ---------------- Photo manager ----------------
interface Staged { key: string; file: File; preview: string; original: number; view: PhotoView; state: 'ready' | 'compressing' | 'uploading' | 'error'; progress: number; error?: string }

function PhotoManager({ car, onChanged }: { car: Car; onChanged: () => void }) {
  const { notify } = useApp();
  const { user } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<CarImage[]>(car.car_images ?? []);
  const [mask, setMask] = useState<CarImage | null>(null);
  const [staged, setStaged] = useState<Staged[]>([]);
  const [uploading, setUploading] = useState(false);
  const [del, setDel] = useState<CarImage | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setImages(car.car_images ?? []); }, [car.car_images]);
  useEffect(() => () => staged.forEach((s) => URL.revokeObjectURL(s.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const room = PHOTO_RULES.maxFiles - images.length - staged.length;

  async function pick(files: FileList | null) {
    if (!files) return;
    const bad: string[] = [];
    const used = new Set<PhotoView>([...images.map((i) => i.view as PhotoView), ...staged.map((s) => s.view)]);
    const next: Staged[] = [];
    for (const f of Array.from(files)) {
      const err = f.type.match(/^image\/(jpeg|png|webp)$/) ? null : `${f.name}: use JPG, PNG or WebP`;
      if (err) { bad.push(err); continue; }
      if (next.length >= room) { bad.push(`${f.name}: maximum ${PHOTO_RULES.maxFiles} photos per car`); continue; }
      const view = (['front', 'rear', 'left', 'right', 'interior', 'dashboard', 'odometer', 'engine'] as PhotoView[]).find((v) => !used.has(v)) ?? 'other';
      used.add(view);
      next.push({ key: crypto.randomUUID(), file: f, preview: URL.createObjectURL(f), original: f.size, view, state: 'compressing', progress: 0 });
    }
    if (bad.length) notify(bad.join(' · '), 'error');
    setStaged((p) => [...p, ...next]);
    for (const s of next) {
      const c = await compressImage(s.file);
      const err = validatePhoto(c);
      setStaged((p) => p.map((x) => x.key === s.key ? { ...x, file: c, state: err ? 'error' : 'ready', error: err ?? undefined } : x));
    }
    if (input.current) input.current.value = '';
  }

  async function uploadAll() {
    if (!user) return;
    const ready = staged.filter((s) => s.state === 'ready');
    if (!ready.length) return;
    setUploading(true);
    const done: { key: string; storage_path: string; url: string; view: PhotoView }[] = [];
    for (const s of ready) {
      setStaged((p) => p.map((x) => x.key === s.key ? { ...x, state: 'uploading', progress: 0 } : x));
      try {
        const branded = await import('@/lib/plates').then((m) => m.brandPlates(s.file)).catch(() => null);
        const { path, url } = await uploadCarPhoto(car.seller_id ?? user.id, car.id, branded?.file ?? s.file, (pct) => setStaged((p) => p.map((x) => x.key === s.key ? { ...x, progress: pct } : x)));
        done.push({ key: s.key, storage_path: path, url, view: s.view });
      } catch (e) {
        setStaged((p) => p.map((x) => x.key === s.key ? { ...x, state: 'error', error: friendlyError(e) } : x));
      }
    }
    try {
      await addCarImages(car.id, done.map((d, i) => ({ storage_path: d.storage_path, url: d.url, view: d.view, position: images.length + i })));
      setStaged((p) => { p.filter((x) => done.some((d) => d.key === x.key)).forEach((x) => URL.revokeObjectURL(x.preview)); return p.filter((x) => !done.some((d) => d.key === x.key)); });
      if (done.length) notify(`${done.length} photo${done.length > 1 ? 's' : ''} published`);
      onChanged();
    } catch (e) { notify(friendlyError(e), 'error'); }
    finally { setUploading(false); }
  }

  async function persistOrder(next: CarImage[]) {
    const prev = images;
    setImages(next);
    try { await reorderCarImages(next.map((i) => i.id)); onChanged(); }
    catch (e) { setImages(prev); notify(friendlyError(e), 'error'); }
  }
  function move(i: number, d: -1 | 1) {
    const j = i + d; if (j < 0 || j >= images.length) return;
    const n = [...images]; [n[i], n[j]] = [n[j], n[i]]; void persistOrder(n);
  }
  function makeMain(i: number) { const n = [...images]; const [m] = n.splice(i, 1); n.unshift(m); void persistOrder(n); notify('Main photo changed'); }

  const [branding, setBranding] = useState('');
  async function brandAll() {
    if (!images.length) return;
    try {
      const { brandCarPhotos } = await import('@/lib/plates');
      const n = await brandCarPhotos(car, images, (d, t) => setBranding(`Checking photo ${Math.min(d + 1, t)} of ${t}…`),
        (id, url) => setImages((p) => p.map((x) => (x.id === id ? { ...x, url } : x))), true);
      notify(n ? `DIVINE 9 CARS plate added on ${n} photo${n > 1 ? 's' : ''}` : 'No number plates found in these photos');
      if (n) onChanged();
    } catch (e) { notify(friendlyError(e), 'error'); } finally { setBranding(''); }
  }
  async function saveMasked(file: File) {
    if (!mask) return;
    const url = await replaceCarImage(mask, car, file);
    setImages((p) => p.map((x) => (x.id === mask.id ? { ...x, url } : x)));
    setMask(null); notify('Number plate hidden. The photo is updated.'); onChanged();
  }
  return (
    <Card title={`Photos (${images.length}/${PHOTO_RULES.maxFiles})`} action={
      <div className="flex flex-wrap gap-2">
        {images.length > 0 && <Button size="sm" variant="accent" onClick={brandAll} loading={!!branding}><EyeOff className="h-4 w-4" />{branding || 'Hide all number plates'}</Button>}
        <Button size="sm" variant="outline" onClick={() => input.current?.click()} disabled={room <= 0}><ImagePlus className="h-4 w-4" />Add photos</Button>
      </div>}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" aria-label="Choose photos" onChange={(e) => void pick(e.target.files)} />
      {mask && <PlateMasker src={mask.url} onCancel={() => setMask(null)} onSave={saveMasked} />}
      <p className="mb-4 text-sm text-ink-muted">The first photo is the main photo on the website. Large photos are compressed in your browser before upload (max {formatBytes(PHOTO_RULES.maxBytes)} after compression).</p>

      {images.length === 0 && staged.length === 0 && (
        <button type="button" onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line-strong px-6 py-10 text-ink-muted hover:border-navy">
          <ImagePlus className="h-8 w-8" aria-hidden /><span className="font-semibold text-ink">Add photos</span><span className="text-sm">Front, rear, sides, interior, dashboard, odometer, engine</span>
        </button>
      )}

      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((im, i) => (
            <li key={im.id} className="overflow-hidden rounded-xl border border-line bg-white">
              <div className="relative aspect-[4/3] bg-surface-sunken">
                <img src={im.url} alt={`Photo ${i + 1}${im.view ? `, ${im.view}` : ''}`} className="h-full w-full object-cover" loading="lazy" />
                {i === 0 && <Badge tone="navy" className="absolute left-2 top-2">Main photo</Badge>}
                <button type="button" onClick={() => setMask(im)} title="Hide number plate" className="absolute bottom-2 right-2 inline-flex h-8 items-center gap-1 rounded-full bg-white/95 px-2.5 text-xs font-semibold text-navy shadow-card hover:bg-white"><EyeOff className="h-3.5 w-3.5" aria-hidden />Hide plate</button>
              </div>
              <div className="flex flex-col gap-2 p-2">
                <label className="sr-only" htmlFor={`v-${im.id}`}>Photo view</label>
                <select id={`v-${im.id}`} value={im.view ?? 'other'} className="h-8 rounded-lg border border-line-strong px-1.5 text-xs"
                  onChange={async (e) => { const v = e.target.value as PhotoView; setImages((p) => p.map((x) => x.id === im.id ? { ...x, view: v } : x)); try { await setImageView(im.id, v); } catch (er) { notify(friendlyError(er), 'error'); } }}>
                  {PHOTO_VIEWS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                </select>
                <div className="flex items-center justify-between">
                  <div className="flex">
                    <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-surface-sunken disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier"><ArrowLeft className="h-4 w-4" /></button>
                    <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-surface-sunken disabled:opacity-30" disabled={i === images.length - 1} onClick={() => move(i, 1)} aria-label="Move later"><ArrowRight className="h-4 w-4" /></button>
                    {i > 0 && <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-surface-sunken" onClick={() => makeMain(i)} aria-label="Make main photo" title="Make main photo"><Star className="h-4 w-4" /></button>}
                  </div>
                  <button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-danger hover:bg-danger-soft" onClick={() => setDel(im)} aria-label="Delete photo"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {staged.length > 0 && (
        <div className="mt-5 rounded-xl border border-line bg-surface p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Preview before publishing ({staged.length})</h3>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" disabled={uploading} onClick={() => { staged.forEach((s) => URL.revokeObjectURL(s.preview)); setStaged([]); }}>Discard all</Button>
              <Button size="sm" loading={uploading} disabled={!staged.some((s) => s.state === 'ready')} onClick={() => void uploadAll()}><Upload className="h-4 w-4" />Publish photos</Button>
            </div>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {staged.map((s) => (
              <li key={s.key} className="overflow-hidden rounded-xl border border-line bg-white">
                <div className="relative aspect-[4/3]">
                  <img src={s.preview} alt="Preview" className="h-full w-full object-cover" />
                  {(s.state === 'compressing' || s.state === 'uploading') && (
                    <div className="absolute inset-0 grid place-items-center bg-navy/50 text-sm font-semibold text-white">
                      <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{s.state === 'compressing' ? 'Compressing' : `${s.progress}%`}</span>
                    </div>
                  )}
                  {!uploading && <button type="button" onClick={() => { URL.revokeObjectURL(s.preview); setStaged((p) => p.filter((x) => x.key !== s.key)); }} aria-label="Remove from upload" className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white/90 shadow"><X className="h-4 w-4" /></button>}
                </div>
                <div className="flex flex-col gap-1 p-2 text-xs">
                  <select aria-label="Photo view" value={s.view} disabled={uploading} className="h-8 rounded-lg border border-line-strong px-1.5"
                    onChange={(e) => setStaged((p) => p.map((x) => x.key === s.key ? { ...x, view: e.target.value as PhotoView } : x))}>
                    {PHOTO_VIEWS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                  </select>
                  {s.state === 'error' ? <span className="text-danger">{s.error}</span>
                    : <span className="text-ink-muted">{formatBytes(s.original)}{s.file.size < s.original && ` → ${formatBytes(s.file.size)}`}</span>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog open={!!del} busy={busy} title="Delete this photo?" body="It will be removed from the listing and from storage." onClose={() => setDel(null)}
        onConfirm={async () => {
          if (!del) return; setBusy(true);
          try {
            await deleteCarImage(del);
            const rest = images.filter((x) => x.id !== del.id);
            setImages(rest); await reorderCarImages(rest.map((x) => x.id));
            notify('Photo deleted'); setDel(null); onChanged();
          } catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(false); }
        }} />
    </Card>
  );
}

// ---------------- Editor ----------------
export default function CarEditor() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const { notify } = useApp();
  const [form, setForm] = useState<Form>(blank);
  const [car, setCar] = useState<Car | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(!isNew);
  const [loadErr, setLoadErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState('');

  async function load() {
    if (isNew) {
      const s = await getSiteSettings();
      setForm((f) => ({ ...f, seller_phone: s.contact_phone?.replace(/\s/g, '') ?? '', seller_email: s.contact_email ?? '' }));
      return;
    }
    try {
      const r = await getCarAdmin(id!);
      if (!r) { setLoadErr('This car no longer exists.'); return; }
      const c = r.car;
      setCar(c); setReason(c.rejection_reason ?? '');
      setForm({
        make: c.make, model: c.model, variant: c.variant ?? '', year: String(c.year), registration_year: c.registration_year ? String(c.registration_year) : '',
        price: String(c.price), km: String(c.km), fuel: c.fuel, transmission: c.transmission, body_type: c.body_type, ownership: String(c.ownership),
        color: c.color ?? '', city: c.city, registration_city: c.registration_city, description: c.description, seller_name: c.seller_name,
        seller_phone: r.priv?.seller_phone?.replace(/^\+91/, '') ?? '', seller_email: r.priv?.seller_email ?? '', registration_number: r.priv?.registration_number ?? '',
        status: c.status, is_featured: c.is_featured, is_new: !!c.is_new,
      });
    } catch (e) { setLoadErr(friendlyError(e)); } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const models = useMemo(() => MAKES[String(form.make)] ?? [], [form.make]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const p = schema.safeParse(form);
    if (!p.success) { setErrs(fieldErrors(p.error)); notify('Please fix the highlighted fields', 'error'); return; }
    setErrs({});
    const v = p.data;
    if (v.status === 'rejected' && !reason.trim()) { setErrs({ status: 'Give a reason the seller will see' }); return; }
    const fields: CarFields = {
      make: v.make, model: v.model, variant: v.variant || null, year: v.year, registration_year: v.registration_year === '' ? null : v.registration_year,
      body_type: v.body_type as Car['body_type'], fuel: v.fuel, transmission: v.transmission, km: v.km, ownership: v.ownership, color: v.color || null,
      registration_city: v.registration_city, city: v.city, price: v.price, description: v.description, seller_name: v.seller_name,
      status: v.status as CarStatus, is_featured: v.is_featured, is_new: v.is_new,
    };
    setSaving(true);
    try {
      const carId = await saveCarAdmin(isNew ? null : id!, fields, {
        seller_phone: toE164(v.seller_phone), seller_email: v.seller_email, registration_number: v.registration_number || null,
      });
      if (v.status === 'rejected') await setCarStatusAdmin(carId, 'rejected', reason);
      if (isNew) { notify('Car created. Now add photos.'); navigate(`/admin/cars/${carId}`, { replace: true }); }
      else { notify('Changes saved'); void load(); }
    } catch (er) { notify(friendlyError(er), 'error'); }
    finally { setSaving(false); }
  }

  if (loading) return <Spinner />;
  if (loadErr) return <Alert kind="error">{loadErr} <Link to="/admin/cars" className="font-semibold underline">Back to cars</Link></Alert>;

  return (
    <>
      <Link to="/admin/cars" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" />All cars</Link>
      <PageHeader title={isNew ? 'Add a car' : `${form.year} ${form.make} ${form.model}`}
        sub={isNew ? 'Saved straight to the database. Choose “Live” to publish it on the website.' : car ? `Status: ${STATUS_META[car.status].label}${car.views ? ` · ${car.views} views` : ''}` : undefined}
        action={!isNew && car && <div className="flex items-center gap-3"><ReportButton carId={car.id} label="Download car report" />{car.status === 'approved' && <a href={`/cars/${car.id}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-link">View on website ↗</a>}</div>} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-6">
        <Card title="Car details">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input label="Brand" required list="makes" value={String(form.make)} onChange={set('make')} error={errs.make} />
            <datalist id="makes">{MAKE_NAMES.map((m) => <option key={m} value={m} />)}</datalist>
            <Input label="Model" required list="models" value={String(form.model)} onChange={set('model')} error={errs.model} />
            <datalist id="models">{models.map((m) => <option key={m} value={m} />)}</datalist>
            <Input label="Variant" value={String(form.variant)} onChange={set('variant')} error={errs.variant} placeholder="e.g. SX(O) 1.5 Diesel AT" />
            <Input label="Manufacturing year" required inputMode="numeric" maxLength={4} value={String(form.year)} onChange={set('year')} error={errs.year} />
            <Input label="Registration year" inputMode="numeric" maxLength={4} value={String(form.registration_year)} onChange={set('registration_year')} error={errs.registration_year} />
            <Input label="Price (₹)" required inputMode="numeric" value={String(form.price)} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value.replace(/\D/g, '') }))} error={errs.price}
              hint={Number(form.price) >= 10000 ? formatPrice(Number(form.price)) : undefined} />
            <Input label="Kilometres driven" required inputMode="numeric" value={String(form.km)} onChange={(e) => setForm((f) => ({ ...f, km: e.target.value.replace(/\D/g, '') }))} error={errs.km} />
            <Select label="Fuel type" required value={String(form.fuel)} onChange={set('fuel')} error={errs.fuel}><option value="">Select</option>{FUELS.map((x) => <option key={x}>{x}</option>)}</Select>
            <Select label="Transmission" required value={String(form.transmission)} onChange={set('transmission')} error={errs.transmission}><option value="">Select</option>{TRANSMISSIONS.map((x) => <option key={x}>{x}</option>)}</Select>
            <Select label="Body type" required value={String(form.body_type)} onChange={set('body_type')} error={errs.body_type}><option value="">Select</option>{BODY_TYPES.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</Select>
            <Select label="Ownership" required value={String(form.ownership)} onChange={set('ownership')}>{OWNERSHIP.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
            <Input label="Colour" value={String(form.color)} onChange={set('color')} error={errs.color} />
            <Input label="Location (city)" required list="cities" value={String(form.city)} onChange={set('city')} error={errs.city} />
            <Input label="Registration city" required list="cities" value={String(form.registration_city)} onChange={set('registration_city')} error={errs.registration_city} />
            <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <Textarea label="Description" className="mt-4" rows={5} value={String(form.description)} onChange={set('description')} error={errs.description}
            hint={`${String(form.description).length}/4000 · Service history, features, condition`} />
        </Card>

        <Card title="Seller and private details">
          <p className="-mt-2 mb-4 text-sm text-ink-muted">Phone, email and registration number are never shown publicly. Buyers see the phone only after sending an enquiry.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input label="Seller name" required value={String(form.seller_name)} onChange={set('seller_name')} error={errs.seller_name} />
            <Input label="Seller phone" required inputMode="tel" value={String(form.seller_phone)} onChange={set('seller_phone')} error={errs.seller_phone} />
            <Input label="Seller email" required type="email" value={String(form.seller_email)} onChange={set('seller_email')} error={errs.seller_email} />
            <Input label="Registration number" value={String(form.registration_number)} onChange={(e) => setForm((f) => ({ ...f, registration_number: e.target.value.toUpperCase().replace(/[\s-]/g, '') }))} error={errs.registration_number} placeholder="MH12AB1234" />
          </div>
        </Card>

        <Card title="Listing status">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Status" value={String(form.status)} onChange={set('status')} error={errs.status}
              hint="Only “Live” cars appear on the public website.">
              {(['draft', 'pending', 'approved', 'paused', 'rejected', 'sold'] as const).map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
            </Select>
            {form.status === 'rejected' && <Input label="Reason shown to the seller" required value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />}
            <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold">
              <input type="checkbox" checked={!!form.is_featured} onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))} />Feature on homepage
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={!!form.is_new} onChange={(e) => setForm((f) => ({ ...f, is_new: e.target.checked }))} />New car (shows under “New Cars”)
            </label>
          </div>
        </Card>

        <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-card sm:border">
          <Button variant="ghost" onClick={() => navigate('/admin/cars')}>Cancel</Button>
          <Button type="submit" loading={saving}>{isNew ? 'Create car' : 'Save changes'}</Button>
        </div>
      </form>

      <div className="mt-6">
        {isNew || !car ? (
          <Card title="Photos"><p className={clsx('text-sm text-ink-muted')}>Create the car first, then add, order and publish its photos here.</p></Card>
        ) : <PhotoManager car={car} onChanged={() => void load()} />}
      </div>
    </>
  );
}
