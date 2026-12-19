import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { CheckCircle2, EyeOff, Pencil } from 'lucide-react';
import { Alert, Badge, Button, Spinner } from '@/components/ui';
import { PlateMasker } from '@/components/cars/PlateMasker';
import { replaceCarImage } from '@/api/storage';
import { requireSupabase, friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import { Card, FilterSelect, PageHeader, SearchBox, useAsync, useDebounced } from './kit';

type Img = { id: string; url: string; storage_path: string | null; plate_checked: boolean; position: number; view: string | null };
type Row = { id: string; seller_id: string | null; make: string; model: string; year: number; status: string; seller_name: string; car_images: Img[] };

async function loadCars(): Promise<Row[]> {
  const { data, error } = await requireSupabase().from('cars')
    .select('id, seller_id, make, model, year, status, seller_name, car_images(id, url, storage_path, plate_checked, position, view)')
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return ((data ?? []) as Row[]).map((c) => ({ ...c, car_images: [...c.car_images].sort((a, b) => a.position - b.position) }));
}

/** Admin › Number plates: replace the car number with the DIVINE 9 CARS plate on every photo. */
export default function Plates() {
  const { notify } = useApp();
  const cars = useAsync(loadCars, []);
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [show, setShow] = useState<'all' | 'todo'>('all');
  const [busy, setBusy] = useState<string>(''); // car id or 'all'
  const [status, setStatus] = useState('');
  const [edit, setEdit] = useState<{ car: Row; img: Img } | null>(null);
  // Follow the background run started when the Control Room opens.
  const [bg, setBg] = useState('');
  useEffect(() => {
    let off = () => {};
    import('@/lib/plates').then(({ bulkRun }) => {
      let was = bulkRun.running;
      const l = () => { setBg(bulkRun.running ? bulkRun.text || 'Hiding number plates…' : ''); if (was && !bulkRun.running) cars.reload(); was = bulkRun.running; };
      bulkRun.listeners.add(l); l(); off = () => bulkRun.listeners.delete(l);
    });
    return () => off();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const patchImg = (carId: string, imgId: string, p: Partial<Img>) =>
    cars.setData((d) => d?.map((c) => (c.id !== carId ? c : { ...c, car_images: c.car_images.map((i) => (i.id === imgId ? { ...i, ...p } : i)) })) ?? null);

  async function autoCar(car: Row, force = true) {
    setBusy(car.id);
    try {
      const { brandCarPhotos } = await import('@/lib/plates');
      const n = await brandCarPhotos(car, car.car_images, (d, t) => setStatus(`${car.make} ${car.model}: photo ${Math.min(d + 1, t)} of ${t}`),
        (id, url) => patchImg(car.id, id, { url, plate_checked: true }), force);
      car.car_images.forEach((i) => patchImg(car.id, i.id, { plate_checked: true }));
      notify(n ? `DIVINE 9 CARS plate added on ${n} photo${n > 1 ? 's' : ''} of ${car.make} ${car.model}` : `No number plates found on ${car.make} ${car.model}. Use Edit on a photo if one was missed.`);
    } catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(''); setStatus(''); }
  }
  async function autoAll() {
    setBusy('all');
    try {
      const { brandAllCars } = await import('@/lib/plates');
      const r = await brandAllCars(setStatus);
      notify(r.photos ? `DIVINE 9 CARS plate added on ${r.photos} photos` : 'All photos are already checked');
      cars.reload();
    } catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(''); setStatus(''); }
  }
  async function saveManual(file: File) {
    if (!edit) return;
    const url = await replaceCarImage(edit.img, edit.car, file);
    patchImg(edit.car.id, edit.img.id, { url, plate_checked: true });
    setEdit(null); notify('Photo saved with the DIVINE 9 CARS plate');
  }

  const t = dq.trim().toLowerCase();
  const rows = (cars.data ?? []).filter((c) => c.car_images.length
    && (!t || `${c.year} ${c.make} ${c.model} ${c.seller_name}`.toLowerCase().includes(t))
    && (show === 'all' || c.car_images.some((i) => !i.plate_checked)));
  const todo = (cars.data ?? []).reduce((n, c) => n + c.car_images.filter((i) => !i.plate_checked).length, 0);

  return (
    <>
      <PageHeader title="Number plates" sub="Hide the car number on every photo and show your DIVINE 9 CARS plate instead. The original photo is deleted, so nobody can see the number."
        action={<Button variant="accent" onClick={autoAll} loading={busy === 'all'} disabled={(!!busy && busy !== 'all') || !!bg}><EyeOff className="h-4 w-4" />Hide plates on all cars</Button>} />
      {cars.error && <Alert kind="error" className="mb-4">{cars.error}</Alert>}
      {(status || bg) && <Alert kind="info" className="mb-4">{status || bg}</Alert>}
      <Alert kind={todo ? 'warning' : 'success'} className="mb-5">
        {todo ? <>{todo} photo{todo > 1 ? 's have' : ' has'} not been checked yet. Click <b>Hide plates on all cars</b>, or <b>Hide plates automatically</b> on one car.</> : 'All photos have been checked. New uploads get the DIVINE 9 CARS plate automatically.'}
        {' '}If a plate was missed, click <b>Edit</b> on that photo and drag a box over it.
      </Alert>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search car or seller…" />
        <FilterSelect label="Show" value={show} onChange={(v) => setShow(v as 'all' | 'todo')}>
          <option value="all">All cars</option><option value="todo">Only cars not checked</option>
        </FilterSelect>
      </div>

      {cars.loading && !cars.data && <div className="grid h-48 place-items-center"><Spinner /></div>}
      {cars.data && rows.length === 0 && <p className="rounded-card border border-line bg-white p-8 text-center text-ink-muted">No cars to show.</p>}

      <div className="flex flex-col gap-5">
        {rows.map((c) => {
          const left = c.car_images.filter((i) => !i.plate_checked).length;
          return (
            <Card key={c.id} title={`${c.year} ${c.make} ${c.model}`}
              action={<div className="flex flex-wrap items-center gap-2">
                <Badge tone={left ? 'warning' : 'success'}>{left ? `${left} not checked` : 'All checked'}</Badge>
                <Link to={`/admin/cars/${c.id}`} className="text-sm font-semibold text-link">Open car</Link>
                <Button size="sm" variant="accent" onClick={() => autoCar(c)} loading={busy === c.id} disabled={(!!busy && busy !== c.id) || !!bg}><EyeOff className="h-4 w-4" />Hide plates automatically</Button>
              </div>}>
              <p className="-mt-2 mb-3 text-sm text-ink-muted">{c.seller_name} · {c.status} · {c.car_images.length} photos</p>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {c.car_images.map((im, i) => (
                  <li key={im.id} className={clsx('overflow-hidden rounded-xl border bg-white', im.plate_checked ? 'border-success/40' : 'border-warning/50')}>
                    <div className="relative aspect-[4/3] bg-surface-sunken">
                      <img src={im.url} alt={`Photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
                      {im.plate_checked && <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-success px-1.5 py-0.5 text-[10px] font-bold text-white"><CheckCircle2 className="h-3 w-3" aria-hidden />Checked</span>}
                    </div>
                    <button type="button" onClick={() => setEdit({ car: c, img: im })} disabled={!!busy || !!bg}
                      className="flex h-9 w-full items-center justify-center gap-1.5 text-xs font-semibold text-navy hover:bg-surface-sunken disabled:opacity-50">
                      <Pencil className="h-3.5 w-3.5" aria-hidden />Edit plate
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
      {edit && <PlateMasker src={edit.img.url} onCancel={() => setEdit(null)} onSave={saveManual} />}
    </>
  );
}
