import { useRef, useState, type DragEvent } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { PHOTO_RULES, PHOTO_VIEWS, type PhotoView } from '@/lib/constants';
import { removeCarPhoto, uploadCarPhoto, validatePhoto } from '@/api/storage';
import { friendlyError } from '@/lib/supabase';

/** Covers any number plate with the DIVINE 9 CARS plate before upload, so the real number never leaves the device. */
export async function autoBrand(item: PhotoItem, patch: (key: string, p: Partial<PhotoItem>) => void): Promise<File> {
  if (!item.file || item.branded !== undefined) return item.file!;
  try {
    const { brandPlates } = await import('@/lib/plates');
    const res = await brandPlates(item.file);
    if (!res) { patch(item.key, { branded: false }); return item.file; }
    patch(item.key, { file: res.file, branded: true, url: URL.createObjectURL(res.file) });
    return res.file;
  } catch {
    patch(item.key, { branded: false });
    return item.file;
  }
}

export interface PhotoItem {
  key: string;
  url: string;            // public URL once uploaded, or a local blob: preview while uploading
  path: string | null;    // storage path once uploaded
  view: PhotoView;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
  file?: File;
  original?: boolean;     // existed before this edit session
  note?: string;          // e.g. "Adding Divine 9 plate…"
  branded?: boolean;      // number plate covered automatically
}

const SUGGESTED: PhotoView[] = ['front', 'rear', 'left', 'right', 'interior', 'dashboard', 'odometer', 'engine'];

