/**
 * Automatic number-plate branding.
 * Finds number plates in a photo (open-source YOLOv9 plate detector, MIT licence, run in the browser)
 * and paints a "DIVINE 9 CARS" plate over each one, following the plate's tilt.
 * Runs on the visitor's device before upload, so the real number never reaches the server.
 */
import type { InferenceSession, Tensor } from 'onnxruntime-web';

const MODEL_URL = '/models/plate-640.onnx';
const SIZE = 640;
const MIN_SCORE = 0.45;
const MAX_OUT = 2400; // longest side of saved photos

export type PlateBox = { x: number; y: number; w: number; h: number; score: number };

let ortP: Promise<typeof import('onnxruntime-web')> | null = null;
let sessionP: Promise<InferenceSession> | null = null;

function loadSession() {
  if (!sessionP) {
    ortP ??= import('onnxruntime-web/wasm').then((ort) => {
      ort.env.wasm.numThreads = 1; // works without special server headers
      return ort as unknown as typeof import('onnxruntime-web');
    });
    sessionP = ortP.then((ort) => ort.InferenceSession.create(MODEL_URL, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }));
    sessionP.catch(() => { sessionP = null; ortP = null; });
  }
  return sessionP;
}

/** Start downloading the detector early (e.g. when the photo step opens). */
export function preloadPlateDetector() { void loadSession().catch(() => undefined); }

type Source = HTMLImageElement | HTMLCanvasElement | ImageBitmap;
const dims = (s: Source) => ('naturalWidth' in s ? { w: s.naturalWidth, h: s.naturalHeight } : { w: s.width, h: s.height });

let queue: Promise<unknown> = Promise.resolve();
/** Plate boxes in the source image's pixel coordinates. Runs one photo at a time. */
export function detectPlates(src: Source): Promise<PlateBox[]> {
  const job = queue.then(() => runDetect(src));
  queue = job.catch(() => undefined);
  return job;
}

async function runDetect(src: Source): Promise<PlateBox[]> {
  const session = await loadSession();
  const ort = await ortP!;
  const { w: W, h: H } = dims(src);
  const r = Math.min(SIZE / W, SIZE / H);
  const nw = Math.round(W * r), nh = Math.round(H * r);
  const dw = (SIZE - nw) / 2, dh = (SIZE - nh) / 2;
  const c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = 'rgb(114,114,114)'; ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.drawImage(src, Math.round(dw - 0.1), Math.round(dh - 0.1), nw, nh);
  const px = ctx.getImageData(0, 0, SIZE, SIZE).data;
  const plane = SIZE * SIZE, data = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) { data[i] = px[i * 4] / 255; data[plane + i] = px[i * 4 + 1] / 255; data[2 * plane + i] = px[i * 4 + 2] / 255; }
  const input = new ort.Tensor('float32', data, [1, 3, SIZE, SIZE]);
  const out = (await session.run({ [session.inputNames[0]]: input }))[session.outputNames[0]] as Tensor;
  const v = out.data as Float32Array, rows = out.dims[0] ?? 0, cols = out.dims[1] ?? 7;
  const boxes: PlateBox[] = [];
  for (let i = 0; i < rows; i++) {
    const o = i * cols, score = v[o + 6];
    if (score < MIN_SCORE) continue;
    const x1 = Math.max(0, (v[o + 1] - dw) / r), y1 = Math.max(0, (v[o + 2] - dh) / r);
    const x2 = Math.min(W, (v[o + 3] - dw) / r), y2 = Math.min(H, (v[o + 4] - dh) / r);
    if (x2 - x1 > 4 && y2 - y1 > 3) boxes.push({ x: x1, y: y1, w: x2 - x1, h: y2 - y1, score });
  }
  return boxes;
}

/** Least-squares slope of points (x, y). */
function fit(pts: [number, number][]) {
  const n = pts.length; if (n < 3) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [x, y] of pts) { sx += x; sy += y; sxx += x * x; sxy += x * y; }
  const d = n * sxx - sx * sx; if (!d) return null;
  const m = (n * sxy - sx * sy) / d; return { m, b: (sy - m * sx) / n };
}

/**
 * Estimates how the plate is tilted inside its box (plates are lighter than the car around them).
 * Returns the plate's top-left, top-right and bottom-left corners, or null to use the plain box.
 */
