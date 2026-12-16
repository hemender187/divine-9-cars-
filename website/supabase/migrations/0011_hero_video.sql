-- Homepage background video (Admin › Website › Homepage text). Public bucket, staff upload only, 20 MB max.
alter table public.site_settings add column if not exists hero_video_url text, add column if not exists hero_video_path text;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-videos', 'site-videos', true, 20971520, array['video/mp4','video/webm'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "site-videos: staff write" on storage.objects;
create policy "site-videos: staff write" on storage.objects for all to authenticated
  using (bucket_id = 'site-videos' and public.is_staff())
  with check (bucket_id = 'site-videos' and public.is_staff());
