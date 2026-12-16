import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Info } from 'lucide-react';
import { Alert, Badge, Button, ButtonLink, Container, Input, Select, useSeo } from '@/components/ui';
import { CITIES, FUELS, MAKES, MAKE_NAMES, OWNERSHIP, TRANSMISSIONS } from '@/lib/constants';
import { formatINR, formatPrice } from '@/lib/format';

/**
 * INDICATIVE valuation only. No live market-price database or valuation API is connected.
 * Method: start from the price the car cost new (entered by the user), apply an age-based
 * depreciation schedule similar to the one Indian motor insurers use for IDV, then adjust for
 * kilometres versus a typical 12,000 km/year, number of owners and a few demand factors.
 * To use real market data, replace `estimate()` with a call to your valuation provider.
 */
function ageFactor(years: number): number {
  if (years < 0.5) return 0.95;
  if (years < 1) return 0.85;
  if (years < 2) return 0.8;
  if (years < 3) return 0.7;
  if (years < 4) return 0.6;
  if (years < 5) return 0.5;
  return Math.max(0.12, 0.5 * Math.pow(0.9, years - 5));
}

interface Inputs { year: number; km: number; owners: number; fuel: string; transmission: string; newPrice: number }

function estimate(i: Inputs) {
  const age = Math.max(0, new Date().getFullYear() - i.year + 0.5);
  const steps: { label: string; factor: number }[] = [{ label: `Age (${age.toFixed(1)} yrs)`, factor: ageFactor(age) }];
  const expectedKm = Math.max(1, age) * 12000;
  const kmRatio = i.km / expectedKm;
  steps.push({ label: kmRatio > 1.3 ? 'Higher than average kilometres' : kmRatio < 0.7 ? 'Lower than average kilometres' : 'Average kilometres', factor: kmRatio > 1.3 ? 0.94 : kmRatio < 0.7 ? 1.03 : 1 });
  steps.push({ label: `${i.owners === 1 ? '1st' : `${i.owners}${i.owners === 2 ? 'nd' : i.owners === 3 ? 'rd' : 'th'}`} owner`, factor: [1, 1, 0.95, 0.91, 0.88, 0.85][i.owners] ?? 0.85 });
  if (i.transmission === 'Automatic') steps.push({ label: 'Automatic transmission demand', factor: 1.02 });
  if (i.fuel === 'Diesel' && age > 7) steps.push({ label: 'Older diesel (city restrictions in some regions)', factor: 0.93 });
  const mid = steps.reduce((v, s) => v * s.factor, i.newPrice);
  return { low: mid * 0.92, high: mid * 1.06, mid, steps };
}

