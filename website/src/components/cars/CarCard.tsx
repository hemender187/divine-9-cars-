import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Scale, Heart, MapPin } from 'lucide-react';
import clsx from 'clsx';
import type { Car } from '@/lib/types';
import { formatKm, formatPrice, conditionLabel } from '@/lib/format';
import { Badge } from '../ui';
import { useApp } from '@/context/AppContext';
import { COMPARE_MAX, toggleCompare, useCompare } from '@/lib/localLists';
import { Tilt } from '@/components/effects';

export function CarSilhouette({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 90" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M10 62h18M62 62h96M192 62h18v-14l-20-8-30-20H82L56 40l-36 6-10 6z" />
      <circle cx="45" cy="64" r="14" /><circle cx="175" cy="64" r="14" />
      <path d="M86 24l-16 18h56V24M132 24l22 18" />
    </svg>
  );
}

type Shape = { body: string; glass: string; extra?: string; wheels: [number, number]; r?: number; cy?: number; ground: string };
const BODY_SHAPES: Record<string, Shape> = {
  // Short body, roof runs to a near-vertical rear hatch.
  hatchback: { body: 'M40 66V44l14-22h58l28 18 32 6q8 2 8 12v8', glass: 'M58 28h52l20 12H50zM84 28v12', wheels: [70, 156], ground: 'M40 66h17M83 66h60M169 66h11' },
  // Three boxes: bonnet, cabin, separate boot.
  sedan: { body: 'M10 66V48q0-6 8-7l40-3 20-18h58l26 18 38 5q10 2 10 13v10', glass: 'M84 26h48l18 12H72zM110 26v12', wheels: [50, 172], ground: 'M10 66h27M63 66h96M185 66h25' },
  // Tall and boxy, high ground clearance, big wheels, roof rails.
  suv: { body: 'M14 62V22q0-8 8-8h116l24 20 36 4q8 2 8 12v12', glass: 'M24 22h108l16 14H24zM62 22v14M100 22v14', extra: 'M30 9h96M40 9v5M116 9v5', wheels: [52, 170], r: 15, cy: 63, ground: 'M14 62h23M67 62h88M185 62h21' },
  // Long, tall van-like roof with three rows of windows.
  muv: { body: 'M10 66V26q0-8 8-8h132l30 20 24 4q6 2 6 12v12', glass: 'M20 26h126l16 12H20zM60 26v12M102 26v12', wheels: [50, 176], ground: 'M10 66h27M63 66h100M189 66h21' },
  // Long bonnet, low sweeping roof, chrome line.
  luxury: { body: 'M8 66V52q0-6 8-7l34-3q20-20 50-22h20q20 2 38 20l46 6q8 2 8 12v8', glass: 'M66 40q14-14 36-15h16q14 2 28 15zM106 25v15', extra: 'M22 54h170', wheels: [54, 170], ground: 'M8 66h33M67 66h90M183 66h29' },
  // Smooth aerodynamic shape with a charge bolt.
  ev: { body: 'M14 66V50q0-10 16-12 30-20 70-22h18q30 2 50 20l28 6q10 4 10 16v8', glass: 'M58 36q18-12 42-13h16q20 2 36 13z', extra: 'M114 42l-10 11h9l-5 10 14-14h-9l6-7z', wheels: [52, 168], ground: 'M14 66h25M65 66h90M181 66h25' },
};

/** A side-view outline that matches the body type (hatchback, sedan, SUV, MUV, luxury, EV). */
export function BodyTypeIcon({ type, className }: { type: string; className?: string }) {
  const s = BODY_SHAPES[type];
  if (!s) return <CarSilhouette className={className} />;
  const r = s.r ?? 13, cy = s.cy ?? 66;
  return (
    <svg viewBox="0 0 220 84" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={s.body} />
      <path d={s.glass} />
      {s.extra && <path d={s.extra} />}
      <path d={s.ground} />
      <circle cx={s.wheels[0]} cy={cy} r={r} /><circle cx={s.wheels[1]} cy={cy} r={r} />
      <circle cx={s.wheels[0]} cy={cy} r={r * 0.35} /><circle cx={s.wheels[1]} cy={cy} r={r * 0.35} />
    </svg>
  );
}

/** Car photo or an honest placeholder when no photo exists. */
export function CarPhoto({ car, index = 0, className, eager }: { car: Car; index?: number; className?: string; eager?: boolean }) {
  const img = car.car_images?.[index];
  if (img) {
    return <img src={img.url} alt={`${car.year} ${car.make} ${car.model}${img.view ? ` — ${img.view}` : ''}`} loading={eager ? 'eager' : 'lazy'} decoding="async" className={clsx('h-full w-full object-cover', className)} />;
  }
  return (
    <div className={clsx('flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-sunken text-navy-2', className)}>
      <CarSilhouette className="w-1/2 max-w-[160px]" />
      <span className="text-xs font-semibold text-ink-muted">{car.is_demo ? 'Demo listing — no photo' : 'Photo coming soon'}</span>
    </div>
  );
}

