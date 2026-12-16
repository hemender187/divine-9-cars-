-- One-off cleanup for a project that was first set up with the design prototype's schema.sql
-- (tables: users, cars with brand/reg_number columns, car_contact view, private car-images bucket).
-- Only run this on a project with NO real data. Not needed on a fresh project.
drop trigger if exists on_auth_user_created on auth.users;
drop view if exists public.car_contact;
drop table if exists public.contact_messages, public.reports, public.part_enquiries, public.car_parts,
  public.finance_enquiries, public.enquiries, public.saved_searches, public.favourites, public.car_images,
  public.cars, public.categories, public.users cascade;
drop function if exists public.enforce_listing_rules() cascade;
drop function if exists public.handle_new_user() cascade;
drop function if exists public.protect_role() cascade;
drop function if exists public.is_backend() cascade;
drop function if exists public.is_admin() cascade;
drop type if exists public.user_role, public.listing_status, public.fuel_type, public.transmission_type cascade;
drop policy if exists car_images_upload on storage.objects;
drop policy if exists car_images_manage on storage.objects;
drop policy if exists car_images_read on storage.objects;