export function PhotoUploader({ userId, carId, items, onChange }: {
  userId: string; carId: string; items: PhotoItem[]; onChange: (fn: (prev: PhotoItem[]) => PhotoItem[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [rejects, setRejects] = useState<string[]>([]);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);

  function patch(key: string, p: Partial<PhotoItem>) { onChange((prev) => prev.map((it) => (it.key === key ? { ...it, ...p } : it))); }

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

  function addFiles(files: FileList | File[]) {
    const bad: string[] = [];
    const room = PHOTO_RULES.maxFiles - items.length;
    const used = new Set(items.map((i) => i.view));
    const accepted: PhotoItem[] = [];
    for (const f of Array.from(files)) {
      const err = validatePhoto(f);
      if (err) { bad.push(err); continue; }
      if (accepted.length >= room) { bad.push(`${f.name}: maximum ${PHOTO_RULES.maxFiles} photos`); continue; }
      const view = SUGGESTED.find((v) => !used.has(v)) ?? 'other';
      used.add(view);
      accepted.push({ key: crypto.randomUUID(), url: URL.createObjectURL(f), path: null, view, progress: 0, status: 'uploading', file: f });
    }
    setRejects(bad);
    if (accepted.length) {
      onChange((prev) => [...prev, ...accepted]);
      accepted.forEach((a) => void start(a));
    }
  }

  async function remove(item: PhotoItem) {
    onChange((prev) => prev.filter((i) => i.key !== item.key));
    // Photos uploaded in this session are deleted now; originals are deleted when the edit is saved.
    if (item.path && !item.original) { try { await removeCarPhoto(item.path); } catch { /* orphan is harmless */ } }
  }

  function move(key: string, dir: -1 | 1) {
    onChange((prev) => {
      const i = prev.findIndex((p) => p.key === key), j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev]; [next[i], next[j]] = [next[j], next[i]]; return next;
    });
  }

  function onDropOn(targetKey: string) {
    if (!dragKey || dragKey === targetKey) return;
    onChange((prev) => {
      const from = prev.findIndex((p) => p.key === dragKey), to = prev.findIndex((p) => p.key === targetKey);
      const next = [...prev]; const [m] = next.splice(from, 1); next.splice(to, 0, m); return next;
    });
    setDragKey(null);
  }

  function onZoneDrop(e: DragEvent) {
    e.preventDefault(); setDropActive(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  }

  const missing = SUGGESTED.filter((v) => !items.some((i) => i.view === v));

  return (
    <div className="flex flex-col gap-4">
      <div onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropActive(true); } }} onDragLeave={() => setDropActive(false)} onDrop={onZoneDrop}
        className={clsx('flex flex-col items-center gap-3 rounded-card border-2 border-dashed p-8 text-center transition', dropActive ? 'border-gold bg-gold-soft' : 'border-line-strong bg-surface-sunken')}>
        <ImagePlus className="h-8 w-8 text-navy-2" aria-hidden />
        <p className="font-semibold">Drag photos here or</p>
        <button type="button" onClick={() => input.current?.click()} disabled={items.length >= PHOTO_RULES.maxFiles}
          className="h-11 rounded-xl bg-navy px-5 font-semibold text-white hover:bg-navy-2 disabled:opacity-50">Choose photos</button>
        <input ref={input} type="file" accept={PHOTO_RULES.types.join(',')} multiple className="sr-only" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} aria-label="Choose car photos" />
        <p className="text-[13px] text-ink-muted">JPG, PNG or WebP · up to {PHOTO_RULES.maxBytes / 1024 / 1024} MB each · {items.length}/{PHOTO_RULES.maxFiles} photos. The first photo is the cover — drag or use the arrows to reorder.</p>
      </div>

      {rejects.length > 0 && <ul className="rounded-xl bg-danger-soft p-3 text-sm text-danger" role="alert">{rejects.map((r) => <li key={r}>{r}</li>)}</ul>}

      {items.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((it, idx) => (
            <li key={it.key} draggable onDragStart={() => setDragKey(it.key)} onDragOver={(e) => e.preventDefault()} onDrop={() => onDropOn(it.key)}
              className={clsx('flex flex-col overflow-hidden rounded-xl border bg-white', dragKey === it.key ? 'border-gold opacity-60' : 'border-line')}>
              <div className="relative aspect-[4/3] cursor-grab bg-surface-sunken">
                <img src={it.url} alt={`Car photo ${idx + 1}`} className="h-full w-full object-cover" />
                {idx === 0 && <span className="absolute left-2 top-2 rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-navy">Cover</span>}
                {it.status === 'uploading' && (
                  <div className="absolute inset-x-0 bottom-0 bg-white/90 p-2">
                    <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold"><Loader2 className="h-3 w-3 animate-spin" aria-hidden />{it.note ?? `Uploading ${it.progress}%`}</div>
                    <div className="h-1.5 rounded bg-line" role="progressbar" aria-valuenow={it.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress"><div className="h-1.5 rounded bg-navy transition-all" style={{ width: `${it.progress}%` }} /></div>
                  </div>
                )}
                {it.status === 'error' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/90 p-2 text-center text-xs text-danger">
                    {it.error}
                    <button type="button" onClick={() => void start(it)} className="inline-flex items-center gap-1 rounded-lg border border-danger/40 px-2 py-1 font-semibold"><RotateCcw className="h-3 w-3" aria-hidden />Retry</button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 p-2">
                <label className="sr-only" htmlFor={`view-${it.key}`}>Photo view</label>
                <select id={`view-${it.key}`} value={it.view} onChange={(e) => patch(it.key, { view: e.target.value as PhotoView })} className="h-9 min-w-0 flex-1 rounded-lg border border-line-strong px-1.5 text-xs">
                  {PHOTO_VIEWS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                </select>
                <button type="button" onClick={() => move(it.key, -1)} disabled={idx === 0} aria-label="Move earlier" className="grid h-9 w-8 place-items-center rounded-lg hover:bg-surface-sunken disabled:opacity-30"><ArrowLeft className="h-4 w-4" aria-hidden /></button>
                <button type="button" onClick={() => move(it.key, 1)} disabled={idx === items.length - 1} aria-label="Move later" className="grid h-9 w-8 place-items-center rounded-lg hover:bg-surface-sunken disabled:opacity-30"><ArrowRight className="h-4 w-4" aria-hidden /></button>
                <button type="button" onClick={() => void remove(it)} aria-label="Remove photo" className="grid h-9 w-8 place-items-center rounded-lg text-danger hover:bg-danger-soft"><Trash2 className="h-4 w-4" aria-hidden /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {missing.length > 0 && items.length > 0 && <p className="text-[13px] text-ink-muted">Suggested views still missing: {missing.map((m) => PHOTO_VIEWS.find((v) => v.value === m)?.label).join(', ')}.</p>}
    </div>
  );
}
