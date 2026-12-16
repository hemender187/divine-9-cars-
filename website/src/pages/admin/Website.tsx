import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { ImagePlus, Pencil, Star, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Input, Spinner, Textarea } from '@/components/ui';
import {
  deleteContent, getSiteSettingsAdmin, listBrandLogosAdmin, listCarsAdmin, listContent, removeBrandLogo, removeSiteAsset, saveBrandLogo, saveContent, saveSiteSettings, setCarFeatured, uploadSiteAsset, uploadSiteVideo, removeSiteVideo,
} from '@/api/admin';
import { getBrandLogos, getSiteSettings } from '@/api/site';
import { BrandMark } from '@/components/BrandMark';
import { MAKE_NAMES } from '@/lib/constants';
import { compressImage } from '@/lib/image';
import { formatPrice } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';
import type { Banner, Promo, SiteSettings } from '@/lib/types';
import { Card, ConfirmDialog, PageHeader, SearchBox, useAsync, useDebounced } from './kit';

const TABS = [['home', 'Homepage text'], ['banners', 'Banners'], ['featured', 'Featured cars'], ['promos', 'Promotions'], ['logos', 'Brand logos'], ['contact', 'Contact & social']] as const;
type Tab = (typeof TABS)[number][0];

// ---------- settings form (homepage text, contact, social) ----------
function SettingsForm({ fields }: { fields: 'home' | 'contact' }) {
  const { notify } = useApp();
  const s = useAsync(getSiteSettingsAdmin, []);
  const [f, setF] = useState<SiteSettings | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (s.data) setF(s.data); }, [s.data]);
  if (s.error) return <Alert kind="error">{s.error}</Alert>;
  if (!f) return <Spinner />;
  const v = (k: keyof SiteSettings) => (f[k] as string | null) ?? '';
  const set = (k: keyof SiteSettings) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const soc = (k: keyof SiteSettings['social']) => f.social?.[k] ?? '';

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    const er: Record<string, string> = {};
    const phoneOk = (p: string) => !p || /^\+?[0-9 ]{10,16}$/.test(p);
    if (!phoneOk(v('contact_phone'))) er.contact_phone = 'Digits only, e.g. +91 98765 43210';
    if (!phoneOk(v('contact_whatsapp'))) er.contact_whatsapp = 'Digits only, e.g. +91 98765 43210';
    if (v('contact_email') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('contact_email'))) er.contact_email = 'Enter a valid email';
    for (const k of ['facebook', 'instagram', 'youtube', 'x', 'linkedin'] as const) if (soc(k) && !/^https:\/\//.test(soc(k))) er[k] = 'Must start with https://';
    setErrs(er);
    if (Object.keys(er).length) return;
    const clean = (x: string) => x.trim() || null;
    const patch: Partial<SiteSettings> = fields === 'home'
      ? { hero_title: clean(v('hero_title')), hero_subtitle: clean(v('hero_subtitle')), announcement: clean(v('announcement')), about_text: clean(v('about_text')), require_login: !!f.require_login }
      : { contact_phone: clean(v('contact_phone')), contact_whatsapp: clean(v('contact_whatsapp')), contact_email: clean(v('contact_email')), contact_address: clean(v('contact_address')),
          business_hours: clean(v('business_hours')), social: Object.fromEntries(Object.entries(f.social ?? {}).filter(([, x]) => x?.trim())) };
    setSaving(true);
    try { await saveSiteSettings(patch); await getSiteSettings(true); notify('Saved. The website now shows the new content.'); }
    catch (x) { notify(friendlyError(x), 'error'); } finally { setSaving(false); }
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      {fields === 'home' ? (
        <Card title="Homepage text">
          <p className="-mt-2 mb-4 text-sm text-ink-muted">Leave a field empty to use the website’s built-in text.</p>
          <div className="grid gap-4">
            <Input label="Hero headline" maxLength={120} value={v('hero_title')} onChange={set('hero_title')} placeholder="Your Next Car Is Just Around the Corner" />
            <Textarea label="Hero sub-heading" maxLength={300} rows={2} value={v('hero_subtitle')} onChange={set('hero_subtitle')} />
            <HeroVideoField f={f} setF={setF} />
            <HeroImageField f={f} setF={setF} />
            <Input label="Announcement bar" maxLength={200} value={v('announcement')} onChange={set('announcement')} hint="A one-line message at the very top of every page. Leave empty to hide." />
            <Textarea label="About us text" maxLength={4000} rows={6} value={v('about_text')} onChange={set('about_text')} hint="Shown on the About page." />
            <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4">
              <input type="checkbox" className="mt-1" checked={!!f.require_login} onChange={(e) => setF({ ...f, require_login: e.target.checked })} />
              <span><span className="block font-semibold">Ask visitors to sign up before browsing</span>
                <span className="block text-sm text-ink-muted">Shows a sign-up popup to everyone who is not logged in. Turn off to let anyone browse (better for Google search results).</span></span>
            </label>
          </div>
        </Card>
      ) : (
        <>
          <Card title="Contact information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Phone" inputMode="tel" value={v('contact_phone')} onChange={set('contact_phone')} error={errs.contact_phone} />
              <Input label="WhatsApp" inputMode="tel" value={v('contact_whatsapp')} onChange={set('contact_whatsapp')} error={errs.contact_whatsapp} />
              <Input label="Email" type="email" value={v('contact_email')} onChange={set('contact_email')} error={errs.contact_email} />
              <Input label="Business hours" maxLength={120} value={v('business_hours')} onChange={set('business_hours')} placeholder="Mon–Sat, 10 am – 7 pm" />
              <Textarea label="Address" className="sm:col-span-2" rows={2} maxLength={300} value={v('contact_address')} onChange={set('contact_address')} />
            </div>
          </Card>
          <Card title="Social media links">
            <div className="grid gap-4 sm:grid-cols-2">
              {(['facebook', 'instagram', 'youtube', 'x', 'linkedin'] as const).map((k) => (
                <Input key={k} label={k === 'x' ? 'X (Twitter)' : k[0].toUpperCase() + k.slice(1)} type="url" placeholder="https://" value={soc(k)} error={errs[k]}
                  onChange={(e) => setF({ ...f, social: { ...f.social, [k]: e.target.value } })} />
              ))}
            </div>
          </Card>
        </>
      )}
      <div><Button type="submit" loading={saving}>Save changes</Button></div>
    </form>
  );
}

