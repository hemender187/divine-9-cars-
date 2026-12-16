-- New cars: admin marks a car as new; it then shows under "New Cars".
alter table public.cars add column if not exists is_new boolean not null default false;
create index if not exists cars_is_new_idx on public.cars (is_new) where status = 'approved';
create or replace function public.guard_car_is_new()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_api_request() and not public.is_staff() then
    new.is_new := case when tg_op = 'INSERT' then false else old.is_new end;
  end if;
  return new;
end $$;
drop trigger if exists cars_guard_is_new on public.cars;
create trigger cars_guard_is_new before insert or update on public.cars for each row execute function public.guard_car_is_new();
