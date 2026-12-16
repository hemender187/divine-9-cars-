/** ₹14.25 Lakh / ₹1.20 Crore */
export function formatPrice(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Crore`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} Lakh`;
  return formatINR(n);
}

/** ₹14,25,000 */
export function formatINR(n: number): string {
  return '₹' + Math.round(n).toLocaleString('en-IN');
}

export function formatKm(n: number): string {
  return `${Math.round(n).toLocaleString('en-IN')} km`;
}

/** "Brand new" for new cars, otherwise the owner count. */
export function conditionLabel(c: { is_new?: boolean; ownership: number }): string {
  return c.is_new ? 'Brand new' : ownershipLabel(c.ownership);
}

export function ownershipLabel(n: number): string {
  return ['', '1st owner', '2nd owner', '3rd owner', '4th owner', '5th owner+'][n] ?? `${n}th owner`;
}

export function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

/** Standard reducing-balance EMI. */
export function calcEmi(principal: number, annualRatePct: number, months: number) {
  if (principal <= 0 || months <= 0) return { emi: 0, totalInterest: 0, totalPayment: 0 };
  const r = annualRatePct / 1200;
  const emi = r === 0 ? principal / months : (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
  const totalPayment = emi * months;
  return { emi, totalInterest: totalPayment - principal, totalPayment };
}
