import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { Loader2, RotateCcw, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui';

/** A box over the photo, in fractions (0–1) of the image size so it works at any screen size. */
type Box = { x: number; y: number; w: number; h: number };
type Style = 'plate' | 'blur';
const MAX_OUT = 2400; // longest side of the saved photo

/** Draws the cover onto a canvas that holds the full-size photo. */
function paint(ctx: CanvasRenderingContext2D, img: HTMLImageElement, boxes: Box[], style: Style) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.drawImage(img, 0, 0, W, H);
  for (const b of boxes) {
    const x = Math.round(b.x * W), y = Math.round(b.y * H), w = Math.max(4, Math.round(b.w * W)), h = Math.max(4, Math.round(b.h * H));
    if (style === 'blur') {
      // Pixelate heavily, then soften: unreadable but still looks like a plate.
      const s = document.createElement('canvas');
      s.width = Math.max(2, Math.round(w / 14)); s.height = Math.max(2, Math.round(h / 14));
      const sc = s.getContext('2d')!;
      sc.drawImage(ctx.canvas, x, y, w, h, 0, 0, s.width, s.height);
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.filter = `blur(${Math.max(2, Math.round(h / 10))}px)`;
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      ctx.drawImage(s, 0, 0, s.width, s.height, x - 4, y - 4, w + 8, h + 8);
      ctx.restore();
    } else {
      // Branded plate: navy with a gold border and the business name.
      const r = Math.min(h * 0.18, w * 0.08);
      ctx.save();
      ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
      const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#16255E'); g.addColorStop(1, '#0B1433');
      ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = Math.max(1.5, h * 0.06); ctx.strokeStyle = '#D9BC78'; ctx.stroke();
      const text = w / h > 3.2 ? 'THE DIVINE 9 CARS' : 'DIVINE 9 CARS';
      let size = h * 0.5;
      ctx.font = `800 ${size}px Inter, Arial, sans-serif`;
      while (ctx.measureText(text).width > w * 0.86 && size > 4) { size -= 1; ctx.font = `800 ${size}px Inter, Arial, sans-serif`; }
      ctx.fillStyle = '#E8CF94'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, x + w / 2, y + h / 2 + size * 0.04);
      ctx.restore();
    }
  }
}

/**
 * Full-screen editor to hide number plates: drag over each plate, pick a style, save.
 * `src` can be a public URL or a local blob: URL. Resolves with a JPEG file.
 */
