// Emails the business when a seller submits a car (or edits a live one) so it can be approved.
// Called by a database trigger with { id }. Sends at most once each time a car enters "pending".
// Uses the same secrets as notify-enquiry: SMTP_USER, SMTP_PASS, NOTIFY_TO (optional).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$/;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  let id = '';
  try { id = String((await req.json())?.id ?? ''); } catch { /* ignore */ }
  if (!UUID.test(id)) return new Response('Bad request', { status: 400 });

  const clean = (v?: string) => (v ?? '').replace(/["'\r\n\t]/g, ' ').trim();
  const user = clean(Deno.env.get('SMTP_USER')).split(/[\s,;]+/)[0] ?? '';
  const pass = (Deno.env.get('SMTP_PASS') ?? '').replace(/[\r\n]+$/g, '');
  if (!EMAIL.test(user) || !pass) return new Response('Email not configured', { status: 503 });
  const notifyTo = clean(Deno.env.get('NOTIFY_TO')).split(/[\s,;]+/).filter((x) => EMAIL.test(x));
  const to = notifyTo.length ? notifyTo : [user];

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: c, error } = await db.from('cars')
    .update({ pending_notified_at: new Date().toISOString() })
    .eq('id', id).eq('status', 'pending').is('pending_notified_at', null)
    .select('id, make, model, variant, year, price, city, km, fuel, transmission, seller_name, approved_at, updated_at')
    .maybeSingle();
  if (error) return new Response(error.message, { status: 500 });
  if (!c) return new Response('Nothing to send', { status: 200 });

  const title = `${c.year} ${c.make} ${c.model}${c.variant ? ` ${c.variant}` : ''}`;
  const isEdit = !!c.approved_at;
  const price = `₹${Number(c.price).toLocaleString('en-IN')}`;
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:560px;color:#1b2340">
    <h2 style="margin:0 0 4px;color:#1E2D5C">${isEdit ? 'Edited listing needs re-approval' : 'New car waiting for approval'}</h2>
    <p style="margin:0 0 16px;color:#667">THE DIVINE 9 CARS</p>
    <table style="border-collapse:collapse;width:100%;font-size:15px">
      <tr><td style="padding:6px 0;color:#667;width:110px">Car</td><td style="padding:6px 0"><b>${esc(title)}</b></td></tr>
      <tr><td style="padding:6px 0;color:#667">Price</td><td style="padding:6px 0">${esc(price)}</td></tr>
      <tr><td style="padding:6px 0;color:#667">Details</td><td style="padding:6px 0">${esc(`${Number(c.km).toLocaleString('en-IN')} km · ${c.fuel} · ${c.transmission} · ${c.city}`)}</td></tr>
      <tr><td style="padding:6px 0;color:#667">Seller</td><td style="padding:6px 0">${esc(c.seller_name || '—')}</td></tr>
    </table>
    <p style="margin-top:18px"><a href="https://divine9cars.com/admin/approvals" style="background:#1E2D5C;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Review and approve</a></p>
    <p style="color:#667;font-size:13px">The car is not visible on the website until you approve it.</p>
  </div>`;
  const client = new SMTPClient({
    connection: { hostname: Deno.env.get('SMTP_HOST') ?? 'smtp.hostinger.com', port: Number(Deno.env.get('SMTP_PORT') ?? 465), tls: true, auth: { username: user, password: pass } },
  });
  try {
    await client.send({
      from: `THE DIVINE 9 CARS <${user}>`, to,
      subject: `${isEdit ? 'Re-approval needed' : 'Approve new car'}: ${title} — ${price}`,
      content: `${isEdit ? 'Edited listing needs re-approval' : 'New car waiting for approval'}\n${title}\n${price}\nReview: https://divine9cars.com/admin/approvals`,
      html,
    });
    await client.close();
  } catch (err) {
    await db.from('cars').update({ pending_notified_at: null }).eq('id', id);
    return new Response(`Send failed: ${(err as Error).message}`, { status: 502 });
  }
  return new Response('Sent', { status: 200 });
});
