// Emails the business about every new enquiry (contact form, car enquiry, test drive, parts).
// Called by a database trigger with { id }. It re-reads the enquiry itself and sends at most once,
// only for enquiries created in the last 10 minutes, so calling it from outside can't spam anyone.
// Secrets (Supabase → Edge Functions → Secrets): SMTP_USER, SMTP_PASS, NOTIFY_TO (optional, defaults to SMTP_USER),
// optional SMTP_HOST (default smtp.hostinger.com) and SMTP_PORT (default 465).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  let id = '';
  try { id = String((await req.json())?.id ?? ''); } catch { /* ignore */ }
  if (!UUID.test(id)) return new Response('Bad request', { status: 400 });

  const EMAIL = /^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$/;
  // Values pasted into the dashboard can carry spaces, quotes or line breaks: clean them.
  const clean = (v?: string) => (v ?? '').replace(/["'\r\n\t]/g, ' ').trim();
  const user = clean(Deno.env.get('SMTP_USER')).split(/[\s,;]+/)[0] ?? '';
  const pass = (Deno.env.get('SMTP_PASS') ?? '').replace(/[\r\n]+$/g, '');
  if (!EMAIL.test(user) || !pass) return new Response(`Email not configured (SMTP_USER ${EMAIL.test(user) ? 'ok' : 'invalid'}, SMTP_PASS ${pass ? 'set' : 'missing'})`, { status: 503 });
  const notifyTo = clean(Deno.env.get('NOTIFY_TO')).split(/[\s,;]+/).filter((x) => EMAIL.test(x));
  const to = notifyTo.length ? notifyTo : [user];

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  // Claim the enquiry: only one email per enquiry, only while it is fresh.
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: e, error } = await db.from('enquiries')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', id).is('notified_at', null).gte('created_at', since)
    .select('id, kind, name, phone, email, message, items, created_at, cars(year, make, model, price)')
    .maybeSingle();
  if (error) return new Response(error.message, { status: 500 });
  if (!e) return new Response('Nothing to send', { status: 200 });

  const car = (e as { cars?: { year: number; make: string; model: string; price: number } | null }).cars;
  const what = e.kind === 'contact' ? 'Contact form message'
    : e.kind === 'parts' ? 'Parts enquiry'
    : /^test drive request/i.test(e.message ?? '') ? 'Test drive request' : 'Car enquiry';
  const carLine = car ? `${car.year} ${car.make} ${car.model} — ₹${Number(car.price).toLocaleString('en-IN')}` : '';
  const when = new Date(e.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  const phone = String(e.phone ?? '').replace(/\D/g, '');
  const wa = phone ? `https://wa.me/${phone.length === 10 ? '91' + phone : phone}` : '';

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:560px;color:#1b2340">
    <h2 style="margin:0 0 4px;color:#1E2D5C">New ${esc(what)}</h2>
    <p style="margin:0 0 16px;color:#667">THE DIVINE 9 CARS · ${esc(when)}</p>
    <table style="border-collapse:collapse;width:100%;font-size:15px">
      <tr><td style="padding:6px 0;color:#667;width:110px">Name</td><td style="padding:6px 0"><b>${esc(e.name)}</b></td></tr>
      <tr><td style="padding:6px 0;color:#667">Phone</td><td style="padding:6px 0"><a href="tel:${esc(e.phone)}">${esc(e.phone)}</a>${wa ? ` · <a href="${wa}">WhatsApp</a>` : ''}</td></tr>
      ${e.email ? `<tr><td style="padding:6px 0;color:#667">Email</td><td style="padding:6px 0"><a href="mailto:${esc(e.email)}">${esc(e.email)}</a></td></tr>` : ''}
      ${carLine ? `<tr><td style="padding:6px 0;color:#667">Car</td><td style="padding:6px 0">${esc(carLine)}</td></tr>` : ''}
    </table>
    <p style="margin:16px 0 4px;color:#667">Message</p>
    <div style="white-space:pre-wrap;background:#f4f6fb;border-radius:10px;padding:12px">${esc(e.message || '—')}</div>
    <p style="margin-top:18px"><a href="https://divine9cars.com/admin/enquiries" style="background:#1E2D5C;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Open in Admin</a></p>
  </div>`;

  const client = new SMTPClient({
    connection: { hostname: Deno.env.get('SMTP_HOST') ?? 'smtp.hostinger.com', port: Number(Deno.env.get('SMTP_PORT') ?? 465), tls: true, auth: { username: user, password: pass } },
  });
  try {
    await client.send({
      from: `THE DIVINE 9 CARS <${user}>`,
      to,
      ...(e.email && EMAIL.test(e.email) ? { replyTo: e.email } : {}),
      subject: `New ${what}: ${e.name}${carLine ? ` — ${car!.make} ${car!.model}` : ''}`,
      content: `New ${what}\nName: ${e.name}\nPhone: ${e.phone}\n${e.email ? `Email: ${e.email}\n` : ''}${carLine ? `Car: ${carLine}\n` : ''}\n${e.message}`,
      html,
    });
    await client.close();
  } catch (err) {
    await db.from('enquiries').update({ notified_at: null }).eq('id', id); // allow a retry
    return new Response(`Send failed: ${(err as Error).message}`, { status: 502 });
  }
  return new Response('Sent', { status: 200 });
});
