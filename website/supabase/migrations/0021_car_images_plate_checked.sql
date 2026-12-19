-- Marks photos already checked for number plates (applied live as car_images_plate_checked + _guard).
alter table public.car_images add column if not exists plate_checked boolean not null default false;
create or replace function public.guard_plate_checked()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_api_request() and not public.is_staff() then new.plate_checked := false; end if;
  return new;
end $$;
drop trigger if exists car_images_guard_plate_checked on public.car_images;
create trigger car_images_guard_plate_checked before insert or update on public.car_images for each row execute function public.guard_plate_checked();
