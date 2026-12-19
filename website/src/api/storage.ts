import { requireSupabase, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase';
import { PHOTO_RULES } from '@/lib/constants';

export function validatePhoto(file: File): string | null {
  if (!PHOTO_RULES.types.includes(file.type)) return `${file.name}: use JPG, PNG or WebP`;
  if (file.size > PHOTO_RULES.maxBytes) return `${file.name}: larger than ${PHOTO_RULES.maxBytes / 1024 / 1024} MB`;
  return null;
}

/**
 * Upload one photo to car-images/<userId>/<carId>/<uuid>.<ext> with progress.
 * Uses the Storage REST endpoint via XHR because supabase-js has no progress callback.
 * Storage policies only allow writing inside your own <userId>/ folder.
 */
export async function uploadCarPhoto(
  userId: string,
  carId: string,
  file: File,
  onProgress: (pct: number) => void,
): Promise<{ path: string; url: string }> {
  const sb = requireSupabase();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error('Please sign in again to upload photos.');

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${userId}/${carId}/${crypto.randomUUID()}.${ext}`;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/car-images/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('cache-control', '3600');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        let msg = `Upload failed (${xhr.status})`;
        try { msg = JSON.parse(xhr.responseText).message ?? msg; } catch { /* keep default */ }
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.send(file);
  });

  const { data } = sb.storage.from('car-images').getPublicUrl(path);
  return { path, url: data.publicUrl };
}

export async function removeCarPhoto(path: string): Promise<void> {
  const { error } = await requireSupabase().storage.from('car-images').remove([path]);
  if (error) throw error;
}

/**
 * Swap a published car photo for an edited version (e.g. number plate hidden).
 * The new file goes into the seller's folder so they can still edit the listing; the old file is deleted.
 */
export async function replaceCarImage(img: { id: string; storage_path: string | null }, car: { id: string; seller_id: string | null }, file: File): Promise<string> {
  const sb = requireSupabase();
  const folder = car.seller_id ?? (await sb.auth.getUser()).data.user?.id;
  if (!folder) throw new Error('Please sign in again.');
  const { path, url } = await uploadCarPhoto(folder, car.id, file, () => undefined);
  const { error } = await sb.from('car_images').update({ storage_path: path, url, plate_checked: true }).eq('id', img.id);
  if (error) { await sb.storage.from('car-images').remove([path]); throw error; }
  if (img.storage_path) await sb.storage.from('car-images').remove([img.storage_path]).catch(() => undefined);
  return url;
}
