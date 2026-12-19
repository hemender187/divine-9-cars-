import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, EyeOff, X } from 'lucide-react';
import { PlateMasker } from '@/components/cars/PlateMasker';
import { replaceCarImage } from '@/api/storage';
import { Alert, Button, EmptyState, Spinner } from '@/components/ui';
import { CarPhoto } from '@/components/cars/CarCard';
import { getCarAdmin, listCarsAdmin, setCarStatusAdmin } from '@/api/admin';
import { formatINR, formatKm, ownershipLabel, timeAgo } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import type { Car, CarPrivate } from '@/lib/types';
import { ConfirmDialog, PageHeader, Pagination, useAsync } from './kit';

function Review({ car, onDone }: { car: Car; onDone: () => void }) {
  const { notify } = useApp();
  const priv = useAsync(async () => (await getCarAdmin(car.id))?.priv ?? null, [car.id]);
  const [photo, setPhoto] = useState(0);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [imgs, setImgs] = useState(car.car_images ?? []);
  const [masking, setMasking] = useState(false);
  const p: CarPrivate | null = priv.data ?? null;

  async function approve() {
    setBusy(true);
    try { await setCarStatusAdmin(car.id, 'approved'); notify(`${car.make} ${car.model} is now live`); onDone(); }
    catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(false); }
  }
  async function reject() {
    if (reason.trim().length < 5) { notify('Write a short reason for the seller', 'error'); return; }
    setBusy(true);
    try { await setCarStatusAdmin(car.id, 'rejected', reason); notify('Listing rejected. The seller can see your reason.'); setRejecting(false); onDone(); }
    catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(false); }
  }

  const [branding, setBranding] = useState('');
  async function brandAll() {
    try {
      const { brandCarPhotos } = await import('@/lib/plates');
      const n = await brandCarPhotos(car, imgs, (d, t) => setBranding(`Checking photo ${Math.min(d + 1, t)} of ${t}…`),
        (id, url) => setImgs((list) => list.map((x) => (x.id === id ? { ...x, url } : x))), true);
      notify(n ? `DIVINE 9 CARS plate added on ${n} photo${n > 1 ? 's' : ''}` : 'No number plates found in these photos');
    } catch (e) { notify(friendlyError(e), 'error'); } finally { setBranding(''); }
  }
  async function saveMasked(file: File) {
    const im = imgs[photo]; if (!im) return;
    const url = await replaceCarImage(im, car, file);
    setImgs((list) => list.map((x) => (x.id === im.id ? { ...x, url } : x)));
    setMasking(false); notify('Number plate hidden. The photo is updated.');
  }
  return (
    <article className="grid gap-5 rounded-card border border-line bg-white p-4 lg:grid-cols-[360px_1fr] sm:p-5">
      <div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-surface-sunken">
          <CarPhoto car={{ ...car, car_images: imgs }} index={photo} />
          {imgs[photo] && (
            <button type="button" onClick={() => setMasking(true)} className="absolute bottom-2 right-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-white/95 px-3 text-sm font-semibold text-navy shadow-card hover:bg-white">
              <EyeOff className="h-4 w-4" aria-hidden />Hide number plate
            </button>
          )}
        </div>
        {masking && imgs[photo] && <PlateMasker src={imgs[photo].url} onCancel={() => setMasking(false)} onSave={saveMasked} />}
        {imgs.length > 1 && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto">
            {imgs.map((im, i) => (
              <button key={im.id} type="button" onClick={() => setPhoto(i)} aria-label={`Show photo ${i + 1}`} aria-pressed={i === photo}
                className={`h-12 w-16 flex-none overflow-hidden rounded-lg border-2 ${i === photo ? 'border-navy' : 'border-transparent'}`}>
                <img src={im.url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-ink-muted">{imgs.length} photo{imgs.length === 1 ? '' : 's'}</p>
        {imgs.length > 0 && <Button size="sm" variant="accent" className="mt-2 w-full" onClick={brandAll} loading={!!branding}><EyeOff className="h-4 w-4" />{branding || 'Hide all number plates automatically'}</Button>}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">{car.year} {car.make} {car.model} <span className="font-medium text-ink-muted">{car.variant}</span></h2>
            <p className="text-sm text-ink-muted">Submitted {timeAgo(car.created_at)} by {car.seller_name}</p>
          </div>
          <p className="text-xl font-extrabold">{formatINR(car.price)}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
          {[
            ['Kilometres', formatKm(car.km)], ['Fuel', car.fuel], ['Transmission', car.transmission], ['Ownership', ownershipLabel(car.ownership)],
            ['Location', car.city], ['Registered in', `${car.registration_city}${car.registration_year ? `, ${car.registration_year}` : ''}`],
            ['Colour', car.color || '—'], ['Reg. number', priv.loading ? '…' : p?.registration_number || '—'],
            ['Seller phone', priv.loading ? '…' : p?.seller_phone ?? '—'], ['Seller email', priv.loading ? '…' : p?.seller_email ?? '—'],
          ].map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-ink-muted">{k}</dt><dd className="truncate font-medium">{v}</dd></div>)}
        </dl>
        {car.description && <p className="whitespace-pre-line rounded-xl bg-surface p-3 text-sm">{car.description}</p>}
        {imgs.length === 0 && <Alert kind="warning">No photos uploaded. Consider rejecting and asking for photos.</Alert>}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Button onClick={approve} loading={busy && !rejecting}><Check className="h-4 w-4" />Approve and publish</Button>
          <Button variant="danger" onClick={() => setRejecting(true)}><X className="h-4 w-4" />Reject</Button>
          <Link to={`/admin/cars/${car.id}`} className="inline-flex h-11 items-center px-3 text-sm font-semibold text-link">Edit details</Link>
        </div>
      </div>
      <ConfirmDialog open={rejecting} busy={busy} title="Reject this listing?" confirmLabel="Reject listing" onClose={() => setRejecting(false)} onConfirm={reject}
        body="The seller will see this reason in their dashboard and can edit and resubmit.">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Reason
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} className="rounded-lg border border-line-strong p-2.5 font-normal"
            placeholder="e.g. Please upload clear photos of the odometer and the front of the car." />
        </label>
      </ConfirmDialog>
    </article>
  );
}

export default function Approvals() {
  const [page, setPage] = useState(1);
  const list = useAsync(() => listCarsAdmin({ status: 'pending', sort: 'oldest', page }), [page]);
  return (
    <>
      <PageHeader title="Listing approvals" sub="Customer submissions wait here as Pending. Only approved cars appear on the public website." />
      {list.error && <Alert kind="error">{list.error}</Alert>}
      {list.loading && !list.data ? <Spinner /> : list.data?.rows.length === 0 ? (
        <EmptyState title="All caught up" body="No listings are waiting for approval." />
      ) : (
        <div className="flex flex-col gap-4">
          {list.data?.rows.map((c) => <Review key={c.id} car={c} onDone={list.reload} />)}
          <div className="rounded-card border border-line bg-white"><Pagination page={page} total={list.data?.total ?? 0} onPage={setPage} /></div>
        </div>
      )}
    </>
  );
}
