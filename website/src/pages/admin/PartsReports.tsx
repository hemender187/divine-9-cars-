import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, EmptyState, Input, Select, Spinner, Textarea } from '@/components/ui';
import { adminDeletePart, adminListParts, adminListReports, adminSavePart, adminSetReportStatus } from '@/api/misc';
import { PART_CATEGORIES } from '@/lib/constants';
import { formatINR, timeAgo } from '@/lib/format';
import { fieldErrors, partSchema } from '@/lib/validation';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import type { CarPart, Report } from '@/lib/types';
import { ConfirmDialog } from './kit';

// Car parts catalogue and listing reports (moved unchanged from the previous admin page).

function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => { setError(''); fn().then(setData).catch((e) => setError(friendlyError(e))); }, [fn]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload };
}

function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <section className="flex flex-col gap-4"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{title}</h1>{action}</div>{children}</section>;
}

const emptyPart = { category_slug: '', name: '', brand: '', compatible_with: '', description: '', price: '', stock_status: 'in_stock', image_url: '', is_active: true };

export function PartsPanel() {
  const { notify } = useApp();
  const { data, error, reload } = useLoad<CarPart[]>(adminListParts);
  const [edit, setEdit] = useState<(typeof emptyPart & { id?: string }) | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [del, setDel] = useState<CarPart | null>(null);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const p = partSchema.safeParse(edit);
    if (!p.success) { setErrs(fieldErrors(p.error)); return; }
    const img = edit.image_url.trim();
    if (img && !/^https:\/\//.test(img)) { setErrs({ image_url: 'Use an https:// image URL' }); return; }
    try { await adminSavePart({ id: edit.id, ...p.data, image_url: img || null, is_active: edit.is_active }); notify('Part saved'); setEdit(null); reload(); }
    catch (er) { notify(friendlyError(er), 'error'); }
  }
  return (
    <Panel title="Car parts" action={<Button size="sm" onClick={() => { setErrs({}); setEdit({ ...emptyPart }); }}>Add part</Button>}>
      {edit && (
        <form onSubmit={save} noValidate className="grid gap-4 rounded-card border border-line bg-white p-5 sm:grid-cols-2">
          <Select label="Category" required value={edit.category_slug} onChange={(e) => setEdit({ ...edit, category_slug: e.target.value })} error={errs.category_slug}><option value="">Select</option>{PART_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select>
          <Input label="Name" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={errs.name} />
          <Input label="Brand" value={edit.brand} onChange={(e) => setEdit({ ...edit, brand: e.target.value })} />
          <Input label="Compatible with" value={edit.compatible_with} onChange={(e) => setEdit({ ...edit, compatible_with: e.target.value })} />
          <Input label="Price (₹)" required inputMode="numeric" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value.replace(/\D/g, '') })} error={errs.price} />
          <Select label="Stock" value={edit.stock_status} onChange={(e) => setEdit({ ...edit, stock_status: e.target.value })}><option value="in_stock">In stock</option><option value="low_stock">Low stock</option><option value="out_of_stock">Out of stock</option><option value="on_request">On request</option></Select>
          <Input label="Image URL" value={edit.image_url} onChange={(e) => setEdit({ ...edit, image_url: e.target.value })} error={errs.image_url} hint="Upload to the part-images bucket and paste its public URL." className="sm:col-span-2" />
          <Textarea label="Description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} className="sm:col-span-2" rows={3} />
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={edit.is_active} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} />Visible in shop</label>
          <div className="flex gap-2 sm:col-span-2"><Button type="submit">Save part</Button><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button></div>
        </form>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      {!data ? <Spinner /> : (
        <div className="overflow-x-auto rounded-card border border-line bg-white">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="text-left text-[13px] text-ink-muted"><th className="p-3">Part</th><th className="p-3">Category</th><th className="p-3">Price</th><th className="p-3">Stock</th><th className="p-3">Status</th><th className="p-3" /></tr></thead>
            <tbody>{data.map((p) => (
              <tr key={p.id} className="border-t border-line">
                <td className="p-3 font-semibold">{p.name} {p.is_demo && <Badge tone="warning">Demo</Badge>}</td>
                <td className="p-3">{PART_CATEGORIES.find((c) => c.slug === p.category_slug)?.name}</td><td className="p-3">{formatINR(p.price)}</td><td className="p-3">{p.stock_status.replace('_', ' ')}</td>
                <td className="p-3">{p.is_active ? <Badge tone="success">Visible</Badge> : <Badge>Hidden</Badge>}</td>
                <td className="p-3 text-right">
                  <Button size="sm" variant="ghost" onClick={() => { setErrs({}); setEdit({ id: p.id, category_slug: p.category_slug, name: p.name, brand: p.brand ?? '', compatible_with: p.compatible_with ?? '', description: p.description, price: String(p.price), stock_status: p.stock_status, image_url: p.image_url ?? '', is_active: p.is_active }); }}>Edit</Button>
                  <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDel(p)}>Delete</Button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <ConfirmDialog open={!!del} title={`Delete ${del?.name}?`} body="The part is removed from the shop permanently." onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await adminDeletePart(del.id); notify('Part deleted'); setDel(null); reload(); } catch (e) { notify(friendlyError(e), 'error'); } }} />
    </Panel>
  );
}

export function ReportsPanel() {
  const { notify } = useApp();
  const { data, error, reload } = useLoad<Report[]>(adminListReports);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;
  return (
    <Panel title="Reports">
      {data.length === 0 ? <EmptyState title="No reports" /> : data.map((r) => (
        <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-line bg-white p-4 text-sm">
          <div>
            <p className="font-semibold">{r.cars ? <Link to={`/cars/${r.cars.id}`} className="text-link">{r.cars.year} {r.cars.make} {r.cars.model}</Link> : 'Listing removed'} · <span className="capitalize">{r.reason.replace('_', ' ')}</span></p>
            {r.details && <p className="text-ink-muted">“{r.details}”</p>}
            <p className="text-[13px] text-ink-muted">{timeAgo(r.created_at)}</p>
          </div>
          <select aria-label="Report status" value={r.status} className="h-9 rounded-lg border border-line-strong px-2" onChange={async (e) => { try { await adminSetReportStatus(r.id, e.target.value as Report['status']); reload(); } catch (er) { notify(friendlyError(er), 'error'); } }}>
            <option value="open">Open</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option>
          </select>
        </div>
      ))}
    </Panel>
  );
}

