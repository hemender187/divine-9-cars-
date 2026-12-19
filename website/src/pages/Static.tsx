import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronDown, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { sendContactMessage, subscribeNewsletter } from '@/api/misc';
import { OptIn } from '@/components/Newsletter';
import { CursorGlow, GoldDust } from '@/components/effects';
import { friendlyError } from '@/lib/supabase';
import { Alert, Button, ButtonLink, Container, Input, Textarea, useSeo } from '@/components/ui';
import { BRAND } from '@/lib/constants';
import { useContact } from '@/components/SiteContent';
import { telHref, waHref } from '@/api/site';

type Page = 'about' | 'contact' | 'faqs' | 'terms' | 'privacy' | 'refund' | 'delete-account' | '404';

function Prose({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <Container className="max-w-3xl py-12">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {updated && <p className="mt-2 text-sm text-ink-muted">Last updated: {updated}</p>}
      <div className="mt-8 flex flex-col gap-4 leading-7 text-ink [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </Container>
  );
}

const TEMPLATE_NOTE = <Alert kind="warning">Template text — have this reviewed by a qualified lawyer and updated with your registered business details before launch.</Alert>;

const FAQS: [string, string][] = [
  ['How do I sell my car?', 'Create a free account, choose Sell Car and complete the steps: car details, registration, condition report, price, guided photos and contact details. Your car goes live as soon as you submit, and you can download a PDF car report.'],
  ['Does my listing need approval?', 'Yes. Every car is checked by our team before it appears on the website, usually within a day. You can see the status (Pending approval, Live or Needs changes) in your dashboard, and we will tell you if anything needs fixing.'],
  ['Is it free to list?', 'Listing is currently free. If that changes, we will tell you clearly before you submit.'],
  ['How do buyers contact me?', 'Buyers send an enquiry from your listing. You see it under Dashboard › Enquiries with their name and number. Your number is shown only to buyers who have enquired.'],
  ['What are “Demo listings”?', 'Sample cars used to show how the site works before real inventory arrives. They are always badged and cannot be enquired about.'],
  ['How accurate is the car valuation?', 'It is an indicative estimate based on a standard depreciation model, not a live market price or an offer. Condition, service history and local demand all affect the real price.'],
  ['Do you provide car loans?', 'We help you plan with the EMI calculator and can connect you with lenders. Approval, rate and tenure are always subject to the lender\'s terms.'],
  ['Can I edit or remove my listing?', 'Yes. From your dashboard you can edit, pause, mark as sold or delete any listing. Edits to a live listing are checked again by our team before they appear.'],
];

const PROFILE: [string, ReactNode][] = [
  ['Registered legal name', 'The Divine 9 Cars'],
  ['Legal structure', 'Sole Proprietorship'],
  ['Founder', 'Hemender Kumar'],
  ['Year of establishment', '2026'],
  ["Founder's industry experience", '20+ years'],
  ['Business category', 'Pre-Owned Automobile Marketplace & Direct Trading'],
  ['Website', <a key="w" href="https://www.divine9cars.com" className="font-semibold text-link">www.divine9cars.com</a>],
];
const BRANDS_WORKED = ['Mercedes-Benz', 'BMW', 'Jaguar Land Rover', 'Toyota', 'Honda', 'Maruti Suzuki', 'Cars24 Elite'];

