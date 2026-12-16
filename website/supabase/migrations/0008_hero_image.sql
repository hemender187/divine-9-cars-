-- Homepage car photo (Admin › Website › Homepage text)
alter table public.site_settings add column if not exists hero_image_url text, add column if not exists hero_image_path text;
