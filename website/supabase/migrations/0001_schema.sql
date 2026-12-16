-- =====================================================================
-- THE DIVINE 9 CARS — database schema, security and storage
-- Run in Supabase: SQL Editor → paste → Run (or `supabase db push`).
-- Safe to run on a fresh project. Re-running drops nothing.
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
do $$ begin
  create type car_status as enum ('draft','pending','approved','rejected','paused','sold');
exception when duplicate_object then null; end $$;

do $$ begin
  create type user_role as enum ('user','admin');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  full_name      text check (char_length(full_name) <= 120),
  email          text,
  phone          text check (phone is null or phone ~ '^\+?[0-9]{10,13}$'),
  phone_verified boolean not null default false,
  city           text check (char_length(city) <= 80),
  role           user_role not null default 'user',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Helper: is the current request made by an admin? (SECURITY DEFINER avoids RLS recursion)
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Requests from the API run as role "anon" or "authenticated". The SQL editor,
-- migrations and SECURITY DEFINER functions run as the owner and skip the guards below.
create or replace function public.is_api_request()
returns boolean language sql stable as $$
  select current_user in ('anon','authenticated');
$$;

-- Create a profile whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (new.id,
          left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120),
          new.email,
          nullif(new.phone, ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users may edit their own name/city/phone, never their role or verification flag.
create or replace function public.guard_profile()
returns trigger language plpgsql as $$
begin
  if public.is_api_request() and not public.is_admin() then
    new.role := old.role;
    new.phone_verified := case when new.phone is distinct from old.phone then false else old.phone_verified end;
    new.email := old.email;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile();

-- Mark the phone verified only if Supabase Auth has confirmed it via OTP.
create or replace function public.refresh_phone_verified()
returns boolean language plpgsql security definer set search_path = public, auth as $$
declare v_phone text; v_confirmed timestamptz;
begin
  select phone, phone_confirmed_at into v_phone, v_confirmed from auth.users where id = auth.uid();
  if v_confirmed is null then return false; end if;
  update public.profiles set phone = '+' || ltrim(v_phone, '+'), phone_verified = true where id = auth.uid();
  return true;
end $$;

-- ---------------------------------------------------------------------
-- Categories (body types and part categories)
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id         serial primary key,
  slug       text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name       text not null,
  kind       text not null check (kind in ('body','part')),
  sort_order int not null default 0
);

-- ---------------------------------------------------------------------
-- Cars
-- ---------------------------------------------------------------------
create table if not exists public.cars (
  id                uuid primary key default gen_random_uuid(),
  seller_id         uuid references public.profiles(id) on delete cascade,
  make              text not null check (char_length(make) between 2 and 40),
  model             text not null check (char_length(model) between 1 and 60),
  variant           text check (char_length(variant) <= 80),
  year              int  not null check (year between 1980 and 2100),
  body_type         text not null check (body_type in ('hatchback','sedan','suv','muv','luxury','ev')),
  fuel              text not null check (fuel in ('Petrol','Diesel','CNG','LPG','Electric','Hybrid')),
  transmission      text not null check (transmission in ('Manual','Automatic')),
  km                int  not null check (km between 0 and 1500000),
  ownership         smallint not null check (ownership between 1 and 5),
  registration_city text not null check (char_length(registration_city) <= 80),
  registration_year int check (registration_year is null or registration_year between 1980 and 2100),
  city              text not null check (char_length(city) <= 80),
  price             bigint not null check (price between 10000 and 500000000),
  description       text not null default '' check (char_length(description) <= 4000),
  seller_name       text not null check (char_length(seller_name) between 2 and 120),
  status            car_status not null default 'pending',
  rejection_reason  text check (char_length(rejection_reason) <= 500),
  is_featured       boolean not null default false,
  is_demo           boolean not null default false,
  views             int not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  approved_at       timestamptz
);

create index if not exists cars_public_idx on public.cars (status, created_at desc);
create index if not exists cars_seller_idx on public.cars (seller_id);
create index if not exists cars_make_model_trgm on public.cars using gin ((make || ' ' || model || ' ' || coalesce(variant,'')) gin_trgm_ops);

