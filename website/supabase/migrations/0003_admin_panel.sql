-- =====================================================================
-- THE DIVINE 9 CARS — Admin Control Room
-- Roles and permissions, customer status, price categories, enquiry
-- workflow and notes, website content, activity log, statistics.
-- Run after 0001_schema.sql and 0002_categories.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Roles: user < editor < admin < super_admin
--    editor      : cars, photos, approvals, enquiries, website content
--    admin       : + customers, categories, site configuration
--    super_admin : + staff roles
-- ---------------------------------------------------------------------
alter table public.profiles alter column role drop default;
alter table public.profiles alter column role type text using role::text;
alter table public.profiles alter column role set default 'user';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('user','editor','admin','super_admin'));
drop type if exists public.user_role;

alter table public.profiles add column if not exists status text not null default 'active';
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check check (status in ('active','suspended'));
alter table public.profiles add column if not exists suspended_reason text check (char_length(suspended_reason) <= 500);
create index if not exists profiles_role_idx on public.profiles (role);

-- The caller's staff role, or null for customers, visitors and suspended staff.
create or replace function public.staff_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles
  where id = auth.uid() and status = 'active' and role in ('editor','admin','super_admin');
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.staff_role() is not null;
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.staff_role() in ('admin','super_admin'), false);
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.staff_role() = 'super_admin', false);
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select status = 'active' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_api_request()
returns boolean language sql stable set search_path = public as $$
  select current_user in ('anon','authenticated');
$$;

-- Customers edit their own name/city/phone only. Admins manage status; only a
-- super admin changes roles; nobody changes their own role or suspends themselves.
create or replace function public.guard_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if not public.is_api_request() then return new; end if;

  new.email := old.email;

  if not public.is_admin() then
    if new.id <> auth.uid() then raise exception 'Not allowed' using errcode = '42501'; end if;
    new.role := old.role; new.status := old.status; new.suspended_reason := old.suspended_reason;
    new.phone_verified := case when new.phone is distinct from old.phone then false else old.phone_verified end;
    return new;
  end if;

  if new.role is distinct from old.role then
    if not public.is_super_admin() then raise exception 'Only a super admin can change roles' using errcode = '42501'; end if;
    if new.id = auth.uid() then raise exception 'You cannot change your own role' using errcode = '42501'; end if;
  end if;

  if new.status is distinct from old.status then
    if new.id = auth.uid() then raise exception 'You cannot suspend your own account' using errcode = '42501'; end if;
    if old.role <> 'user' and not public.is_super_admin() then
      raise exception 'Only a super admin can suspend staff accounts' using errcode = '42501';
    end if;
    if new.status = 'active' then new.suspended_reason := null; end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 2. Cars: colour, sold date; staff rules in the guard
-- ---------------------------------------------------------------------
alter table public.cars add column if not exists color text check (char_length(color) <= 40);
alter table public.cars add column if not exists sold_at timestamptz;
create index if not exists cars_status_created_idx on public.cars (status, created_at);

create or replace function public.guard_car()
returns trigger language plpgsql set search_path = public as $$
declare content_changed boolean;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status = 'approved' then new.approved_at := now(); new.rejection_reason := null; end if;
    if new.status = 'sold' then new.sold_at := now(); end if;
  end if;
  if not public.is_api_request() then return new; end if;

  if public.is_staff() then
    if tg_op = 'INSERT' then new.seller_id := coalesce(new.seller_id, auth.uid()); new.views := 0; new.is_demo := false; end if;
    return new;
  end if;

  if not public.is_active_user() then
    raise exception 'Your account is suspended' using errcode = '42501';
  end if;

  if new.year > extract(year from now())::int + 1 then
    raise exception 'Year cannot be in the future' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    new.seller_id := auth.uid();
    new.is_featured := false; new.is_demo := false; new.views := 0; new.approved_at := null; new.sold_at := null; new.rejection_reason := null;
    if new.status not in ('draft','pending') then new.status := 'pending'; end if;
    return new;
  end if;

  new.seller_id := old.seller_id; new.is_featured := old.is_featured; new.is_demo := old.is_demo;
  new.views := old.views; new.rejection_reason := old.rejection_reason;
  if new.status is not distinct from old.status then new.approved_at := old.approved_at; new.sold_at := old.sold_at; end if;

  content_changed := (new.make, new.model, new.variant, new.year, new.body_type, new.fuel, new.transmission, new.km,
                      new.ownership, new.registration_city, new.registration_year, new.city, new.price, new.description, new.color)
                     is distinct from
                     (old.make, old.model, old.variant, old.year, old.body_type, old.fuel, old.transmission, old.km,
                      old.ownership, old.registration_city, old.registration_year, old.city, old.price, old.description, old.color);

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
    new.status := 'pending'; new.approved_at := old.approved_at;
  end if;
  return new;
