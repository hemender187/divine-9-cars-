-- Public, partly hidden RC number (e.g. UP32**1177). The full number stays in car_private. Applied live as "public_masked_reg".
alter table public.cars add column if not exists reg_masked text;
create or replace function public.mask_reg(reg text)
returns text language sql immutable set search_path = public as $$
  select case
    when reg is null or length(regexp_replace(upper(reg), '[^A-Z0-9]', '', 'g')) < 6 then null
    else left(regexp_replace(upper(reg), '[^A-Z0-9]', '', 'g'), 4) || '**' || right(regexp_replace(upper(reg), '[^A-Z0-9]', '', 'g'), 4)
  end
$$;
create or replace function private.sync_reg_masked()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if tg_op = 'DELETE' then update public.cars set reg_masked = null where id = old.car_id; return old; end if;
  update public.cars set reg_masked = public.mask_reg(new.registration_number)
  where id = new.car_id and reg_masked is distinct from public.mask_reg(new.registration_number);
  return new;
end $$;
drop trigger if exists car_private_reg_masked on public.car_private;
create trigger car_private_reg_masked after insert or update of registration_number or delete on public.car_private
  for each row execute function private.sync_reg_masked();
create or replace function public.guard_reg_masked()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_api_request() then new.reg_masked := case when tg_op = 'INSERT' then null else old.reg_masked end; end if;
  return new;
end $$;
drop trigger if exists cars_guard_reg_masked on public.cars;
create trigger cars_guard_reg_masked before insert or update on public.cars for each row execute function public.guard_reg_masked();
update public.cars c set reg_masked = public.mask_reg(p.registration_number) from public.car_private p where p.car_id = c.id;
