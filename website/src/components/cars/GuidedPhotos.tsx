import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, EyeOff, ImagePlus, Loader2, Plus, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { PlateMasker } from './PlateMasker';
import clsx from 'clsx';
import { PHOTO_RULES, PHOTO_VIEWS, type PhotoView } from '@/lib/constants';
import { removeCarPhoto, uploadCarPhoto, validatePhoto } from '@/api/storage';
import { friendlyError } from '@/lib/supabase';
import { AngleGuide } from './AngleGuide';
import { autoBrand, type PhotoItem } from './PhotoUploader';
import { preloadPlateDetector } from '@/lib/plates';

type Slot = (typeof PHOTO_VIEWS)[number];
const SLOTS = PHOTO_VIEWS.filter((v) => v.group !== 'other');
export const REQUIRED_VIEWS: PhotoView[] = PHOTO_VIEWS.filter((v) => v.required).map((v) => v.value);
const ORDER = new Map<string, number>(PHOTO_VIEWS.map((v, i) => [v.value, i]));
const byAngle = (a: PhotoItem, b: PhotoItem) => (ORDER.get(a.view) ?? 99) - (ORDER.get(b.view) ?? 99);

/** Missing required angles (labels), for the step check. */
export function missingAngles(items: PhotoItem[]): string[] {
  return REQUIRED_VIEWS.filter((v) => !items.some((i) => i.view === v && i.status === 'done')).map((v) => PHOTO_VIEWS.find((x) => x.value === v)!.label);
}

/** Sell page photo step: one box per required angle with a picture of what to shoot, plus damage photos. */
/** Phone camera photos can be very large: resize to 2400px and JPEG so they upload fast and pass the size limit. */
async function shrinkPhoto(f: File): Promise<File> {
  const big = f.size > 3 * 1024 * 1024 || !PHOTO_RULES.types.includes(f.type);
  if (!big || !f.type.startsWith('image/')) return f;
  try {
    const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.88));
    return blob ? new File([blob], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
  } catch { return f; }
}