// ---------- hero background video (saved immediately) ----------
function HeroVideoField({ f, setF }: { f: SiteSettings; setF: (v: SiteSettings) => void }) {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    if (!/^video\/(mp4|webm)$/.test(file.type)) { notify('Choose an MP4 or WebM video', 'error'); return; }
    if (file.size > 20 * 1024 * 1024) { notify('Video is too big. Keep it under 20 MB (10–20 seconds is ideal).', 'error'); return; }
    setBusy(true);
    try {
      const up = await uploadSiteVideo(file);
      await saveSiteSettings({ hero_video_url: up.url, hero_video_path: up.path });
      if (f.hero_video_path) await removeSiteVideo(f.hero_video_path);
      setF({ ...f, hero_video_url: up.url, hero_video_path: up.path });
      await getSiteSettings(true);
      notify('Homepage video updated.');
    } catch (x) { notify(friendlyError(x), 'error'); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  async function remove() {
    setBusy(true);
    try {
      await saveSiteSettings({ hero_video_url: null, hero_video_path: null });
      if (f.hero_video_path) await removeSiteVideo(f.hero_video_path);
      setF({ ...f, hero_video_url: null, hero_video_path: null });
      await getSiteSettings(true);
      notify('Video removed.');
    } catch (x) { notify(friendlyError(x), 'error'); } finally { setBusy(false); }
  }
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="font-semibold">Homepage background video</p>
      <p className="mb-3 text-sm text-ink-muted">Plays silently behind the top section, like a car driving. Use a wide MP4 (landscape), 10–20 seconds, under 20 MB, that you own or have a licence for (e.g. free videos from Pexels). When a video is set, the car box on the right is hidden so the video shows fully.</p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid aspect-video w-56 place-items-center overflow-hidden rounded-lg border border-line bg-navy text-xs text-white/70">
          {f.hero_video_url ? <video src={f.hero_video_url} muted loop autoPlay playsInline className="h-full w-full object-cover" /> : 'No video yet'}
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="video/mp4,video/webm" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
          <Button type="button" loading={busy} onClick={() => input.current?.click()}><ImagePlus className="h-4 w-4" /> {f.hero_video_url ? 'Change video' : 'Upload video'}</Button>
          {f.hero_video_url && <Button type="button" variant="outline" disabled={busy} onClick={() => void remove()}><Trash2 className="h-4 w-4" /> Remove</Button>}
        </div>
      </div>
      {busy && <p className="mt-2 text-sm text-ink-muted">Uploading… this can take a minute for bigger videos.</p>}
    </div>
  );
}