export function PlateMasker({ src, onCancel, onSave }: { src: string; onCancel: () => void; onSave: (file: File) => Promise<void> | void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [err, setErr] = useState('');
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [style, setStyle] = useState<Style>('plate');
  const [saving, setSaving] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ mode: 'new' | 'move' | 'resize'; i: number; sx: number; sy: number; start: Box } | null>(null);

  // Load the photo as a blob so the canvas can be exported (no cross-origin taint).
  useEffect(() => {
    let url = '', alive = true;
    (async () => {
      try {
        const blob = src.startsWith('blob:') ? null : await (await fetch(src, { cache: 'no-store' })).blob();
        url = blob ? URL.createObjectURL(blob) : src;
        const im = new Image();
        im.onload = () => alive && setImg(im);
        im.onerror = () => alive && setErr('Could not open this photo.');
        im.src = url;
      } catch { if (alive) setErr('Could not open this photo.'); }
    })();
    return () => { alive = false; if (url && url !== src) URL.revokeObjectURL(url); };
  }, [src]);

  // Close on Esc, lock page scroll.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onCancel(); };
    document.addEventListener('keydown', k);
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = o; };
  }, [onCancel, saving]);

  // Live preview at screen size.
  useEffect(() => {
    const c = preview.current; if (!c || !img) return;
    const maxW = Math.min(window.innerWidth - 32, 1100), maxH = window.innerHeight - 230;
    const k = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1);
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    paint(c.getContext('2d')!, img, boxes, style);
  }, [img, boxes, style]);

  const pos = (e: RPointerEvent) => {
    const r = preview.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  function down(e: RPointerEvent<HTMLDivElement>) {
    if (!img) return;
    const p = pos(e);
    const t = (e.target as HTMLElement).dataset;
    const i = t.box !== undefined ? Number(t.box) : -1;
    if (i >= 0) drag.current = { mode: t.handle ? 'resize' : 'move', i, sx: p.x, sy: p.y, start: { ...boxes[i] } };
    else { drag.current = { mode: 'new', i: boxes.length, sx: p.x, sy: p.y, start: { x: p.x, y: p.y, w: 0, h: 0 } }; setBoxes((b) => [...b, { x: p.x, y: p.y, w: 0, h: 0 }]); }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: RPointerEvent<HTMLDivElement>) {
    const d = drag.current; if (!d) return;
    const p = pos(e), dx = p.x - d.sx, dy = p.y - d.sy, s = d.start;
    let nb: Box;
    if (d.mode === 'new') nb = { x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(dx), h: Math.abs(dy) };
    else if (d.mode === 'move') nb = { ...s, x: Math.min(1 - s.w, Math.max(0, s.x + dx)), y: Math.min(1 - s.h, Math.max(0, s.y + dy)) };
    else nb = { ...s, w: Math.min(1 - s.x, Math.max(0.01, s.w + dx)), h: Math.min(1 - s.y, Math.max(0.01, s.h + dy)) };
    setBoxes((b) => b.map((x, j) => (j === d.i ? nb : x)));
  }
  function up() {
    const d = drag.current; drag.current = null;
    if (d?.mode === 'new') setBoxes((b) => b.filter((x, j) => j !== d.i || (x.w > 0.012 && x.h > 0.008))); // ignore tiny clicks
  }

  async function save() {
    if (!img || !boxes.length) return;
    setSaving(true); setErr('');
    try {
      const k = Math.min(1, MAX_OUT / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      paint(c.getContext('2d')!, img, boxes, style);
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.9));
      if (!blob) throw new Error('Could not save the photo.');
      await onSave(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save the photo.'); setSaving(false); }
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Hide number plate" className="fixed inset-0 z-[120] flex flex-col bg-[#05091A]/95 text-white backdrop-blur">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div>
          <p className="text-base font-bold">Hide number plate</p>
          <p className="text-xs text-[#AEB8CF]">Drag a box over each number plate (front, rear, or anywhere the number shows). Drag a box to move it, or its corner to resize.</p>
        </div>
        <button type="button" onClick={onCancel} disabled={saving} aria-label="Close" className="grid h-10 w-10 flex-none place-items-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center px-4">
        {!img && !err && <Loader2 className="h-8 w-8 animate-spin text-[#D9BC78]" aria-label="Loading photo" />}
        {err && !img && <p className="text-[#FCA5A5]">{err}</p>}
        {img && (
          <div ref={stage} className="relative touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ cursor: 'crosshair' }}>
            <canvas ref={preview} className="block max-w-full rounded-lg shadow-2xl" />
            {boxes.map((b, i) => (
              <div key={i} data-box={i} className="absolute cursor-move rounded-sm border-2 border-dashed border-[#F3D98B] shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
                style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }}>
                <span data-box={i} data-handle="1" className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-[#D9BC78]" />
                <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setBoxes((x) => x.filter((_, j) => j !== i))}
                  aria-label={`Remove box ${i + 1}`} className="absolute -right-3 -top-3 grid h-6 w-6 place-items-center rounded-full bg-danger text-white shadow"><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-[#AEB8CF]">Style:</span>
          {([['plate', 'Divine 9 plate'], ['blur', 'Blur']] as [Style, string][]).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={style === v} onClick={() => setStyle(v)}
              className={clsx('h-9 rounded-full px-4 text-sm font-semibold', style === v ? 'bg-gradient-to-r from-[#F3E9CF] to-[#D9BC78] text-[#0B1433]' : 'border border-white/20 hover:bg-white/10')}>{l}</button>
          ))}
          {boxes.length > 0 && <button type="button" onClick={() => setBoxes((b) => b.slice(0, -1))} className="inline-flex h-9 items-center gap-1 rounded-full border border-white/20 px-3 text-sm hover:bg-white/10"><RotateCcw className="h-4 w-4" />Undo</button>}
          {boxes.length > 1 && <button type="button" onClick={() => setBoxes([])} className="inline-flex h-9 items-center gap-1 rounded-full border border-white/20 px-3 text-sm hover:bg-white/10"><Trash2 className="h-4 w-4" />Clear all</button>}
        </div>
        <div className="flex items-center gap-3">
          {err && img && <span className="text-sm text-[#FCA5A5]">{err}</span>}
          <span className="text-sm text-[#AEB8CF]">{boxes.length ? `${boxes.length} area${boxes.length > 1 ? 's' : ''} hidden` : 'No area selected yet'}</span>
          <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button variant="accent" onClick={save} loading={saving} disabled={!boxes.length}>Save photo</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