export default function Valuation() {
  useSeo('Car valuation', 'Get an indicative resale value for your used car based on age, kilometres, ownership and more.');
  const y = new Date().getFullYear();
  const [f, setF] = useState({ make: '', model: '', variant: '', year: String(y - 3), km: '36000', fuel: 'Petrol', transmission: 'Manual', ownership: '1', city: '', newPrice: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ReturnType<typeof estimate> | null>(null);
  const models = useMemo(() => (f.make ? MAKES[f.make] ?? [] : []), [f.make]);
  const upd = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  function submit(e: FormEvent) {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!f.make) err.make = 'Choose a brand';
    if (!f.model) err.model = 'Choose a model';
    if (!f.city) err.city = 'Choose a city';
    const np = Number(f.newPrice), km = Number(f.km);
    if (!(np >= 100000 && np <= 500000000)) err.newPrice = 'Enter the approximate ex-showroom price when new (₹1 Lakh or more)';
    if (!(km >= 0 && km <= 1500000)) err.km = 'Enter kilometres driven';
    setErrors(err);
    if (Object.keys(err).length) { setResult(null); return; }
    setResult(estimate({ year: Number(f.year), km, owners: Number(f.ownership), fuel: f.fuel, transmission: f.transmission, newPrice: np }));
  }

  return (
    <Container className="py-10">
      <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.12em] text-gold-ink">Car valuation</p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">What is your car worth?</h1>
      <p className="mt-2 max-w-2xl text-ink-muted">Enter your car's details for an indicative resale range. It's a planning tool, not an offer.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <form onSubmit={submit} noValidate className="grid gap-4 rounded-card border border-line bg-white p-6 sm:grid-cols-2">
          <Select label="Brand" required value={f.make} onChange={(e) => setF({ ...f, make: e.target.value, model: '' })} error={errors.make}><option value="">Select brand</option>{MAKE_NAMES.map((m) => <option key={m}>{m}</option>)}</Select>
          <Select label="Model" required value={f.model} onChange={upd('model')} error={errors.model} disabled={!f.make}><option value="">Select model</option>{models.map((m) => <option key={m}>{m}</option>)}</Select>
          <Input label="Variant" value={f.variant} onChange={upd('variant')} placeholder="Optional" />
          <Select label="Year" required value={f.year} onChange={upd('year')}>{Array.from({ length: 25 }, (_, i) => y - i).map((v) => <option key={v}>{v}</option>)}</Select>
          <Input label="Kilometres driven" required inputMode="numeric" value={f.km} onChange={(e) => setF({ ...f, km: e.target.value.replace(/\D/g, '') })} error={errors.km} />
          <Select label="Fuel type" value={f.fuel} onChange={upd('fuel')}>{FUELS.map((x) => <option key={x}>{x}</option>)}</Select>
          <Select label="Transmission" value={f.transmission} onChange={upd('transmission')}>{TRANSMISSIONS.map((x) => <option key={x}>{x}</option>)}</Select>
          <Select label="Ownership" value={f.ownership} onChange={upd('ownership')}>{OWNERSHIP.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
          <Select label="City" required value={f.city} onChange={upd('city')} error={errors.city}><option value="">Select city</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select>
          <Input label="Price when new (₹)" required inputMode="numeric" value={f.newPrice} onChange={(e) => setF({ ...f, newPrice: e.target.value.replace(/\D/g, '') })} error={errors.newPrice}
            hint={Number(f.newPrice) >= 100000 ? formatPrice(Number(f.newPrice)) : 'Approximate ex-showroom price — check your invoice or insurance papers.'} />
          <div className="sm:col-span-2"><Button type="submit" size="lg">Get valuation</Button></div>
        </form>

        <div className="flex flex-col gap-4">
          {result ? (
            <section className="flex flex-col gap-4 rounded-card bg-navy p-6 text-white" aria-live="polite">
              <Badge tone="gold" className="self-start">Indicative estimate</Badge>
              <p className="text-sm text-[#D6DEE8]">{f.year} {f.make} {f.model} {f.variant} · {Number(f.km).toLocaleString('en-IN')} km · {f.city}</p>
              <p className="text-3xl font-extrabold sm:text-4xl">{formatPrice(result.low)} – {formatPrice(result.high)}</p>
              <ul className="flex flex-col gap-1.5 border-t border-[#3A4F8A] pt-4 text-sm text-[#D6DEE8]">
                <li className="flex justify-between"><span>Price when new</span><span>{formatINR(Number(f.newPrice))}</span></li>
                {result.steps.map((s) => <li key={s.label} className="flex justify-between gap-4"><span>{s.label}</span><span>× {s.factor.toFixed(2)}</span></li>)}
                <li className="flex justify-between font-semibold text-white"><span>Mid-point</span><span>{formatINR(result.mid)}</span></li>
              </ul>
              <ButtonLink to="/sell" variant="accent" className="self-start">Sell your car</ButtonLink>
            </section>
          ) : (
            <section className="rounded-card border border-dashed border-line-strong bg-white p-6 text-ink-muted">Your estimate will appear here.</section>
          )}
          <Alert kind="info" title="How this estimate works">
            <p className="mt-1">No live market-pricing database is connected, so this uses a standard depreciation schedule (similar to how insurers set IDV) applied to the price you paid new, adjusted for kilometres, owners and demand. Actual offers depend on condition, service history, colour, local demand and inspection.</p>
            <p className="mt-2 flex items-start gap-1.5"><Info className="mt-0.5 h-4 w-4 flex-none" aria-hidden />To show live market values, connect a valuation API — see README › “Integration points”.</p>
          </Alert>
          <p className="text-sm"><Link to="/cars" className="font-semibold text-link">Compare with similar cars for sale →</Link></p>
        </div>
      </div>
    </Container>
  );
}