// ---------- hero car photo (saved immediately) ----------
function HeroImageField({ f, setF }: { f: SiteSettings; setF: (v: SiteSettings) => void }) {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { notify('Choose a JPG, PNG or WebP photo', 'error'); return; }
    setBusy(true);
    try {
      const up = await uploadSiteAsset(await compressImage(file, 2000, 0.85), 'hero');
      await saveSiteSettings({ hero_image_url: up.url, hero_image_path: up.path });
      if (f.hero_image_path) await removeSiteAsset(f.hero_image_path);
      setF({ ...f, hero_image_url: up.url, hero_image_path: up.path });
      await getSiteSettings(true);
      notify('Homepage car photo updated.');
    } catch (x) { notify(friendlyError(x), 'error'); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  async function remove() {
    setBusy(true);
    try {
      await saveSiteSettings({ hero_image_url: null, hero_image_path: null });
      if (f.hero_image_path) await removeSiteAsset(f.hero_image_path);
      setF({ ...f, hero_image_url: null, hero_image_path: null });
      await getSiteSettings(true);
      notify('Photo removed. The car drawing is shown again.');
    } catch (x) { notify(friendlyError(x), 'error'); } finally { setBusy(false); }
  }
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="font-semibold">Homepage car photo</p>
      <p className="mb-3 text-sm text-ink-muted">Shown in the big box on the right of the homepage (desktop). Use a wide photo, e.g. 1600 × 1200. Without a photo, a car drawing is shown.</p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid aspect-[4/3] w-48 place-items-center overflow-hidden rounded-lg border border-line bg-navy text-xs text-white/70">
          {f.hero_image_url ? <img src={f.hero_image_url} alt="" className="h-full w-full object-cover" /> : 'No photo yet'}
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
          <Button type="button" loading={busy} onClick={() => input.current?.click()}><ImagePlus className="h-4 w-4" /> {f.hero_image_url ? 'Change photo' : 'Upload photo'}</Button>
          {f.hero_image_url && <Button type="button" variant="outline" disabled={busy} onClick={() => void remove()}><Trash2 className="h-4 w-4" /> Remove</Button>}
        </div>
      </div>
    </div>
  );
}

// ---------- banners & promotions ----------
type Item = (Banner | Promo) & { body?: string | null; subtitle?: string | null };
interface Draft { id?: string; title: string; text: string; cta_label: string; cta_url: string; sort_order: string; is_active: boolean; starts_at: string; ends_at: string; image_url: string | null; storage_path: string | null }