function CompareToggle({ id }: { id: string }) {
  const ids = useCompare();
  const { notify } = useApp();
  const on = ids.includes(id);
  return (
    <button type="button" aria-pressed={on} onClick={() => { if (!toggleCompare(id)) notify(`You can compare up to ${COMPARE_MAX} cars`, 'info'); }}
      className={clsx('relative z-10 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[13px] font-semibold', on ? 'border-navy bg-navy text-white' : 'border-line-strong text-ink')}>
      <Scale className="h-3.5 w-3.5" aria-hidden />{on ? 'Added' : 'Compare'}
    </button>
  );
}

export function CarCard({ car, index = 0 }: { car: Car; index?: number }) {
  const { favourites, toggleFavourite } = useApp();
  const fav = favourites.has(car.id);
  const title = `${car.year} ${car.make} ${car.model}`;
  const second = car.car_images?.[1]?.url;
  return (
    <div data-reveal style={{ ['--reveal-delay' as string]: `${(index % 4) * 90}ms` }} className="h-full">
    <Tilt className="h-full rounded-card">
    <article
      className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-white shadow-card transition-[box-shadow,border-color] duration-500 ease-out hover:border-[#D9BC78]/60 hover:shadow-[0_30px_60px_-18px_rgba(34,52,111,0.45)]">
      <div className="relative aspect-[4/3] overflow-hidden">
        <CarPhoto car={car} className="transition duration-700 ease-out group-hover:scale-[1.07]" />
        {second && <img src={second} alt="" loading="lazy" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-700 group-hover:scale-[1.04] group-hover:opacity-100" />}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/45 to-transparent opacity-0 transition duration-500 group-hover:opacity-100" aria-hidden />
        <span aria-hidden className="pointer-events-none absolute bottom-3 right-3 inline-flex translate-y-3 items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-navy opacity-0 shadow-card transition duration-500 group-hover:translate-y-0 group-hover:opacity-100">View details <ArrowRight className="h-3.5 w-3.5" /></span>
        {(car.car_images?.length ?? 0) > 1 && <span className="absolute bottom-3 left-3 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">{car.car_images!.length} photos</span>}
        <div className="absolute left-3 top-3 flex gap-1.5">
          {car.is_demo && <Badge tone="warning">Demo listing</Badge>}
          {car.is_new && <Badge tone="gold">New car</Badge>}
          {car.has_report && <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-navy shadow-card"><ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden />Car report</span>}
          {car.is_featured && <Badge tone="gold">Featured</Badge>}
        </div>
        <button type="button" onClick={() => void toggleFavourite(car.id)} aria-pressed={fav}
          aria-label={fav ? `Remove ${title} from favourites` : `Save ${title} to favourites`}
          className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white shadow-card transition hover:scale-105 focus-visible:outline-none focus-visible:shadow-focus">
          <Heart className={clsx('h-[18px] w-[18px]', fav ? 'fill-danger text-danger' : 'text-ink')} aria-hidden />
        </button>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-lg font-semibold leading-snug">
          <Link to={`/cars/${car.id}`} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:underline">{title}</Link>
        </h3>
        {car.variant && <p className="mt-0.5 truncate text-sm text-ink-muted">{car.variant}</p>}
        <ul className="mt-3 flex flex-wrap gap-1.5 text-[12px] font-medium text-ink-muted">
          {[formatKm(car.km), car.fuel, car.transmission, conditionLabel(car)].filter(Boolean).map((t) => (
            <li key={t} className="rounded-full border border-line bg-surface px-2.5 py-1 transition-colors duration-300 group-hover:border-[#D9BC78]/50 group-hover:bg-[#FBF6EA]">{t}</li>
          ))}
        </ul>
        <div className="mt-4 flex items-end justify-between gap-2">
          <div>
            <p className="bg-gradient-to-r from-navy to-[#3F5AB0] bg-clip-text text-[22px] font-extrabold leading-7 text-transparent">{formatPrice(car.price)}</p>
            <p className="flex items-center gap-1 text-[13px] text-ink-muted"><MapPin className="h-3.5 w-3.5" aria-hidden />{car.city}</p>
          </div>
          <CompareToggle id={car.id} />
        </div>
      </div>
    </article>
    </Tilt>
    </div>
  );
}

export function CarGrid({ cars }: { cars: Car[] }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {cars.map((c, i) => <CarCard key={c.id} car={c} index={i} />)}
    </div>
  );
}

export function CarGridSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy>
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-card border border-line bg-white">
          <div className="aspect-[4/3] shimmer" />
          <div className="space-y-3 p-4"><div className="h-5 w-3/4 shimmer rounded" /><div className="h-8 shimmer rounded" /><div className="h-6 w-1/2 shimmer rounded" /></div>
        </div>
      ))}
    </div>
  );
}