-- Private details: only the seller and admins can read these.
create table if not exists public.car_private (
  car_id              uuid primary key references public.cars(id) on delete cascade,
  registration_number text check (registration_number is null or registration_number ~ '^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$'),
  seller_phone        text not null check (seller_phone ~ '^\+?[0-9]{10,13}$'),
  seller_email        text not null check (seller_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

create table if not exists public.car_images (
  id           uuid primary key default gen_random_uuid(),
  car_id       uuid not null references public.cars(id) on delete cascade,
  storage_path text,              -- path inside the car-images bucket (null for external demo images)
  url          text not null,     -- public URL
  view         text check (view in ('front','rear','left','right','interior','dashboard','odometer','engine','other')),
  position     int not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists car_images_car_idx on public.car_images (car_id, position);

-- Sellers can't approve their own cars, feature them or fake view counts.
-- Editing the content of a live listing sends it back for review.
create or replace function public.guard_car()
returns trigger language plpgsql as $$
declare content_changed boolean;
begin
  new.updated_at := now();
  if not public.is_api_request() then return new; end if;

  if public.is_admin() then
    if new.status = 'approved' and (tg_op = 'INSERT' or old.status <> 'approved') then new.approved_at := now(); end if;
    return new;
  end if;

  if new.year > extract(year from now())::int + 1 then
    raise exception 'Year cannot be in the future' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    new.seller_id := auth.uid();
    new.is_featured := false; new.is_demo := false; new.views := 0; new.approved_at := null; new.rejection_reason := null;
    if new.status not in ('draft','pending') then new.status := 'pending'; end if;
    return new;
  end if;

  -- UPDATE by the owner
  new.seller_id := old.seller_id; new.is_featured := old.is_featured; new.is_demo := old.is_demo;
  new.views := old.views; new.approved_at := old.approved_at; new.rejection_reason := old.rejection_reason;

  content_changed := (new.make, new.model, new.variant, new.year, new.body_type, new.fuel, new.transmission, new.km,
                      new.ownership, new.registration_city, new.city, new.price, new.description)
                     is distinct from
                     (old.make, old.model, old.variant, old.year, old.body_type, old.fuel, old.transmission, old.km,
                      old.ownership, old.registration_city, old.city, old.price, old.description);

  if new.status is distinct from old.status then
    if not (
      (old.status = 'approved' and new.status in ('paused','sold')) or
      (old.status = 'paused'   and new.status in ('approved','sold')) or
      (old.status in ('draft','rejected') and new.status = 'pending')
    ) then
      raise exception 'Status change from % to % is not allowed', old.status, new.status using errcode = '42501';
    end if;
  end if;

  if old.status = 'sold' and content_changed then
    raise exception 'Sold listings cannot be edited' using errcode = '42501';
  end if;

  if content_changed and old.status in ('approved','paused','rejected') then
    new.status := 'pending';
  end if;
  return new;
end $$;

drop trigger if exists cars_guard on public.cars;
create trigger cars_guard before insert or update on public.cars
  for each row execute function public.guard_car();

create or replace function public.increment_car_views(p_car uuid)
returns void language sql security definer set search_path = public as $$
  update public.cars set views = views + 1 where id = p_car and status = 'approved';
$$;

-- ---------------------------------------------------------------------
-- Favourites, saved searches
-- ---------------------------------------------------------------------
create table if not exists public.favourites (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  car_id     uuid not null references public.cars(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, car_id)
);

create table if not exists public.saved_searches (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name       text not null check (char_length(name) between 1 and 80),
  query      text not null check (char_length(query) <= 1000),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Car parts
-- ---------------------------------------------------------------------
create table if not exists public.car_parts (
  id              uuid primary key default gen_random_uuid(),
  category_slug   text not null references public.categories(slug),
  name            text not null check (char_length(name) between 2 and 140),
  brand           text check (char_length(brand) <= 60),
  compatible_with text check (char_length(compatible_with) <= 200),
  description     text not null default '' check (char_length(description) <= 3000),
  price           int not null check (price between 1 and 10000000),
  stock_status    text not null default 'in_stock' check (stock_status in ('in_stock','low_stock','out_of_stock','on_request')),
  image_url       text,
  is_demo         boolean not null default false,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Enquiries
-- ---------------------------------------------------------------------
create table if not exists public.enquiries (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null default 'car' check (kind in ('car','parts')),
  car_id     uuid references public.cars(id) on delete set null,
  items      jsonb,   -- parts cart snapshot: [{part_id, name, qty, price}]
  buyer_id   uuid references public.profiles(id) on delete set null default auth.uid(),
  name       text not null check (char_length(name) between 2 and 120),
  phone      text not null check (phone ~ '^\+?[0-9]{10,13}$'),
  email      text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  message    text not null default '' check (char_length(message) <= 2000),
  status     text not null default 'new' check (status in ('new','contacted','closed')),
  created_at timestamptz not null default now(),
  check (kind = 'car' or items is not null)
);
create index if not exists enquiries_car_idx on public.enquiries (car_id);

create or replace function public.guard_enquiry()
returns trigger language plpgsql as $$
begin
  if new.kind = 'car' and new.car_id is null then
    raise exception 'A car enquiry needs a car' using errcode = '23514';
  end if;
  if public.is_api_request() and tg_op = 'INSERT' then
    new.buyer_id := auth.uid(); new.status := 'new';
  end if;
  return new;
end $$;
drop trigger if exists enquiries_guard on public.enquiries;
create trigger enquiries_guard before insert on public.enquiries for each row execute function public.guard_enquiry();

create table if not exists public.finance_enquiries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete set null default auth.uid(),
  name        text not null check (char_length(name) between 2 and 120),
  phone       text not null check (phone ~ '^\+?[0-9]{10,13}$'),
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  city        text not null check (char_length(city) <= 80),
  loan_amount bigint not null check (loan_amount between 50000 and 100000000),
  car_id      uuid references public.cars(id) on delete set null,
  status      text not null default 'new' check (status in ('new','contacted','closed')),
  created_at  timestamptz not null default now()
);

-- Reveal a seller's phone only to someone who has enquired about that car.
create or replace function public.get_seller_contact(p_car uuid)
returns table (seller_name text, seller_phone text)
language sql stable security definer set search_path = public as $$
  select c.seller_name, p.seller_phone
  from public.cars c join public.car_private p on p.car_id = c.id
  where c.id = p_car and c.status = 'approved'
    and (public.is_admin() or exists (
      select 1 from public.enquiries e where e.car_id = p_car and e.buyer_id = auth.uid() and auth.uid() is not null));
$$;

-- ---------------------------------------------------------------------
-- Reports (flag a listing)
-- ---------------------------------------------------------------------
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  car_id      uuid not null references public.cars(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  reason      text not null check (reason in ('fake','sold','wrong_price','wrong_details','spam','other')),
  details     text check (char_length(details) <= 1000),
  status      text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at  timestamptz not null default now()
);

-- Admin overview numbers.
create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return json_build_object(
    'users',            (select count(*) from profiles),
    'pending',          (select count(*) from cars where status = 'pending'),
    'approved',         (select count(*) from cars where status = 'approved'),
    'sold',             (select count(*) from cars where status = 'sold'),
    'rejected',         (select count(*) from cars where status = 'rejected'),
    'enquiries_new',    (select count(*) from enquiries where status = 'new'),
    'finance_new',      (select count(*) from finance_enquiries where status = 'new'),
    'reports_open',     (select count(*) from reports where status = 'open'),
    'parts',            (select count(*) from car_parts where is_active)
  );
end $$;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles          enable row level security;
alter table public.categories        enable row level security;
alter table public.cars              enable row level security;
alter table public.car_private       enable row level security;
alter table public.car_images        enable row level security;
alter table public.favourites        enable row level security;
alter table public.saved_searches    enable row level security;
alter table public.car_parts         enable row level security;
alter table public.enquiries         enable row level security;
alter table public.finance_enquiries enable row level security;
alter table public.reports           enable row level security;

-- profiles
drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles: update own or admin" on public.profiles;
create policy "profiles: update own or admin" on public.profiles for update using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- categories
drop policy if exists "categories: public read" on public.categories;
create policy "categories: public read" on public.categories for select using (true);
drop policy if exists "categories: admin write" on public.categories;
create policy "categories: admin write" on public.categories for all using (public.is_admin()) with check (public.is_admin());

-- cars
drop policy if exists "cars: public sees approved, owner sees own" on public.cars;
create policy "cars: public sees approved, owner sees own" on public.cars for select
  using (status = 'approved' or seller_id = auth.uid() or public.is_admin());
drop policy if exists "cars: signed-in users create own" on public.cars;
create policy "cars: signed-in users create own" on public.cars for insert to authenticated
  with check (auth.uid() is not null);  -- guard_car() forces seller_id = auth.uid()
drop policy if exists "cars: owner or admin update" on public.cars;
create policy "cars: owner or admin update" on public.cars for update
  using (seller_id = auth.uid() or public.is_admin()) with check (seller_id = auth.uid() or public.is_admin());
drop policy if exists "cars: owner or admin delete" on public.cars;
create policy "cars: owner or admin delete" on public.cars for delete using (seller_id = auth.uid() or public.is_admin());

-- car_private
drop policy if exists "car_private: owner or admin" on public.car_private;
create policy "car_private: owner or admin" on public.car_private for all
  using (public.is_admin() or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()))
  with check (public.is_admin() or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()));

-- car_images: visible when the car is visible; writable by the car's owner
drop policy if exists "car_images: read with car" on public.car_images;
create policy "car_images: read with car" on public.car_images for select
  using (exists (select 1 from public.cars c where c.id = car_id));
drop policy if exists "car_images: owner or admin write" on public.car_images;
create policy "car_images: owner or admin write" on public.car_images for all
  using (public.is_admin() or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()))
  with check (public.is_admin() or (
    exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid())
    and storage_path like auth.uid()::text || '/%'));

