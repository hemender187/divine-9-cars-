import { requireSupabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/supabase';
import type {
  Activity, AppSettings, Banner, Car, CarImage, CarPrivate, CarStatus, CustomerRow, Enquiry, EnquiryNote, EnquiryStatus,
  FinanceEnquiry, PriceCategory, Profile, Promo, Role, SiteSettings,
} from '@/lib/types';

// Every function here is also enforced on the server by RLS policies, triggers
// and role checks inside SQL functions. The UI checks are for convenience only.

export const ADMIN_PAGE_SIZE = 15;
const IMG = 'car_images(id, car_id, storage_path, url, view, position, plate_checked)';
const sb = () => requireSupabase();
function check<T>(r: { data: T; error: unknown }): T { if (r.error) throw r.error; return r.data; }
function safeTerm(q: string) { return q.replace(/[%,()*\\:."']/g, ' ').trim().slice(0, 60); }

// ---------------- Dashboard ----------------
export type Stats = Record<'total_cars' | 'active' | 'pending' | 'sold' | 'paused' | 'rejected' | 'customers' | 'customers_30d'
  | 'suspended' | 'enquiries_new' | 'enquiries_open' | 'finance_new' | 'reports_open' | 'parts', number>;
export async function getStats(): Promise<Stats> { return check(await sb().rpc('admin_stats')) as Stats; }
export async function getMonthly(months = 12): Promise<{ month: string; listed: number; approved: number; sold: number }[]> {
  return check(await sb().rpc('admin_monthly_stats', { p_months: months })) as never;
}
export async function listActivity(limit = 12, before?: number): Promise<Activity[]> {
  let q = sb().from('activity_log').select('*').order('id', { ascending: false }).limit(limit);
  if (before) q = q.lt('id', before);
  return check(await q) as Activity[];
}

// ---------------- Cars ----------------
export interface CarQuery {
  q?: string; status?: CarStatus | ''; make?: string; body?: string; fuel?: string; featured?: boolean;
  minPrice?: number; maxPrice?: number; sort?: 'recent' | 'price_asc' | 'price_desc' | 'oldest'; page?: number;
}
export async function listCarsAdmin(f: CarQuery): Promise<{ rows: Car[]; total: number }> {
  const page = Math.max(1, f.page ?? 1);
  let q = sb().from('cars').select(`*, ${IMG}`, { count: 'exact' });
  if (f.status) q = q.eq('status', f.status);
  if (f.make) q = q.eq('make', f.make);
  if (f.body) q = q.eq('body_type', f.body);
  if (f.fuel) q = q.eq('fuel', f.fuel);
  if (f.featured) q = q.eq('is_featured', true);
  if (f.minPrice !== undefined) q = q.gte('price', f.minPrice);
  if (f.maxPrice !== undefined) q = q.lt('price', f.maxPrice);
  if (f.q) for (const w of safeTerm(f.q).split(/\s+/).filter(Boolean).slice(0, 4))
    q = q.or(`make.ilike.%${w}%,model.ilike.%${w}%,variant.ilike.%${w}%,city.ilike.%${w}%,seller_name.ilike.%${w}%`);
  q = f.sort === 'price_asc' ? q.order('price') : f.sort === 'price_desc' ? q.order('price', { ascending: false })
    : q.order('created_at', { ascending: f.sort === 'oldest' });
  const from = (page - 1) * ADMIN_PAGE_SIZE;
  const { data, error, count } = await q.range(from, from + ADMIN_PAGE_SIZE - 1);
  if (error) throw error;
  return { rows: (data as Car[]).map(sortImgs), total: count ?? 0 };
}
function sortImgs(c: Car): Car { if (c.car_images) c.car_images = [...c.car_images].sort((a, b) => a.position - b.position); return c; }

export async function getCarAdmin(id: string): Promise<{ car: Car; priv: CarPrivate | null } | null> {
  const car = check(await sb().from('cars').select(`*, ${IMG}`).eq('id', id).maybeSingle()) as Car | null;
  if (!car) return null;
  const priv = check(await sb().from('car_private').select('*').eq('car_id', id).maybeSingle()) as CarPrivate | null;
  return { car: sortImgs(car), priv };
}

export type CarFields = Pick<Car, 'make' | 'model' | 'variant' | 'year' | 'registration_year' | 'body_type' | 'fuel' | 'transmission' | 'km'
  | 'ownership' | 'color' | 'registration_city' | 'city' | 'price' | 'description' | 'seller_name' | 'status' | 'is_featured' | 'is_new' | 'has_report'>;

/** Create or update a car with its private details. Returns the car id. */
export async function saveCarAdmin(id: string | null, car: CarFields, priv: Omit<CarPrivate, 'car_id'>): Promise<string> {
  const s = sb();
  const patch: Record<string, unknown> = { ...car };
  if (car.status !== 'rejected') patch.rejection_reason = null;
  let carId = id;
  if (id) check(await s.from('cars').update(patch).eq('id', id));
  else carId = (check(await s.from('cars').insert(patch).select('id').single()) as { id: string }).id;
  check(await s.from('car_private').upsert({ car_id: carId, ...priv }));
  return carId!;
}

export async function setCarStatusAdmin(id: string, status: CarStatus, reason?: string) {
  const patch: Record<string, unknown> = { status };
  if (status === 'rejected') patch.rejection_reason = reason?.trim() || 'Did not meet listing guidelines';
  check(await sb().from('cars').update(patch).eq('id', id));
}
export async function setCarPrice(id: string, price: number) { check(await sb().from('cars').update({ price }).eq('id', id)); }
export async function setCarFeatured(id: string, is_featured: boolean) { check(await sb().from('cars').update({ is_featured }).eq('id', id)); }
export async function bulkSetStatus(ids: string[], status: CarStatus) { check(await sb().from('cars').update({ status }).in('id', ids)); }

export async function deleteCarAdmin(car: Pick<Car, 'id' | 'car_images'>) {
  const s = sb();
  const paths = (car.car_images ?? []).map((i) => i.storage_path).filter((p): p is string => !!p);
  check(await s.from('cars').delete().eq('id', car.id));
  if (paths.length) await s.storage.from('car-images').remove(paths);
}

// ---------------- Car images ----------------
export async function addCarImages(carId: string, imgs: Pick<CarImage, 'storage_path' | 'url' | 'view' | 'position'>[]) {
  if (imgs.length) check(await sb().from('car_images').insert(imgs.map((i) => ({ ...i, car_id: carId }))));
}
export async function reorderCarImages(ids: string[]) {
  const s = sb();
  await Promise.all(ids.map(async (id, position) => check(await s.from('car_images').update({ position }).eq('id', id))));
}
export async function setImageView(id: string, view: CarImage['view']) { check(await sb().from('car_images').update({ view }).eq('id', id)); }
export async function deleteCarImage(img: Pick<CarImage, 'id' | 'storage_path'>) {
  const s = sb();
  check(await s.from('car_images').delete().eq('id', img.id));
  if (img.storage_path) await s.storage.from('car-images').remove([img.storage_path]);
}

// ---------------- Price categories ----------------
export async function listPriceCategoriesAdmin(): Promise<PriceCategory[]> {
  return check(await sb().from('price_categories').select('*').order('sort_order').order('min_price')) as PriceCategory[];
}
export async function savePriceCategory(c: Omit<PriceCategory, 'id'> & { id?: number }) {
  const { id, ...rest } = c;
  check(id ? await sb().from('price_categories').update(rest).eq('id', id) : await sb().from('price_categories').insert(rest));
}
export async function deletePriceCategory(id: number) { check(await sb().from('price_categories').delete().eq('id', id)); }

// ---------------- Customers ----------------
export async function listCustomers(f: { q?: string; status?: string; role?: string; page?: number }): Promise<{ rows: CustomerRow[]; total: number }> {
  const page = Math.max(1, f.page ?? 1);
  const rows = check(await sb().rpc('admin_list_customers', {
    p_search: f.q || null, p_status: f.status || null, p_role: f.role || null, p_limit: ADMIN_PAGE_SIZE, p_offset: (page - 1) * ADMIN_PAGE_SIZE,
  })) as CustomerRow[];
  return { rows, total: rows[0]?.total_count ?? 0 };
}
export async function getCustomer(id: string) {
  const s = sb();
  const [p, cars, enq] = await Promise.all([
    s.from('profiles').select('*').eq('id', id).maybeSingle(),
    s.from('cars').select(`*, ${IMG}`).eq('seller_id', id).order('created_at', { ascending: false }),
    s.from('enquiries').select('*, cars(id, make, model, year, seller_id)').eq('buyer_id', id).order('created_at', { ascending: false }),
  ]);
  return { profile: check(p) as Profile | null, cars: (check(cars) as Car[]).map(sortImgs), enquiries: check(enq) as Enquiry[] };
}
export async function setRole(id: string, role: Role) { check(await sb().from('profiles').update({ role }).eq('id', id)); }

/** Privileged account actions run in the admin-users Edge Function (service key stays on the server). */
export async function adminUsers(body: { action: 'suspend' | 'reactivate' | 'delete' | 'reset_password' | 'invite'; user_id?: string; email?: string; reason?: string; role?: Role }) {
  const s = sb();
  const { data: { session } } = await s.auth.getSession();
  if (!session) throw new Error('Please sign in again.');
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/admin-users`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch { throw new Error('Could not reach the admin-users service. Is the Edge Function deployed?'); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `Request failed (${res.status})`);
  return json as { ok: true; message?: string };
}

// ---------------- Enquiries ----------------
export async function listEnquiriesAdmin(f: { q?: string; status?: EnquiryStatus | ''; kind?: 'car' | 'parts' | 'contact' | ''; page?: number }) {
  const page = Math.max(1, f.page ?? 1);
  let q = sb().from('enquiries').select('*, cars(id, make, model, year, seller_id, seller_name, price)', { count: 'exact' });
  if (f.status) q = q.eq('status', f.status);
  if (f.kind) q = q.eq('kind', f.kind);
  else q = q.neq('kind', 'parts'); // parts are switched off for now
  if (f.q) { const t = safeTerm(f.q); if (t) q = q.or(`name.ilike.%${t}%,phone.ilike.%${t}%,email.ilike.%${t}%,message.ilike.%${t}%`); }
  const from = (page - 1) * ADMIN_PAGE_SIZE;
  const { data, error, count } = await q.order('created_at', { ascending: false }).range(from, from + ADMIN_PAGE_SIZE - 1);
  if (error) throw error;
  return { rows: data as (Enquiry & { updated_at: string })[], total: count ?? 0 };
}
export async function listFinanceAdmin(f: { q?: string; status?: EnquiryStatus | ''; page?: number }) {
  const page = Math.max(1, f.page ?? 1);
  let q = sb().from('finance_enquiries').select('*', { count: 'exact' });
  if (f.status) q = q.eq('status', f.status);
  if (f.q) { const t = safeTerm(f.q); if (t) q = q.or(`name.ilike.%${t}%,phone.ilike.%${t}%,email.ilike.%${t}%,city.ilike.%${t}%`); }
  const from = (page - 1) * ADMIN_PAGE_SIZE;
  const { data, error, count } = await q.order('created_at', { ascending: false }).range(from, from + ADMIN_PAGE_SIZE - 1);
  if (error) throw error;
  return { rows: data as FinanceEnquiry[], total: count ?? 0 };
}
export async function setEnquiryStatusAdmin(table: 'enquiries' | 'finance_enquiries', id: string, status: EnquiryStatus) {
  check(await sb().from(table).update({ status }).eq('id', id));
}
export async function deleteEnquiry(id: string) { check(await sb().from('enquiries').delete().eq('id', id)); }
export async function listNotes(target: { enquiry_id?: string; finance_enquiry_id?: string }): Promise<EnquiryNote[]> {
  let q = sb().from('enquiry_notes').select('*, profiles(full_name, email)').order('created_at');
  q = target.enquiry_id ? q.eq('enquiry_id', target.enquiry_id) : q.eq('finance_enquiry_id', target.finance_enquiry_id!);
  return check(await q) as EnquiryNote[];
}
export async function addNote(target: { enquiry_id?: string; finance_enquiry_id?: string }, body: string, authorId: string) {
  check(await sb().from('enquiry_notes').insert({ ...target, body: body.trim(), author_id: authorId }));
}
export async function deleteNote(id: string) { check(await sb().from('enquiry_notes').delete().eq('id', id)); }

// ---------------- Website ----------------
export async function getSiteSettingsAdmin(): Promise<SiteSettings> {
  return check(await sb().from('site_settings').select('*').eq('id', 1).single()) as SiteSettings;
}
export async function saveSiteSettings(patch: Partial<SiteSettings>) {
  check(await sb().from('site_settings').update(patch).eq('id', 1));
}
export async function getAppSettings(): Promise<AppSettings> {
  return check(await sb().from('app_settings').select('*').eq('id', 1).single()) as AppSettings;
}
export async function saveAppSettings(patch: Partial<AppSettings>) { check(await sb().from('app_settings').update(patch).eq('id', 1)); }

type ContentTable = 'homepage_banners' | 'promo_sections';
export async function listContent<T extends Banner | Promo>(table: ContentTable): Promise<T[]> {
  return check(await sb().from(table).select('*').order('sort_order').order('created_at')) as T[];
}
export async function saveContent(table: ContentTable, row: Record<string, unknown> & { id?: string }) {
  const { id, ...rest } = row;
  check(id ? await sb().from(table).update(rest).eq('id', id) : await sb().from(table).insert(rest));
}
export async function deleteContent(table: ContentTable, row: { id: string; storage_path: string | null }) {
  check(await sb().from(table).delete().eq('id', row.id));
  if (row.storage_path) await sb().storage.from('site-assets').remove([row.storage_path]);
}
export async function uploadSiteAsset(file: File, folder: string): Promise<{ path: string; url: string }> {
  const s = sb();
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  check(await s.storage.from('site-assets').upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false }));
  return { path, url: s.storage.from('site-assets').getPublicUrl(path).data.publicUrl };
}
export async function uploadSiteVideo(file: File): Promise<{ path: string; url: string }> {
  const s = sb();
  const path = `hero/${crypto.randomUUID()}.${file.type === 'video/webm' ? 'webm' : 'mp4'}`;
  check(await s.storage.from('site-videos').upload(path, file, { contentType: file.type, cacheControl: '86400', upsert: false }));
  return { path, url: s.storage.from('site-videos').getPublicUrl(path).data.publicUrl };
}
export async function removeSiteVideo(path: string) { await sb().storage.from('site-videos').remove([path]); }
export async function removeSiteAsset(path: string) { await sb().storage.from('site-assets').remove([path]); }

// ---------------- Own account ----------------
export async function updateOwnProfile(id: string, patch: Pick<Profile, 'full_name' | 'phone' | 'city'>) {
  check(await sb().from('profiles').update(patch).eq('id', id));
}
/** Re-checks the current password before setting a new one. */
export async function changePassword(email: string, current: string, next: string) {
  const s = sb();
  const { error: e1 } = await s.auth.signInWithPassword({ email, password: current });
  if (e1) throw new Error('Current password is incorrect.');
  const { error } = await s.auth.updateUser({ password: next });
  if (error) throw error;
}

// ---------------- Brand logos ----------------
export async function listBrandLogosAdmin(): Promise<{ make: string; logo_url: string; storage_path: string | null }[]> {
  return check(await sb().from('brand_logos').select('make, logo_url, storage_path')) as never;
}
export async function saveBrandLogo(make: string, file: File, oldPath: string | null) {
  const up = await uploadSiteAsset(file, 'brands');
  try {
    check(await sb().from('brand_logos').upsert({ make, logo_url: up.url, storage_path: up.path }));
  } catch (e) { await removeSiteAsset(up.path); throw e; }
  if (oldPath) await removeSiteAsset(oldPath);
}
export async function removeBrandLogo(make: string, path: string | null) {
  check(await sb().from('brand_logos').delete().eq('make', make));
  if (path) await removeSiteAsset(path);
}
