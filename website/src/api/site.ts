import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Banner, PriceCategory, Promo, SiteSettings } from '@/lib/types';

// Public website content managed from Admin › Website. Everything falls back to
// the built-in text when the backend is not connected or a field is left empty.

const EMPTY: SiteSettings = {
  hero_title: null, hero_subtitle: null, announcement: null, about_text: null, contact_phone: null,
  contact_whatsapp: null, contact_email: null, contact_address: null, business_hours: null, social: {},
};

let settingsCache: Promise<SiteSettings> | null = null;

export function getSiteSettings(fresh = false): Promise<SiteSettings> {
  if (!supabase) return Promise.resolve(EMPTY);
  if (!settingsCache || fresh) {
    settingsCache = (async () => {
      const { data, error } = await supabase!.from('site_settings').select('*').eq('id', 1).maybeSingle();
      if (error || !data) return EMPTY;
      return { ...EMPTY, ...(data as SiteSettings), social: (data as SiteSettings).social ?? {} };
    })();
  }
  return settingsCache;
}

export function useSiteSettings(): SiteSettings {
  const [s, setS] = useState<SiteSettings>(EMPTY);
  useEffect(() => { let on = true; void getSiteSettings().then((v) => on && setS(v)); return () => { on = false; }; }, []);
  return s;
}

export async function listLiveBanners(): Promise<Banner[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('homepage_banners').select('*').eq('is_active', true).order('sort_order').order('created_at');
  if (error) return [];
  const now = Date.now();
  return (data as Banner[]).filter((b) => (!b.starts_at || Date.parse(b.starts_at) <= now) && (!b.ends_at || Date.parse(b.ends_at) > now));
}

export async function listLivePromos(): Promise<Promo[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('promo_sections').select('*').eq('is_active', true).order('sort_order').order('created_at');
  return error ? [] : (data as Promo[]);
}

export async function listPriceCategories(): Promise<PriceCategory[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('price_categories').select('*').eq('is_active', true).order('sort_order');
  return error ? [] : (data as PriceCategory[]);
}

export function categoryHref(c: Pick<PriceCategory, 'min_price' | 'max_price'>): string {
  const p = new URLSearchParams({ minPrice: String(c.min_price) });
  if (c.max_price) p.set('maxPrice', String(c.max_price));
  return `/cars?${p}`;
}

export function telHref(phone: string) { return `tel:${phone.replace(/[^\d+]/g, '')}`; }
export function waHref(phone: string) { return `https://wa.me/${phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`; }

// ---------------- Brand logos (uploaded in Admin › Website › Brand logos) ----------------
let logoCache: Promise<Record<string, string>> | null = null;
export function getBrandLogos(fresh = false): Promise<Record<string, string>> {
  if (!supabase) return Promise.resolve({});
  if (!logoCache || fresh) {
    logoCache = (async () => {
      const { data, error } = await supabase!.from('brand_logos').select('make, logo_url');
      if (error || !data) return {};
      return Object.fromEntries((data as { make: string; logo_url: string }[]).map((r) => [r.make, r.logo_url]));
    })();
  }
  return logoCache;
}
export function useBrandLogos(): Record<string, string> {
  const [m, setM] = useState<Record<string, string>>({});
  useEffect(() => { let on = true; void getBrandLogos().then((v) => on && setM(v)); return () => { on = false; }; }, []);
  return m;
}