end $$;

create or replace function public.increment_car_views(p_car uuid)
returns void language sql security definer set search_path = public as $$
  update public.cars set views = views + 1 where id = p_car and status = 'approved';
$$;

-- ---------------------------------------------------------------------
-- 3. Enquiries: New → Contacted → In progress → Closed, internal notes
-- ---------------------------------------------------------------------
alter table public.enquiries drop constraint if exists enquiries_status_check;
update public.enquiries set status = 'new' where status not in ('new','contacted','in_progress','closed');
alter table public.enquiries add constraint enquiries_status_check check (status in ('new','contacted','in_progress','closed'));
alter table public.enquiries add column if not exists updated_at timestamptz not null default now();
create index if not exists enquiries_status_idx on public.enquiries (status, created_at desc);

alter table public.finance_enquiries drop constraint if exists finance_enquiries_status_check;
alter table public.finance_enquiries add constraint finance_enquiries_status_check check (status in ('new','contacted','in_progress','closed'));
alter table public.finance_enquiries add column if not exists updated_at timestamptz not null default now();

create or replace function public.guard_enquiry()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.kind = 'car' and new.car_id is null then
    raise exception 'A car enquiry needs a car' using errcode = '23514';
  end if;
  if public.is_api_request() and tg_op = 'INSERT' then
    new.buyer_id := auth.uid(); new.status := 'new';
  end if;
  return new;
end $$;

-- Sellers may only move the status of enquiries on their own cars; staff may edit anything.
create or replace function public.guard_enquiry_update()
returns trigger language plpgsql set search_path = public as $$
declare v_status text := new.status;
begin
  if public.is_api_request() and not public.is_staff() then
    new := old;
    new.status := v_status;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists enquiries_guard_update on public.enquiries;
create trigger enquiries_guard_update before update on public.enquiries for each row execute function public.guard_enquiry_update();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists finance_touch on public.finance_enquiries;
create trigger finance_touch before update on public.finance_enquiries for each row execute function public.touch_updated_at();

create table if not exists public.enquiry_notes (
  id                 uuid primary key default gen_random_uuid(),
  enquiry_id         uuid references public.enquiries(id) on delete cascade,
  finance_enquiry_id uuid references public.finance_enquiries(id) on delete cascade,
  author_id          uuid references public.profiles(id) on delete set null default auth.uid(),
  body               text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at         timestamptz not null default now(),
  check (num_nonnulls(enquiry_id, finance_enquiry_id) = 1)
);
create index if not exists enquiry_notes_enq_idx on public.enquiry_notes (enquiry_id, created_at);
create index if not exists enquiry_notes_fin_idx on public.enquiry_notes (finance_enquiry_id, created_at);

-- ---------------------------------------------------------------------
-- 4. Price categories (Normal / Luxury / Super Luxury)
-- ---------------------------------------------------------------------
create table if not exists public.price_categories (
  id          serial primary key,
  name        text not null unique check (char_length(name) between 2 and 40),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  description text check (char_length(description) <= 300),
  min_price   bigint not null check (min_price >= 0),
  max_price   bigint check (max_price is null or max_price > min_price),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  updated_at  timestamptz not null default now()
);
insert into public.price_categories (name, slug, description, min_price, max_price, sort_order) values
  ('Normal', 'normal', 'Everyday cars from ₹2 lakh to ₹15 lakh', 200000, 1500000, 1),
  ('Luxury', 'luxury', 'Premium cars from ₹15 lakh to ₹50 lakh', 1500000, 5000000, 2),
  ('Super Luxury', 'super-luxury', 'Top-end cars above ₹50 lakh', 5000000, null, 3)
