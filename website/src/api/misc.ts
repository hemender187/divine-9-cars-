import { supabase, requireSupabase } from '@/lib/supabase';
import { DEMO_PARTS } from '@/lib/demoData';
import type { Car, CarPart, Enquiry, FinanceEnquiry, Profile, Report, SavedSearch } from '@/lib/types';

// ---------- Favourites ----------
export async function listFavouriteIds(userId: string): Promise<string[]> {
  const { data, error } = await requireSupabase().from('favourites').select('car_id').eq('user_id', userId);
  if (error) throw error;
  return (data ?? []).map((r: { car_id: string }) => r.car_id);
}

export async function listFavouriteCars(userId: string): Promise<Car[]> {
  const { data, error } = await requireSupabase().from('favourites')
    .select('car_id, cars(*, car_images(id, car_id, storage_path, url, view, position))')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => (r as unknown as { cars: Car | null }).cars).filter((c): c is Car => !!c);
}

export async function setFavourite(userId: string, carId: string, on: boolean): Promise<void> {
  const sb = requireSupabase();
  const { error } = on
    ? await sb.from('favourites').upsert({ user_id: userId, car_id: carId })
    : await sb.from('favourites').delete().eq('user_id', userId).eq('car_id', carId);
  if (error) throw error;
}

// ---------- Saved searches ----------
export async function listSavedSearches(): Promise<SavedSearch[]> {
  const { data, error } = await requireSupabase().from('saved_searches').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data as SavedSearch[];
}
export async function saveSearch(name: string, query: string): Promise<void> {
  const { error } = await requireSupabase().from('saved_searches').insert({ name, query });
  if (error) throw error;
}
export async function deleteSavedSearch(id: string): Promise<void> {
  const { error } = await requireSupabase().from('saved_searches').delete().eq('id', id);
  if (error) throw error;
}

// ---------- Enquiries ----------
export async function sendCarEnquiry(input: { car_id: string; name: string; phone: string; email?: string; message?: string }) {
  const { error } = await requireSupabase().from('enquiries').insert({ kind: 'car', ...input, email: input.email || null });
  if (error) throw error;
}

/** Contact-us form: saved in Admin › Enquiries and emailed to the business. */
export async function sendContactMessage(input: { name: string; phone: string; email?: string; message: string }) {
  const { error } = await requireSupabase().from('enquiries').insert({ kind: 'contact', car_id: null, ...input, email: input.email || null });
  if (error) throw error;
}

export async function sendPartsEnquiry(input: { name: string; phone: string; email?: string; message?: string; items: Enquiry['items'] }) {
  const { error } = await requireSupabase().from('enquiries').insert({ kind: 'parts', ...input, email: input.email || null });
  if (error) throw error;
}

const ENQ_SELECT = '*, cars(id, make, model, year, seller_id)';

/** Enquiries visible to the user: ones they sent and ones on their cars (RLS decides). */
export async function listMyEnquiries(): Promise<Enquiry[]> {
  const { data, error } = await requireSupabase().from('enquiries').select(ENQ_SELECT).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return data as Enquiry[];
}

