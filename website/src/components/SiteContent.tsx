import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { Container, SectionHeading } from './ui';
import { categoryHref, listLiveBanners, listLivePromos, listPriceCategories, useSiteSettings } from '@/api/site';
import { BRAND } from '@/lib/constants';
import { formatPrice } from '@/lib/format';
import type { Banner, PriceCategory, Promo } from '@/lib/types';

/** Business contact details: values saved in Admin › Website override the build-time defaults. */
export function useContact() {
  const s = useSiteSettings();
  return {
    // Empty in Admin › Website = hidden everywhere (placeholders like "[Business phone]" never show).
    phone: [s.contact_phone, BRAND.phone].find((v) => !!v && !/^\[.*\]$/.test(v.trim())) ?? '',
    email: s.contact_email || BRAND.email,
    address: s.contact_address || BRAND.address,
    whatsapp: s.contact_whatsapp,
    hours: s.business_hours,
    social: s.social ?? {},
    about: s.about_text,
    heroTitle: s.hero_title,
    heroSubtitle: s.hero_subtitle,
    heroImage: s.hero_image_url ?? null,
    heroVideo: s.hero_video_url ?? null,
    announcement: s.announcement,
  };
}

function CtaLink({ url, label, className }: { url: string; label: string; className: string }) {
  return url.startsWith('/') ? <Link to={url} className={className}>{label}</Link>
    : <a href={url} target="_blank" rel="noreferrer" className={className}>{label}</a>;
}

export function AnnouncementBar() {
  const { announcement } = useContact();
  if (!announcement) return null;
  return <div className="bg-silver px-4 py-2 text-center text-sm font-semibold text-navy">{announcement}</div>;
}

export function BannerCarousel() {
  const [items, setItems] = useState<Banner[]>([]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => { void listLiveBanners().then(setItems); }, []);
  useEffect(() => {
    if (items.length < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % items.length), 6000);
    return () => clearInterval(t);
  }, [items.length, paused]);
  if (!items.length) return null;
  const b = items[Math.min(i, items.length - 1)];
  return (
    <Container className="pt-10">
      <section aria-roledescription="carousel" aria-label="Offers" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
        className="relative overflow-hidden rounded-card bg-navy text-white">
        {b.image_url && <img src={b.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-r from-navy/90 via-navy/60 to-navy/10" aria-hidden />
        <div className="relative flex min-h-[220px] flex-col justify-center gap-3 p-6 sm:min-h-[260px] sm:p-10" aria-live="polite">
          <h2 className="max-w-xl text-2xl font-extrabold tracking-tight sm:text-3xl">{b.title}</h2>
          {b.subtitle && <p className="max-w-xl text-[15px] text-[#E2E6F1]">{b.subtitle}</p>}
          {b.cta_url && b.cta_label && <CtaLink url={b.cta_url} label={b.cta_label} className="mt-1 inline-flex h-11 w-fit items-center rounded-xl bg-silver px-5 text-[15px] font-semibold text-navy hover:bg-white" />}
        </div>
        {items.length > 1 && (
          <div className="absolute bottom-4 right-4 flex items-center gap-2">
            <button type="button" aria-label="Previous offer" onClick={() => setI((n) => (n - 1 + items.length) % items.length)} className="grid h-9 w-9 place-items-center rounded-full bg-white/15 hover:bg-white/25"><ChevronLeft className="h-5 w-5" /></button>
            <span className="text-xs">{i + 1} / {items.length}</span>
            <button type="button" aria-label="Next offer" onClick={() => setI((n) => (n + 1) % items.length)} className="grid h-9 w-9 place-items-center rounded-full bg-white/15 hover:bg-white/25"><ChevronRight className="h-5 w-5" /></button>
          </div>
        )}
      </section>
    </Container>
  );
}

export function PriceCategories() {
  const [items, setItems] = useState<PriceCategory[]>([]);
  useEffect(() => { void listPriceCategories().then(setItems); }, []);
  if (!items.length) return null;
  return (
    <Container className="pt-16">
      <SectionHeading eyebrow="Shop by category" title="Find your class of car" />
      <div className={clsx('grid gap-4', items.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        {items.map((c, n) => (
          <Link key={c.id} to={categoryHref(c)}
            className={clsx('group flex flex-col gap-2 rounded-card border p-6 transition hover:-translate-y-0.5 hover:shadow-card-hover',
              n === items.length - 1 && items.length > 1 ? 'border-navy bg-navy text-white' : 'border-line bg-white')}>
            <span className="text-xl font-bold">{c.name}</span>
            <span className={clsx('text-sm font-semibold', n === items.length - 1 && items.length > 1 ? 'text-silver' : 'text-link')}>
              {c.max_price ? `${formatPrice(c.min_price)} – ${formatPrice(c.max_price)}` : `Above ${formatPrice(c.min_price)}`}
            </span>
            {c.description && <span className={clsx('text-sm', n === items.length - 1 && items.length > 1 ? 'text-[#D9DEEC]' : 'text-ink-muted')}>{c.description}</span>}
            <span className="mt-2 text-sm font-semibold">Browse cars →</span>
          </Link>
        ))}
      </div>
    </Container>
  );
}

export function PromoSections() {
  const [items, setItems] = useState<Promo[]>([]);
  useEffect(() => { void listLivePromos().then(setItems); }, []);
  if (!items.length) return null;
  return (
    <Container className="flex flex-col gap-6 pt-16">
      {items.map((p, n) => (
        <section key={p.id} className={clsx('grid items-center gap-6 overflow-hidden rounded-card border border-line bg-white', p.image_url && 'md:grid-cols-2')}>
          {p.image_url && <img src={p.image_url} alt="" className={clsx('h-full max-h-80 w-full object-cover', n % 2 === 1 && 'md:order-2')} loading="lazy" />}
          <div className="flex flex-col gap-3 p-6 sm:p-8">
            <h2 className="text-2xl font-bold tracking-tight">{p.title}</h2>
            {p.body && <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink-muted">{p.body}</p>}
            {p.cta_url && p.cta_label && <CtaLink url={p.cta_url} label={p.cta_label} className="mt-1 inline-flex h-11 w-fit items-center rounded-xl bg-navy px-5 text-[15px] font-semibold text-white hover:bg-navy-2" />}
          </div>
        </section>
      ))}
    </Container>
  );
}
