import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Container, useSeo } from '@/components/ui';
import { MAKES, MAKE_NAMES, POPULAR_MAKES } from '@/lib/constants';
import { slugify } from '@/lib/format';
import { useBrandLogos } from '@/api/site';
import { BrandMark } from '@/components/BrandMark';

export default function Brands() {
  useSeo('All car brands', 'Browse used cars by brand: Maruti Suzuki, Hyundai, Tata, Mahindra, Toyota, Honda, Kia, BMW, Mercedes-Benz and more.');
  const [q, setQ] = useState('');
  const logos = useBrandLogos();
  const list = [...MAKE_NAMES].sort().filter((m) => m.toLowerCase().includes(q.toLowerCase()));
  return (
    <Container className="py-10">
      <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.12em] text-gold-ink">Brand directory</p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Browse used cars by brand</h1>
      <div className="mt-6 flex max-w-md items-center gap-2 rounded-full border border-line-strong bg-white px-4 focus-within:shadow-focus">
        <Search className="h-5 w-5 text-ink-muted" aria-hidden />
        <label htmlFor="brand-q" className="sr-only">Find a brand</label>
        <input id="brand-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a brand" className="h-11 flex-1 bg-transparent focus:outline-none" />
      </div>
      {!q && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-ink-muted">Most searched</h2>
          <div className="flex flex-wrap gap-2">{POPULAR_MAKES.map((m) => <Link key={m} to={`/brands/${slugify(m)}`} className="inline-flex h-9 items-center gap-2 rounded-full bg-navy pl-1.5 pr-4 text-sm font-semibold text-white hover:bg-navy-2">{logos[m] ? <img src={logos[m]} alt="" className="h-6 w-6 rounded-full bg-white object-contain p-0.5" /> : <span className="w-1.5" />}{m}</Link>)}</div>
        </section>
      )}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {list.map((m) => (
          <Link key={m} to={`/brands/${slugify(m)}`} className="group flex flex-col gap-2 rounded-card border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-card-hover">
            <BrandMark make={m} logo={logos[m]} />
            <span className="text-lg font-semibold">{m}</span>
            <span className="line-clamp-2 text-[13px] text-ink-muted">{MAKES[m].slice(0, 5).join(', ')}{MAKES[m].length > 5 ? '…' : ''}</span>
          </Link>
        ))}
      </div>
      {list.length === 0 && <p className="mt-8 text-ink-muted">No brand matches “{q}”.</p>}
    </Container>
  );
}
