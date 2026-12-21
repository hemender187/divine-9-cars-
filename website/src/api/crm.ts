import { requireSupabase } from '@/lib/supabase';
import type { ActivityKind, Enquiry, EnquiryNote, LeadSource, LeadStage, LeadTemp } from '@/lib/types';

const sb = () => requireSupabase();
function check<T>(r: { data: T; error: unknown }): T { if (r.error) throw r.error; return r.data; }

export type Lead = Enquiry & { cars?: (Enquiry['cars'] & { price?: number; seller_name?: string }) | null };

export const STAGES: { value: LeadStage; label: string; color: string }[] = [
  { value: 'new', label: 'New', color: '#F59E0B' },
  { value: 'contacted', label: 'Contacted', color: '#3F5AB0' },
  { value: 'interested', label: 'Interested', color: '#6B83C9' },
  { value: 'test_drive', label: 'Test drive', color: '#0EA5A4' },
  { value: 'negotiation', label: 'Negotiation', color: '#A8823C' },
  { value: 'won', label: 'Won / Sold', color: '#16A34A' },
  { value: 'lost', label: 'Lost', color: '#94A3B8' },
];
export const OPEN_STAGES: LeadStage[] = ['new', 'contacted', 'interested', 'test_drive', 'negotiation'];
export const TEMPS: { value: LeadTemp; label: string; dot: string }[] = [
  { value: 'hot', label: 'Hot', dot: '#EF4444' },
  { value: 'warm', label: 'Warm', dot: '#F59E0B' },
  { value: 'cold', label: 'Cold', dot: '#60A5FA' },
];
export const SOURCES: { value: LeadSource; label: string }[] = [
  { value: 'website', label: 'Website' }, { value: 'walk_in', label: 'Walk-in' }, { value: 'phone', label: 'Phone call' },
  { value: 'whatsapp', label: 'WhatsApp' }, { value: 'referral', label: 'Referral' }, { value: 'social', label: 'Social media' }, { value: 'other', label: 'Other' },
];
export const ACTIVITY: { value: ActivityKind; label: string }[] = [
  { value: 'note', label: 'Note' }, { value: 'call', label: 'Call' }, { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' }, { value: 'meeting', label: 'Meeting' }, { value: 'test_drive', label: 'Test drive' },
];
export const stageLabel = (s?: string) => STAGES.find((x) => x.value === s)?.label ?? s ?? '';
export const sourceLabel = (s?: string) => SOURCES.find((x) => x.value === s)?.label ?? s ?? '';

/** All leads (newest first). Small business volume, so one query is fine. */
export async function listLeads(): Promise<Lead[]> {
  return check(await sb().from('enquiries').select('*, cars(id, make, model, year, seller_id, seller_name, price)')
    .neq('kind', 'parts').order('created_at', { ascending: false }).limit(3000)) as Lead[];
}
export async function getLead(id: string): Promise<Lead> {
  return check(await sb().from('enquiries').select('*, cars(id, make, model, year, seller_id, seller_name, price)').eq('id', id).single()) as Lead;
}
export type LeadPatch = Partial<Pick<Enquiry, 'stage' | 'temperature' | 'source' | 'next_follow_up' | 'assigned_to' | 'budget' | 'deal_value' | 'interested_in' | 'city' | 'lost_reason' | 'name' | 'email'>>;
export async function updateLead(id: string, patch: LeadPatch) {
  check(await sb().from('enquiries').update(patch).eq('id', id));
}
export async function createLead(v: { name: string; phone: string; email?: string; message?: string } & LeadPatch) {
  return check(await sb().from('enquiries').insert({ ...v, kind: 'manual', car_id: null, email: v.email || null, message: v.message ?? '' }).select('id').single()) as { id: string };
}
export async function listStaff(): Promise<{ id: string; full_name: string | null; email: string | null }[]> {
  return check(await sb().from('profiles').select('id, full_name, email').in('role', ['editor', 'admin', 'super_admin']).order('full_name')) as { id: string; full_name: string | null; email: string | null }[];
}
export async function listTimeline(enquiryId: string): Promise<EnquiryNote[]> {
  return check(await sb().from('enquiry_notes').select('*, profiles(full_name, email)').eq('enquiry_id', enquiryId).order('created_at', { ascending: false })) as EnquiryNote[];
}
export async function addActivity(enquiryId: string, kind: ActivityKind, body: string, authorId: string) {
  check(await sb().from('enquiry_notes').insert({ enquiry_id: enquiryId, kind, body: body.trim(), author_id: authorId }));
}

/** Indian mobile → wa.me link with a ready message (opens WhatsApp / WhatsApp Business). */
export function waLink(phone: string, text: string) {
  const n = phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1');
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
export function waTemplates(l: Lead): { label: string; text: string }[] {
  const first = l.name.split(' ')[0];
  const car = l.cars ? `${l.cars.year} ${l.cars.make} ${l.cars.model}` : l.interested_in || 'the car you were looking for';
  const link = l.cars ? `\nhttps://divine9cars.com/cars/${l.cars.id}` : '\nhttps://divine9cars.com/cars';
  return [
    { label: 'Greeting', text: `Hello ${first}, this is The Divine 9 Cars. Thank you for your enquiry about ${car}. When is a good time to talk?` },
    { label: 'Car details', text: `Hi ${first}, here are the details of ${car}:${link}\nLet me know if you'd like more photos or a video.` },
    { label: 'Test drive', text: `Hi ${first}, would you like to book a free test drive of ${car}? Please share a day and time that suits you.` },
    { label: 'Follow-up', text: `Hi ${first}, just checking in from The Divine 9 Cars. Are you still looking for ${car}? We have some great options for you.` },
    { label: 'Thank you', text: `Thank you ${first} for choosing The Divine 9 Cars! Wishing you many happy miles. Please share your experience with friends and family 🙏` },
  ];
}