function AboutPage() {
  useSeo('About us', 'THE DIVINE 9 CARS — a trusted pre-owned automobile marketplace founded by Hemender Kumar, with 20+ years of automotive experience.');
  return (
    <div>
      <section className="relative isolate overflow-hidden bg-[#0B1433] py-16 text-white sm:py-20">
        <span className="glow-orb -z-10 h-80 w-80 bg-[#2A4392] right-[-6rem] top-[-6rem]" aria-hidden />
        <GoldDust className="-z-[5]" density={50} />
        <CursorGlow />
        <Container className="max-w-4xl">
          <p className="eyebrow-line is-visible text-xs font-bold uppercase tracking-[0.16em] text-[#D9BC78]">About us</p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-6xl"><span className="gold-shimmer">THE DIVINE 9 CARS</span></h1>
          <p className="mt-4 text-2xl font-semibold text-[#E8D9A8]">Trust. Transparency. Value.</p>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-[#C9D2E3]">A trusted, customer-focused pre-owned automobile marketplace, built on more than two decades of automotive experience.</p>
        </Container>
      </section>

      <Container className="grid max-w-5xl gap-10 py-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-10 leading-8 text-ink">
          <section data-reveal>
            <h2 className="text-2xl font-bold">Our story</h2>
            <div className="mt-4 flex flex-col gap-4 text-[17px]">
              <p>The Divine 9 Cars was established in 2026 with a vision to create a trusted and customer-focused pre-owned automobile marketplace.</p>
              <p>Founded by <strong>Hemender Kumar</strong>, an automotive professional with over two decades of experience, the company brings together extensive industry knowledge, premium dealership experience and a strong understanding of the Indian used-car market.</p>
              <p>Having worked with leading automotive organisations including Mercedes-Benz, BMW, Jaguar Land Rover, Toyota, Honda, Maruti Suzuki and Cars24 Elite, the founder brings practical expertise in vehicle procurement, valuation, sales, partnerships and dealership operations.</p>
              <p>The Divine 9 Cars operates through two complementary business models: connecting buyers and sellers through its marketplace platform and directly purchasing and selling pre-owned vehicles.</p>
              <p>Our aim is to simplify car transactions by combining professional automotive expertise with transparency, convenience and customer confidence.</p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {BRANDS_WORKED.map((b) => <span key={b} className="rounded-full border border-line-strong bg-white px-3 py-1 text-sm font-semibold text-navy">{b}</span>)}
            </div>
          </section>

          <div className="grid gap-5 sm:grid-cols-2">
            <section data-reveal className="rounded-card border border-line bg-white p-6">
              <h2 className="text-lg font-bold text-navy">Our vision</h2>
              <p className="mt-2 text-[15px] leading-7">To become a trusted and recognised name in India's pre-owned automobile marketplace.</p>
            </section>
            <section data-reveal style={{ ['--reveal-delay' as string]: '100ms' }} className="rounded-card border border-line bg-white p-6">
              <h2 className="text-lg font-bold text-navy">Our mission</h2>
              <p className="mt-2 text-[15px] leading-7">To create a seamless ecosystem for buying and selling pre-owned cars while delivering value, transparency and a reliable customer experience.</p>
            </section>
          </div>

          <section data-reveal className="rounded-card border border-line bg-white p-6 text-center">
            <h2 className="text-lg font-bold text-navy">Our philosophy</h2>
            <p className="mt-2 text-2xl font-extrabold tracking-tight text-[#A8823C]">Trust. Transparency. Value.</p>
          </section>

          <section data-reveal className="gold-border rounded-card p-[2px]"><div className="relative isolate overflow-hidden rounded-[18px] bg-gradient-to-br from-[#0B1433] to-navy p-8 text-white"><GoldDust className="-z-[5]" density={25} />
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D9BC78]">Our promise</p>
            <p className="mt-3 text-xl font-semibold leading-8 sm:text-2xl">Every car deserves the right value, every customer deserves transparency, and every transaction deserves trust.</p>
          </div></section>

          <div className="flex flex-wrap gap-3"><ButtonLink to="/cars">Browse cars</ButtonLink><ButtonLink to="/sell" variant="outline">Sell your car</ButtonLink></div>
        </div>

        <aside data-reveal="right" className="order-first h-fit rounded-card lg:order-none border border-line bg-white p-6 shadow-card lg:sticky lg:top-28">
          <h2 className="text-lg font-bold">Company profile</h2>
          <dl className="mt-4 divide-y divide-line">
            {PROFILE.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5 py-3">
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{k}</dt>
                <dd className="font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </Container>
    </div>
  );
}

function ContactForm() {
  const [f, setF] = useState({ name: '', phone: '', email: '', message: '' });
  const [optIn, setOptIn] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    const errs: Record<string, string> = {};
    if (f.name.trim().length < 2) errs.name = 'Enter your name';
    const phone = f.phone.replace(/[\s-]/g, '');
    if (!/^\+?[0-9]{10,13}$/.test(phone)) errs.phone = 'Enter a valid mobile number';
    if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) errs.email = 'Enter a valid email or leave it empty';
    if (f.message.trim().length < 5) errs.message = 'Write a short message';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await sendContactMessage({ name: f.name.trim(), phone, email: f.email.trim() || undefined, message: f.message.trim().slice(0, 2000) });
      if (optIn && f.email.trim()) void subscribeNewsletter({ email: f.email, name: f.name, phone, source: 'contact' }).catch(() => undefined);
      setSent(true); setF({ name: '', phone: '', email: '', message: '' });
    } catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  if (sent) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card border border-line bg-white p-8 text-center" role="status">
        <CheckCircle2 className="h-12 w-12 text-success" aria-hidden />
        <h2 className="text-xl font-bold">Message sent</h2>
        <p className="text-ink-muted">Thank you! Our team will contact you shortly.</p>
        <Button variant="outline" onClick={() => setSent(false)}>Send another message</Button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-card border border-line bg-white p-6">
      <Input label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={errors.name} autoComplete="name" />
      <Input label="Mobile number" required type="tel" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} error={errors.phone} autoComplete="tel" />
      <Input label="Email (optional)" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={errors.email} autoComplete="email" />
      <Textarea label="Message" required rows={5} maxLength={2000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} error={errors.message} />
      {err && <Alert kind="error">{err}</Alert>}
      {f.email.trim() && <OptIn checked={optIn} onChange={setOptIn} />}
      <Button type="submit" loading={busy}>Send message</Button>
    </form>
  );
}