-- favourites / saved searches
drop policy if exists "favourites: own" on public.favourites;
create policy "favourites: own" on public.favourites for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "saved_searches: own" on public.saved_searches;
create policy "saved_searches: own" on public.saved_searches for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- car_parts
drop policy if exists "parts: public read active" on public.car_parts;
create policy "parts: public read active" on public.car_parts for select using (is_active or public.is_admin());
drop policy if exists "parts: admin write" on public.car_parts;
create policy "parts: admin write" on public.car_parts for all using (public.is_admin()) with check (public.is_admin());

-- enquiries: anyone may send; buyer, the car's seller and admins may read
drop policy if exists "enquiries: anyone can send" on public.enquiries;
create policy "enquiries: anyone can send" on public.enquiries for insert to anon, authenticated with check (true);
drop policy if exists "enquiries: buyer, seller, admin read" on public.enquiries;
create policy "enquiries: buyer, seller, admin read" on public.enquiries for select using (
  buyer_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()));
drop policy if exists "enquiries: seller or admin update status" on public.enquiries;
create policy "enquiries: seller or admin update status" on public.enquiries for update using (
  public.is_admin() or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()));
drop policy if exists "enquiries: admin delete" on public.enquiries;
create policy "enquiries: admin delete" on public.enquiries for delete using (public.is_admin());

