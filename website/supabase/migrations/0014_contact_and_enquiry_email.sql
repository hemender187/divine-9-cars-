-- Contact-us messages are saved as enquiries (kind = 'contact'), and every new enquiry is emailed
-- to the business by the notify-enquiry Edge Function (Hostinger SMTP; secrets SMTP_USER, SMTP_PASS, NOTIFY_TO).
alter table public.enquiries drop constraint if exists enquiries_kind_check;
alter table public.enquiries add constraint enquiries_kind_check check (kind in ('car','parts','contact'));
alter table public.enquiries drop constraint if exists enquiries_check;
alter table public.enquiries add constraint enquiries_check check (kind in ('car','contact') or items is not null);
alter table public.enquiries add column if not exists notified_at timestamptz;

create or replace function private.notify_new_enquiry()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  perform net.http_post(
    url := 'https://rftxrwtluczjjubvctrz.supabase.co/functions/v1/notify-enquiry',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 30000);
  return new;
exception when others then
  raise warning 'notify_new_enquiry failed: %', sqlerrm;
  return new;
end $$;
revoke all on function private.notify_new_enquiry() from public, anon, authenticated;

drop trigger if exists enquiries_notify_email on public.enquiries;
create trigger enquiries_notify_email after insert on public.enquiries
  for each row execute function private.notify_new_enquiry();