on conflict (slug) do nothing;
drop trigger if exists price_categories_touch on public.price_categories;
create trigger price_categories_touch before update on public.price_categories for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- 5. Website content
-- ---------------------------------------------------------------------
-- Public content (one row). Empty fields fall back to the site's built-in text.
create table if not exists public.site_settings (
  id                smallint primary key default 1 check (id = 1),
  hero_title        text check (char_length(hero_title) <= 120),
  hero_subtitle     text check (char_length(hero_subtitle) <= 300),
  announcement      text check (char_length(announcement) <= 200),
  about_text        text check (char_length(about_text) <= 4000),
  contact_phone     text check (contact_phone is null or contact_phone ~ '^\+?[0-9 ]{10,16}$'),
  contact_whatsapp  text check (contact_whatsapp is null or contact_whatsapp ~ '^\+?[0-9 ]{10,16}$'),
  contact_email     text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_address   text check (char_length(contact_address) <= 300),
  business_hours    text check (char_length(business_hours) <= 120),
  social            jsonb not null default '{}'::jsonb check (jsonb_typeof(social) = 'object'),
  updated_at        timestamptz not null default now(),
  updated_by        uuid references public.profiles(id) on delete set null
);
insert into public.site_settings (id) values (1) on conflict (id) do nothing;

-- Private configuration (one row), admins only.
create table if not exists public.app_settings (
  id                   smallint primary key default 1 check (id = 1),
  notify_new_listing   boolean not null default true,
  notify_new_enquiry   boolean not null default true,
  notify_new_customer  boolean not null default false,
  notification_emails  text[] not null default '{}',
  max_photos           int not null default 12 check (max_photos between 1 and 30),
  updated_at           timestamptz not null default now(),
  updated_by           uuid references public.profiles(id) on delete set null
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

create or replace function public.stamp_settings()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); new.id := 1; return new; end $$;
drop trigger if exists site_settings_stamp on public.site_settings;
create trigger site_settings_stamp before update on public.site_settings for each row execute function public.stamp_settings();
drop trigger if exists app_settings_stamp on public.app_settings;
create trigger app_settings_stamp before update on public.app_settings for each row execute function public.stamp_settings();

create table if not exists public.homepage_banners (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 2 and 120),
  subtitle     text check (char_length(subtitle) <= 300),
  image_url    text,
  storage_path text,
  cta_label    text check (char_length(cta_label) <= 40),
  cta_url      text check (cta_url is null or cta_url ~ '^(/|https://)'),
  sort_order   int not null default 0,
  is_active    boolean not null default true,
  starts_at    timestamptz,
  ends_at      timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table if not exists public.promo_sections (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 2 and 120),
  body         text check (char_length(body) <= 1000),
  image_url    text,
  storage_path text,
  cta_label    text check (char_length(cta_label) <= 40),
  cta_url      text check (cta_url is null or cta_url ~ '^(/|https://)'),
  sort_order   int not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
drop trigger if exists banners_touch on public.homepage_banners;
create trigger banners_touch before update on public.homepage_banners for each row execute function public.touch_updated_at();
drop trigger if exists promos_touch on public.promo_sections;
create trigger promos_touch before update on public.promo_sections for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- 6. Activity log (written only by triggers)
-- ---------------------------------------------------------------------
create table if not exists public.activity_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid references public.profiles(id) on delete set null,
  action     text not null,
  entity     text not null,
  entity_id  text,
  summary    text not null,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_log_created_idx on public.activity_log (created_at desc);

create or replace function public.log_car_activity()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if tg_op = 'DELETE' then
    v_name := old.year || ' ' || old.make || ' ' || old.model;
    insert into activity_log (actor_id, action, entity, entity_id, summary)
    values (auth.uid(), 'car.deleted', 'car', old.id::text, 'Deleted listing ' || v_name);
    return old;
  end if;
  v_name := new.year || ' ' || new.make || ' ' || new.model;
  if tg_op = 'INSERT' then
    insert into activity_log (actor_id, action, entity, entity_id, summary, details)
    values (auth.uid(), 'car.created', 'car', new.id::text, 'New listing ' || v_name || ' (' || new.status || ')',
            jsonb_build_object('price', new.price, 'status', new.status));
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into activity_log (actor_id, action, entity, entity_id, summary, details)
    values (auth.uid(), 'car.status', 'car', new.id::text, v_name || ': ' || old.status || ' → ' || new.status,
            jsonb_build_object('from', old.status, 'to', new.status, 'reason', new.rejection_reason));
  end if;
  if new.price is distinct from old.price then
    insert into activity_log (actor_id, action, entity, entity_id, summary, details)
    values (auth.uid(), 'car.price', 'car', new.id::text, v_name || ': price changed',
            jsonb_build_object('from', old.price, 'to', new.price));
  end if;
  if new.is_featured is distinct from old.is_featured then
    insert into activity_log (actor_id, action, entity, entity_id, summary)
    values (auth.uid(), 'car.featured', 'car', new.id::text, v_name || case when new.is_featured then ': featured on homepage' else ': removed from featured' end);
  end if;
  return new;
