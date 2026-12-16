import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Button, Container, Input, Select, useSeo } from '@/components/ui';
import { sendFinanceEnquiry } from '@/api/misc';
import { CITIES } from '@/lib/constants';
import { calcEmi, formatINR, formatPrice } from '@/lib/format';
import { fieldErrors, financeEnquirySchema } from '@/lib/validation';
import { friendlyError, isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

function Slider({ label, value, display, min, max, step, onChange, children }: { label: string; value: number; display: string; min: number; max: number; step: number; onChange: (v: number) => void; children?: ReactNode }) {
  const id = label.replace(/\W/g, '-').toLowerCase();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">{label}</label>
        <input aria-label={`${label} value`} inputMode="decimal" value={value} onChange={(e) => { const n = Number(e.target.value.replace(/[^\d.]/g, '')); if (Number.isFinite(n)) onChange(Math.min(max, n)); }}
          className="h-9 w-36 rounded-lg border border-line-strong px-2 text-right text-sm font-semibold focus:outline-none focus:shadow-focus" />
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} onChange={(e) => onChange(Number(e.target.value))} className="w-full" aria-valuetext={display} />
      <div className="flex justify-between text-xs text-ink-muted"><span>{display}</span>{children}</div>
    </div>
  );
}

export default function Finance() {
  useSeo('Car loan EMI calculator', 'Calculate your used-car loan EMI, total interest and repayment. Talk to our finance team.');
  const [sp] = useSearchParams();
  const { user, profile } = useAuth();
  const [loan, setLoan] = useState(() => Math.min(10_000_000, Number(sp.get('amount')) || 800_000));
  const [down, setDown] = useState(200_000);
  const [rate, setRate] = useState(9.5);
  const [months, setMonths] = useState(60);
  const r = useMemo(() => calcEmi(loan, rate, months), [loan, rate, months]);
  const interestShare = r.totalPayment ? (r.totalInterest / r.totalPayment) * 100 : 0;

  const [form, setForm] = useState({ name: profile?.full_name ?? '', phone: profile?.phone ?? '', email: user?.email ?? '', city: profile?.city ?? '', loan_amount: String(loan) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [msg, setMsg] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault(); setMsg('');
    const p = financeEnquirySchema.safeParse(form);
    if (!p.success) { setErrors(fieldErrors(p.error)); return; }
    setErrors({}); setState('busy');
    try { await sendFinanceEnquiry({ ...p.data }); setState('sent'); }
    catch (err) { setMsg(friendlyError(err)); setState('idle'); }
  }

  return (
    <Container className="py-10">
      <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.12em] text-gold-ink">Car finance</p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Plan your car loan</h1>
      <p className="mt-2 max-w-2xl text-ink-muted">Work out your monthly EMI before you shortlist. Loan approval, interest rate and tenure are subject to lender terms and your credit assessment.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="flex flex-col gap-6 rounded-card border border-line bg-white p-6" aria-labelledby="emi-h">
          <h2 id="emi-h" className="text-xl font-semibold">EMI calculator</h2>
          <Slider label="Loan amount (₹)" value={loan} display={formatPrice(loan)} min={50_000} max={10_000_000} step={10_000} onChange={setLoan} />
          <Slider label="Down payment (₹)" value={down} display={formatPrice(down)} min={0} max={5_000_000} step={10_000} onChange={setDown}><span>Car price ≈ {formatPrice(loan + down)}</span></Slider>
          <Slider label="Interest rate (% p.a.)" value={rate} display={`${rate}%`} min={6} max={20} step={0.05} onChange={setRate} />
          <Slider label="Tenure (months)" value={months} display={`${months} months (${(months / 12).toFixed(1)} years)`} min={12} max={84} step={6} onChange={(v) => setMonths(Math.max(12, Math.round(v)))} />
          <div className="grid gap-3 sm:grid-cols-3" aria-live="polite">
            <div className="rounded-2xl bg-gold-soft p-4"><p className="text-[13px] font-semibold text-gold-ink">Monthly EMI</p><p className="text-2xl font-extrabold">{formatINR(r.emi)}</p></div>
            <div className="rounded-2xl bg-surface-sunken p-4"><p className="text-[13px] text-ink-muted">Total interest</p><p className="text-lg font-bold">{formatINR(r.totalInterest)}</p></div>
            <div className="rounded-2xl bg-surface-sunken p-4"><p className="text-[13px] text-ink-muted">Total repayment</p><p className="text-lg font-bold">{formatINR(r.totalPayment)}</p></div>
          </div>
          <div>
            <div className="flex h-3 overflow-hidden rounded-full bg-navy" role="img" aria-label={`Principal ${(100 - interestShare).toFixed(0)}%, interest ${interestShare.toFixed(0)}%`}>
              <div className="h-full bg-gold" style={{ width: `${interestShare}%` }} />
            </div>
            <div className="mt-2 flex gap-4 text-xs text-ink-muted"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-navy" />Principal {formatPrice(loan)}</span><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-gold" />Interest {formatPrice(r.totalInterest)}</span></div>
          </div>
          <p className="text-xs text-ink-muted">Calculated on a reducing-balance basis. Processing fees, insurance and taxes are not included.</p>
        </section>

        <section className="rounded-card border border-line bg-white p-6" aria-labelledby="fin-enq">
          <h2 id="fin-enq" className="text-xl font-semibold">Talk to a finance advisor</h2>
          <p className="mt-1 text-sm text-ink-muted">Share your details and we'll call you with options from partner lenders.</p>
          {state === 'sent' ? (
            <Alert kind="success" className="mt-5" title="Request received">Our team will contact you shortly. Loan approval is subject to lender terms.</Alert>
          ) : !isSupabaseConfigured ? (
            <Alert kind="warning" className="mt-5">Finance enquiries are available once the backend is connected.</Alert>
          ) : (
            <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-4">
              <Input label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} autoComplete="name" />
              <Input label="Mobile number" required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} error={errors.phone} autoComplete="tel" />
              <Input label="Email" required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} autoComplete="email" />
              <Select label="City" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} error={errors.city}><option value="">Select city</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select>
              <Input label="Preferred loan amount (₹)" required inputMode="numeric" value={form.loan_amount} onChange={(e) => setForm({ ...form, loan_amount: e.target.value.replace(/\D/g, '') })} error={errors.loan_amount}
                hint={Number(form.loan_amount) ? formatPrice(Number(form.loan_amount)) : undefined} />
              {msg && <Alert kind="error">{msg}</Alert>}
              <Button type="submit" loading={state === 'busy'}>Send finance enquiry</Button>
              <p className="text-xs text-ink-muted">Loan approval is subject to lender terms, eligibility and documentation. We do not charge for this enquiry.</p>
            </form>
          )}
        </section>
      </div>
    </Container>
  );
}
