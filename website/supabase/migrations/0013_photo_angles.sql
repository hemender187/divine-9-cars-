-- Guided photos: every required angle has its own view key, plus "damage" for damage close-ups.
alter table public.car_images drop constraint if exists car_images_view_check;
alter table public.car_images add constraint car_images_view_check check (view in (
  'front','front_right','front_left','left','rear_left','rear','rear_right','right','roof','dicky_door','boot_open','boot_floor',
  'spare_tyre','bonnet','bonnet_open','engine','tyre_rf','tyre_rr','tyre_lr','tyre_lf',
  'steering','odometer','pedals','driver_seat','dashboard','rear_seat','sunroof','door_trims',
  'damage','interior','other'));
alter table public.app_settings drop constraint if exists app_settings_max_photos_check;
alter table public.app_settings add constraint app_settings_max_photos_check check (max_photos between 1 and 60);
update public.app_settings set max_photos = greatest(coalesce(max_photos, 12), 40);
