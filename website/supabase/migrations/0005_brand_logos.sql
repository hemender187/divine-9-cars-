-- Brand logos uploaded by staff (Admin › Website › Brand logos).
-- Image files live in the public site-assets bucket under brands/.
create table if not exists public.brand_logos (
  make         text primary key check (char_length(make) between 2 and 40),
  logo_url     text not null,
  storage_path text,
  updated_at   timestamptz not null default now()
);
alter table public.brand_logos enable row level security;

drop policy if exists "brand_logos: public read" on public.brand_logos;
create policy "brand_logos: public read" on public.brand_logos for select using (true);
drop policy if exists "brand_logos: staff write" on public.brand_logos;
create policy "brand_logos: staff write" on public.brand_logos for all using (public.is_staff()) with check (public.is_staff());

drop trigger if exists brand_logos_touch on public.brand_logos;
create trigger brand_logos_touch before update on public.brand_logos for each row execute function public.touch_updated_at();

grant select on public.brand_logos to anon;
grant select, insert, update, delete on public.brand_logos to authenticated;
grant all on public.brand_logos to service_role;
