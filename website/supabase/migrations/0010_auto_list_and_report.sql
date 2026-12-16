-- 1) Auto-list: sellers' cars go live straight away (switch in Admin › Settings).
alter table public.app_settings add column if not exists auto_approve_listings boolean not null default true;

create or replace function public.auto_approve_enabled()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select auto_approve_listings from public.app_settings where id = 1), false);
$$;
revoke all on function public.auto_approve_enabled() from public, anon;
grant execute on function public.auto_approve_enabled() to authenticated;

-- Runs as the caller (not security definer) so is_api_request()/is_staff() see the real user.
create or replace function public.auto_approve_car()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_api_request() or public.is_staff() then return new; end if;
  if new.status <> 'pending' or not public.auto_approve_enabled() then return new; end if;
  -- New listings, and edits to live / pending listings, go (back) live.
  -- Cars an admin rejected still wait for review; paused cars stay paused after an edit.
  if tg_op = 'INSERT' or old.status in ('approved', 'pending', 'draft') then
    new.status := 'approved';
    new.approved_at := coalesce(case when tg_op = 'UPDATE' then old.approved_at end, now());
    new.rejection_reason := null;
  elsif old.status = 'paused' then
    new.status := 'paused';
  end if;
  return new;
end $$;

drop trigger if exists cars_guard_zz_auto_approve on public.cars;
create trigger cars_guard_zz_auto_approve before insert or update on public.cars
  for each row execute function public.auto_approve_car();

-- 2) Car report (condition checklist + papers) filled in by the seller. Private: owner and staff only.
alter table public.car_private add column if not exists report jsonb not null default '{}'::jsonb;
