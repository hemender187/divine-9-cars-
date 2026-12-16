-- Public "car report available" flag, kept in sync from car_private.report (which stays private).
alter table public.cars add column if not exists has_report boolean not null default false;

create or replace function public.sync_car_has_report()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.cars
     set has_report = coalesce(new.report, '{}'::jsonb) <> '{}'::jsonb
   where id = new.car_id
     and has_report is distinct from (coalesce(new.report, '{}'::jsonb) <> '{}'::jsonb);
  return new;
end $$;
revoke all on function public.sync_car_has_report() from public, anon, authenticated;

drop trigger if exists car_private_has_report on public.car_private;
create trigger car_private_has_report after insert or update of report on public.car_private
  for each row execute function public.sync_car_has_report();

update public.cars c set has_report = true
  from public.car_private p where p.car_id = c.id and coalesce(p.report, '{}'::jsonb) <> '{}'::jsonb;

-- Users can't set is_new (staff only) or has_report (trigger only) through the API.
create or replace function public.guard_car_is_new()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_api_request() and not public.is_staff() then
    new.is_new := case when tg_op = 'INSERT' then false else old.is_new end;
  end if;
  if public.is_api_request() then
    new.has_report := case when tg_op = 'INSERT' then false else old.has_report end;
  end if;
  return new;
end $$;
