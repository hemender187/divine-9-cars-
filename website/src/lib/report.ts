// Car report filled in by the seller on the Sell page (stored privately in car_private.report).
// Downloaded as a PDF by the seller (My Listings) and by staff (Admin › Cars).

export type ItemStatus = 'ok' | 'issue' | 'na';
export interface ReportItem { s: ItemStatus; note?: string }

export interface CarReport {
  // Papers & history
  manufacturing_month?: string;
  registration_month?: string;
  colour?: string;
  duplicate_key?: string;
  rc_availability?: string;
  insurance_type?: string;
  insurance_expiry?: string;
  road_tax?: string;
  road_tax_validity?: string;
  hypothecation?: string;
  noc_issued?: string;
  cng_lpg?: string;
  service_history?: string;
  accident_history?: string;
  running_condition?: string;
  // Counts & tyres
  airbags?: string;
  power_windows?: string;
  tyres?: Partial<Record<TyreKey, string>>;
  // Checklist: item key -> status
  items?: Record<string, ReportItem>;
  comments?: string;
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const PAPER_FIELDS: { key: keyof CarReport; label: string; options?: string[]; type?: 'date' | 'text' }[] = [
  { key: 'manufacturing_month', label: 'Manufacturing month', options: MONTHS },
  { key: 'registration_month', label: 'Registration month', options: MONTHS },
  { key: 'colour', label: 'Colour', type: 'text' },
  { key: 'running_condition', label: 'Running condition', options: ['Running', 'Starts but not running', 'Does not start'] },
  { key: 'duplicate_key', label: 'Duplicate key', options: ['Yes', 'No'] },
  { key: 'rc_availability', label: 'RC availability', options: ['Original', 'Duplicate', 'Lost', 'Smart card awaited'] },
  { key: 'insurance_type', label: 'Insurance type', options: ['Comprehensive', 'Zero depreciation', '3rd Party', 'Expired'] },
  { key: 'insurance_expiry', label: 'Insurance expiry', type: 'date' },
  { key: 'road_tax', label: 'Road tax paid', options: ['OTT/LTT (lifetime)', 'Limited period', 'Not paid'] },
  { key: 'road_tax_validity', label: 'Road tax valid until', type: 'date' },
  { key: 'hypothecation', label: 'Under loan (hypothecation)', options: ['No', 'Yes'] },
  { key: 'noc_issued', label: 'RTO NOC issued', options: ['No', 'Yes', 'Not required'] },
  { key: 'cng_lpg', label: 'CNG/LPG fitment', options: ['N/A', 'Company fitted', 'Fitted, in RC', 'Fitted, not in RC'] },
  { key: 'service_history', label: 'Service history', options: ['Full, authorised service centre', 'Partial', 'Not available'] },
  { key: 'accident_history', label: 'Accident history', options: ['None', 'Minor', 'Major'] },
];

export type TyreKey = 'lf' | 'rf' | 'lr' | 'rr' | 'spare';
export const TYRES: { key: TyreKey; label: string }[] = [
  { key: 'lf', label: 'LHS front tyre' }, { key: 'rf', label: 'RHS front tyre' },
  { key: 'lr', label: 'LHS rear tyre' }, { key: 'rr', label: 'RHS rear tyre' }, { key: 'spare', label: 'Spare tyre' },
];
export const TYRE_OPTIONS = ['New', '6 - 7 mm', '4 - 5 mm', '2 - 3 mm', 'Needs replacement', 'Not available'];

export const SECTIONS: { title: string; items: string[] }[] = [
  { title: 'Exterior', items: ['Bumper', 'Bonnet / Hood', 'Roof', 'Fender', 'Door', 'Pillar', 'Running border', 'Quarter panel', 'Boot door', 'Windshield', 'ORVM (mirrors)', 'Lights', 'Alloy wheels'] },
  { title: 'Structure', items: ['Boot floor', 'Apron', 'Firewall', 'Cowl top', 'Cross members', 'Head light support', 'Radiator support'] },
  { title: 'Electricals + Interior', items: ['Power windows', 'Electricals', 'Interior', 'Airbags', 'Music system', 'Seats', 'Sunroof', 'Steering audio controls', 'ABS', 'Rear defogger', 'Reverse camera', 'Parking sensors', 'Navigation'] },
  { title: 'Engine + Transmission', items: ['Engine', 'Battery', 'Engine oil', 'Coolant', 'Engine mounting', 'Engine sound', 'Exhaust smoke', 'Clutch', 'Gear shifting', 'Turbo charger', 'Fuel injector'] },
  { title: 'Steering, Suspension + Brakes', items: ['Steering', 'Suspension', 'Brakes'] },
  { title: 'Air Conditioning', items: ['AC cooling', 'Heater', 'Climate control'] },
];

export const itemKey = (section: string, item: string) => `${section}::${item}`;
export const STATUS_LABEL: Record<ItemStatus, string> = { ok: 'OK', issue: 'Issue', na: 'N/A' };

export function itemOf(r: CarReport, section: string, item: string): ReportItem {
  return r.items?.[itemKey(section, item)] ?? { s: 'ok' };
}

export function reportNumber(carId: string) { return `D9-${carId.replace(/-/g, '').slice(0, 8).toUpperCase()}`; }

/** Show only the first part of a registration number, e.g. MH02XXXXXX. */
export function maskReg(reg: string | null | undefined) {
  // Only the state code is shown, like "DL ** ** ****": the full RC number is seen only by the seller and admin.
  const r = (reg ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return /^[A-Z]{2}/.test(r) ? `${r.slice(0, 2)} ** ** ****` : '—';
}
