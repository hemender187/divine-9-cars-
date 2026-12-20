import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, Calculator, FileSearch, Handshake, IndianRupee, Search, ShieldCheck, Upload, Wrench } from 'lucide-react';
import { ButtonLink, Chip, Container, SectionHeading, Alert, useSeo, buttonClass } from '@/components/ui';
import { BodyTypeIcon, CarGrid, CarGridSkeleton, CarSilhouette } from '@/components/cars/CarCard';
import { getCarsByIds, getSiteStats, listFeatured, listRecent } from '@/api/cars';
import { useRecent } from '@/lib/localLists';
import { Coin3D, CursorGlow, GoldDust, Tilt, WordStrip } from '@/components/effects';
import { BODY_TYPES, BUDGETS, POPULAR_MAKES } from '@/lib/constants';
import { slugify } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import type { Car } from '@/lib/types';
import { BannerCarousel, PriceCategories, PromoSections, useContact } from '@/components/SiteContent';
import { useBrandLogos } from '@/api/site';

/** Optional licensed background photo at public/images/hero.jpg (hidden with state, never by removing DOM nodes). */
function HeroBgPhoto() {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return <img src="/images/hero.jpg" alt="" className="ken-burns absolute inset-0 -z-10 h-full w-full object-cover opacity-0 transition-opacity duration-1000" onLoad={(e) => (e.currentTarget.style.opacity = '0.35')} onError={() => setOk(false)} />;
}

/** Background car video for the hero. Hidden for visitors who prefer reduced motion. */
function HeroVideo({ src }: { src: string }) {
  const [ok, setOk] = useState(true);
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => { setOk(true); }, [src]);
  if (!ok || reduce) return null;
  return (
    <video key={src} className="absolute inset-0 -z-10 h-full w-full object-cover opacity-0 transition-opacity duration-300" src={src}
      autoPlay muted loop playsInline preload="auto" aria-hidden
      onLoadedData={(e) => { e.currentTarget.style.opacity = '1'; void e.currentTarget.play().catch(() => undefined); }} onError={() => setOk(false)} />
  );
}

function CountUp({ to, suffix = '' }: { to: number; suffix?: string }) {
  const [n, setN] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || !to) return;
    const r = el.getBoundingClientRect();
    const onScreenAtOpen = r.top < window.innerHeight && r.bottom > 0 && performance.now() < 4000;
    // Numbers already on screen when the site opens show instantly; others count up when scrolled to.
    if (onScreenAtOpen || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(to); return; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t: number) => { const p = Math.min(1, (t - t0) / 1400); setN(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to]);
  return <span ref={ref}>{n.toLocaleString('en-IN')}{suffix}</span>;
}

/** Live numbers under the hero (real counts from the database; hidden until there is something to show). */
function StatsStrip() {
  const [s, setS] = useState<{ cars: number; brands: number; cities: number } | null>(null);
  useEffect(() => { getSiteStats().then(setS).catch(() => undefined); }, []);
  const items = s ? [
    { n: s.cars, label: s.cars === 1 ? 'Car live now' : 'Cars live now' },
    { n: s.brands, label: s.brands === 1 ? 'Brand' : 'Brands' },
    { n: s.cities, label: s.cities === 1 ? 'City' : 'Cities' },
  ].filter((x) => x.n > 0) : [];
  return (
    <div className="relative border-t border-white/10 bg-white/[0.03] backdrop-blur">
      <Container className="grid grid-cols-2 gap-4 py-5 pb-16 sm:grid-cols-4">
        {items.map((x) => (
          <div key={x.label} data-reveal><p className="text-3xl font-extrabold tracking-tight"><CountUp to={x.n} /></p><p className="text-[13px] font-medium text-[#AEB8CF]">{x.label}</p></div>
        ))}
        <div data-reveal><p className="text-3xl font-extrabold tracking-tight">100%</p><p className="text-[13px] font-medium text-[#AEB8CF]">Free to list your car</p></div>
      </Container>
    </div>
  );
}

