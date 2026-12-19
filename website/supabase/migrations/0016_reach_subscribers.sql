-- Newsletter subscribers, copied to Hostinger Reach by the reach-sync edge function (applied live as "reach_subscribers").
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) <= 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text check (name is null or char_length(name) <= 120),
  phone text check (phone is null or phone ~ '^\+?[0-9]{10,13}$'),
  source text not null default 'footer' check (source in ('footer','home','signup','contact','enquiry','admin')),
  created_at timestamptz not null default now(),
  reach_synced_at timestamptz,
  reach_error text
);
create unique index if not exists newsletter_subscribers_email_key on public.newsletter_subscribers (lower(email));
alter table public.newsletter_subscribers enable row level security;
drop policy if exists "subscribers: anyone can join" on public.newsletter_subscribers;
create policy "subscribers: anyone can join" on public.newsletter_subscribers for insert to anon, authenticated
  with check (reach_synced_at is null and reach_error is null and source <> 'admin' or public.is_staff());
drop policy if exists "subscribers: staff read" on public.newsletter_subscribers;
create policy "subscribers: staff read" on public.newsletter_subscribers for select to authenticated using (public.is_staff());
drop policy if exists "subscribers: admin delete" on public.newsletter_subscribers;
create policy "subscribers: admin delete" on public.newsletter_subscribers for delete to authenticated using (public.is_admin());
grant insert on public.newsletter_subscribers to anon, authenticated;
grant select, delete on public.newsletter_subscribers to authenticated;
create or replace function private.sync_subscriber_to_reach()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  perform net.http_post(url := 'https://rftxrwtluczjjubvctrz.supabase.co/functions/v1/reach-sync',
    body := jsonb_build_object('id', new.id), headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 30000);
  return new;
exception when others then raise warning 'reach sync failed: %', sqlerrm; return new;
end $$;
drop trigger if exists newsletter_subscribers_reach on public.newsletter_subscribers;
create trigger newsletter_subscribers_reach after insert on public.newsletter_subscribers for each row execute function private.sync_subscriber_to_reach();
