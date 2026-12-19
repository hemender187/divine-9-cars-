-- Show only the state code of the RC number publicly, e.g. "DL ** ** ****".
create or replace function public.mask_reg(reg text)
returns text language sql immutable set search_path = public as $$
  select case
    when reg is null or regexp_replace(upper(reg), '[^A-Z0-9]', '', 'g') !~ '^[A-Z]{2}' then null
    else left(regexp_replace(upper(reg), '[^A-Z0-9]', '', 'g'), 2) || ' ** ** ****'
  end
$$;
update public.cars c set reg_masked = public.mask_reg(p.registration_number) from public.car_private p where p.car_id = c.id;