end $$;
drop trigger if exists cars_activity on public.cars;
create trigger cars_activity after insert or update or delete on public.cars for each row execute function public.log_car_activity();

create or replace function public.log_profile_activity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into activity_log (actor_id, action, entity, entity_id, summary)
    values (new.id, 'customer.signup', 'profile', new.id::text, 'New customer registered: ' || coalesce(nullif(new.full_name, ''), new.email, 'unnamed'));
  else
    if new.role is distinct from old.role then
      insert into activity_log (actor_id, action, entity, entity_id, summary, details)
      values (auth.uid(), 'profile.role', 'profile', new.id::text, coalesce(nullif(new.full_name, ''), new.email) || ': role ' || old.role || ' → ' || new.role,
              jsonb_build_object('from', old.role, 'to', new.role));
    end if;
    if new.status is distinct from old.status then
      insert into activity_log (actor_id, action, entity, entity_id, summary, details)
      values (auth.uid(), 'profile.status', 'profile', new.id::text, coalesce(nullif(new.full_name, ''), new.email) || ': account ' || new.status,
              jsonb_build_object('from', old.status, 'to', new.status, 'reason', new.suspended_reason));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_activity on public.profiles;
create trigger profiles_activity after insert or update on public.profiles for each row execute function public.log_profile_activity();