function RecentlyViewed() {
  const ids = useRecent();
  const [cars, setCars] = useState<Car[]>([]);
  const key = ids.slice(0, 4).join(',');
  useEffect(() => {
    let live = true;
    if (!key) { setCars([]); return; }
    getCarsByIds(key.split(',')).then((c) => { if (live) setCars(c); }).catch(() => undefined);
    return () => { live = false; };
  }, [key]);
  if (!cars.length) return null;
  return (
    <Container className="mt-12">
      <SectionHeading eyebrow="Pick up where you left off" title="Recently viewed" />
      <CarGrid cars={cars} />
    </Container>
  );
}

function HeroSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  function submit(e: FormEvent) { e.preventDefault(); navigate(q.trim() ? `/cars?q=${encodeURIComponent(q.trim())}` : '/cars'); }
  return (
    <form role="search" onSubmit={submit} className="flex w-full min-w-0 max-w-xl items-center gap-2 rounded-full border border-line bg-white p-2 pl-5 shadow-pop">
      <Search className="h-5 w-5 flex-none text-ink-muted" aria-hidden />
      <label htmlFor="hero-q" className="sr-only">Search cars</label>
      <input id="hero-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by brand, model or keyword" className="min-w-0 flex-1 bg-transparent text-ink placeholder:text-ink-muted focus:outline-none" />
      <button type="submit" className={buttonClass('primary', 'md', 'rounded-full')}>Search</button>
    </form>
  );
}

/** Hero text drifts up and fades slightly as you scroll (desktop, motion allowed). */
function useHeroParallax() {
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>('.hero-parallax'); if (!el) return;
        const y = Math.min(window.scrollY, 700);
        el.style.transform = `translate3d(0, ${y * 0.22}px, 0)`;
        el.style.opacity = String(Math.max(0.25, 1 - y / 900));
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, []);
}

