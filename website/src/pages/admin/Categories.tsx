import { useState, type FormEvent } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Input, Spinner, Textarea } from '@/components/ui';
import { deletePriceCategory, listPriceCategoriesAdmin, savePriceCategory } from '@/api/admin';
import { categoryHref } from '@/api/site';
import { formatPrice, slugify } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import type { PriceCategory } from '@/lib/types';
import { Card, ConfirmDialog, PageHeader, TableShell, td, th, useAsync } from './kit';

type Draft = { id?: number; name: string; description: string; min_lakh: string; max_lakh: string; sort_order: string; is_active: boolean };
const toDraft = (c?: PriceCategory): Draft => c
  ? { id: c.id, name: c.name, description: c.description ?? '', min_lakh: String(c.min_price / 1e5), max_lakh: c.max_price ? String(c.max_price / 1e5) : '', sort_order: String(c.sort_order), is_active: c.is_active }
  : { name: '', description: '', min_lakh: '', max_lakh: '', sort_order: '0', is_active: true };

export default function Categories() {
  const { notify } = useApp();
  const list = useAsync(listPriceCategoriesAdmin, []);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<PriceCategory | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const er: Record<string, string> = {};
    const min = Number(edit.min_lakh), max = edit.max_lakh === '' ? null : Number(edit.max_lakh);
    if (edit.name.trim().length < 2) er.name = 'Enter a name';
    if (!Number.isFinite(min) || min < 0) er.min_lakh = 'Enter a minimum in lakh';
    if (max !== null && (!Number.isFinite(max) || max <= min)) er.max_lakh = 'Maximum must be above the minimum (or leave empty for “and above”)';
    setErrs(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    try {
      await savePriceCategory({ id: edit.id, name: edit.name.trim(), slug: slugify(edit.name), description: edit.description.trim() || null,
        min_price: Math.round(min * 1e5), max_price: max === null ? null : Math.round(max * 1e5), sort_order: Number(edit.sort_order) || 0, is_active: edit.is_active });
      notify('Category saved'); setEdit(null); list.reload();
    } catch (x) { notify(friendlyError(x), 'error'); } finally { setSaving(false); }
  }

  const overlaps = (list.data ?? []).filter((a) => a.is_active).some((a, i, arr) => arr.some((b, j) => j !== i && b.is_active &&
    a.min_price < (b.max_price ?? Infinity) && b.min_price < (a.max_price ?? Infinity)));

  return (
    <>
      <PageHeader title="Price categories" sub="Shown on the homepage as “Shop by category” and used to filter inventory."
        action={<Button onClick={() => { setErrs({}); setEdit(toDraft()); }}>Add category</Button>} />
      {overlaps && <Alert kind="warning" className="mb-4">Some active categories have overlapping price ranges. A car may appear in more than one.</Alert>}
      {edit && (
        <Card title={edit.id ? 'Edit category' : 'New category'} className="mb-6">
          <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input label="Name" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={errs.name} />
            <Input label="Minimum price (₹ lakh)" required inputMode="decimal" value={edit.min_lakh} onChange={(e) => setEdit({ ...edit, min_lakh: e.target.value })} error={errs.min_lakh} />
            <Input label="Maximum price (₹ lakh)" inputMode="decimal" value={edit.max_lakh} onChange={(e) => setEdit({ ...edit, max_lakh: e.target.value })} error={errs.max_lakh} hint="Leave empty for “and above”" />
            <Input label="Display order" inputMode="numeric" value={edit.sort_order} onChange={(e) => setEdit({ ...edit, sort_order: e.target.value.replace(/[^\d-]/g, '') })} />
            <Textarea label="Short description" className="sm:col-span-2 lg:col-span-3" rows={2} value={edit.description} maxLength={300} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
            <label className="flex items-center gap-2 self-center text-sm font-semibold"><input type="checkbox" checked={edit.is_active} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} />Show on website</label>
            <div className="flex gap-2 sm:col-span-2 lg:col-span-4"><Button type="submit" loading={saving}>Save category</Button><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button></div>
          </form>
        </Card>
      )}
      <div className="rounded-card border border-line bg-white">
        {list.error && <Alert kind="error" className="m-4">{list.error}</Alert>}
        {!list.data ? <Spinner /> : (
          <TableShell minWidth={640}>
            <thead><tr><th className={th}>Category</th><th className={th}>Price range</th><th className={th}>Status</th><th className={`${th} text-right`}>Actions</th></tr></thead>
            <tbody>
              {list.data.length === 0 && <tr><td colSpan={4} className="px-4 py-10 text-center text-ink-muted">No categories yet.</td></tr>}
              {list.data.map((c) => (
                <tr key={c.id} className="border-t border-line">
                  <td className={td}><p className="font-semibold">{c.name}</p>{c.description && <p className="text-xs text-ink-muted">{c.description}</p>}</td>
                  <td className={td}>{formatPrice(c.min_price)} – {c.max_price ? formatPrice(c.max_price) : 'and above'}</td>
                  <td className={td}>{c.is_active ? <Badge tone="success">Visible</Badge> : <Badge>Hidden</Badge>}</td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    <a href={categoryHref(c)} target="_blank" rel="noreferrer" className="mr-2 text-sm font-semibold text-link">View cars</a>
                    <Button size="sm" variant="ghost" aria-label={`Edit ${c.name}`} onClick={() => { setErrs({}); setEdit(toDraft(c)); }}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" className="text-danger" aria-label={`Delete ${c.name}`} onClick={() => setDel(c)}><Trash2 className="h-4 w-4" /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </div>
      <ConfirmDialog open={!!del} title={`Delete “${del?.name}”?`} body="Cars are not affected; only the category is removed from the website." onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await deletePriceCategory(del.id); notify('Category deleted'); setDel(null); list.reload(); } catch (e) { notify(friendlyError(e), 'error'); } }} />
    </>
  );
}