create or replace function public.log_enquiry_activity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into activity_log (actor_id, action, entity, entity_id, summary)
    values (auth.uid(), 'enquiry.new', tg_table_name, new.id::text,
            'New ' || case when tg_table_name = 'finance_enquiries' then 'finance' else new.kind end || ' enquiry from ' || new.name);
  elsif new.status is distinct from old.status then
    insert into activity_log (actor_id, action, entity, entity_id, summary, details)
    values (auth.uid(), 'enquiry.status', tg_table_name, new.id::text, 'Enquiry from ' || new.name || ': ' || old.status || ' → ' || new.status,
            jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return new;
end $$;
-- enquiries.kind does not exist on finance_enquiries, so use a separate function there.
create or replace function public.log_finance_activity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into activity_log (actor_id, action, entity, entity_id, summary)
    values (auth.uid(), 'enquiry.new', 'finance_enquiries', new.id::text, 'New finance enquiry from ' || new.name);
  elsif new.status is distinct from old.status then
    insert into activity_log (actor_id, action, entity, entity_id, summary, details)
    values (auth.uid(), 'enquiry.status', 'finance_enquiries', new.id::text, 'Finance enquiry from ' || new.name || ': ' || old.status || ' → ' || new.status,
            jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return new;
end $$;
drop trigger if exists enquiries_activity on public.enquiries;
create trigger enquiries_activity after insert or update on public.enquiries for each row execute function public.log_enquiry_activity();
drop trigger if exists finance_activity on public.finance_enquiries;
create trigger finance_activity after insert or update on public.finance_enquiries for each row execute function public.log_finance_activity();

create or replace function public.log_content_activity()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_label text := case tg_table_name
  when 'site_settings' then 'Website content'
  when 'homepage_banners' then 'Homepage banner'
  when 'promo_sections' then 'Promotional section'
  when 'price_categories' then 'Price category'
  when 'app_settings' then 'Site configuration'
  else tg_table_name end;
begin
  insert into activity_log (actor_id, action, entity, entity_id, summary)
  values (auth.uid(), 'website.' || lower(tg_op), tg_table_name,
          case when tg_op = 'DELETE' then old.id::text else new.id::text end,
          v_label || ' ' || case tg_op when 'INSERT' then 'added' when 'UPDATE' then 'updated' else 'deleted' end);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists site_settings_activity on public.site_settings;
create trigger site_settings_activity after update on public.site_settings for each row execute function public.log_content_activity();
drop trigger if exists app_settings_activity on public.app_settings;
create trigger app_settings_activity after update on public.app_settings for each row execute function public.log_content_activity();
drop trigger if exists banners_activity on public.homepage_banners;
create trigger banners_activity after insert or update or delete on public.homepage_banners for each row execute function public.log_content_activity();
drop trigger if exists promos_activity on public.promo_sections;
create trigger promos_activity after insert or update or delete on public.promo_sections for each row execute function public.log_content_activity();
drop trigger if exists price_categories_activity on public.price_categories;
create trigger price_categories_activity after insert or update or delete on public.price_categories for each row execute function public.log_content_activity();

-- ---------------------------------------------------------------------
-- 7. Dashboard statistics and customer search (staff only)
-- ---------------------------------------------------------------------
drop function if exists public.admin_stats();
create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  return json_build_object(
    'total_cars',       (select count(*) from cars where status <> 'draft'),
    'active',           (select count(*) from cars where status = 'approved'),
    'pending',          (select count(*) from cars where status = 'pending'),
    'sold',             (select count(*) from cars where status = 'sold'),
    'paused',           (select count(*) from cars where status = 'paused'),
    'rejected',         (select count(*) from cars where status = 'rejected'),
    'customers',        (select count(*) from profiles where role = 'user'),
    'customers_30d',    (select count(*) from profiles where role = 'user' and created_at > now() - interval '30 days'),
    'suspended',        (select count(*) from profiles where status = 'suspended'),
    'enquiries_new',    (select count(*) from enquiries where status = 'new'),
    'enquiries_open',   (select count(*) from enquiries where status in ('new','contacted','in_progress')),
    'finance_new',      (select count(*) from finance_enquiries where status = 'new'),
    'reports_open',     (select count(*) from reports where status = 'open'),
    'parts',            (select count(*) from car_parts where is_active)
  );
end $$;

create or replace function public.admin_monthly_stats(p_months int default 12)
returns table (month date, listed bigint, approved bigint, sold bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Staff only' using errcode = '42501'; end if;
  return query
  with m as (
    select generate_series(date_trunc('month', now()) - make_interval(months => greatest(1, least(p_months, 36)) - 1),
                           date_trunc('month', now()), interval '1 month')::date as month
  )
  select m.month,
    (select count(*) from cars c where date_trunc('month', c.created_at)::date = m.month and c.status <> 'draft'),
    (select count(*) from cars c where date_trunc('month', c.approved_at)::date = m.month),
    (select count(*) from cars c where date_trunc('month', c.sold_at)::date = m.month)
  from m order by m.month;
end $$;

create or replace function public.admin_list_customers(
  p_search text default null, p_status text default null, p_role text default null,
  p_limit int default 20, p_offset int default 0)
returns table (id uuid, full_name text, email text, phone text, city text, role text, status text,
               suspended_reason text, created_at timestamptz, listings bigint, enquiries bigint, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
  select p.id, p.full_name, p.email, p.phone, p.city, p.role, p.status, p.suspended_reason, p.created_at,
    (select count(*) from cars c where c.seller_id = p.id),
    (select count(*) from enquiries e where e.buyer_id = p.id),
    count(*) over ()
  from profiles p
  where (v_q is null or p.full_name ilike '%' || v_q || '%' or p.email ilike '%' || v_q || '%' or p.phone ilike '%' || v_q || '%')
    and (p_status is null or p.status = p_status)
    and (p_role is null or (p_role = 'staff' and p.role <> 'user') or p.role = p_role)
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

create or replace function public.get_seller_contact(p_car uuid)
returns table (seller_name text, seller_phone text)
language sql stable security definer set search_path = public as $$
  select c.seller_name, p.seller_phone
  from public.cars c join public.car_private p on p.car_id = c.id
  where c.id = p_car and c.status = 'approved'
    and (public.is_staff() or exists (
      select 1 from public.enquiries e where e.car_id = p_car and e.buyer_id = auth.uid() and auth.uid() is not null));
$$;

-- ---------------------------------------------------------------------
-- 8. Row Level Security (re-stated with staff roles)
-- ---------------------------------------------------------------------
alter table public.enquiry_notes    enable row level security;
alter table public.price_categories enable row level security;
alter table public.site_settings    enable row level security;
alter table public.app_settings     enable row level security;
alter table public.homepage_banners enable row level security;
alter table public.promo_sections   enable row level security;
alter table public.activity_log     enable row level security;

-- profiles
drop policy if exists "profiles: read own or admin" on public.profiles;
drop policy if exists "profiles: read own or staff" on public.profiles;
create policy "profiles: read own or staff" on public.profiles for select using (id = auth.uid() or public.is_staff());
drop policy if exists "profiles: update own or admin" on public.profiles;
create policy "profiles: update own or admin" on public.profiles for update
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- categories (body / part)
drop policy if exists "categories: admin write" on public.categories;
create policy "categories: admin write" on public.categories for all using (public.is_admin()) with check (public.is_admin());

-- cars
drop policy if exists "cars: public sees approved, owner sees own" on public.cars;
create policy "cars: public sees approved, owner sees own" on public.cars for select
  using (status = 'approved' or seller_id = auth.uid() or public.is_staff());
drop policy if exists "cars: signed-in users create own" on public.cars;
create policy "cars: signed-in users create own" on public.cars for insert to authenticated
  with check (public.is_staff() or public.is_active_user());
drop policy if exists "cars: owner or admin update" on public.cars;
drop policy if exists "cars: owner or staff update" on public.cars;
create policy "cars: owner or staff update" on public.cars for update
  using (seller_id = auth.uid() or public.is_staff()) with check (seller_id = auth.uid() or public.is_staff());
drop policy if exists "cars: owner or admin delete" on public.cars;
drop policy if exists "cars: owner or staff delete" on public.cars;
create policy "cars: owner or staff delete" on public.cars for delete using (seller_id = auth.uid() or public.is_staff());

-- car_private
drop policy if exists "car_private: owner or admin" on public.car_private;
drop policy if exists "car_private: owner or staff" on public.car_private;
create policy "car_private: owner or staff" on public.car_private for all
  using (public.is_staff() or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()))
  with check (public.is_staff() or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()));

-- car_images
drop policy if exists "car_images: owner or admin write" on public.car_images;
drop policy if exists "car_images: owner or staff write" on public.car_images;
create policy "car_images: owner or staff write" on public.car_images for all
  using (public.is_staff() or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()))
  with check (public.is_staff() or (
    exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid())
    and storage_path like auth.uid()::text || '/%'));