function ContentManager({ table }: { table: 'homepage_banners' | 'promo_sections' }) {
  const { notify } = useApp();
  const isBanner = table === 'homepage_banners';
  const list = useAsync(() => listContent<Item>(table), [table]);
  const [d, setD] = useState<Draft | null>(null);
  const [file, setFile] = useState<{ file: File; preview: string } | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<Item | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const label = isBanner ? 'banner' : 'promotion';

  function open(it?: Item) {
    setErrs({}); setFile(null);
    const b = it as Banner | undefined;
    setD(it ? { id: it.id, title: it.title, text: (isBanner ? it.subtitle : it.body) ?? '', cta_label: it.cta_label ?? '', cta_url: it.cta_url ?? '', sort_order: String(it.sort_order),
      is_active: it.is_active, starts_at: b?.starts_at?.slice(0, 16) ?? '', ends_at: b?.ends_at?.slice(0, 16) ?? '', image_url: it.image_url, storage_path: it.storage_path }
      : { title: '', text: '', cta_label: '', cta_url: '', sort_order: String(list.data?.length ?? 0), is_active: true, starts_at: '', ends_at: '', image_url: null, storage_path: null });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!d) return;
    const er: Record<string, string> = {};
    if (d.title.trim().length < 2) er.title = 'Enter a title';
    if (d.cta_url && !/^(\/|https:\/\/)/.test(d.cta_url)) er.cta_url = 'Use a site path like /cars or a full https:// link';
    if (d.cta_url && !d.cta_label.trim()) er.cta_label = 'Add button text for the link';
    if (d.starts_at && d.ends_at && d.ends_at <= d.starts_at) er.ends_at = 'End must be after start';
    setErrs(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    let uploaded: { path: string; url: string } | null = null;
    try {
      if (file) uploaded = await uploadSiteAsset(await compressImage(file.file, 2400, 0.85), isBanner ? 'banners' : 'promos');
      const row: Record<string, unknown> = {
        id: d.id, title: d.title.trim(), cta_label: d.cta_label.trim() || null, cta_url: d.cta_url.trim() || null,
        sort_order: Number(d.sort_order) || 0, is_active: d.is_active,
        image_url: uploaded?.url ?? d.image_url, storage_path: uploaded?.path ?? d.storage_path,
        [isBanner ? 'subtitle' : 'body']: d.text.trim() || null,
      };
      if (isBanner) { row.starts_at = d.starts_at ? new Date(d.starts_at).toISOString() : null; row.ends_at = d.ends_at ? new Date(d.ends_at).toISOString() : null; }
      await saveContent(table, row);
      if (uploaded && d.storage_path) await removeSiteAsset(d.storage_path);
      notify(`${isBanner ? 'Banner' : 'Promotion'} saved`); setD(null); setFile(null); list.reload();
    } catch (x) {
      if (uploaded) await removeSiteAsset(uploaded.path);
      notify(friendlyError(x), 'error');
    } finally { setSaving(false); }
  }

  const img = file?.preview ?? d?.image_url;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-between gap-3">
        <p className="text-sm text-ink-muted">{isBanner ? 'Banners rotate at the top of the homepage, below the main search. Schedule them with start and end dates.' : 'Promotional blocks appear on the homepage below the car listings.'}</p>
        <Button size="sm" onClick={() => open()}>Add {label}</Button>
      </div>
      {d && (
        <Card title={d.id ? `Edit ${label}` : `New ${label}`}>
          <form onSubmit={save} noValidate className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <div>
              <div className="aspect-[16/9] overflow-hidden rounded-xl border border-dashed border-line-strong bg-surface-sunken">
                {img ? <img src={img} alt="Preview" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-sm text-ink-muted">No image</div>}
              </div>
              <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choose image"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile({ file: f, preview: URL.createObjectURL(f) }); }} />
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="outline" onClick={() => input.current?.click()}><ImagePlus className="h-4 w-4" />{img ? 'Replace image' : 'Upload image'}</Button>
                {img && <Button size="sm" variant="ghost" onClick={() => { setFile(null); setD({ ...d, image_url: null }); }}>Remove</Button>}
              </div>
              <p className="mt-1 text-xs text-ink-muted">Wide image, at least 1600 × 600. JPG, PNG or WebP. Previewed here before you save.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Title" required className="sm:col-span-2" maxLength={120} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} error={errs.title} />
              <Textarea label={isBanner ? 'Subtitle' : 'Text'} className="sm:col-span-2" rows={2} maxLength={isBanner ? 300 : 1000} value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} />
              <Input label="Button text" maxLength={40} value={d.cta_label} onChange={(e) => setD({ ...d, cta_label: e.target.value })} error={errs.cta_label} />
              <Input label="Button link" placeholder="/cars?minPrice=5000000" value={d.cta_url} onChange={(e) => setD({ ...d, cta_url: e.target.value })} error={errs.cta_url} />
              {isBanner && <>
                <Input label="Show from" type="datetime-local" value={d.starts_at} onChange={(e) => setD({ ...d, starts_at: e.target.value })} />
                <Input label="Show until" type="datetime-local" value={d.ends_at} onChange={(e) => setD({ ...d, ends_at: e.target.value })} error={errs.ends_at} />
              </>}
              <Input label="Display order" inputMode="numeric" value={d.sort_order} onChange={(e) => setD({ ...d, sort_order: e.target.value.replace(/[^\d-]/g, '') })} />
              <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold"><input type="checkbox" checked={d.is_active} onChange={(e) => setD({ ...d, is_active: e.target.checked })} />Visible on website</label>
              <div className="flex gap-2 sm:col-span-2"><Button type="submit" loading={saving}>Save {label}</Button><Button variant="ghost" onClick={() => setD(null)}>Cancel</Button></div>
            </div>
          </form>
        </Card>
      )}
      {list.error && <Alert kind="error">{list.error}</Alert>}
      {!list.data ? <Spinner /> : list.data.length === 0 ? <p className="rounded-card border border-dashed border-line-strong bg-white p-8 text-center text-sm text-ink-muted">No {label}s yet.</p> : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.data.map((it) => {
            const b = it as Banner;
            const scheduled = isBanner && ((b.starts_at && Date.parse(b.starts_at) > Date.now()) || (b.ends_at && Date.parse(b.ends_at) <= Date.now()));
            return (
              <li key={it.id} className="overflow-hidden rounded-card border border-line bg-white">
                <div className="aspect-[16/9] bg-surface-sunken">{it.image_url && <img src={it.image_url} alt="" className="h-full w-full object-cover" />}</div>
                <div className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{it.title}</p>
                    {!it.is_active ? <Badge>Hidden</Badge> : scheduled ? <Badge tone="warning">Not live now</Badge> : <Badge tone="success">Live</Badge>}
                  </div>
                  {isBanner && (b.starts_at || b.ends_at) && <p className="text-xs text-ink-muted">{b.starts_at ? new Date(b.starts_at).toLocaleString('en-IN') : 'Now'} → {b.ends_at ? new Date(b.ends_at).toLocaleString('en-IN') : 'no end'}</p>}
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => open(it)}><Pencil className="h-4 w-4" />Edit</Button>
                    <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDel(it)}><Trash2 className="h-4 w-4" />Delete</Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog open={!!del} title={`Delete “${del?.title}”?`} body="It disappears from the website immediately." onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await deleteContent(table, del); notify('Deleted'); setDel(null); list.reload(); } catch (e) { notify(friendlyError(e), 'error'); } }} />
    </div>
  );
}