export default function Home() {
  useHeroParallax();
  useSeo('', 'Buy and sell used cars across India with THE DIVINE 9 CARS. Reviewed listings, car valuation, EMI calculator and car parts.');
  const [tab, setTab] = useState<'featured' | 'recent'>('featured');
  const [cars, setCars] = useState<Car[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setCars(null); setError('');
    (tab === 'featured' ? listFeatured(8) : listRecent(8))
      .then((c) => live && setCars(c))
      .catch((e) => live && (setError(friendlyError(e)), setCars([])));
    return () => { live = false; };
  }, [tab]);

  const hasDemo = cars?.some((c) => c.is_demo);
  const site = useContact();
  const logos = useBrandLogos();
  // Brands with an uploaded logo (Admin › Website › Brand logos) are shown as logo tiles, most-searched first.
  // Until any logo is uploaded, the default list of names is shown.
  const withLogo = Object.keys(logos);
  const popularBrands = withLogo.length
    ? [...withLogo].sort((a, b) => (POPULAR_MAKES.indexOf(b) > -1 ? 1 : 0) - (POPULAR_MAKES.indexOf(a) > -1 ? 1 : 0) || a.localeCompare(b)).slice(0, 14)
    : POPULAR_MAKES;

  return (
    <>
      {/* Hero */}
      <section className={`relative isolate overflow-clip text-white ${site.heroVideo ? '-mt-[73px] pt-[73px] bg-black [&_h1]:drop-shadow-[0_2px_12px_rgba(0,0,0,0.55)] [&_p]:drop-shadow-[0_1px_6px_rgba(0,0,0,0.6)]' : 'bg-[#0B1433]'}`}>
        {/* Optional background video/photo (licensed): public/videos/hero.mp4 or public/images/hero.jpg */}
        <HeroVideo src={site.heroVideo || '/videos/hero.mp4'} />
        {!site.heroVideo && <HeroBgPhoto />}
        {site.heroVideo ? (
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(0,0,0,0.55)_0%,rgba(0,0,0,0.25)_40%,transparent_65%)]" aria-hidden />
        ) : (
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,#2A4392_0%,transparent_55%),radial-gradient(ellipse_at_bottom_left,#1A2A66_0%,transparent_60%),linear-gradient(180deg,rgba(11,20,51,0.35),#0B1433)]" aria-hidden />
        )}
        {!site.heroVideo && <span className="glow-orb -z-10 h-80 w-80 bg-[#3F5AB0] left-[-6rem] top-[-5rem]" aria-hidden />}
        {!site.heroVideo && <span className="glow-orb -z-10 h-72 w-72 bg-[#4A60B0] right-[-4rem] bottom-[-6rem] [animation-delay:-6s]" aria-hidden />}
        {!site.heroVideo && <div className="absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,#000_30%,transparent_75%)]" aria-hidden />}

        <GoldDust className="-z-[6]" />
        <CursorGlow />
        <Container className={`hero-parallax relative grid grid-cols-[minmax(0,1fr)] items-center gap-12 pb-14 pt-14 md:pb-16 md:pt-20 ${site.heroVideo ? 'lg:min-h-[560px] lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]'}`}>
          <div className="flex min-w-0 flex-col gap-5">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-[#C9CED6] backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#D9BC78]" aria-hidden />Find Your Drive. Make Your Move.
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-[56px] sm:leading-[62px]">
              <span className="gold-shimmer">{site.heroTitle || 'Your Next Car Is Just Around the Corner'}</span>
            </h1>
            <p className="max-w-lg text-lg leading-7 text-[#C9D2E3]">{site.heroSubtitle || 'Browse reviewed used cars from sellers across India, or list your own car in minutes and reach serious buyers.'}</p>
            <HeroSearch />
            <div className="flex flex-wrap gap-3">
              <ButtonLink to="/cars" variant="outline" size="lg" className="shine border-transparent">Buy a Car</ButtonLink>
              <ButtonLink to="/sell" variant="accent" size="lg" className="shine">Sell Your Car</ButtonLink>
            </div>
          </div>
          {!site.heroVideo && <div className="relative hidden lg:block">
            <div className="absolute -inset-6 -z-10 rounded-[32px] bg-gradient-to-br from-[#3F5AB0]/40 via-transparent to-[#C9CED6]/20 blur-2xl" aria-hidden />
            {site.heroImage ? (
              <div className="float-slow aspect-[4/3] overflow-hidden rounded-card border border-white/15 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.6)]">
                <img src={site.heroImage} alt="Featured car" className="ken-burns h-full w-full object-cover" />
              </div>
            ) : (
              <div className="float-slow flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-card border border-white/15 bg-white/[0.04] text-[#C9CED6] backdrop-blur">
                <CarSilhouette className="w-3/5" />
                <svg viewBox="0 0 300 10" className="w-3/5" aria-hidden><line x1="0" y1="5" x2="300" y2="5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="road-line opacity-50" /></svg>
              </div>
            )}
          </div>}
        </Container>
        <StatsStrip />
      </section>

      {/* Quick links */}
      <Container className="relative z-10 -mt-12">
        <div data-reveal className="grid grid-cols-[minmax(0,1fr)] gap-6 rounded-card border border-line bg-white/95 p-6 shadow-pop backdrop-blur md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-ink-muted">Popular brands</h2><Link to="/brands" className="text-sm font-semibold text-link">All brands →</Link></div>
            <div className="marquee overflow-hidden">
              <div className="marquee-track gap-3 py-1">
                {[...popularBrands, ...popularBrands].map((m, i) => logos[m] ? (
                  <Link key={`${m}-${i}`} to={`/brands/${slugify(m)}`} title={m} aria-label={`${m} cars`} aria-hidden={i >= popularBrands.length} tabIndex={i >= popularBrands.length ? -1 : undefined}
                    className="grid h-16 w-[88px] shrink-0 place-items-center rounded-xl border border-line bg-white p-2.5 grayscale-[35%] transition duration-300 hover:-translate-y-1 hover:border-navy/30 hover:shadow-card-hover hover:grayscale-0">
                    <img src={logos[m]} alt={m} className="max-h-full max-w-full object-contain" loading="lazy" />
                  </Link>
                ) : (
                  <Link key={`${m}-${i}`} to={`/brands/${slugify(m)}`} aria-hidden={i >= popularBrands.length} tabIndex={i >= popularBrands.length ? -1 : undefined} className="inline-flex h-16 shrink-0 items-center rounded-xl border border-line-strong px-5 text-sm font-semibold hover:border-ink">{m}</Link>
                ))}
              </div>
            </div>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold text-ink-muted">Shop by budget</h2>
            <div className="flex flex-wrap gap-2">
              {BUDGETS.map((b) => <Link key={b.slug} to={`/budget/${b.slug}`} className="inline-flex h-9 items-center rounded-full bg-surface-sunken px-4 text-sm font-semibold text-navy hover:bg-line">{b.label}</Link>)}
            </div>
          </div>
        </div>
      </Container>

      <BannerCarousel />

      <RecentlyViewed />

      {/* Body types */}
      <Container className="pt-16">
        <SectionHeading eyebrow="Browse by body type" title="What are you driving next?" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {BODY_TYPES.map((b) => (
            <Link key={b.slug} to={`/body/${b.slug}`} data-reveal style={{ ['--reveal-delay' as string]: `${BODY_TYPES.indexOf(b) * 70}ms` }} className="flip3d group block rounded-card focus-visible:outline-none">
              <div className="flip3d-inner">
                <div className="flex h-full flex-col gap-3 rounded-card border border-line bg-white p-4 shadow-sm">
                  <div className="flex h-20 items-center justify-center rounded-xl bg-surface-sunken text-navy-2"><BodyTypeIcon type={b.slug} className="w-28" /></div>
                  <span className="font-semibold">{b.name}</span>
                  <span className="-mt-2 text-[13px] text-ink-muted">{b.hint}</span>
                </div>
                <div aria-hidden className="flip3d-back flex flex-col items-center justify-center gap-2 rounded-card border border-[#D9BC78]/60 bg-gradient-to-br from-[#0B1433] via-navy to-[#2A4392] p-4 text-center text-white shadow-[0_24px_44px_-18px_rgba(34,52,111,0.6)]">
                  <BodyTypeIcon type={b.slug} className="w-24 text-[#F3D98B]" />
                  <span className="font-bold">{b.name}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#F3E9CF] to-[#D9BC78] px-3 py-1 text-xs font-bold text-[#0B1433]">View cars →</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </Container>

      <PriceCategories />

      {/* Featured / recent */}
      <Container className="pt-16">
        <SectionHeading eyebrow="Hand-picked" title="Cars for you" action={
          <div className="flex flex-wrap items-center gap-2">
            <Chip selected={tab === 'featured'} onClick={() => setTab('featured')}>Featured</Chip>
            <Chip selected={tab === 'recent'} onClick={() => setTab('recent')}>Recently added</Chip>
            <Link to="/cars" className="ml-2 text-sm font-semibold text-link">View all cars</Link>
          </div>} />
        {hasDemo && <Alert kind="warning" className="mb-5">Demo inventory — sample cars are badged and will be replaced by approved seller listings.</Alert>}
        {error && <Alert kind="error" className="mb-5">{error}</Alert>}
        {cars === null ? <CarGridSkeleton /> : cars.length ? <CarGrid cars={cars} /> : (
          <p className="rounded-card border border-dashed border-line-strong bg-white p-10 text-center text-ink-muted">No {tab === 'featured' ? 'featured' : 'recent'} cars yet. <Link to="/sell" className="font-semibold text-link">Be the first to list yours.</Link></p>
        )}
      </Container>

      <WordStrip words={['Trust', 'Transparency', 'Value', 'Pre-owned luxury']} />

      {/* Sell banner */}
      <Container className="pt-16">
        <div data-reveal="zoom" className="gold-border rounded-card p-[2px]">
        <div className="relative isolate flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-[18px] bg-gradient-to-br from-[#0B1433] via-navy to-navy-2 p-8 text-white sm:p-10">
          <GoldDust density={30} className="-z-[5] opacity-70" />
          <span className="glow-orb -z-10 h-64 w-64 bg-[#3F5AB0] right-[-4rem] top-[-6rem]" aria-hidden />
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold sm:text-[28px]">Selling? List your car yourself.</h2>
            <p className="mt-2 text-[#D6DEE8]">A few short steps with guided photos. Our team checks every car before it goes live, with a free PDF car report.</p>
          </div>
          <Coin3D size={110} className="hidden lg:block" />
          <div className="flex flex-wrap gap-3">
            <Link to="/valuation" className={buttonClass('outline', 'lg', '!border-[#D9BC78]/60 !bg-transparent !text-white hover:!border-[#D9BC78]')}>Get valuation</Link>
            <ButtonLink to="/sell" variant="accent" size="lg" className="shine">Sell your car</ButtonLink>
          </div>
        </div>
        </div>
      </Container>

      {/* How it works */}
      <Container className="pt-16">
        <SectionHeading eyebrow="How it works" title="Simple on both sides of the deal" />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [FileSearch, 'Search & shortlist', 'Filter by brand, budget, body type and city. Save favourites to compare later.'],
            [BadgeCheck, 'Check the details', 'Photos, specifications, ownership, registration and a full car report on listed cars.'],
            [Handshake, 'Talk to the seller', 'Send an enquiry; the seller gets your details and you can see their number.'],
            [Upload, 'Sell in minutes', 'Create an account and add your car with guided photos. It goes live once our team approves it.'],
          ].map(([Icon, title, body], i) => {
            const I = Icon as typeof Search;
            return (
              <div key={i} data-reveal style={{ ['--reveal-delay' as string]: `${i * 110}ms` }} className="flex flex-col gap-3 rounded-card border border-line bg-white p-6 transition duration-500 hover:-translate-y-1 hover:shadow-card-hover">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-gold-soft text-gold-ink"><I className="h-5 w-5" aria-hidden /></span>
                <h3 className="text-lg font-semibold">{title as string}</h3>
                <p className="text-sm leading-relaxed text-ink-muted">{body as string}</p>
              </div>
            );
          })}
        </div>
      </Container>

      {/* Why us */}
      <section className="relative isolate -mb-20 mt-20 overflow-hidden bg-[#0B1433] py-16 text-white">
        <GoldDust density={40} className="-z-[5]" />
        <span className="glow-orb -z-10 h-80 w-80 bg-[#2A4392] right-[-6rem] top-[-6rem]" aria-hidden />
        <Container>
          <div data-reveal className="mb-10 max-w-2xl">
            <p className="eyebrow-line text-xs font-bold uppercase tracking-[0.16em] text-[#9FB2F0]">Why THE DIVINE 9 CARS</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Luxury cars, honest information</h2>
            <p className="mt-3 text-[#AEB8CF]">Everything you need to buy or sell with confidence, in one place.</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [ShieldCheck, 'Detailed car reports', 'Papers, tyres and a full condition checklist for every listed car, as a PDF report.'],
              [IndianRupee, 'Clear pricing', 'Prices shown in Lakh with full figures. No fees for buyers, free listing for sellers.'],
              [Calculator, 'Finance made simple', 'Plan your monthly EMI on every car with our built-in calculator.'],
              [Wrench, 'Compare & test drive', 'Compare up to 3 cars side by side and book a free test drive in a few taps.'],
            ].map(([Icon, title, body], i) => {
              const I = Icon as typeof Search;
              return (
                <div key={i} data-reveal style={{ ['--reveal-delay' as string]: `${i * 110}ms` }} className="h-full">
                <Tilt className="h-full rounded-card" max={9}>
                <div className="group h-full rounded-card border border-white/10 bg-white/[0.04] p-6 backdrop-blur transition duration-500 hover:border-[#D9BC78]/50 hover:bg-white/[0.08]">
                  <span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-[#3F5AB0] to-[#22346F] text-white shadow-[0_10px_24px_-8px_rgba(63,90,176,0.8)] transition duration-500 group-hover:rotate-6 group-hover:scale-110"><I className="h-5 w-5" aria-hidden /></span>
                  <h3 className="mt-5 text-lg font-semibold">{title as string}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#AEB8CF]">{body as string}</p>
                </div>
                </Tilt>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      <PromoSections />

    </>
  );
}