export async function setEnquiryStatus(id: string, status: Enquiry['status']) {
  const { error } = await requireSupabase().from('enquiries').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function sendFinanceEnquiry(input: Omit<FinanceEnquiry, 'id' | 'status' | 'created_at'>) {
  const sb = requireSupabase();
  const { data: { user } } = await sb.auth.getUser();
  const { error } = await sb.from('finance_enquiries').insert({ ...input, user_id: user?.id ?? null });
  if (error) throw error;
}

// ---------- Reports ----------
export async function reportCar(car_id: string, reason: string, details: string) {
  const { error } = await requireSupabase().from('reports').insert({ car_id, reason, details });
  if (error) throw error;
}

// ---------- Parts ----------
export async function listParts(f: { q?: string; category?: string; maxPrice?: number; sort?: string }): Promise<CarPart[]> {
  if (!supabase) {
    let parts = DEMO_PARTS.filter((p) =>
      (!f.category || p.category_slug === f.category) &&
      (!f.q || `${p.name} ${p.compatible_with}`.toLowerCase().includes(f.q.toLowerCase())) &&
      (!f.maxPrice || p.price <= f.maxPrice));
    if (f.sort === 'price_asc') parts = [...parts].sort((a, b) => a.price - b.price);
    if (f.sort === 'price_desc') parts = [...parts].sort((a, b) => b.price - a.price);
    return parts;
  }
  let q = supabase.from('car_parts').select('*').eq('is_active', true);
  if (f.category) q = q.eq('category_slug', f.category);
  if (f.maxPrice) q = q.lte('price', f.maxPrice);
  if (f.q) {
    const t = f.q.replace(/[%,()*\\:."']/g, ' ').trim().slice(0, 60);
    if (t) q = q.or(`name.ilike.%${t}%,compatible_with.ilike.%${t}%,brand.ilike.%${t}%`);
  }
  q = f.sort === 'price_asc' ? q.order('price') : f.sort === 'price_desc' ? q.order('price', { ascending: false }) : q.order('created_at', { ascending: false });
  const { data, error } = await q.limit(120);
  if (error) throw error;
  return data as CarPart[];
}

export async function getPart(id: string): Promise<CarPart | null> {
  if (!supabase) return DEMO_PARTS.find((p) => p.id === id) ?? null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase.from('car_parts').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as CarPart | null;
}

// ---------- Profile ----------
export async function getProfile(id: string): Promise<Profile | null> {
  const { data, error } = await requireSupabase().from('profiles').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function updateProfile(id: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'city'>>) {
  const { error } = await requireSupabase().from('profiles').update(patch).eq('id', id);
  if (error) throw error;
}

// ---------- Admin (every call is also checked by RLS / SQL on the server) ----------
export type AdminStats = Record<'users' | 'pending' | 'approved' | 'sold' | 'rejected' | 'enquiries_new' | 'finance_new' | 'reports_open' | 'parts', number>;

export async function adminStats(): Promise<AdminStats> {
  const { data, error } = await requireSupabase().rpc('admin_stats');
  if (error) throw error;
  return data as AdminStats;
}

export async function adminListCars(status?: string): Promise<Car[]> {
  let q = requireSupabase().from('cars').select('*, car_images(id, car_id, storage_path, url, view, position)').order('created_at', { ascending: false }).limit(300);
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) throw error;
  return data as Car[];
}

export async function adminListUsers(): Promise<Profile[]> {
  const { data, error } = await requireSupabase().from('profiles').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return data as Profile[];
}

export async function adminSetRole(id: string, role: Profile['role']) {
  const { error } = await requireSupabase().from('profiles').update({ role }).eq('id', id);
  if (error) throw error;
}

export async function adminListFinance(): Promise<FinanceEnquiry[]> {
  const { data, error } = await requireSupabase().from('finance_enquiries').select('*').order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  return data as FinanceEnquiry[];
}

export async function adminSetFinanceStatus(id: string, status: FinanceEnquiry['status']) {
  const { error } = await requireSupabase().from('finance_enquiries').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function adminListReports(): Promise<Report[]> {
  const { data, error } = await requireSupabase().from('reports').select('*, cars(id, make, model, year)').order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  return data as Report[];
}

export async function adminSetReportStatus(id: string, status: Report['status']) {
  const { error } = await requireSupabase().from('reports').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function adminListParts(): Promise<CarPart[]> {
  const { data, error } = await requireSupabase().from('car_parts').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data as CarPart[];
}

export async function adminSavePart(part: Partial<CarPart> & { id?: string }) {
  const sb = requireSupabase();
  const { id, ...rest } = part;
  const { error } = id ? await sb.from('car_parts').update(rest).eq('id', id) : await sb.from('car_parts').insert({ ...rest, is_demo: false });
  if (error) throw error;
}

export async function adminDeletePart(id: string) {
  const { error } = await requireSupabase().from('car_parts').delete().eq('id', id);
  if (error) throw error;
}

// ---------- Newsletter (synced to Hostinger Reach) ----------
export type SubscribeSource = 'footer' | 'home' | 'signup' | 'contact' | 'enquiry';
/** Adds an email to the newsletter list; it is copied to Hostinger Reach automatically. Already subscribed counts as success. */
export async function subscribeNewsletter(input: { email: string; name?: string; phone?: string; source: SubscribeSource }) {
  const phone = input.phone?.replace(/[^\d+]/g, '');
  const { error } = await requireSupabase().from('newsletter_subscribers').insert({
    email: input.email.trim().toLowerCase(), name: input.name?.trim() || null,
    phone: phone && /^\+?\d{10,13}$/.test(phone) ? phone : null, source: input.source,
  });
  if (error && (error as { code?: string }).code !== '23505') throw error;
}
