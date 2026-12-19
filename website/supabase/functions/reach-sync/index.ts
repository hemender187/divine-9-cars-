// Sends website subscribers to Hostinger Reach (email marketing).
// Called by a database trigger with { id } whenever someone subscribes. Each call also catches up on
// older subscribers that haven't reached Reach yet (e.g. added before the token was set).
// It only copies subscribers already stored in the database into Reach, so calling it from outside can't add anyone.
// Secrets (Supabase → Edge Functions → Secrets): HOSTINGER_API_TOKEN (required), REACH_PROFILE_UUID (optional).
import { createClient } from 'npm:@supabase/supabase-js@2';

const API = 'https://developers.hostinger.com/api/reach/v1';
type Sub = { id: string; email: string; name: string | null; phone: string | null; source: string };

const NOTE: Record<string, string> = {
  footer: 'Website newsletter (footer)', home: 'Website newsletter (home page)', signup: 'Signed up on divine9cars.com',
  contact: 'Contact form on divine9cars.com', enquiry: 'Car enquiry on divine9cars.com', admin: 'Added by admin',
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const token = (Deno.env.get('HOSTINGER_API_TOKEN') ?? '').replace(/["'\s]/g, '');
  if (!token) return new Response('HOSTINGER_API_TOKEN is not set', { status: 503 });
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' };

  // Which Reach profile (audience) to add contacts to.
  let profile = (Deno.env.get('REACH_PROFILE_UUID') ?? '').trim();
  if (!profile) {
    const r = await fetch(`${API}/profiles`, { headers });
    const body = await r.json().catch(() => null);
    if (!r.ok) return new Response(`Reach profiles: ${r.status} ${JSON.stringify(body)}`, { status: 502 });
    const list = Array.isArray(body) ? body : Array.isArray(body?.data) ? body.data : [];
    profile = list[0]?.uuid ?? list[0]?.id ?? '';
    if (!profile) return new Response(`No Reach profile found: ${JSON.stringify(body)}`, { status: 502 });
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: subs, error } = await db.from('newsletter_subscribers')
    .select('id, email, name, phone, source').is('reach_synced_at', null).order('reach_error', { ascending: true, nullsFirst: true }).order('created_at').limit(25);
  if (error) return new Response(error.message, { status: 500 });

  const results: string[] = [];
  for (const s of (subs ?? []) as Sub[]) {
    // Claim it so two calls never send the same person twice.
    const { data: claimed } = await db.from('newsletter_subscribers').update({ reach_synced_at: new Date().toISOString(), reach_error: null })
      .eq('id', s.id).is('reach_synced_at', null).select('id').maybeSingle();
    if (!claimed) continue;
    const [first, ...rest] = (s.name ?? '').trim().split(/\s+/);
    const digits = (s.phone ?? '').replace(/\D/g, '');
    const phone = digits.length === 10 ? `+91${digits}` : digits.length >= 11 ? `+${digits}` : undefined;
    const payload: Record<string, string> = { email: s.email.trim(), note: NOTE[s.source] ?? 'divine9cars.com' };
    if (first) payload.name = first.slice(0, 60);
    if (rest.length) payload.surname = rest.join(' ').slice(0, 60);
    if (phone) payload.phone = phone;
    const r = await fetch(`${API}/profiles/${profile}/contacts`, { method: 'POST', headers, body: JSON.stringify(payload) });
    const text = await r.text();
    const duplicate = (r.status === 409 || r.status === 422) && /exist|taken|duplicate/i.test(text);
    if (r.ok || duplicate) { results.push(`${s.email}: ok`); continue; }
    await db.from('newsletter_subscribers').update({ reach_synced_at: null, reach_error: `${r.status} ${text}`.slice(0, 500) }).eq('id', s.id);
    results.push(`${s.email}: ${r.status}`);
    if (r.status === 401 || r.status === 403) break; // bad token: stop, try again next time
  }
  return new Response(results.length ? results.join('\n') : 'Nothing to sync', { status: 200 });
});
