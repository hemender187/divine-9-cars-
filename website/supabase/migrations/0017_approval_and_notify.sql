-- Listings need admin approval again (app_settings.auto_approve_listings = false), and the business is emailed
-- (notify-listing edge function) whenever a car enters "pending". Applied live as "notify_pending_listing".
update public.app_settings set auto_approve_listings = false where id = 1;
alter table public.cars add column if not exists pending_notified_at timestamptz;
create or replace function public.reset_pending_notice()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    new.pending_notified_at := null;
  elsif tg_op = 'UPDATE' and public.is_api_request() and not public.is_staff() then
    new.pending_notified_at := old.pending_notified_at;
  end if;
  return new;
end $$;
drop trigger if exists cars_zzz_pending_notice on public.cars;
create trigger cars_zzz_pending_notice before insert or update on public.cars for each row execute function public.reset_pending_notice();
create or replace function private.notify_pending_listing()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  perform net.http_post(url := 'https://rftxrwtluczjjubvctrz.supabase.co/functions/v1/notify-listing',
    body := jsonb_build_object('id', new.id), headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 30000);
  return new;
exception when others then raise warning 'notify_pending_listing failed: %', sqlerrm; return new;
end $$;
drop trigger if exists cars_notify_pending on public.cars;
create trigger cars_notify_pending after insert or update on public.cars
  for each row when (new.status = 'pending' and new.pending_notified_at is null) execute function private.notify_pending_listing();