-- finance enquiries
drop policy if exists "finance: anyone can send" on public.finance_enquiries;
create policy "finance: anyone can send" on public.finance_enquiries for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());
drop policy if exists "finance: own or admin read" on public.finance_enquiries;
create policy "finance: own or admin read" on public.finance_enquiries for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "finance: admin update" on public.finance_enquiries;
create policy "finance: admin update" on public.finance_enquiries for update using (public.is_admin());

-- reports
drop policy if exists "reports: signed-in create" on public.reports;
create policy "reports: signed-in create" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists "reports: own or admin read" on public.reports;
create policy "reports: own or admin read" on public.reports for select using (reporter_id = auth.uid() or public.is_admin());
drop policy if exists "reports: admin update" on public.reports;
create policy "reports: admin update" on public.reports for update using (public.is_admin());

-- Function execution rights
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
revoke all on function public.refresh_phone_verified() from public, anon;
grant execute on function public.refresh_phone_verified() to authenticated;
grant execute on function public.get_seller_contact(uuid) to anon, authenticated;
grant execute on function public.increment_car_views(uuid) to anon, authenticated;

-- =====================================================================
-- Storage: car photos
-- Files live at car-images/<user-id>/<car-id>/<file>. Only the owner can write.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('car-images', 'car-images', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('part-images', 'part-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "car-images: owner upload" on storage.objects;
create policy "car-images: owner upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'car-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "car-images: owner update" on storage.objects;
create policy "car-images: owner update" on storage.objects for update to authenticated
  using (bucket_id = 'car-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "car-images: owner or admin delete" on storage.objects;
create policy "car-images: owner or admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'car-images' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "part-images: admin write" on storage.objects;
create policy "part-images: admin write" on storage.objects for all to authenticated
  using (bucket_id = 'part-images' and public.is_admin()) with check (bucket_id = 'part-images' and public.is_admin());
