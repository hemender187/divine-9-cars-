import type { BodyType, PhotoView } from './constants';

export type CarStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'paused' | 'sold';
export type Role = 'user' | 'editor' | 'admin' | 'super_admin';
export type EnquiryStatus = 'new' | 'contacted' | 'in_progress' | 'closed';

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  phone_verified: boolean;
  city: string | null;
  role: Role;
  status: 'active' | 'suspended';
  suspended_reason: string | null;
  created_at: string;
  consent_at?: string | null;
  consent_version?: string | null;
}

export interface CarImage {
  id: string;
  car_id: string;
  storage_path: string | null;
  url: string;
  view: PhotoView | null;
  position: number;
  /** Already checked for number plates (admin auto-hide). */
  plate_checked?: boolean;
}

export interface Car {
  id: string;
  seller_id: string | null;
  make: string;
  model: string;
  variant: string | null;
  year: number;
  body_type: BodyType;
  fuel: string;
  transmission: string;
  km: number;
  ownership: number;
  registration_city: string;
  registration_year: number | null;
  /** Partly hidden RC number for the public, e.g. UP32**1177 (full number is private). */
  reg_masked?: string | null;
  city: string;
  price: number;
  description: string;
  seller_name: string;
  status: CarStatus;
  rejection_reason: string | null;
  is_featured: boolean;
  is_new?: boolean;
  has_report?: boolean;
  is_demo: boolean;
  views: number;
  color?: string | null;
  sold_at?: string | null;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
  car_images?: CarImage[];
}

export interface CarPrivate {
  car_id: string;
  registration_number: string | null;
  seller_phone: string;
  seller_email: string;
  report?: import('./report').CarReport;
}

export interface Enquiry {
  id: string;
  kind: 'car' | 'parts' | 'contact' | 'manual';
  car_id: string | null;
  items: { part_id: string; name: string; qty: number; price: number }[] | null;
  buyer_id: string | null;
  name: string;
  phone: string;
  email: string | null;
  message: string;
  status: EnquiryStatus;
  created_at: string;
  cars?: Pick<Car, 'id' | 'make' | 'model' | 'year' | 'seller_id'> | null;
  // CRM fields (staff only)
  stage?: LeadStage;
  temperature?: LeadTemp;
  source?: LeadSource;
  next_follow_up?: string | null;
  assigned_to?: string | null;
  budget?: number | null;
  deal_value?: number | null;
  interested_in?: string | null;
  city?: string | null;
  lost_reason?: string | null;
  closed_at?: string | null;
  updated_at?: string;
}
export type LeadStage = 'new' | 'contacted' | 'interested' | 'test_drive' | 'negotiation' | 'won' | 'lost';
export type LeadTemp = 'hot' | 'warm' | 'cold';
export type LeadSource = 'website' | 'walk_in' | 'phone' | 'whatsapp' | 'referral' | 'social' | 'other';
export type ActivityKind = 'note' | 'call' | 'whatsapp' | 'email' | 'meeting' | 'test_drive' | 'stage';

export interface FinanceEnquiry {
  id: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  loan_amount: number;
  status: EnquiryStatus;
  created_at: string;
}

export interface CarPart {
  id: string;
  category_slug: string;
  name: string;
  brand: string | null;
  compatible_with: string | null;
  description: string;
  price: number;
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock' | 'on_request';
  image_url: string | null;
  is_demo: boolean;
  is_active: boolean;
  created_at: string;
}

export interface Report {
  id: string;
  car_id: string;
  reporter_id: string;
  reason: string;
  details: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
  cars?: Pick<Car, 'id' | 'make' | 'model' | 'year'> | null;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  created_at: string;
}

export interface CarFilters {
  q?: string;
  make?: string;
  model?: string;
  body?: string;
  budget?: string;
  minPrice?: number;
  maxPrice?: number;
  minYear?: number;
  maxKm?: number;
  fuel?: string;
  transmission?: string;
  ownership?: number;
  city?: string;
  condition?: 'new' | 'used';
  sort?: string;
  page?: number;
}

export interface PriceCategory {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  min_price: number;
  max_price: number | null;
  sort_order: number;
  is_active: boolean;
}

export interface SiteSettings {
  hero_title: string | null;
  hero_subtitle: string | null;
  announcement: string | null;
  about_text: string | null;
  contact_phone: string | null;
  contact_whatsapp: string | null;
  contact_email: string | null;
  contact_address: string | null;
  business_hours: string | null;
  social: Partial<Record<'facebook' | 'instagram' | 'youtube' | 'x' | 'linkedin', string>>;
  require_login?: boolean;
  hero_image_url?: string | null;
  hero_image_path?: string | null;
  hero_video_url?: string | null;
  hero_video_path?: string | null;
  updated_at?: string;
}

export interface AppSettings {
  notify_new_listing: boolean;
  notify_new_enquiry: boolean;
  notify_new_customer: boolean;
  notification_emails: string[];
  max_photos: number;
  auto_approve_listings?: boolean;
  updated_at?: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  storage_path: string | null;
  cta_label: string | null;
  cta_url: string | null;
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

export interface Promo {
  id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  storage_path: string | null;
  cta_label: string | null;
  cta_url: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface EnquiryNote {
  id: string;
  enquiry_id: string | null;
  finance_enquiry_id: string | null;
  author_id: string | null;
  body: string;
  kind?: ActivityKind;
  created_at: string;
  profiles?: { full_name: string | null; email: string | null } | null;
}

export interface Activity {
  id: number;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  summary: string;
  created_at: string;
}

export interface CustomerRow extends Pick<Profile, 'id' | 'full_name' | 'email' | 'phone' | 'city' | 'role' | 'status' | 'suspended_reason' | 'created_at'> {
  listings: number;
  enquiries: number;
  total_count: number;
}
