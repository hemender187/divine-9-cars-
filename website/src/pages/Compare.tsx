import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { Alert, ButtonLink, Container, EmptyState, Spinner, useSeo } from '@/components/ui';
import { CarPhoto } from '@/components/cars/CarCard';
import { getCarsByIds } from '@/api/cars';
import { BODY_TYPES } from '@/lib/constants';
import { conditionLabel, formatKm, formatPrice } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import { toggleCompare, useCompare } from '@/lib/localLists';
import type { Car } from '@/lib/types';

const ROWS: [string, (c: Car) => string][] = [
  ['Price', (c) => formatPrice(c.price)],
  ['Year', (c) => String(c.year)],
  ['Variant', (c) => c.variant || '—'],
  ['Condition', (c) => conditionLabel(c)],
  ['KM driven', (c) => formatKm(c.km)],
  ['Fuel', (c) => c.fuel],
  ['Transmission', (c) => c.transmission],
  ['Body type', (c) => BODY_TYPES.find((b) => b.slug === c.body_type)?.name ?? c.body_type],
  ['Registration', (c) => `${c.registration_city}${c.registration_year ? ` · ${c.registration_year}` : ''}`],
  ['Car location', (c) => c.city],
];

export default function Compare() {
  useSeo('Compare cars', 'Compare up to three cars side by side on THE DIVINE 9 CARS.');
  const ids = useCompare();
  const [cars, setCars] = useState<Car[] | null>(null);
  const [err, setErr] = useState('');
  const key = ids.join(',');
  useEffect(() => {
    let live = true;
    getCarsByIds(ids).then((c) => { if (live) setCars(c); }).catch((e) => { if (live) setErr(friendlyError(e)); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <Container className="py-8">
      <h1 className="text-3xl font-bold">Compare cars</h1>
      <p className="mt-1 text-ink-muted">Pick up to 3 cars with the <strong>Compare</strong> button on any car.</p>
      <div className="mt-6">
        {err ? <Alert kind="error">{err}</Alert> : !cars ? <Spinner /> : !cars.length ? (
          <EmptyState title="No cars to compare yet" body="Tap “Compare” on two or three cars, then come back here." action={<ButtonLink to="/cars" variant="outline">Browse cars</ButtonLink>} />
        ) : (
          <div className="overflow-x-auto rounded-card border border-line bg-white">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr>
                  <th className="w-32 p-3" />
                  {cars.map((c) => (
                    <th key={c.id} className="p-3 align-top text-left">
                      <div className="relative overflow-hidden rounded-xl"><div className="aspect-[4/3]"><CarPhoto car={c} /></div>
                        <button type="button" onClick={() => toggleCompare(c.id)} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white shadow-card" aria-label={`Remove ${c.make} ${c.model}`}><X className="h-4 w-4" /></button>
                      </div>
                      <Link to={`/cars/${c.id}`} className="mt-2 block text-base font-bold hover:text-link">{c.year} {c.make} {c.model}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map(([label, fn]) => (
                  <tr key={label} className="border-t border-line">
                    <th scope="row" className="bg-surface p-3 text-left font-semibold text-ink-muted">{label}</th>
                    {cars.map((c) => <td key={c.id} className="p-3 font-semibold">{fn(c)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Container>
  );
}
