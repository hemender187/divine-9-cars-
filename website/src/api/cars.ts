import { supabase, requireSupabase } from '@/lib/supabase';
import { DEMO_CARS } from '@/lib/demoData';
import { BUDGETS } from '@/lib/constants';
import type { Car, CarFilters, CarImage, CarPrivate, CarStatus } from '@/lib/types';

export const PAGE_SIZE = 12;
const CAR_SELECT = '*, car_images(id, car_id, storage_path, url, view, position)';

function budgetRange(f: CarFilters): { min?: number; max?: number } {
  const b = BUDGETS.find((x) => x.slug === f.budget);
  return {
    min: f.minPrice ?? (b ? b.min : undefined),
    max: f.maxPrice ?? (b && b.max !== null ? b.max : undefined),
  };
}

/** Strip characters that have meaning in PostgREST filter syntax. */
function safeTerm(q: string) {
  return q.replace(/[%,()*\\:."']/g, ' ').trim().slice(0, 60);
}

function sortImages(car: Car): Car {
  if (car.car_images) car.car_images = [...car.car_images].sort((a, b) => a.position - b.position);
  return car;
}

/** Public search over approved listings. */
export async function listCars(f: CarFilters): Promise<{ cars: Car[]; total: number }> {
  const page = Math.max(1, f.page ?? 1);
  const { min, max } = budgetRange(f);

  if (!supabase) {
    let cars = DEMO_CARS.filter((c) => {
      const q = f.q?.toLowerCase().trim();
      return (
        (!q || `${c.make} ${c.model} ${c.variant} ${c.description}`.toLowerCase().includes(q)) &&
        (!f.make || c.make === f.make) && (!f.model || c.model === f.model) && (!f.body || c.body_type === f.body) &&
        (min === undefined || c.price >= min) && (max === undefined || c.price < max) &&
        (!f.minYear || c.year >= f.minYear) && (!f.maxKm || c.km <= f.maxKm) && (!f.fuel || c.fuel === f.fuel) &&
        (!f.transmission || c.transmission === f.transmission) && (!f.ownership || c.ownership <= f.ownership) &&
        (!f.city || c.city === f.city) && (!f.condition || !!c.is_new === (f.condition === 'new'))
      );
    });
    const by: Record<string, (a: Car, b: Car) => number> = {
      recent: (a, b) => b.created_at.localeCompare(a.created_at),
      price_asc: (a, b) => a.price - b.price,
      price_desc: (a, b) => b.price - a.price,
      newest: (a, b) => b.year - a.year,
    };
    cars = [...cars].sort(by[f.sort ?? 'recent'] ?? by.recent);
    return { cars: cars.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: cars.length };
  }

  let query = supabase.from('cars').select(CAR_SELECT, { count: 'exact' }).eq('status', 'approved');
  if (f.q) {
    const words = safeTerm(f.q).split(/\s+/).filter(Boolean).slice(0, 4);
    for (const w of words) query = query.or(`make.ilike.%${w}%,model.ilike.%${w}%,variant.ilike.%${w}%,description.ilike.%${w}%`);
  }
  if (f.make) query = query.eq('make', f.make);
  if (f.model) query = query.eq('model', f.model);
  if (f.body) query = query.eq('body_type', f.body);
  if (min !== undefined) query = query.gte('price', min);
  if (max !== undefined) query = query.lt('price', max);
  if (f.minYear) query = query.gte('year', f.minYear);
  if (f.maxKm) query = query.lte('km', f.maxKm);
  if (f.fuel) query = query.eq('fuel', f.fuel);
  if (f.transmission) query = query.eq('transmission', f.transmission);
  if (f.ownership) query = query.lte('ownership', f.ownership);
  if (f.city) query = query.eq('city', f.city);
  if (f.condition) query = query.eq('is_new', f.condition === 'new');

  switch (f.sort) {
    case 'price_asc': query = query.order('price', { ascending: true }); break;
    case 'price_desc': query = query.order('price', { ascending: false }); break;
    case 'newest': query = query.order('year', { ascending: false }).order('created_at', { ascending: false }); break;
    default: query = query.order('created_at', { ascending: false });
  }
  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1);
  if (error) throw error;
  return { cars: (data as Car[]).map(sortImages), total: count ?? 0 };
}

export async function listFeatured(limit = 8): Promise<Car[]> {
  if (!supabase) return DEMO_CARS.filter((c) => c.is_featured).slice(0, limit);
  const { data, error } = await supabase.from('cars').select(CAR_SELECT).eq('status', 'approved').eq('is_featured', true)
    .order('approved_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data as Car[]).map(sortImages);
}

export async function listRecent(limit = 8): Promise<Car[]> {
  return (await listCars({ sort: 'recent' })).cars.slice(0, limit);
}

export async function getCar(id: string): Promise<Car | null> {
  if (!supabase) return DEMO_CARS.find((c) => c.id === id) ?? null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase.from('cars').select(CAR_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  if (data) void supabase.rpc('increment_car_views', { p_car: id });
  return data ? sortImages(data as Car) : null;
}

export async function getCarPrivate(id: string): Promise<CarPrivate | null> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('car_private').select('*').eq('car_id', id).maybeSingle();
  if (error) throw error;
  return data as CarPrivate | null;
}

/** Real numbers for the homepage counters: live cars, brands and cities. */
export async function getSiteStats(): Promise<{ cars: number; brands: number; cities: number }> {
  if (!supabase) {
    return { cars: DEMO_CARS.length, brands: new Set(DEMO_CARS.map((c) => c.make)).size, cities: new Set(DEMO_CARS.map((c) => c.city)).size };
  }
  const { data, count, error } = await supabase.from('cars').select('make, city', { count: 'exact' }).eq('status', 'approved').limit(2000);
  if (error) throw error;
  const rows = (data ?? []) as { make: string; city: string }[];
  return { cars: count ?? rows.length, brands: new Set(rows.map((r) => r.make)).size, cities: new Set(rows.map((r) => r.city)).size };
}

/** Approved cars by id, kept in the order given (compare, recently viewed). */
export async function getCarsByIds(ids: string[]): Promise<Car[]> {
  const clean = ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (!clean.length) return [];
  if (!supabase) return DEMO_CARS.filter((c) => clean.includes(c.id));
  const { data, error } = await supabase.from('cars').select(CAR_SELECT).in('id', clean).eq('status', 'approved');
  if (error) throw error;
  const byId = new Map((data as Car[]).map((c) => [c.id, sortImages(c)]));
  return clean.map((id) => byId.get(id)).filter((c): c is Car => !!c);
}

/** Builds and downloads the car report PDF (seller of the car, or staff). */
export async function downloadCarReport(id: string): Promise<void> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('cars').select(CAR_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Car not found');
  const priv = await getCarPrivate(id);
  const { downloadCarReportPdf } = await import('@/lib/reportPdf');
  await downloadCarReportPdf(sortImages(data as Car), priv);
}

/** True when new listings go live without admin review (Admin › Settings). */
export async function autoApproveEnabled(): Promise<boolean> {
  const { data, error } = await requireSupabase().rpc('auto_approve_enabled');
  return !error && data === true;
}

export async function getCarStatus(id: string): Promise<CarStatus | null> {
  const { data } = await requireSupabase().from('cars').select('status').eq('id', id).maybeSingle();
  return (data as { status: CarStatus } | null)?.status ?? null;
}

/** Seller phone — returned only to users who have sent an enquiry on this car (enforced in SQL). */
export async function getSellerContact(id: string): Promise<{ seller_name: string; seller_phone: string } | null> {
  const sb = requireSupabase();
  const { data, error } = await sb.rpc('get_seller_contact', { p_car: id });
  if (error) throw error;
  return (data as { seller_name: string; seller_phone: string }[])[0] ?? null;
}

export async function listMyCars(userId: string): Promise<Car[]> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('cars').select(CAR_SELECT).eq('seller_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data as Car[]).map(sortImages);
}

export type CarInput = Omit<Car, 'id' | 'seller_id' | 'status' | 'rejection_reason' | 'is_featured' | 'is_demo' | 'views' | 'created_at' | 'updated_at' | 'car_images'>;
export type PrivateInput = Omit<CarPrivate, 'car_id'>;
export type ImageInput = Pick<CarImage, 'storage_path' | 'url' | 'view' | 'position'>;

/** Create a listing. The database forces status = pending and seller_id = you. */
export async function createCar(id: string, car: CarInput, priv: PrivateInput, images: ImageInput[]): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('cars').insert({ id, ...car, status: 'pending' });
  if (error) throw error;
  const { error: e2 } = await sb.from('car_private').insert({ car_id: id, ...priv });
  if (e2) { await sb.from('cars').delete().eq('id', id); throw e2; }
  if (images.length) {
    const { error: e3 } = await sb.from('car_images').insert(images.map((im) => ({ ...im, car_id: id })));
    if (e3) { await sb.from('cars').delete().eq('id', id); throw e3; }
  }
}

/** Update a listing. Editing a live listing sends it back to Pending approval (enforced in SQL). */
export async function updateCar(id: string, car: CarInput, priv: PrivateInput, images: ImageInput[]): Promise<void> {
  const sb = requireSupabase();
  const { data: cur } = await sb.from('cars').select('status').eq('id', id).single();
  const resubmit = cur && (cur as { status: CarStatus }).status === 'rejected' ? { status: 'pending' as const } : {};
  const { error } = await sb.from('cars').update({ ...car, ...resubmit }).eq('id', id);
  if (error) throw error;
  const { error: e2 } = await sb.from('car_private').upsert({ car_id: id, ...priv });
  if (e2) throw e2;
  const { error: e3 } = await sb.from('car_images').delete().eq('car_id', id);
  if (e3) throw e3;
  if (images.length) {
    const { error: e4 } = await sb.from('car_images').insert(images.map((im) => ({ ...im, car_id: id })));
    if (e4) throw e4;
  }
}

export async function setCarStatus(id: string, status: CarStatus, rejection_reason?: string): Promise<void> {
  const sb = requireSupabase();
  const patch: Record<string, unknown> = { status };
  if (rejection_reason !== undefined) patch.rejection_reason = rejection_reason;
  const { error } = await sb.from('cars').update(patch).eq('id', id);
  if (error) throw error;
}

export async function setFeatured(id: string, is_featured: boolean): Promise<void> {
  const { error } = await requireSupabase().from('cars').update({ is_featured }).eq('id', id);
  if (error) throw error;
}

export async function deleteCar(car: Car): Promise<void> {
  const sb = requireSupabase();
  const paths = (car.car_images ?? []).map((i) => i.storage_path).filter((p): p is string => !!p);
  const { error } = await sb.from('cars').delete().eq('id', car.id);
  if (error) throw error;
  if (paths.length) await sb.storage.from('car-images').remove(paths);
}
