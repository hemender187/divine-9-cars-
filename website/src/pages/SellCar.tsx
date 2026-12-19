import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, FileDown, ShieldCheck } from 'lucide-react';
import { Alert, Badge, Button, ButtonLink, Container, Input, Select, Spinner, Stepper, Textarea, useSeo } from '@/components/ui';
import { BackendNeeded } from '@/components/layout/Layout';
import { CarCard } from '@/components/cars/CarCard';
import { type PhotoItem } from '@/components/cars/PhotoUploader';
import { GuidedPhotos, missingAngles } from '@/components/cars/GuidedPhotos';
import { autoApproveEnabled, createCar, downloadCarReport, getCar, getCarPrivate, getCarStatus, updateCar } from '@/api/cars';
import { ReportForm } from '@/components/cars/ReportForm';
import type { CarReport } from '@/lib/report';
import { removeCarPhoto } from '@/api/storage';
import { BODY_TYPES, CITIES, FUELS, MAKES, MAKE_NAMES, OWNERSHIP, TRANSMISSIONS } from '@/lib/constants';
import { formatINR, formatPrice } from '@/lib/format';
import { carBasicsSchema, carDetailsSchema, carPriceSchema, fieldErrors, sellerSchema, toE164 } from '@/lib/validation';
import { friendlyError, isSupabaseConfigured, requireSupabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import type { Car } from '@/lib/types';
import type { ZodTypeAny } from 'zod';

const STEPS = ['Car', 'Details', 'Condition', 'Price', 'Photos', 'Contact', 'Preview'];
const LAST = STEPS.length - 1;
const MIN_PHOTOS = 3;

interface Draft {
  carId: string;
  make: string; model: string; variant: string; year: string; body_type: string;
  registration_city: string; registration_year: string; registration_number: string; km: string; fuel: string; transmission: string; ownership: string;
  price: string; description: string;
  seller_name: string; seller_phone: string; seller_email: string; city: string;
  report: CarReport;
}

const emptyDraft = (): Draft => ({
  carId: crypto.randomUUID(), make: '', model: '', variant: '', year: '', body_type: '',
  registration_city: '', registration_year: '', registration_number: '', km: '', fuel: '', transmission: '', ownership: '1',
  price: '', description: '', seller_name: '', seller_phone: '', seller_email: '', city: '', report: {},
});

const DRAFT_KEY = 'd9.sellDraft';

function PhoneOtp({ phone }: { phone: string }) {
  const { profile, refreshProfile } = useAuth();
  const [stage, setStage] = useState<'idle' | 'sent' | 'verifying'>('idle');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const e164 = /^\+?\d{10,13}$/.test(phone.replace(/\s/g, '')) ? toE164(phone) : '';
  const verified = profile?.phone_verified && profile.phone && e164 && profile.phone.replace(/\D/g, '') === e164.replace(/\D/g, '');

  if (verified) return <Badge tone="success">Phone verified</Badge>;

  async function send() {
    setMsg(null);
    if (!e164) { setMsg({ kind: 'error', text: 'Enter a valid mobile number first.' }); return; }
    try {
      // Sends an SMS OTP via the SMS provider configured in Supabase Auth.
      const { error } = await requireSupabase().auth.updateUser({ phone: e164 });
      if (error) throw error;
      setStage('sent'); setMsg({ kind: 'info', text: `OTP sent to ${e164}.` });
    } catch (e) {
      const t = friendlyError(e);
      setMsg({ kind: 'error', text: /provider|sms|phone.*(disabled|not enabled)/i.test(t)
        ? 'Phone verification is not switched on yet (no SMS provider configured in Supabase). You can still submit; our team verifies sellers during review.'
        : t });
    }
  }
  async function verify() {
    setStage('verifying'); setMsg(null);
    try {
      const sb = requireSupabase();
      const { error } = await sb.auth.verifyOtp({ phone: e164, token: code.trim(), type: 'phone_change' });
      if (error) throw error;
      await sb.rpc('refresh_phone_verified');
      await refreshProfile();
    } catch (e) { setMsg({ kind: 'error', text: friendlyError(e) }); setStage('sent'); }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-surface-sunken p-4">
      <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-success" aria-hidden />Verify your mobile number (recommended)</p>
      {stage === 'idle' ? (
        <Button variant="outline" size="sm" className="self-start" onClick={send}>Send OTP</Button>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <Input label="6-digit OTP" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="w-40" />
          <Button size="md" onClick={verify} loading={stage === 'verifying'} disabled={code.length !== 6}>Verify</Button>
          <Button variant="ghost" size="md" onClick={send}>Resend</Button>
        </div>
      )}
      {msg && <p className={msg.kind === 'error' ? 'text-[13px] text-danger' : 'text-[13px] text-ink-muted'}>{msg.text}</p>}
    </div>
  );
}

export default function SellCar() {
  const { id: editId } = useParams();
  const { user, profile, loading, isAdmin } = useAuth();
  const navigate = useNavigate();
  useSeo(editId ? 'Edit your listing' : 'Sell your car', 'List your used car on THE DIVINE 9 CARS in a few simple steps. Reach serious buyers across India.');

  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(() => {
    if (editId) return emptyDraft();
    try { const s = localStorage.getItem(DRAFT_KEY); if (s) return { ...emptyDraft(), ...JSON.parse(s) }; } catch { /* ignore */ }
    return emptyDraft();
  });
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [originalPaths, setOriginalPaths] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [done, setDone] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editId));
  const [editCar, setEditCar] = useState<Car | null>(null);
  const [otherModel, setOtherModel] = useState(false);
  const [autoLive, setAutoLive] = useState(false);
  const [doneStatus, setDoneStatus] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  useEffect(() => { if (user) void autoApproveEnabled().then(setAutoLive); }, [user]);

  // Prefill seller details from the profile.
  useEffect(() => {
    if (!profile || editId) return;
    setD((x) => ({ ...x, seller_name: x.seller_name || profile.full_name || '', seller_email: x.seller_email || profile.email || '', seller_phone: x.seller_phone || profile.phone || '', city: x.city || profile.city || '' }));
  }, [profile, editId]);

  // Load an existing listing for editing (RLS only returns it if it is yours, or you are admin).
  useEffect(() => {
    if (!editId || !user) return;
    (async () => {
      try {
        const [car, priv] = await Promise.all([getCar(editId), getCarPrivate(editId)]);
        if (!car || (car.seller_id !== user.id && !isAdmin)) { setSubmitError('Listing not found or not yours.'); return; }
        setEditCar(car);
        if (MAKES[car.make] && !MAKES[car.make].includes(car.model)) setOtherModel(true);
        setD({
          carId: car.id, make: car.make, model: car.model, variant: car.variant ?? '', year: String(car.year), body_type: car.body_type,
          registration_city: car.registration_city, registration_year: car.registration_year ? String(car.registration_year) : '',
          registration_number: priv?.registration_number ?? '', km: String(car.km), fuel: car.fuel, transmission: car.transmission,
          ownership: String(car.ownership), price: String(car.price), description: car.description, seller_name: car.seller_name,
          seller_phone: priv?.seller_phone ?? '', seller_email: priv?.seller_email ?? '', city: car.city, report: priv?.report ?? {},
        });
        const imgs = car.car_images ?? [];
        setPhotos(imgs.map((im) => ({ key: im.id, url: im.url, path: im.storage_path, view: im.view ?? 'other', progress: 100, status: 'done', original: true })));
        setOriginalPaths(imgs.map((im) => im.storage_path).filter((p): p is string => !!p));
      } catch (e) { setSubmitError(friendlyError(e)); }
      finally { setLoadingEdit(false); }
    })();
  }, [editId, user, isAdmin]);

  // Save the draft (not for edits) so a refresh doesn't lose work. Photos already live in storage.
  useEffect(() => {
    if (editId || done) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* ignore */ }
  }, [d, editId, done]);

  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value }));
  const models = useMemo(() => (d.make && MAKES[d.make] ? MAKES[d.make] : []), [d.make]);
  const currentYear = new Date().getFullYear();

  const stepSchemas: (ZodTypeAny | null)[] = [carBasicsSchema, carDetailsSchema, null, carPriceSchema, null, sellerSchema, null];

  function validate(i: number): boolean {
    if (i === 4) {
      const ready = photos.filter((p) => p.status === 'done');
      if (photos.some((p) => p.status === 'uploading')) { setErrors({ photos: 'Please wait for uploads to finish.' }); return false; }
      const miss = missingAngles(photos);
      if (miss.length) { setErrors({ photos: `Please add the ${miss.length} missing photo${miss.length > 1 ? 's' : ''}: ${miss.join(', ')}.` }); return false; }
      if (ready.length < MIN_PHOTOS) { setErrors({ photos: `Add at least ${MIN_PHOTOS} photos.` }); return false; }
      setErrors({}); return true;
    }
    const schema = stepSchemas[i];
    if (!schema) return true;
    const r = schema.safeParse(d);
    setErrors(r.success ? {} : fieldErrors(r.error));
    return r.success;
  }

  function next() { if (validate(step)) { setStep((s) => Math.min(LAST, s + 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); } }
  function back() { setErrors({}); setStep((s) => Math.max(0, s - 1)); }

  async function submit() {
    for (let i = 0; i < LAST; i++) if (!validate(i)) { setStep(i); return; }
    const b = carBasicsSchema.parse(d), det = carDetailsSchema.parse(d), pr = carPriceSchema.parse(d), s = sellerSchema.parse(d);
    const car = {
      make: b.make, model: b.model, variant: b.variant || null, year: b.year, body_type: b.body_type,
      registration_city: det.registration_city, registration_year: det.registration_year ?? null, km: det.km, fuel: det.fuel,
      transmission: det.transmission, ownership: det.ownership, city: s.city, price: pr.price, description: pr.description, seller_name: s.seller_name,
    };
    const priv = { registration_number: det.registration_number || null, seller_phone: s.seller_phone, seller_email: s.seller_email, report: d.report };
    const imgs = photos.filter((p) => p.status === 'done' && p.path).map((p, i) => ({ storage_path: p.path, url: p.url, view: p.view, position: i }));
    setSubmitting(true); setSubmitError('');
    try {
      if (editId) {
        await updateCar(editId, car, priv, imgs);
        const kept = new Set(imgs.map((i) => i.storage_path));
        await Promise.all(originalPaths.filter((p) => !kept.has(p)).map((p) => removeCarPhoto(p).catch(() => undefined)));
      } else {
        await createCar(d.carId, car, priv, imgs);
        localStorage.removeItem(DRAFT_KEY);
      }
      setDoneStatus(await getCarStatus(editId || d.carId).catch(() => null));
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setSubmitError(friendlyError(e)); }
    finally { setSubmitting(false); }
  }

  // ---------- Gates ----------
  if (!isSupabaseConfigured) return <Container className="py-16"><BackendNeeded what="Selling your car" /></Container>;
  if (loading || loadingEdit) return <Spinner />;
  if (!user) {
    return (
      <Container className="py-12">
        <div className="mx-auto grid max-w-4xl items-center gap-10 md:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.12em] text-gold-ink">Sell your car</p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">List your car in seven steps</h1>
            <p className="mt-3 text-ink-muted">Create a free account, add your car's details, condition and photos, and get a downloadable car report. You stay in control: edit, pause, mark sold or delete any time.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink to="/signup" state={{ from: '/sell' }} variant="accent" size="lg">Create account to start</ButtonLink>
              <ButtonLink to="/login" state={{ from: '/sell' }} variant="outline" size="lg">I have an account</ButtonLink>
            </div>
            <p className="mt-4 text-sm"><Link to="/valuation" className="font-semibold text-link">Not sure what to ask? Get an indicative valuation.</Link></p>
          </div>
          <ol className="flex flex-col gap-3">
            {['Choose make, model, variant and year', 'Registration, kilometres, fuel and ownership', 'Condition report (papers, tyres, checklist)', 'Set your price and describe the car', 'Guided photos of every angle, inside and out', 'Your contact details (with phone OTP)', 'Submit — your car goes live and you get a PDF report'].map((t, i) => (
              <li key={t} className="flex items-center gap-3 rounded-xl border border-line bg-white p-4"><span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-gold-soft text-sm font-bold text-gold-ink">{i + 1}</span><span className="text-[15px]">{t}</span></li>
            ))}
          </ol>
        </div>
      </Container>
    );
  }
  if (editId && editCar?.status === 'sold') return <Container className="py-16"><Alert kind="warning">Sold listings can't be edited.</Alert></Container>;

  if (done) {
    const live = doneStatus === 'approved';
    const carId = editId || d.carId;
    return (
      <Container className="py-16">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-card border border-line bg-white p-10 text-center shadow-card" role="status">
          <CheckCircle2 className="h-14 w-14 text-success" aria-hidden />
          <h1 className="text-2xl font-bold">{live ? (editId ? 'Changes saved — your car is live' : 'Your car is now live!') : editId ? 'Changes saved' : 'Listing submitted for review'}</h1>
          <p className="text-ink-muted">{live
            ? 'Buyers can now find your car on the website. Download your car report below — you can also download it any time from My Listings.'
            : <>Status: <strong className="text-warning">{doneStatus === 'paused' ? 'Paused' : 'Pending approval'}</strong>. You can download your car report now or later from My Listings.</>}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="accent" loading={pdfBusy} onClick={async () => { setPdfBusy(true); try { await downloadCarReport(carId); } catch (e) { setSubmitError(friendlyError(e)); } finally { setPdfBusy(false); } }}>
              <FileDown className="h-4 w-4" aria-hidden /> Download car report (PDF)
            </Button>
            {live && <ButtonLink to={`/cars/${carId}`} variant="outline">View my car</ButtonLink>}
            <ButtonLink to="/dashboard" variant="outline">Go to My Listings</ButtonLink>
            {!editId && <Button variant="ghost" onClick={() => { setD(emptyDraft()); setPhotos([]); setStep(0); setDone(false); }}>List another car</Button>}
          </div>
          {submitError && <Alert kind="error">{submitError}</Alert>}
        </div>
      </Container>
    );
  }

  const previewCar: Car = {
    id: d.carId, seller_id: user.id, make: d.make || 'Make', model: d.model || 'Model', variant: d.variant || null, year: Number(d.year) || currentYear,
    body_type: (d.body_type || 'suv') as Car['body_type'], fuel: d.fuel, transmission: d.transmission, km: Number(d.km) || 0, ownership: Number(d.ownership) || 1,
    registration_city: d.registration_city, registration_year: null, city: d.city, price: Number(d.price) || 0, description: d.description,
    seller_name: d.seller_name, status: 'pending', rejection_reason: null, is_featured: false, is_demo: false, views: 0,
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    car_images: photos.filter((p) => p.status === 'done').map((p, i) => ({ id: p.key, car_id: d.carId, storage_path: p.path, url: p.url, view: p.view, position: i })),
  };

  return (
    <Container className="max-w-4xl py-10">
      <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.12em] text-gold-ink">{editId ? 'Edit listing' : 'Sell your car'}</p>
      <h1 className="text-3xl font-bold tracking-tight">{editId ? 'Update your listing' : 'List your car in seven steps'}</h1>
      <p className="mt-1.5 text-[15px] text-ink-muted">{editId ? (autoLive ? 'Changes go live straight away.' : 'Changes to a live listing send it back for a quick review.') : `Your progress is saved on this device. ${autoLive ? 'Your car goes live as soon as you submit.' : 'Listings go live after admin approval.'}`}</p>
      <div className="mt-6"><Stepper steps={STEPS} current={step} /></div>

      <section className="mt-5 flex flex-col gap-5 rounded-card border border-line bg-white p-6 shadow-card sm:p-8">
        {step === 0 && (
          <>
            <h2 className="text-xl font-semibold">Which car are you selling?</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Manufacturer" required value={d.make} onChange={(e) => { setOtherModel(false); setD((x) => ({ ...x, make: e.target.value, model: '' })); }} error={errors.make}>
                <option value="">Select manufacturer</option>{MAKE_NAMES.map((m) => <option key={m}>{m}</option>)}
              </Select>
              {models.length > 0 && !otherModel ? (
                <Select label="Model" required value={d.model} onChange={(e) => { if (e.target.value === '__other') { setOtherModel(true); setD((x) => ({ ...x, model: '' })); } else setD((x) => ({ ...x, model: e.target.value })); }} error={errors.model}>
                  <option value="">Select model</option>{models.map((m) => <option key={m}>{m}</option>)}<option value="__other">Other model…</option>
                </Select>
              ) : (
                <div className="flex flex-col gap-1">
                  <Input label="Model" required value={d.model} onChange={set('model')} error={errors.model} disabled={!d.make} placeholder="Type the model name" />
                  {models.length > 0 && <button type="button" className="self-start text-[13px] font-semibold text-link" onClick={() => { setOtherModel(false); setD((x) => ({ ...x, model: '' })); }}>Choose from the list instead</button>}
                </div>
              )}
              <Input label="Variant" value={d.variant} onChange={set('variant')} placeholder="e.g. SX(O) 1.5 Diesel AT" error={errors.variant} />
              <Select label="Manufacturing year" required value={d.year} onChange={set('year')} error={errors.year}>
                <option value="">Select year</option>{Array.from({ length: 30 }, (_, i) => currentYear - i).map((y) => <option key={y}>{y}</option>)}
              </Select>
              <Select label="Body type" required value={d.body_type} onChange={set('body_type')} error={errors.body_type}>
                <option value="">Select body type</option>{BODY_TYPES.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
              </Select>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="text-xl font-semibold">Registration and usage</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Registration city" required value={d.registration_city} onChange={set('registration_city')} error={errors.registration_city}>
                <option value="">Select city</option>{CITIES.map((c) => <option key={c}>{c}</option>)}
              </Select>
              <Select label="Registration year" value={d.registration_year} onChange={set('registration_year')} error={errors.registration_year}>
                <option value="">Same as manufacturing</option>{Array.from({ length: 30 }, (_, i) => currentYear - i).map((y) => <option key={y}>{y}</option>)}
              </Select>
              <Input label="Registration number" value={d.registration_number} onChange={set('registration_number')} placeholder="KA01AB1234" error={errors.registration_number} hint="Buyers see only the state code, like DL ** ** ****. The full number is seen only by our team." autoCapitalize="characters" />
              <Input label="Kilometres driven" required inputMode="numeric" value={d.km} onChange={(e) => setD((x) => ({ ...x, km: e.target.value.replace(/\D/g, '') }))} error={errors.km} placeholder="e.g. 42000" />
              <Select label="Fuel type" required value={d.fuel} onChange={set('fuel')} error={errors.fuel}><option value="">Select fuel</option>{FUELS.map((f) => <option key={f}>{f}</option>)}</Select>
              <Select label="Transmission" required value={d.transmission} onChange={set('transmission')} error={errors.transmission}><option value="">Select transmission</option>{TRANSMISSIONS.map((t) => <option key={t}>{t}</option>)}</Select>
              <Select label="Ownership" required value={d.ownership} onChange={set('ownership')} error={errors.ownership}>{OWNERSHIP.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-xl font-semibold">Car condition report</h2>
            <p className="-mt-3 text-sm text-ink-muted">These details go into your downloadable car report (PDF). Buyers trust listings with a report — be honest, it saves time for everyone.</p>
            <ReportForm value={d.report} onChange={(report) => setD((x) => ({ ...x, report }))} />
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-xl font-semibold">Price and description</h2>
            <Input label="Expected selling price (₹)" required inputMode="numeric" value={d.price} onChange={(e) => setD((x) => ({ ...x, price: e.target.value.replace(/\D/g, '') }))} error={errors.price}
              hint={Number(d.price) >= 10000 ? `${formatPrice(Number(d.price))} (${formatINR(Number(d.price))})` : 'Not sure? Try our indicative valuation tool.'} />
            <Link to="/valuation" target="_blank" className="-mt-2 text-sm font-semibold text-link">Open the valuation tool in a new tab</Link>
            <Textarea label="Description" required value={d.description} onChange={set('description')} rows={7} maxLength={4000} error={errors.description}
              placeholder="Service history, condition, tyres, accessories, insurance validity, reason for selling…" hint={`${d.description.length}/4000`} />
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="text-xl font-semibold">Photos</h2>
            <p className="-mt-3 text-sm text-ink-muted">Tap each box to add that photo. The picture in each box shows where to stand or which part to shoot. Photos marked <span className="text-danger">*</span> are required.</p>
            <GuidedPhotos userId={user.id} carId={d.carId} items={photos} onChange={setPhotos} showErrors={!!errors.photos} />
            {errors.photos && <Alert kind="error">{errors.photos}</Alert>}
          </>
        )}

        {step === 5 && (
          <>
            <h2 className="text-xl font-semibold">Your contact details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Full name" required value={d.seller_name} onChange={set('seller_name')} error={errors.seller_name} autoComplete="name" hint="Shown on the listing." />
              <Input label="Email" required type="email" value={d.seller_email} onChange={set('seller_email')} error={errors.seller_email} autoComplete="email" />
              <Input label="Mobile number" required type="tel" inputMode="tel" value={d.seller_phone} onChange={set('seller_phone')} error={errors.seller_phone} autoComplete="tel" hint="Shown only to buyers who send an enquiry." />
              <Select label="City (where the car is)" required value={d.city} onChange={set('city')} error={errors.city}><option value="">Select city</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select>
            </div>
            <PhoneOtp phone={d.seller_phone} />
          </>
        )}

        {step === 6 && (
          <>
            <h2 className="text-xl font-semibold">Preview your listing</h2>
            <div className="grid gap-6 md:grid-cols-[300px_1fr]">
              <div className="pointer-events-none"><CarCard car={previewCar} /></div>
              <dl className="grid grid-cols-[auto_1fr] content-start gap-x-6 gap-y-2.5 text-sm">
                {[
                  ['Car', `${d.year} ${d.make} ${d.model.trim()} ${d.variant}`], ['Body type', BODY_TYPES.find((b) => b.slug === d.body_type)?.name ?? ''],
                  ['Registration', `${d.registration_city}${d.registration_number ? ` · ${d.registration_number.toUpperCase()}` : ''}`],
                  ['Usage', `${Number(d.km).toLocaleString('en-IN')} km · ${d.fuel} · ${d.transmission} · ${OWNERSHIP.find((o) => String(o.value) === d.ownership)?.label}`],
                  ['Price', `${formatPrice(Number(d.price))} (${formatINR(Number(d.price))})`], ['Photos', `${previewCar.car_images!.length} uploaded`],
                  ['Contact', `${d.seller_name} · ${d.seller_phone} · ${d.seller_email}`], ['Location', d.city],
                ].map(([k, v]) => <Fragment key={k}><dt className="text-ink-muted">{k}</dt><dd className="font-semibold">{v}</dd></Fragment>)}
              </dl>
            </div>
            <div className="rounded-xl bg-surface-sunken p-4 text-sm leading-relaxed"><p className="font-semibold">Description</p><p className="mt-1 whitespace-pre-line text-ink-muted">{d.description}</p></div>
            <Alert kind="info">By submitting you confirm you own this car or are authorised to sell it, and that the details are accurate. {autoLive ? <>Your car goes <strong>live on the website straight away</strong>, and you can download its car report.</> : <>The listing will be <strong>Pending approval</strong> until an administrator reviews it.</>}</Alert>
            {submitError && <Alert kind="error">{submitError}</Alert>}
          </>
        )}

        <div className="flex justify-between gap-3 border-t border-line pt-5">
          <Button variant="ghost" onClick={step === 0 ? () => navigate(-1) : back}>{step === 0 ? 'Cancel' : 'Back'}</Button>
          {step < LAST ? <Button onClick={next}>Continue</Button> : <Button variant="accent" onClick={submit} loading={submitting}>{editId ? 'Save changes' : 'Submit listing'}</Button>}
        </div>
      </section>
    </Container>
  );
}
