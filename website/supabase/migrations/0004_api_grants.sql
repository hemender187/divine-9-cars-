-- =====================================================================
-- API access grants.
-- Newer Supabase projects do not expose tables or functions to the website
-- by default. These grants open each table to the roles that need it;
-- Row Level Security (0001/0003) still decides which rows each person can touch.
-- =====================================================================

-- Visitors (anon): read the public catalogue and site content, send enquiries.
grant select on public.categories, public.cars, public.car_images, public.car_parts,
  public.price_categories, public.site_settings, public.homepage_banners, public.promo_sections to anon;
grant insert on public.enquiries, public.finance_enquiries to anon;

-- Signed-in users (customers and staff).
grant select, insert, update, delete on
  public.profiles, public.categories, public.cars, public.car_private, public.car_images,
  public.favourites, public.saved_searches, public.car_parts, public.enquiries,
  public.finance_enquiries, public.reports, public.enquiry_notes, public.price_categories,
  public.homepage_banners, public.promo_sections to authenticated;
grant select, update on public.site_settings, public.app_settings to authenticated;
grant select on public.activity_log to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Server-side (Edge Functions with the service-role key).
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Helper functions used inside security policies must be executable by the caller.
grant execute on function public.staff_role(), public.is_staff(), public.is_admin(), public.is_super_admin(),
  public.is_active_user(), public.is_api_request() to anon, authenticated, service_role;
grant execute on function public.get_seller_contact(uuid), public.increment_car_views(uuid) to anon, authenticated;
grant execute on function public.admin_stats(), public.admin_monthly_stats(int),
  public.admin_list_customers(text, text, text, int, int), public.refresh_phone_verified() to authenticated;