-- car_parts
drop policy if exists "parts: public read active" on public.car_parts;
create policy "parts: public read active" on public.car_parts for select using (is_active or public.is_staff());
drop policy if exists "parts: admin write" on public.car_parts;
drop policy if exists "parts: staff write" on public.car_parts;
create policy "parts: staff write" on public.car_parts for all using (public.is_staff()) with check (public.is_staff());

-- enquiries
drop policy if exists "enquiries: anyone can send" on public.enquiries;
create policy "enquiries: anyone can send" on public.enquiries for insert to anon, authenticated
  with check (auth.uid() is null or public.is_active_user());
drop policy if exists "enquiries: buyer, seller, admin read" on public.enquiries;
drop policy if exists "enquiries: buyer, seller, staff read" on public.enquiries;
create policy "enquiries: buyer, seller, staff read" on public.enquiries for select using (
  buyer_id = auth.uid() or public.is_staff()
  or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()));
drop policy if exists "enquiries: seller or admin update status" on public.enquiries;
drop policy if exists "enquiries: seller or staff update" on public.enquiries;
create policy "enquiries: seller or staff update" on public.enquiries for update using (
  public.is_staff() or exists (select 1 from public.cars c where c.id = car_id and c.seller_id = auth.uid()));
drop policy if exists "enquiries: admin delete" on public.enquiries;
create policy "enquiries: admin delete" on public.enquiries for delete using (public.is_admin());

-- finance enquiries
drop policy if exists "finance: own or admin read" on public.finance_enquiries;
drop policy if exists "finance: own or staff read" on public.finance_enquiries;
create policy "finance: own or staff read" on public.finance_enquiries for select using (user_id = auth.uid() or public.is_staff());
drop policy if exists "finance: admin update" on public.finance_enquiries;
drop policy if exists "finance: staff update" on public.finance_enquiries;
create policy "finance: staff update" on public.finance_enquiries for update using (public.is_staff()) with check (public.is_staff());

-- reports
drop policy if exists "reports: signed-in create" on public.reports;
create policy "reports: signed-in create" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and public.is_active_user());
drop policy if exists "reports: own or admin read" on public.reports;
drop policy if exists "reports: own or staff read" on public.reports;
create policy "reports: own or staff read" on public.reports for select using (reporter_id = auth.uid() or public.is_staff());
drop policy if exists "reports: admin update" on public.reports;
drop policy if exists "reports: staff update" on public.reports;
create policy "reports: staff update" on public.reports for update using (public.is_staff()) with check (public.is_staff());