function plateCorners(ctx: CanvasRenderingContext2D, b: { x: number; y: number; w: number; h: number }) {
  const x0 = Math.floor(b.x), y0 = Math.floor(b.y), w = Math.max(1, Math.round(b.w)), h = Math.max(1, Math.round(b.h));
  if (w < 24 || h < 10) return null;
  const d = ctx.getImageData(x0, y0, w, h).data;
  const L = new Float32Array(w * h); let sum = 0;
  for (let i = 0; i < w * h; i++) { L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; sum += L[i]; }
  // Otsu threshold: split light plate from darker surroundings.
  const hist = new Array(256).fill(0); for (const l of L) hist[Math.min(255, l | 0)]++;
  let best = 0, thr = sum / (w * h), wB = 0, sB = 0; const total = w * h; let sAll = 0; for (let t = 0; t < 256; t++) sAll += t * hist[t];
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB || wB === total) continue; sB += t * hist[t]; const mB = sB / wB, mF = (sAll - sB) / (total - wB); const v = wB * (total - wB) * (mB - mF) ** 2; if (v > best) { best = v; thr = t; } }
  const tops: [number, number][] = [], bots: [number, number][] = [];
  for (let x = 0; x < w; x++) {
    let t = -1, bt = -1, cnt = 0;
    for (let y = 0; y < h; y++) if (L[y * w + x] > thr) { cnt++; if (t < 0) t = y; bt = y; }
    if (cnt > h * 0.25) { tops.push([x, t]); bots.push([x, bt]); }
  }
  if (tops.length < w * 0.5) return null;
  const top = fit(tops), bot = fit(bots); if (!top || !bot) return null;
  const m = (top.m + bot.m) / 2;
  if (Math.abs(m) > 0.6 || Math.abs(top.m - bot.m) > 0.25) return null;
  const xl = tops[0][0], xr = tops[tops.length - 1][0];
  const thick = (bot.b - top.b);
  if (thick < h * 0.3) return null;
  // Grow a little so the edges of the real plate never peek out.
  const padX = (xr - xl) * 0.06, padY = thick * 0.14;
  const ax = xl - padX, bx = xr + padX;
  const tl = { x: x0 + ax, y: y0 + top.m * ax + top.b - padY };
  const tr = { x: x0 + bx, y: y0 + top.m * bx + top.b - padY };
  const bl = { x: x0 + ax, y: y0 + bot.m * ax + bot.b + padY };
  return { tl, tr, bl };
}

/** Paints the branded plate. With corners it follows the plate's tilt; otherwise it fills the box. */
export function paintBrandPlate(ctx: CanvasRenderingContext2D, b: { x: number; y: number; w: number; h: number }, auto = true) {
  const corners = auto ? plateCorners(ctx, b) : null;
  ctx.save();
  let pw: number, ph: number;
  if (corners) {
    const { tl, tr, bl } = corners;
    pw = Math.hypot(tr.x - tl.x, tr.y - tl.y); ph = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    // Map a pw×ph plate onto the tilted parallelogram.
    ctx.setTransform((tr.x - tl.x) / pw, (tr.y - tl.y) / pw, (bl.x - tl.x) / ph, (bl.y - tl.y) / ph, tl.x, tl.y);
  } else {
    const padX = auto ? b.w * 0.04 : 0, padY = auto ? b.h * 0.08 : 0;
    pw = b.w + padX * 2; ph = b.h + padY * 2;
    ctx.translate(b.x - padX, b.y - padY);
  }
  const r = Math.min(ph * 0.18, pw * 0.08);
  ctx.beginPath(); ctx.roundRect(0, 0, pw, ph, r);
  const g = ctx.createLinearGradient(0, 0, 0, ph); g.addColorStop(0, '#16255E'); g.addColorStop(1, '#0B1433');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = Math.max(1.5, ph * 0.07); ctx.strokeStyle = '#D9BC78'; ctx.stroke();
  const text = pw / ph > 3.2 ? 'THE DIVINE 9 CARS' : 'DIVINE 9 CARS';
  let size = ph * 0.5;
  ctx.font = `800 ${size}px Inter, Arial, sans-serif`;
  while (ctx.measureText(text).width > pw * 0.86 && size > 4) { size -= 1; ctx.font = `800 ${size}px Inter, Arial, sans-serif`; }
  ctx.fillStyle = '#E8CF94'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, pw / 2, ph / 2 + size * 0.04);
  ctx.restore();
}

