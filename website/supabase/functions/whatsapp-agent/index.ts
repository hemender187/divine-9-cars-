// THE DIVINE 9 CARS — own WhatsApp AI agent (Meta WhatsApp Cloud API + Google Gemini).
// Meta calls this URL for every incoming message. It answers in Hindi or English from the live car stock,
// and saves the chat and the lead in the CRM.
// Secrets (Supabase → Edge Functions → Secrets):
//   WA_TOKEN            Meta permanent access token
//   WA_PHONE_NUMBER_ID  the WhatsApp phone number ID from Meta
//   WA_APP_SECRET       the Meta app secret (to check messages really come from Meta)
//   WA_VERIFY_TOKEN     any password you choose, typed again in Meta's webhook setup
//   GEMINI_API_KEY      Google AI Studio key
//   GEMINI_MODEL (optional, default gemini-2.5-flash), WA_GRAPH_VERSION (optional, default v23.0)
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string, d = '') => (Deno.env.get(k) ?? d).trim();
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const SITE = 'https://divine9cars.com';

async function validSignature(raw: string, header: string | null) {
  const secret = env('WA_APP_SECRET');
  if (!secret || !header?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const hex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
  const got = header.slice(7);
  if (got.length !== hex.length) return false;
  let diff = 0; for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

async function sendText(to: string, body: string) {
  const r = await fetch(`https://graph.facebook.com/${env('WA_GRAPH_VERSION', 'v23.0')}/${env('WA_PHONE_NUMBER_ID')}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('WA_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { preview_url: true, body: body.slice(0, 4000) } }),
  });
  if (!r.ok) console.error('WhatsApp send failed', r.status, await r.text());
  return r.ok;
}

const lakh = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Crore` : `₹${(n / 1e5).toFixed(2)} Lakh`);

async function stockText() {
  const { data } = await db.from('cars')
    .select('id, year, make, model, variant, price, km, fuel, transmission, city, ownership')
    .eq('status', 'approved').order('created_at', { ascending: false }).limit(60);
  if (!data?.length) return 'No cars are listed right now.';
  return data.map((c) => `- ${c.year} ${c.make} ${c.model}${c.variant ? ' ' + c.variant : ''} | ${lakh(Number(c.price))} | ${Number(c.km).toLocaleString('en-IN')} km | ${c.fuel} | ${c.transmission} | owner ${c.ownership} | ${c.city} | ${SITE}/cars/${c.id}`).join('\n');
}

const PROMPT = `You are the WhatsApp assistant of THE DIVINE 9 CARS, a trusted luxury pre-owned car business in Karol Bagh, Delhi (website ${SITE}).
Reply in the customer's language: Hindi (Devanagari or Hinglish, as they write) or English. Be warm, short (max 4 short lines) and professional. No emojis except an occasional 🙏 or 🚗.
Rules:
- Only talk about cars in the STOCK list below. Never invent cars, prices, discounts or features. If a car isn't listed, say you'll check and the team will get back.
- Share the car's link from the list when talking about a specific car.
- To book a test drive or showroom visit, ask for their name, preferred day and time. Visits are by appointment.
- If they want to SELL their car, ask make, model, year, km and city, and tell them they can also list it at ${SITE}/sell.
- If they ask for a person, a final price negotiation, loans, or anything you can't answer, say a team member will call them shortly and set wants_human true.
- Never ask for or repeat bank, card, Aadhaar or OTP details.
Return JSON only.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    reply: { type: 'STRING' },
    intent: { type: 'STRING', enum: ['buy', 'sell', 'test_drive', 'other'] },
    customer_name: { type: 'STRING' },
    car_interest: { type: 'STRING' },
    budget_rupees: { type: 'NUMBER' },
    city: { type: 'STRING' },
    wants_human: { type: 'BOOLEAN' },
    summary: { type: 'STRING' },
  },
  required: ['reply', 'intent', 'wants_human', 'summary'],
};

type Ai = { reply: string; intent: string; customer_name?: string; car_interest?: string; budget_rupees?: number; city?: string; wants_human: boolean; summary: string };

async function askAi(history: { direction: string; body: string }[], stock: string): Promise<Ai | null> {
  const contents = history.map((m) => ({ role: m.direction === 'in' ? 'user' : 'model', parts: [{ text: m.body }] }));
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env('GEMINI_MODEL', 'gemini-2.5-flash')}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env('GEMINI_API_KEY') },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: `${PROMPT}\n\nSTOCK (live):\n${stock}` }] },
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 700, responseMimeType: 'application/json', responseSchema: SCHEMA },
    }),
  });
  if (!r.ok) { console.error('Gemini failed', r.status, await r.text()); return null; }
  const j = await r.json();
  try { return JSON.parse(j?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''); } catch { return null; }
}

/** Creates or updates this customer's lead in the CRM. */
async function saveLead(waId: string, name: string | undefined, ai: Ai, enquiryId: string | null) {
  const patch: Record<string, unknown> = {
    interested_in: ai.car_interest?.slice(0, 200) || undefined,
    budget: ai.budget_rupees && ai.budget_rupees > 0 && ai.budget_rupees < 1e9 ? Math.round(ai.budget_rupees) : undefined,
    city: ai.city?.slice(0, 80) || undefined,
  };
  if (ai.intent === 'test_drive') { patch.stage = 'test_drive'; patch.temperature = 'hot'; }
  if (ai.wants_human) { patch.temperature = 'hot'; patch.next_follow_up = new Date().toISOString(); }
  Object.keys(patch).forEach((k) => patch[k] === undefined && delete patch[k]);
  if (enquiryId) {
    const { data } = await db.from('enquiries').select('id, stage').eq('id', enquiryId).maybeSingle();
    if (data && !['won', 'lost'].includes(data.stage)) {
      if (data.stage !== 'new' && patch.stage) delete patch.stage;
      if (Object.keys(patch).length) await db.from('enquiries').update(patch).eq('id', enquiryId);
      return enquiryId;
    }
  }
  const nm = (ai.customer_name || name || 'WhatsApp customer').slice(0, 120).padEnd(2, '.');
  const { data, error } = await db.from('enquiries').insert({
    kind: 'manual', source: 'whatsapp', name: nm, phone: `+${waId}`,
    message: `WhatsApp: ${ai.summary}`.slice(0, 2000), temperature: 'warm', ...patch,
  }).select('id').single();
  if (error) { console.error('lead insert failed', error.message); return null; }
  return data.id as string;
}

async function handle(msg: { from: string; id: string; type: string; text?: { body: string } }, profileName?: string) {
  const waId = msg.from;
  const text = msg.type === 'text' ? (msg.text?.body ?? '').trim() : '';
  // Remember the contact; skip messages already handled (Meta retries).
  await db.from('wa_contacts').upsert({ wa_id: waId, name: profileName ?? null, updated_at: new Date().toISOString() }, { onConflict: 'wa_id', ignoreDuplicates: false });
  const { error: dup } = await db.from('wa_messages').insert({ wa_id: waId, direction: 'in', body: (text || `[${msg.type}]`).slice(0, 4096), meta_id: msg.id });
  if (dup) return; // already seen
  const { data: contact } = await db.from('wa_contacts').select('*').eq('wa_id', waId).single();
  if (/^(stop|unsubscribe|band karo)$/i.test(text)) {
    await db.from('wa_contacts').update({ opted_out: true }).eq('wa_id', waId);
    await sendText(waId, 'You will not get more automatic replies. Send START anytime to chat again. 🙏');
    return;
  }
  if (/^start$/i.test(text)) await db.from('wa_contacts').update({ opted_out: false }).eq('wa_id', waId);
  else if (contact?.opted_out || contact?.human_takeover) return;
  if (!text) { await sendText(waId, 'Please type your message so we can help you. / Kripya apna sawal likh kar bhejein. 🙏'); return; }

  const { data: hist } = await db.from('wa_messages').select('direction, body').eq('wa_id', waId).order('created_at', { ascending: false }).limit(12);
  const ai = await askAi((hist ?? []).reverse(), await stockText());
  const reply = ai?.reply?.trim() || 'Thank you for messaging THE DIVINE 9 CARS. Our team will reply shortly. 🙏';
  if (await sendText(waId, reply)) await db.from('wa_messages').insert({ wa_id: waId, direction: 'out', body: reply.slice(0, 4096) });
  if (!ai) return;
  const enquiryId = await saveLead(waId, profileName, ai, contact?.enquiry_id ?? null);
  if (enquiryId) {
    if (enquiryId !== contact?.enquiry_id) await db.from('wa_contacts').update({ enquiry_id: enquiryId }).eq('wa_id', waId);
    await db.from('enquiry_notes').insert({ enquiry_id: enquiryId, kind: 'whatsapp', author_id: null, body: `Customer: ${text}\nAI: ${reply}`.slice(0, 2000) });
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    // Meta's one-time webhook check.
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && env('WA_VERIFY_TOKEN') && url.searchParams.get('hub.verify_token') === env('WA_VERIFY_TOKEN');
    return ok ? new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 }) : new Response('Forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const raw = await req.text();
  if (!(await validSignature(raw, req.headers.get('x-hub-signature-256')))) return new Response('Bad signature', { status: 401 });
  let body: any; try { body = JSON.parse(raw); } catch { return new Response('Bad JSON', { status: 400 }); }
  const jobs: Promise<unknown>[] = [];
  for (const entry of body?.entry ?? []) for (const ch of entry?.changes ?? []) {
    const v = ch?.value; const names = new Map((v?.contacts ?? []).map((c: any) => [c.wa_id, c.profile?.name]));
    for (const m of v?.messages ?? []) if (/^[0-9]{8,15}$/.test(m?.from ?? '')) jobs.push(handle(m, names.get(m.from) as string | undefined).catch((e) => console.error('handle failed', e)));
  }
  // Answer Meta at once; finish the replies in the background.
  // @ts-ignore EdgeRuntime is provided by Supabase
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(Promise.all(jobs)); else await Promise.all(jobs);
  return new Response('OK', { status: 200 });
});
