import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calculator, Calendar, CalendarCheck, ChevronLeft, ChevronRight, Cog, Expand, Flag, Fuel, Gauge, Heart, MapPin, MessageCircle, Phone, Scale, Share2, ShieldCheck, User, X } from 'lucide-react';
import { useContact } from '@/components/SiteContent';
import { telHref, waHref } from '@/api/site';
import { COMPARE_MAX, addRecent, toggleCompare, useCompare } from '@/lib/localLists';
import clsx from 'clsx';
import { Alert, Badge, Button, Container, Input, Select, Spinner, Textarea, useSeo } from '@/components/ui';
import { CarGrid, CarPhoto } from '@/components/cars/CarCard';
import { getCar, getSellerContact, listCars } from '@/api/cars';
import { reportCar, sendCarEnquiry, subscribeNewsletter } from '@/api/misc';
import { OptIn } from '@/components/Newsletter';
import { BODY_TYPES } from '@/lib/constants';
import { calcEmi, formatINR, formatKm, formatPrice, conditionLabel, timeAgo } from '@/lib/format';
import { enquirySchema, fieldErrors } from '@/lib/validation';
import { friendlyError, isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import type { Car } from '@/lib/types';
import Static from './Static';

function useSwipe(onLeft: () => void, onRight: () => void) {
  const start = useRef<number | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => { start.current = e.touches[0].clientX; },
    onTouchEnd: (e: React.TouchEvent) => {
      if (start.current === null) return;
      const dx = e.changedTouches[0].clientX - start.current; start.current = null;
      if (Math.abs(dx) > 40) (dx < 0 ? onLeft : onRight)();
    },
  };
}