-- enquiry notes: internal, staff only
drop policy if exists "notes: staff read" on public.enquiry_notes;
create policy "notes: staff read" on public.enquiry_notes for select using (public.is_staff());
drop policy if exists "notes: staff add" on public.enquiry_notes;
create policy "notes: staff add" on public.enquiry_notes for insert with check (public.is_staff() and author_id = auth.uid());
drop policy if exists "notes: author or admin delete" on public.enquiry_notes;
create policy "notes: author or admin delete" on public.enquiry_notes for delete using (public.is_admin() or (public.is_staff() and author_id = auth.uid()));

-- price categories: public reads active ones; admins manage
drop policy if exists "price_categories: read" on public.price_categories;
create policy "price_categories: read" on public.price_categories for select using (is_active or public.is_staff());
drop policy if exists "price_categories: admin write" on public.price_categories;
create policy "price_categories: admin write" on public.price_categories for all using (public.is_admin()) with check (public.is_admin());

-- site settings: public read, staff edit (single row, no insert/delete)
drop policy if exists "site_settings: public read" on public.site_settings;
create policy "site_settings: public read" on public.site_settings for select using (true);
drop policy if exists "site_settings: staff update" on public.site_settings;
create policy "site_settings: staff update" on public.site_settings for update using (public.is_staff()) with check (public.is_staff());

-- app settings: admins only
drop policy if exists "app_settings: admin read" on public.app_settings;
create policy "app_settings: admin read" on public.app_settings for select using (public.is_admin());
drop policy if exists "app_settings: admin update" on public.app_settings;
create policy "app_settings: admin update" on public.app_settings for update using (public.is_admin()) with check (public.is_admin());

-- banners and promos: public sees live ones, staff manage
drop policy if exists "banners: public read live" on public.homepage_banners;
create policy "banners: public read live" on public.homepage_banners for select using (
  public.is_staff() or (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())));
drop policy if exists "banners: staff write" on public.homepage_banners;
create policy "banners: staff write" on public.homepage_banners for all using (public.is_staff()) with check (public.is_staff());
drop policy if exists "promos: public read live" on public.promo_sections;
create policy "promos: public read live" on public.promo_sections for select using (is_active or public.is_staff());
drop policy if exists "promos: staff write" on public.promo_sections;
create policy "promos: staff write" on public.promo_sections for all using (public.is_staff()) with check (public.is_staff());

-- activity log: staff read only (rows come from triggers)
drop policy if exists "activity: staff read" on public.activity_log;
create policy "activity: staff read" on public.activity_log for select using (public.is_staff());

-- ---------------------------------------------------------------------
-- 9. Storage
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "car-images: owner or admin delete" on storage.objects;
drop policy if exists "car-images: owner or staff delete" on storage.objects;
create policy "car-images: owner or staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'car-images' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
drop policy if exists "part-images: admin write" on storage.objects;
drop policy if exists "part-images: staff write" on storage.objects;
create policy "part-images: staff write" on storage.objects for all to authenticated
  using (bucket_id = 'part-images' and public.is_staff()) with check (bucket_id = 'part-images' and public.is_staff());
drop policy if exists "site-assets: staff write" on storage.objects;
create policy "site-assets: staff write" on storage.objects for all to authenticated
  using (bucket_id = 'site-assets' and public.is_staff()) with check (bucket_id = 'site-assets' and public.is_staff());

-- ---------------------------------------------------------------------
-- 10. Function execution rights
-- ---------------------------------------------------------------------
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
revoke all on function public.admin_monthly_stats(int) from public, anon;
grant execute on function public.admin_monthly_stats(int) to authenticated;
revoke all on function public.admin_list_customers(text, text, text, int, int) from public, anon;
grant execute on function public.admin_list_customers(text, text, text, int, int) to authenticated;
grant execute on function public.get_seller_contact(uuid) to anon, authenticated;
grant execute on function public.increment_car_views(uuid) to anon, authenticated;
revoke all on function public.log_car_activity(), public.log_profile_activity(), public.log_enquiry_activity(),
  public.log_finance_activity(), public.log_content_activity(), public.handle_new_user() from public, anon, authenticated;

-- Make the first super admin after signing up (run in the SQL editor):
--   update public.profiles set role = 'super_admin' where email = 'you@example.com';