// ---------- featured cars ----------
function Featured() {
  const { notify } = useApp();
  const featured = useAsync(() => listCarsAdmin({ featured: true, status: 'approved' }), []);
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const results = useAsync(() => dq.trim() ? listCarsAdmin({ q: dq, status: 'approved' }) : Promise.resolve({ rows: [], total: 0 }), [dq]);
  async function toggle(id: string, on: boolean) {
    try { await setCarFeatured(id, on); notify(on ? 'Added to homepage' : 'Removed from homepage'); featured.reload(); results.reload(); }
    catch (e) { notify(friendlyError(e), 'error'); }
  }
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title={`On the homepage (${featured.data?.total ?? 0})`}>
        <p className="-mt-2 mb-3 text-sm text-ink-muted">Only live cars are shown. The homepage displays up to 8, newest approval first.</p>
        {featured.error && <Alert kind="error">{featured.error}</Alert>}
        {!featured.data ? <Spinner /> : featured.data.rows.length === 0 ? <p className="text-sm text-ink-muted">No featured cars yet. Search on the right to add some.</p> : (
          <ul className="flex flex-col divide-y divide-line">
            {featured.data.rows.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span><Link to={`/admin/cars/${c.id}`} className="font-semibold hover:text-link">{c.year} {c.make} {c.model}</Link> · {formatPrice(c.price)}</span>
                <Button size="sm" variant="ghost" onClick={() => toggle(c.id, false)}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Add a car">
        <SearchBox value={q} onChange={setQ} placeholder="Search live cars by make or model" />
        <ul className="mt-3 flex flex-col divide-y divide-line">
          {results.data?.rows.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span>{c.year} {c.make} {c.model} · {formatPrice(c.price)}</span>
              {c.is_featured ? <Badge tone="navy">Featured</Badge> : <Button size="sm" variant="outline" onClick={() => toggle(c.id, true)}><Star className="h-4 w-4" />Feature</Button>}
            </li>
          ))}
          {dq && results.data?.rows.length === 0 && <li className="py-2 text-sm text-ink-muted">No live cars match.</li>}
        </ul>
      </Card>
    </div>
  );
}