export default function Static({ page }: { page: Page }) {
  const titles: Record<Page, string> = { about: 'About us', contact: 'Contact us', faqs: 'Frequently asked questions', terms: 'Terms and conditions', privacy: 'Privacy policy', refund: 'Refund policy', 'delete-account': 'Delete your account', '404': 'Page not found' };
  useSeo(titles[page]);
  const [open, setOpen] = useState<number | null>(0);
  const c = useContact();

  switch (page) {
    case 'about':
      return <AboutPage />;
    case 'contact':
      return (
        <Container className="py-12">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Contact us</h1>
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              {c.phone && <p className="flex items-center gap-3"><Phone className="h-5 w-5 text-gold-ink" aria-hidden /><a href={telHref(c.phone)} className="font-semibold">{c.phone}</a></p>}
              {c.whatsapp && <p className="flex items-center gap-3"><MessageCircle className="h-5 w-5 text-gold-ink" aria-hidden /><a href={waHref(c.whatsapp)} target="_blank" rel="noreferrer" className="font-semibold">WhatsApp {c.whatsapp}</a></p>}
              <p className="flex items-center gap-3"><Mail className="h-5 w-5 text-gold-ink" aria-hidden /><a href={`mailto:${c.email}`} className="font-semibold">{c.email}</a></p>
              <p className="flex items-start gap-3"><MapPin className="mt-0.5 h-5 w-5 text-gold-ink" aria-hidden />{c.address}</p>
              {c.hours && <p className="text-sm text-ink-muted">Hours: {c.hours}</p>}
            </div>
            <ContactForm />
          </div>
        </Container>
      );
    case 'faqs':
      return (
        <Prose title="Frequently asked questions">
          <div className="flex flex-col gap-2">
            {FAQS.map(([q, a], i) => (
              <div key={q} className="rounded-xl border border-line bg-white">
                <h2 className="!m-0 !text-base"><button type="button" className="flex w-full items-center justify-between gap-3 p-4 text-left font-semibold" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>{q}<ChevronDown className={`h-5 w-5 flex-none transition ${open === i ? 'rotate-180' : ''}`} aria-hidden /></button></h2>
                {open === i && <p className="px-4 pb-4 text-ink-muted">{a}</p>}
              </div>
            ))}
          </div>
        </Prose>
      );
    case 'terms':
      return (
        <Prose title="Terms and conditions" updated="[date]">
          {TEMPLATE_NOTE}
          <h2>1. The service</h2><p>THE DIVINE 9 CARS (“we”) operates an online marketplace where independent sellers list used cars and buyers contact them. Unless stated otherwise, we are not a party to the sale between buyer and seller.</p>
          <h2>2. Accounts</h2><p>You must provide accurate information and keep your password secure. You are responsible for activity on your account.</p>
          <h2>3. Listings</h2><p>Sellers must own the vehicle or be authorised to sell it, and must describe it accurately. We may review, edit for formatting, reject or remove any listing.</p>
          <h2>4. Estimates</h2><p>Valuations and EMI figures are indicative and do not constitute an offer, advice or loan approval. Loans are subject to lender terms.</p>
          <h2>5. Prohibited use</h2><p>No fraudulent, misleading, stolen-vehicle or spam listings; no scraping or misuse of other users' contact details.</p>
          <h2>6. Liability</h2><p>Buyers should inspect vehicles and verify documents before paying. To the extent permitted by law, we are not liable for transactions between users.</p>
          <h2>7. Governing law</h2><p>These terms are governed by the laws of India. Courts at [City] have jurisdiction.</p>
        </Prose>
      );
    case 'privacy':
      return (
        <Prose title="Privacy policy" updated="[date]">
          {TEMPLATE_NOTE}
          <h2>What we collect</h2><ul><li>Account details: name, email, phone, city.</li><li>Listing details and photos you upload.</li><li>Enquiries you send or receive.</li></ul>
          <h2>How we use it</h2><p>To run the marketplace, review listings, connect buyers and sellers, and respond to enquiries. Your phone number is shown to a buyer only after they enquire about your car. Registration numbers are shown to buyers with only the state code visible (for example DL ** ** ****); the full number is visible only to you and our review team.</p>
          <h2>Storage and security</h2><p>Data is stored with our hosting provider (Supabase) with access rules that limit each user to their own records.</p>
          <h2>Your rights</h2><p>You can edit your profile, delete listings, or delete your account from Account Settings. Contact {BRAND.email} for any request under applicable Indian data-protection law.</p>
        </Prose>
      );
    case 'refund':
      return (
        <Prose title="Refund policy" updated="[date]">
          {TEMPLATE_NOTE}
          <p>Listing a car and sending enquiries are currently free, so no payments are collected for those services.</p>
          <p>Car purchases are made directly between buyer and seller; any refund is a matter between them. For car parts, prices and availability are confirmed by our team before any payment; [add your returns window and conditions here once parts sales go live].</p>
        </Prose>
      );
    case 'delete-account':
      return (
        <Prose title="Delete your THE DIVINE 9 CARS account">
          <p>You can delete your account and data from the website or the Divine 9 Cars app at any time.</p>
          <h2>How to delete</h2>
          <ol><li>Sign in at divine9cars.com or in the app.</li><li>Open <strong>Account › Account Settings</strong>.</li><li>Tap <strong>Delete my account</strong> and confirm.</li></ol>
          <p>Can't sign in? Email {c.email || BRAND.email} from the email address on your account and ask us to delete it. We reply within 7 days.</p>
          <h2>What is deleted</h2>
          <p>Your profile (name, email, phone, city), your car listings and their photos and reports, favourites and saved searches are deleted straight away.</p>
          <h2>What we may keep</h2>
          <p>Enquiries you sent to other sellers may stay in their inbox. Records we must keep by law are kept only as long as required.</p>
        </Prose>
      );
    default:
      return (
        <Container className="flex flex-col items-center gap-4 py-24 text-center">
          <p className="text-6xl font-extrabold text-navy">404</p>
          <h1 className="text-2xl font-bold">We couldn't find that page</h1>
          <p className="text-ink-muted">The car may have been sold or the link may be wrong.</p>
          <div className="flex gap-3"><ButtonLink to="/cars">Browse cars</ButtonLink><Link to="/" className="inline-flex h-11 items-center px-4 font-semibold text-link">Go home</Link></div>
        </Container>
      );
  }
}