/** Full-screen photo viewer: arrows, swipe, keyboard, thumbnails. */
function Lightbox({ car, index, onIndex, onClose }: { car: Car; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const imgs = car.car_images ?? [];
  const n = imgs.length;
  const go = (d: number) => onIndex((index + d + n) % n);
  const swipe = useSwipe(() => go(1), () => go(-1));
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  });
  useEffect(() => { setZoom(false); }, [index]);
  const im = imgs[index];
  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#05070F] text-white" role="dialog" aria-modal="true" aria-label="Photos">
      <div className="flex items-center justify-between px-4 py-3">
        <p className="text-sm font-semibold">{car.year} {car.make} {car.model} · {index + 1} / {n}</p>
        <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10" aria-label="Close photos"><X className="h-6 w-6" /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden" {...swipe}>
        {im && <img key={im.id} src={im.url} alt={`${car.make} ${car.model} photo ${index + 1}`} onClick={() => setZoom((z) => !z)}
          className={clsx('max-h-full max-w-full select-none object-contain transition-transform duration-300', zoom ? 'scale-[1.8] cursor-zoom-out' : 'cursor-zoom-in')} />}
        {n > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-3 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white/20"><ChevronLeft className="h-6 w-6" /></button>
            <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-3 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white/20"><ChevronRight className="h-6 w-6" /></button>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="flex justify-center gap-2 overflow-x-auto px-4 py-3">
          {imgs.map((x, k) => (
            <button key={x.id} type="button" onClick={() => onIndex(k)} aria-label={`Photo ${k + 1}`} aria-pressed={k === index}
              className={clsx('h-14 w-20 flex-none overflow-hidden rounded-md border-2 transition', k === index ? 'border-white' : 'border-transparent opacity-50 hover:opacity-90')}>
              <img src={x.url} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Gallery({ car }: { car: Car }) {
  const imgs = car.car_images ?? [];
  const [i, setI] = useState(0);
  const [full, setFull] = useState(false);
  const n = Math.max(1, imgs.length);
  const go = (d: number) => setI((x) => (x + d + n) % n);
  const swipe = useSwipe(() => go(1), () => go(-1));
  return (
    <div className="flex flex-col gap-3">
      {full && imgs.length > 0 && <Lightbox car={car} index={i} onIndex={setI} onClose={() => setFull(false)} />}
      <div {...swipe} className="group relative aspect-[16/10] overflow-hidden rounded-card border border-line bg-surface-sunken"
        onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }} tabIndex={imgs.length > 1 ? 0 : -1} aria-label="Photo gallery, use arrow keys">
        <button type="button" onClick={() => imgs.length && setFull(true)} className="block h-full w-full cursor-zoom-in" aria-label="Open full-screen photos"><CarPhoto car={car} index={i} eager className="transition duration-700 group-hover:scale-[1.03]" /></button>
        {imgs.length > 0 && <span className="pointer-events-none absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[13px] font-semibold text-white backdrop-blur"><Expand className="h-3.5 w-3.5" aria-hidden />View all photos</span>}
        <div className="absolute left-4 top-4 flex gap-2">{car.is_demo && <Badge tone="warning">Demo listing</Badge>}</div>
        {imgs.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow-card"><ChevronLeft className="h-5 w-5" aria-hidden /></button>
            <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow-card"><ChevronRight className="h-5 w-5" aria-hidden /></button>
            <span className="absolute bottom-4 right-4 rounded-full bg-[#22346FB3] px-3 py-1 text-[13px] font-semibold text-white">{i + 1} / {imgs.length}</span>
          </>
        )}
      </div>
      {imgs.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {imgs.map((im, k) => (
            <button key={im.id} type="button" onClick={() => setI(k)} aria-label={`Show photo ${k + 1}${im.view ? ` (${im.view})` : ''}`} aria-pressed={k === i}
              className={clsx('h-16 w-24 flex-none overflow-hidden rounded-lg border-2', k === i ? 'border-gold' : 'border-transparent opacity-80 hover:opacity-100')}>
              <img src={im.url} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EnquiryForm({ car, onSent }: { car: Car; onSent: () => void }) {
  const { profile, user } = useAuth();
  const [form, setForm] = useState({ name: profile?.full_name ?? '', phone: profile?.phone ?? '', email: user?.email ?? '', message: `Hi, is the ${car.year} ${car.make} ${car.model} still available? I'd like to arrange a viewing.` });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [optIn, setOptIn] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setMsg('');
    const parsed = enquirySchema.safeParse(form);
    if (!parsed.success) { setErrors(fieldErrors(parsed.error)); return; }
    setErrors({}); setBusy(true);
    try {
      await sendCarEnquiry({ car_id: car.id, ...parsed.data, email: parsed.data.email || undefined });
      if (optIn && parsed.data.email) void subscribeNewsletter({ email: parsed.data.email, name: parsed.data.name, phone: parsed.data.phone, source: 'enquiry' }).catch(() => undefined);
      onSent();
    }
    catch (err) { setMsg(friendlyError(err)); }
    finally { setBusy(false); }
  }

  if (car.is_demo) return <Alert kind="warning">This is a demo listing, so enquiries are switched off.</Alert>;
  if (!isSupabaseConfigured) return <Alert kind="warning">Enquiries are available once the backend is connected.</Alert>;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
      <Input label="Your name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} autoComplete="name" />
      <Input label="Mobile number" required type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} error={errors.phone} hint="Shared only with this seller." autoComplete="tel" />
      <Input label="Email (optional)" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} autoComplete="email" />
      <Textarea label="Message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} error={errors.message} rows={3} />
      {form.email.trim() && <OptIn checked={optIn} onChange={setOptIn} />}
      {msg && <Alert kind="error">{msg}</Alert>}
      <Button type="submit" loading={busy}>Send enquiry</Button>
      {!user && <p className="text-[13px] text-ink-muted"><Link to="/login" className="font-semibold text-link">Sign in</Link> to track replies and see the seller's number after enquiring.</p>}
    </form>
  );
}

function ReportListing({ carId }: { carId: string }) {
  const { user } = useAuth();
  const { notify } = useApp();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('wrong_details');
  const [details, setDetails] = useState('');
  if (!isSupabaseConfigured || carId.startsWith('demo-')) return null;
  if (!open) return <button type="button" onClick={() => (user ? setOpen(true) : notify('Sign in to report a listing.', 'info'))} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><Flag className="h-4 w-4" aria-hidden />Report this listing</button>;
  return (
    <form className="flex flex-col gap-3 rounded-card border border-line bg-white p-5" onSubmit={async (e) => {
      e.preventDefault();
      try { await reportCar(carId, reason, details.slice(0, 1000)); notify('Thanks — our team will review this listing.'); setOpen(false); }
      catch (err) { notify(friendlyError(err), 'error'); }
    }}>
      <Select label="What's wrong?" value={reason} onChange={(e) => setReason(e.target.value)}>
        <option value="wrong_details">Incorrect details</option><option value="wrong_price">Misleading price</option><option value="sold">Already sold</option>
        <option value="fake">Suspected fake listing</option><option value="spam">Spam</option><option value="other">Other</option>
      </Select>
      <Textarea label="Details (optional)" value={details} onChange={(e) => setDetails(e.target.value)} rows={3} maxLength={1000} />
      <div className="flex gap-2"><Button type="submit" size="sm">Submit report</Button><Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}

const SLOTS = ['10 AM – 12 PM', '12 PM – 2 PM', '2 PM – 4 PM', '4 PM – 6 PM'];
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function TestDriveForm({ car, onSent }: { car: Car; onSent: () => void }) {
  const { profile, user } = useAuth();
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const last = new Date(); last.setDate(last.getDate() + 30);
  const [f, setF] = useState({ name: profile?.full_name ?? '', phone: profile?.phone ?? '', date: isoDay(tomorrow), slot: SLOTS[0] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setMsg('');
    const when = new Date(`${f.date}T00:00:00`);
    const day = when.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const parsed = enquirySchema.safeParse({ name: f.name, phone: f.phone, email: user?.email ?? '', message: `Test drive request: ${day}, ${f.slot}.` });
    const errs = parsed.success ? {} : fieldErrors(parsed.error);
    if (Number.isNaN(when.getTime()) || f.date < isoDay(tomorrow) || f.date > isoDay(last)) errs.date = 'Choose a date within the next 30 days';
    if (Object.keys(errs).length || !parsed.success) { setErrors(errs); return; }
    setErrors({}); setBusy(true);
    try { await sendCarEnquiry({ car_id: car.id, ...parsed.data, email: parsed.data.email || undefined }); onSent(); }
    catch (err) { setMsg(friendlyError(err)); } finally { setBusy(false); }
  }
  if (car.is_demo || !isSupabaseConfigured) return null;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Input label="Date" type="date" required min={isoDay(tomorrow)} max={isoDay(last)} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} error={errors.date} />
        <Select label="Time" value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>{SLOTS.map((s) => <option key={s}>{s}</option>)}</Select>
      </div>
      <Input label="Your name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={errors.name} autoComplete="name" />
      <Input label="Mobile number" required type="tel" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} error={errors.phone} autoComplete="tel" />
      {msg && <Alert kind="error">{msg}</Alert>}
      <Button type="submit" variant="accent" loading={busy}><CalendarCheck className="h-4 w-4" aria-hidden />Book test drive</Button>
      <p className="text-xs text-ink-muted">Free. The seller will call you to confirm the time and place.</p>
    </form>
  );
}

function emiFor(principal: number, ratePa: number, months: number) {
  const r = ratePa / 12 / 100;
  return r === 0 ? principal / months : (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}

function EmiCalculator({ price }: { price: number }) {
  const [down, setDown] = useState(20); // % of price
  const [months, setMonths] = useState(60);
  const [rate, setRate] = useState(9.5);
  const loan = Math.round(price * (1 - down / 100));
  const emi = Math.round(emiFor(loan, rate, months));
  const interest = Math.max(0, emi * months - loan);
  const pct = loan + interest > 0 ? Math.round((loan / (loan + interest)) * 100) : 100;
  const slider = (label: string, value: string, input: React.ReactNode) => (
    <label className="flex flex-col gap-2"><span className="flex justify-between text-sm"><span className="text-ink-muted">{label}</span><span className="font-semibold">{value}</span></span>{input}</label>
  );
  return (
    <section id="emi" data-reveal className="scroll-mt-28 rounded-card border border-line bg-white p-6">
      <h2 className="mb-1 flex items-center gap-2 text-xl font-semibold"><Calculator className="h-5 w-5 text-navy" aria-hidden />EMI calculator</h2>
      <p className="mb-5 text-sm text-ink-muted">Move the sliders to plan your monthly payment.</p>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          {slider('Down payment', `${formatINR(price - loan)} (${down}%)`, <input type="range" min={0} max={90} step={5} value={down} onChange={(e) => setDown(+e.target.value)} className="accent-navy" aria-label="Down payment percent" />)}
          {slider('Loan tenure', `${months} months`, <input type="range" min={12} max={84} step={12} value={months} onChange={(e) => setMonths(+e.target.value)} className="accent-navy" aria-label="Loan tenure in months" />)}
          {slider('Interest rate', `${rate.toFixed(1)}% p.a.`, <input type="range" min={7} max={18} step={0.5} value={rate} onChange={(e) => setRate(+e.target.value)} className="accent-navy" aria-label="Interest rate" />)}
        </div>
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl bg-gradient-to-br from-[#0B1433] to-navy p-5 text-center text-white">
          <div className="relative h-28 w-28 rounded-full" style={{ background: `conic-gradient(#9FB2F0 ${pct * 3.6}deg, rgba(255,255,255,0.15) 0deg)` }}>
            <div className="absolute inset-3 grid place-items-center rounded-full bg-[#0F1A42]"><span className="text-xs text-[#AEB8CF]">per month</span></div>
          </div>
          <p className="text-3xl font-extrabold">{formatINR(emi)}</p>
          <div className="grid w-full grid-cols-2 gap-2 text-left text-xs">
            <p><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#9FB2F0]" />Loan {formatINR(loan)}</p>
            <p><span className="mr-1 inline-block h-2 w-2 rounded-full bg-white/30" />Interest {formatINR(interest)}</p>
          </div>
        </div>
      </div>
      <p className="mt-4 text-xs text-ink-muted">Indicative only. Final EMI depends on the lender's approval, rate and fees.</p>
    </section>
  );
}

/** Bottom bar with price and quick actions (phone: always; desktop: after scrolling past the price). */
function StickyCarBar({ car }: { car: Car }) {
  const c = useContact();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 520);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const url = `${window.location.origin}/cars/${car.id}`;
  const msg = `Hi, I'm interested in the ${car.year} ${car.make} ${car.model} (${formatPrice(car.price)}) on THE DIVINE 9 CARS: ${url}`;
  const toTestDrive = () => document.getElementById('test-drive')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return (
    <div className={clsx('fixed inset-x-0 z-40 border-t border-line bg-white/95 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur transition-transform duration-300',
      'bottom-[60px] lg:bottom-0', show ? 'translate-y-0' : 'translate-y-0 lg:translate-y-[120%]')}>
      <Container className="flex items-center gap-3 py-2.5">
        <div className="hidden h-12 w-16 flex-none overflow-hidden rounded-lg sm:block"><CarPhoto car={car} /></div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{car.year} {car.make} {car.model}</p>
          <p className="text-lg font-extrabold leading-6 text-navy">{formatPrice(car.price)}</p>
        </div>
        {c.whatsapp && <a href={`${waHref(c.whatsapp)}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" aria-label="Ask on WhatsApp" className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#25D366] px-3 font-semibold text-[#073B1D] sm:px-4"><MessageCircle className="h-5 w-5" aria-hidden /><span className="hidden sm:inline">WhatsApp</span></a>}
        {c.phone && <a href={telHref(c.phone)} aria-label="Call us" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong px-3 font-semibold sm:px-4"><Phone className="h-5 w-5" aria-hidden /><span className="hidden sm:inline">Call</span></a>}
        {!car.is_demo && <button type="button" onClick={toTestDrive} className="shine inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-3 font-semibold text-white sm:px-4"><CalendarCheck className="h-5 w-5" aria-hidden /><span className="hidden md:inline">Book test drive</span><span className="md:hidden">Test drive</span></button>}
      </Container>
    </div>
  );
}

function ShareCompare({ car }: { car: Car }) {
  const ids = useCompare();
  const { notify } = useApp();
  const on = ids.includes(car.id);
  async function share() {
    const url = `${window.location.origin}/cars/${car.id}`;
    const text = `${car.year} ${car.make} ${car.model} for ${formatPrice(car.price)} on THE DIVINE 9 CARS`;
    try {
      if (navigator.share) await navigator.share({ title: text, text, url });
      else { await navigator.clipboard.writeText(url); notify('Link copied'); }
    } catch { /* cancelled */ }
  }
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button variant="outline" aria-pressed={on} onClick={() => { if (!toggleCompare(car.id)) notify(`You can compare up to ${COMPARE_MAX} cars`, 'info'); }}>
        <Scale className="h-4 w-4" aria-hidden />{on ? 'In compare' : 'Compare'}
      </Button>
      <Button variant="outline" onClick={() => void share()}><Share2 className="h-4 w-4" aria-hidden />Share</Button>
    </div>
  );
}

export default function CarDetail() {
  const { id = '' } = useParams();
  const { favourites, toggleFavourite } = useApp();
  const { user } = useAuth();
  const [car, setCar] = useState<Car | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [tdSent, setTdSent] = useState(false);
  const [contact, setContact] = useState<{ seller_name: string; seller_phone: string } | null>(null);
  const [similar, setSimilar] = useState<Car[]>([]);

  useEffect(() => {
    let live = true;
    setCar(undefined); setSent(false); setTdSent(false); setContact(null);
    getCar(id).then((c) => {
      if (!live) return;
      setCar(c);
      if (c && c.status === 'approved') addRecent(c.id);
      if (c) listCars({ body: c.body_type, sort: 'recent' }).then((r) => live && setSimilar(r.cars.filter((x) => x.id !== c.id).slice(0, 4))).catch(() => undefined);
    }).catch((e) => live && (setError(friendlyError(e)), setCar(null)));
    return () => { live = false; };
  }, [id]);

  // Signed-in users who already enquired can see the number straight away.
  useEffect(() => {
    if (!car || car.is_demo || !user || !isSupabaseConfigured) return;
    getSellerContact(car.id).then(setContact).catch(() => undefined);
  }, [car, user, sent, tdSent]);

  const title = car ? `${car.year} ${car.make} ${car.model}` : 'Car';
  useSeo(car ? `${title} ${car.variant ?? ''} — ${formatPrice(car.price)} in ${car.city}` : 'Car details',
    car ? `${title} ${car.variant ?? ''}, ${formatKm(car.km)}, ${car.fuel}, ${car.transmission}, ${conditionLabel(car)}, ${car.city}. Asking ${formatPrice(car.price)}.` : undefined);

  if (car === undefined) return <Spinner label="Loading car" />;
  if (car === null) return error ? <Container className="py-16"><Alert kind="error">{error}</Alert></Container> : <Static page="404" />;

  const fav = favourites.has(car.id);
  const emi = calcEmi(car.price * 0.8, 9.5, 60).emi;
  const notLive = car.status !== 'approved';
  const specs: [typeof Gauge, string, string][] = [
    [Calendar, 'Make year', String(car.year)], [Calendar, 'Registration', `${car.registration_city}${car.registration_year ? ` · ${car.registration_year}` : ''}`],
    [Gauge, 'Kilometres', formatKm(car.km)], [Fuel, 'Fuel', car.fuel], [Cog, 'Transmission', car.transmission],
    [User, 'Ownership', conditionLabel(car)], [Cog, 'Body type', BODY_TYPES.find((b) => b.slug === car.body_type)?.name ?? car.body_type],
    ...(car.reg_masked ? [[ShieldCheck, 'Reg number', car.reg_masked] as [typeof Gauge, string, string]] : []),
    [MapPin, 'Car location', car.city],
    ...(car.color ? [[Cog, 'Colour', car.color] as [typeof Gauge, string, string]] : []),
  ];

  return (
    <Container className="py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-[13px] text-ink-muted">
        <Link to="/" className="text-link">Home</Link> › <Link to="/cars" className="text-link">Used cars</Link> › <Link to={`/cars?make=${encodeURIComponent(car.make)}`} className="text-link">{car.make}</Link> › {car.model}
      </nav>
      {notLive && <Alert kind="warning" className="mb-5" title={`This listing is ${car.status === 'pending' ? 'pending approval' : car.status}`}>Only you{car.seller_id !== user?.id ? ' (as admin)' : ''} can see it. {car.status === 'rejected' && car.rejection_reason ? `Reason: ${car.rejection_reason}` : ''}</Alert>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Gallery car={car} />
          <section className="rounded-card border border-line bg-white p-6">
            <h2 className="mb-4 text-xl font-semibold">Specifications</h2>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {specs.map(([Icon, k, v]) => (
                <div key={k} className="rounded-xl bg-surface-sunken p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><Icon className="h-3.5 w-3.5" aria-hidden />{k}</dt>
                  <dd className="mt-1 text-[15px] font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="rounded-card border border-line bg-white p-6">
            <h2 className="mb-3 text-xl font-semibold">Seller's description</h2>
            <p className="whitespace-pre-line leading-7">{car.description || 'No description provided.'}</p>
            <p className="mt-4 text-[13px] text-ink-muted">Listed {timeAgo(car.created_at)} · {car.views.toLocaleString('en-IN')} views</p>
          </section>
          <EmiCalculator price={car.price} />
          <ReportListing carId={car.id} />
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <section className="flex flex-col gap-3.5 rounded-card border border-line bg-white p-6 shadow-card">
            <div className="flex flex-wrap gap-2">
              {car.status === 'approved' && <Badge tone="success">Available</Badge>}
              {car.is_featured && <Badge tone="gold">Featured</Badge>}
              {car.has_report && <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-bold text-success"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />Car report available</span>}
              {car.is_demo && <Badge tone="warning">Demo listing</Badge>}
            </div>
            <h1 className="text-[26px] font-bold leading-tight tracking-tight">{title}</h1>
            {car.variant && <p className="-mt-2 text-[15px] text-ink-muted">{car.variant}</p>}
            <p className="text-sm text-ink-muted">{[formatKm(car.km), car.fuel, car.transmission, conditionLabel(car), car.city].join(' · ')}</p>
            <div><p className="text-[32px] font-extrabold leading-10">{formatPrice(car.price)}</p><p className="text-[13px] text-ink-muted">{formatINR(car.price)} · asking price</p></div>
            <Button variant="outline" onClick={() => void toggleFavourite(car.id)} aria-pressed={fav}>
              <Heart className={clsx('h-4 w-4', fav && 'fill-danger text-danger')} aria-hidden />{fav ? 'Saved' : 'Save to favourites'}
            </Button>
            <ShareCompare car={car} />
            <a href="#emi" onClick={(e) => { e.preventDefault(); document.getElementById('emi')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="text-sm font-semibold text-link">EMI from {formatINR(emi)}/month* — calculate</a>
            <p className="text-xs text-ink-muted">*80% loan, 9.5% p.a., 60 months. Indicative; subject to lender approval.</p>
          </section>

          <section className="rounded-card border border-line bg-white p-6">
            <h2 className="mb-3 text-base font-semibold">Seller</h2>
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-navy font-bold text-white">{car.seller_name.slice(0, 1).toUpperCase()}</span>
              <div><p className="font-semibold">{car.seller_name}</p><p className="text-[13px] text-ink-muted">{car.is_demo ? 'Demo seller' : 'Individual seller'} · {car.city}</p></div>
            </div>
            {contact ? (
              <div className="mt-4 flex gap-2">
                <a href={`tel:${contact.seller_phone}`} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-navy font-semibold text-white"><Phone className="h-4 w-4" aria-hidden />{contact.seller_phone}</a>
                <a href={`https://wa.me/${contact.seller_phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-xl border border-line-strong px-4 font-semibold">WhatsApp</a>
              </div>
            ) : !car.is_demo && <p className="mt-3 text-[13px] text-ink-muted">The seller's number appears here after you send an enquiry while signed in.</p>}
          </section>

          {!car.is_demo && !notLive && (<section id="test-drive" className="scroll-mt-28 rounded-card border border-line bg-white p-6">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold"><CalendarCheck className="h-5 w-5 text-navy" aria-hidden />Book a free test drive</h2>
            {tdSent ? <Alert kind="success" title="Test drive requested">The seller will call you to confirm.{user ? ' Track it under Dashboard › Enquiries.' : ''}</Alert> : <TestDriveForm car={car} onSent={() => setTdSent(true)} />}
          </section>)}
          <section className="rounded-card border border-line bg-white p-6">
            {sent ? (
              <Alert kind="success" title="Enquiry sent">The seller has your details. {user ? 'Track it under Dashboard › Enquiries.' : ''}</Alert>
            ) : (
              <><h2 className="mb-4 text-base font-semibold">Ask the seller</h2><EnquiryForm car={car} onSent={() => setSent(true)} /></>
            )}
          </section>
        </aside>
      </div>

      {!notLive && <StickyCarBar car={car} />}
      {similar.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-5 text-2xl font-bold">Similar cars</h2>
          <CarGrid cars={similar} />
        </section>
      )}
    </Container>
  );
}
