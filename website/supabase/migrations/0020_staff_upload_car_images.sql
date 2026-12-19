-- Staff can save edited photos (e.g. number plate hidden) into the seller's folder. Applied live as "staff_upload_car_images".
drop policy if exists "car-images: staff upload" on storage.objects;
create policy "car-images: staff upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'car-images' and public.is_staff());