async function toImage(src: Blob | string): Promise<HTMLImageElement> {
  const blob = typeof src === 'string' ? await (await fetch(src, { cache: 'no-store' })).blob() : src;
  const url = URL.createObjectURL(blob);
  try {
    const im = new Image(); im.src = url; await im.decode(); return im;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/**
 * Finds plates in a photo (file or URL) and returns a new JPEG with DIVINE 9 CARS plates painted on,
 * or null when no plate is found.
 */
export async function brandPlates(src: Blob | string): Promise<{ file: File; count: number } | null> {
  const img = await toImage(src);
  const boxes = await detectPlates(img);
  if (!boxes.length) return null;
  const k = Math.min(1, MAX_OUT / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  for (const b of boxes) paintBrandPlate(ctx, { x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k });
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.9));
  if (!blob) return null;
  return { file: new File([blob], 'photo.jpg', { type: 'image/jpeg' }), count: boxes.length };
}

/**
 * Brands every photo of a listed car that shows a number plate, replacing the stored photo.
 * Photos already checked are skipped unless `force`. Returns how many photos were changed.
 */
export async function brandCarPhotos(
  car: { id: string; seller_id: string | null },
  images: { id: string; url: string; storage_path: string | null; plate_checked?: boolean }[],
  onProgress: (done: number, total: number, changed: number) => void,
  onReplaced: (id: string, url: string) => void,
  force = false,
): Promise<number> {
  const { replaceCarImage } = await import('@/api/storage');
  const { requireSupabase } = await import('@/lib/supabase');
  const todo = force ? images : images.filter((i) => !i.plate_checked);
  let changed = 0;
  for (let i = 0; i < todo.length; i++) {
    onProgress(i, todo.length, changed);
    const im = todo[i];
    const res = await brandPlates(im.url).catch(() => undefined);
    if (res === undefined) continue; // couldn't open: try again next time
    if (res) { const url = await replaceCarImage(im, car, res.file); onReplaced(im.id, url); changed++; }
    else await requireSupabase().from('car_images').update({ plate_checked: true }).eq('id', im.id);
  }
  onProgress(todo.length, todo.length, changed);
  return changed;
}

/** Shared status of the "all cars" run, so two runs never work on the same photo. */
export const bulkRun = { running: false, text: '', listeners: new Set<() => void>() };
const emit = () => bulkRun.listeners.forEach((l) => l());

/** Runs the plate check over every car's photos (admin). Only one run at a time. */
export async function brandAllCars(onStatus: (text: string) => void): Promise<{ cars: number; photos: number }> {
  if (bulkRun.running) throw new Error('Number plates are already being hidden. Please wait for it to finish.');
  bulkRun.running = true; emit();
  const status = (t: string) => { bulkRun.text = t; emit(); onStatus(t); };
  try { return await brandAllCarsInner(status); } finally { bulkRun.running = false; bulkRun.text = ''; emit(); }
}

async function brandAllCarsInner(onStatus: (text: string) => void): Promise<{ cars: number; photos: number }> {
  const { requireSupabase } = await import('@/lib/supabase');
  const { data, error } = await requireSupabase().from('cars')
    .select('id, seller_id, make, model, car_images(id, url, storage_path, plate_checked)').order('created_at', { ascending: false }).limit(1000);
  if (error) throw error;
  type Row = { id: string; seller_id: string | null; make: string; model: string; car_images: { id: string; url: string; storage_path: string | null; plate_checked: boolean }[] };
  const rows = ((data ?? []) as Row[]).filter((c) => c.car_images.some((i) => !i.plate_checked));
  let photos = 0;
  for (let i = 0; i < rows.length; i++) {
    const c = rows[i];
    photos += await brandCarPhotos(c, c.car_images, (d, t) => onStatus(`Hiding number plates: ${c.make} ${c.model} (car ${i + 1} of ${rows.length}), photo ${Math.min(d + 1, t)} of ${t}`), () => undefined);
  }
  return { cars: rows.length, photos };
}