export function GuidedPhotos({ userId, carId, items, onChange, showErrors }: {
  userId: string; carId: string; items: PhotoItem[]; onChange: (fn: (prev: PhotoItem[]) => PhotoItem[]) => void; showErrors?: boolean;
}) {
  const [rejects, setRejects] = useState<string[]>([]);
  const fileFor = useRef<HTMLInputElement>(null);
  const target = useRef<{ view: PhotoView; replace?: PhotoItem } | null>(null);
  const cameraFor = useRef<HTMLInputElement>(null);
  // Phones and tablets can open the camera straight from the page.
  const [hasCamera] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);
  const [mask, setMask] = useState<PhotoItem | null>(null);
  useEffect(() => { preloadPlateDetector(); }, []);

  async function saveMasked(file: File) {
    const it = mask; if (!it) return;
    const { path, url } = await uploadCarPhoto(userId, carId, file, () => undefined);
    patch(it.key, { path, url, file, original: false, status: 'done', progress: 100, branded: true });
    await dropFile(it); // originals are only removed when the listing is saved
    setMask(null);
  }

  const set = (fn: (prev: PhotoItem[]) => PhotoItem[]) => onChange((prev) => [...fn(prev)].sort(byAngle));
  const patch = (key: string, p: Partial<PhotoItem>) => onChange((prev) => prev.map((it) => (it.key === key ? { ...it, ...p } : it)));

  async function start(item: PhotoItem) {
    patch(item.key, { status: 'uploading', progress: 0, error: undefined, note: 'Hiding number plate…' });
    try {
      const file = await autoBrand(item, patch);
      const { path, url } = await uploadCarPhoto(userId, carId, file, (pct) => patch(item.key, { progress: pct, note: undefined }));
      patch(item.key, { status: 'done', progress: 100, path, url });
      URL.revokeObjectURL(item.url);
    } catch (e) {
      patch(item.key, { status: 'error', error: friendlyError(e) });
    }
  }

  async function dropFile(item: PhotoItem) {
    if (item.path && !item.original) { try { await removeCarPhoto(item.path); } catch { /* harmless */ } }
  }

  function pick(view: PhotoView, replace?: PhotoItem, camera = false) {
    target.current = { view, replace };
    const el = camera ? cameraFor.current : fileFor.current;
    if (el) { el.multiple = !camera && view === 'damage'; el.click(); }
  }

  async function onFiles(list: FileList | null) {
    const t = target.current;
    if (!list?.length || !t) return;
    const files = await Promise.all(Array.from(list).map((f) => shrinkPhoto(f)));
    const bad: string[] = [];
    const add: PhotoItem[] = [];
    const room = PHOTO_RULES.maxFiles - items.length + (t.replace ? 1 : 0);
    for (const f of files) {
      const err = validatePhoto(f);
      if (err) { bad.push(err); continue; }
      if (add.length >= room) { bad.push(`Maximum ${PHOTO_RULES.maxFiles} photos`); break; }
      add.push({ key: crypto.randomUUID(), url: URL.createObjectURL(f), path: null, view: t.view, progress: 0, status: 'uploading', file: f });
      if (t.view !== 'damage') break; // one photo per angle
    }
    setRejects(bad);
    if (!add.length) return;
    const old = t.replace ?? (t.view !== 'damage' ? items.find((i) => i.view === t.view) : undefined);
    set((prev) => [...prev.filter((p) => p.key !== old?.key), ...add]);
    if (old) void dropFile(old);
    add.forEach((a) => void start(a));
  }

  function remove(item: PhotoItem) {
    set((prev) => prev.filter((i) => i.key !== item.key));
    void dropFile(item);
  }

  const doneRequired = REQUIRED_VIEWS.filter((v) => items.some((i) => i.view === v && i.status === 'done')).length;
  const pct = Math.round((doneRequired / REQUIRED_VIEWS.length) * 100);
  const extras = items.filter((i) => i.view === 'damage' || i.view === 'other' || i.view === 'interior');

  const PhotoBox = ({ it, label }: { it: PhotoItem; label: string }) => (
    <div className="relative aspect-[4/3] overflow-hidden bg-surface-sunken">
      <img src={it.url} alt={label} className="h-full w-full object-cover" />
      {it.status === 'done' && <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-success px-2 py-0.5 text-[11px] font-bold text-white"><CheckCircle2 className="h-3 w-3" aria-hidden />Done</span>}
      {it.status === 'done' && it.branded && <span className="absolute right-2 top-2 rounded-full bg-[#0B1433]/85 px-2 py-0.5 text-[10px] font-bold text-[#E8CF94]">Plate hidden</span>}
      {it.status === 'uploading' && (
        <div className="absolute inset-x-0 bottom-0 bg-white/90 p-2">
          <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold"><Loader2 className="h-3 w-3 animate-spin" aria-hidden />{it.note ?? `Uploading ${it.progress}%`}</div>
          <div className="h-1.5 rounded bg-line" role="progressbar" aria-valuenow={it.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${label} upload`}><div className="h-1.5 rounded bg-navy transition-all" style={{ width: `${it.progress}%` }} /></div>
        </div>
      )}
      {it.status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/90 p-2 text-center text-xs text-danger">
          {it.error}
          <button type="button" onClick={() => void start(it)} className="inline-flex items-center gap-1 rounded-lg border border-danger/40 px-2 py-1 font-semibold"><RotateCcw className="h-3 w-3" aria-hidden />Retry</button>
        </div>
      )}
    </div>
  );

  const SlotCard = ({ s }: { s: Slot }) => {
    const it = items.find((i) => i.view === s.value);
    const missing = showErrors && s.required && !(it && it.status === 'done');
    return (
      <li key={s.value} className={clsx('flex flex-col overflow-hidden rounded-xl border bg-white transition', missing ? 'border-danger ring-1 ring-danger/30' : it ? 'border-success/40' : 'border-line')}>
        {it ? PhotoBox({ it, label: s.label }) : (
          <button type="button" onClick={() => pick(s.value, undefined, hasCamera)} className="group relative aspect-[4/3] bg-gradient-to-b from-[#F4F6FB] to-[#E9EDF6] p-2" aria-label={`Upload ${s.label} photo`}>
            <AngleGuide view={s.value} className="h-full w-full transition duration-300 group-hover:scale-105" />
          </button>
        )}
        <div className="flex flex-1 flex-col gap-1 p-2.5">
          <p className="text-[13px] font-semibold leading-tight">{s.label}{s.required ? <span className="text-danger"> *</span> : <span className="font-normal text-ink-muted"> (if any)</span>}</p>
          <p className="text-[11.5px] leading-snug text-ink-muted">{s.tip}</p>
          <div className="mt-auto flex gap-1.5 pt-1.5">
            {it ? (
              <>
                {hasCamera && <button type="button" onClick={() => pick(s.value, it, true)} title="Retake with camera" aria-label={`Retake ${s.label} photo with camera`} className="grid h-8 w-8 place-items-center rounded-lg border border-line-strong text-navy"><Camera className="h-4 w-4" aria-hidden /></button>}
                <button type="button" onClick={() => pick(s.value, it)} className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-line-strong text-xs font-semibold"><RefreshCw className="h-3.5 w-3.5" aria-hidden />Change</button>
                {it.status === 'done' && <button type="button" onClick={() => setMask(it)} title="Hide number plate" aria-label={`Hide number plate in ${s.label} photo`} className="grid h-8 w-8 place-items-center rounded-lg border border-line-strong text-navy hover:border-navy"><EyeOff className="h-4 w-4" aria-hidden /></button>}
                <button type="button" onClick={() => remove(it)} aria-label={`Remove ${s.label} photo`} className="grid h-8 w-8 place-items-center rounded-lg text-danger hover:bg-danger-soft"><Trash2 className="h-4 w-4" aria-hidden /></button>
              </>
            ) : (
              <>
                {hasCamera && <button type="button" onClick={() => pick(s.value, undefined, true)} aria-label={`Take ${s.label} photo with camera`} className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-navy text-xs font-semibold text-white"><Camera className="h-3.5 w-3.5" aria-hidden />Camera</button>}
                <button type="button" onClick={() => pick(s.value)} aria-label={`Upload ${s.label} photo from gallery`} className={clsx('inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg text-xs font-semibold', hasCamera ? 'border border-line-strong bg-white text-ink' : 'bg-navy text-white')}><ImagePlus className="h-3.5 w-3.5" aria-hidden />{hasCamera ? 'Gallery' : 'Upload'}</button>
              </>
            )}
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <input ref={fileFor} type="file" accept={PHOTO_RULES.types.join(',')} className="sr-only" aria-label="Choose photo"
        onChange={(e) => { void onFiles(e.target.files); e.target.value = ''; }} />
      {/* Opens the phone's back camera directly */}
      <input ref={cameraFor} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Take photo with camera"
        onChange={(e) => { void onFiles(e.target.files); e.target.value = ''; }} />

      <div className="sticky top-[76px] z-10 rounded-xl border border-line bg-white/95 p-3 shadow-card backdrop-blur">
        <div className="flex items-center justify-between text-sm"><span className="font-semibold">{doneRequired} of {REQUIRED_VIEWS.length} required photos</span><span className="text-ink-muted">{pct}%</span></div>
        <div className="mt-2 h-2 rounded-full bg-line"><div className={clsx('h-2 rounded-full transition-all', pct === 100 ? 'bg-success' : 'bg-navy')} style={{ width: `${pct}%` }} /></div>
      </div>

      {mask && <PlateMasker src={mask.url} onCancel={() => setMask(null)} onSave={saveMasked} />}
      <div className="flex items-start gap-3 rounded-xl border border-[#D9BC78]/50 bg-[#FBF6EA] p-3 text-sm">
        <EyeOff className="mt-0.5 h-5 w-5 flex-none text-[#A8823C]" aria-hidden />
        <p><b>Your number plate is hidden automatically.</b> We cover it with a DIVINE 9 CARS plate on your phone before the photo uploads, so your number is never shown. If one is missed, tap <EyeOff className="inline h-4 w-4 align-text-bottom" aria-label="hide plate" /> on that photo and drag a box over it.</p>
      </div>

      {rejects.length > 0 && <ul className="rounded-xl bg-danger-soft p-3 text-sm text-danger" role="alert">{rejects.map((r) => <li key={r}>{r}</li>)}</ul>}

      {(['exterior', 'interior'] as const).map((g) => (
        <section key={g}>
          <h3 className="mb-3 text-base font-bold">{g === 'exterior' ? 'Exterior' : 'Interior'} <span className="font-normal text-ink-muted">· {SLOTS.filter((s) => s.group === g).length} photos</span></h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {SLOTS.filter((s) => s.group === g).map((s) => SlotCard({ s }))}
          </ul>
        </section>
      ))}

      <section>
        <h3 className="mb-1 text-base font-bold">Damages, dents and scratches</h3>
        <p className="mb-3 text-sm text-ink-muted">If there are any, add a close-up of each one. Honest photos build trust and avoid surprises at inspection.</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {extras.map((it) => (
            <li key={it.key} className="flex flex-col overflow-hidden rounded-xl border border-line bg-white">
              {PhotoBox({ it, label: 'Damage photo' })}
              <div className="flex items-center justify-between p-2.5">
                <span className="text-[13px] font-semibold">{PHOTO_VIEWS.find((v) => v.value === it.view)?.label}</span>
                <button type="button" onClick={() => remove(it)} aria-label="Remove photo" className="grid h-8 w-8 place-items-center rounded-lg text-danger hover:bg-danger-soft"><Trash2 className="h-4 w-4" aria-hidden /></button>
              </div>
            </li>
          ))}
          <li>
            <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong bg-surface-sunken p-3 text-center">
              <AngleGuide view="damage" className="h-14 w-14" />
              <span className="text-sm font-semibold">Add damage photos</span>
              <div className="flex gap-1.5">
                {hasCamera && <button type="button" onClick={() => pick('damage', undefined, true)} className="inline-flex h-8 items-center gap-1 rounded-lg bg-navy px-3 text-xs font-semibold text-white"><Camera className="h-3.5 w-3.5" aria-hidden />Camera</button>}
                <button type="button" onClick={() => pick('damage')} className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong bg-white px-3 text-xs font-semibold"><Plus className="h-3.5 w-3.5" aria-hidden />{hasCamera ? 'Gallery' : 'Upload'}</button>
              </div>
            </div>
          </li>
        </ul>
      </section>
      <p className="text-[13px] text-ink-muted">JPG, PNG or WebP · up to {PHOTO_RULES.maxBytes / 1024 / 1024} MB each. Take photos in daylight with the whole part in frame. The front photo is used as the cover.</p>
    </div>
  );
}