// ---------- brand logos ----------
function BrandLogos() {
  const { notify } = useApp();
  const list = useAsync(listBrandLogosAdmin, []);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [del, setDel] = useState<{ make: string; storage_path: string | null } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<string>('');
  const byMake = Object.fromEntries((list.data ?? []).map((r) => [r.make, r]));
  const makes = [...MAKE_NAMES].sort().filter((m) => m.toLowerCase().includes(q.toLowerCase()));
  const done = (list.data ?? []).length;

  async function onFile(f: File | undefined) {
    const make = target.current;
    if (input.current) input.current.value = '';
    if (!f || !make) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { notify('Use a PNG, JPG or WebP image (PNG with a transparent background looks best)', 'error'); return; }
    if (f.size > 2 * 1024 * 1024) { notify('Logo must be under 2 MB', 'error'); return; }
    setBusy(make);
    try {
      await saveBrandLogo(make, await compressImage(f, 400, 0.9), byMake[make]?.storage_path ?? null);
      await getBrandLogos(true);
      notify(`${make} logo saved`); list.reload();
    } catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(null); }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-muted">Upload each brand's official logo (square PNG with a transparent background works best, at least 200 × 200). It replaces the two-letter initials on the Brands page. {done} of {MAKE_NAMES.length} brands have a logo.</p>
      <Alert kind="warning">Car brand logos are trademarks of their makers. Use files from the brand's official media or press kit, as a dealer showing the brands you sell.</Alert>
      <SearchBox value={q} onChange={setQ} placeholder="Find a brand" />
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Choose logo" onChange={(e) => void onFile(e.target.files?.[0])} />
      {list.error && <Alert kind="error">{list.error}</Alert>}
      {!list.data ? <Spinner /> : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {makes.map((m) => {
            const row = byMake[m];
            return (
              <li key={m} className="flex items-center gap-3 rounded-card border border-line bg-white p-3">
                <BrandMark make={m} logo={row?.logo_url} />
                <span className="min-w-0 flex-1 truncate font-semibold">{m}</span>
                <Button size="sm" variant="outline" loading={busy === m} onClick={() => { target.current = m; input.current?.click(); }}>
                  <ImagePlus className="h-4 w-4" />{row ? 'Replace' : 'Upload'}
                </Button>
                {row && <Button size="sm" variant="ghost" className="text-danger" aria-label={`Remove ${m} logo`} onClick={() => setDel({ make: m, storage_path: row.storage_path })}><Trash2 className="h-4 w-4" /></Button>}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog open={!!del} title={`Remove the ${del?.make} logo?`} body="The Brands page will show the initials again." confirmLabel="Remove" onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await removeBrandLogo(del.make, del.storage_path); await getBrandLogos(true); notify('Logo removed'); setDel(null); list.reload(); } catch (e) { notify(friendlyError(e), 'error'); } }} />
    </div>
  );
}

export default function Website() {
  const [tab, setTab] = useState<Tab>('home');
  return (
    <>
      <PageHeader title="Website" sub="Changes here appear on the public website straight away." action={<a href="/" target="_blank" rel="noreferrer" className="text-sm font-semibold text-link">Open website ↗</a>} />
      <div role="tablist" aria-label="Website sections" className="mb-6 flex gap-1 overflow-x-auto rounded-xl bg-surface-sunken p-1">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={clsx('h-9 flex-none rounded-lg px-4 text-sm font-semibold', tab === k ? 'bg-white shadow-card' : 'text-ink-muted hover:text-ink')}>{l}</button>
        ))}
      </div>
      {tab === 'home' && <SettingsForm fields="home" />}
      {tab === 'contact' && <SettingsForm fields="contact" />}
      {tab === 'banners' && <ContentManager table="homepage_banners" />}
      {tab === 'promos' && <ContentManager table="promo_sections" />}
      {tab === 'featured' && <Featured />}
      {tab === 'logos' && <BrandLogos />}
    </>
  );
}
