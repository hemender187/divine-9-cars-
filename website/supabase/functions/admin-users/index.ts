// Supabase Edge Function: privileged account actions for the Control Room.
// The service-role key is injected by Supabase on the server and never reaches the browser.
// Every request is checked: the caller must be signed in, active, and an admin (or super admin).
//
// Actions:
//   suspend / reactivate  { user_id, reason? }  admin (staff targets need super admin)
//   delete                { user_id }           admin, customers only
//   reset_password        { user_id }           admin
//   invite                { email, role }       super admin
//
// Deploy:  supabase functions deploy admin-users
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const STAFF = ['editor', 'admin', 'super_admin'];
const ROLES = ['user', ...STAFF];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const authHeader = req.headers.get('Authorization') ?? '';

  // Client acting as the caller: RLS and database triggers apply to everything it does.
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const admin = createClient(url, service, { auth: { persistSession: false } });

  const { data: { user }, error: authErr } = await asCaller.auth.getUser();
  if (authErr || !user) return json({ error: 'Please sign in again.' }, 401);

  const { data: me } = await admin.from('profiles').select('id, role, status').eq('id', user.id).maybeSingle();
  if (!me || me.status !== 'active' || !['admin', 'super_admin'].includes(me.role)) {
    return json({ error: 'Only admins can do this.' }, 403);
  }
  const isSuper = me.role === 'super_admin';

  let body: { action?: string; user_id?: string; email?: string; reason?: string; role?: string };
  try { body = await req.json(); } catch { return json({ error: 'Invalid request body' }, 400); }
  const { action } = body;
  const siteUrl = Deno.env.get('SITE_URL') ?? req.headers.get('origin') ?? '';

  const log = (action: string, entity_id: string, summary: string) =>
    admin.from('activity_log').insert({ actor_id: me.id, action, entity: 'profile', entity_id, summary });

  // ----- invite (super admin) -----
  if (action === 'invite') {
    if (!isSuper) return json({ error: 'Only a super admin can add team members.' }, 403);
    const email = (body.email ?? '').trim().toLowerCase();
    const role = body.role ?? 'editor';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Enter a valid email address.' }, 400);
    if (!STAFF.includes(role)) return json({ error: 'Choose a staff role.' }, 400);

    const { data: existing } = await admin.from('profiles').select('id, role').ilike('email', email).maybeSingle();
    if (existing) {
      if (existing.id === me.id) return json({ error: 'You cannot change your own role.' }, 400);
      const { error } = await asCaller.from('profiles').update({ role }).eq('id', existing.id); // guard_profile re-checks super admin
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true, message: `${email} already had an account and is now ${role.replace('_', ' ')}.` });
    }
    const { data: inv, error: invErr } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: siteUrl ? `${siteUrl}/reset-password` : undefined,
    });
    if (invErr || !inv.user) return json({ error: invErr?.message ?? 'Invitation failed' }, 400);
    await admin.from('profiles').update({ role }).eq('id', inv.user.id);
    await log('profile.invite', inv.user.id, `Invited ${email} as ${role.replace('_', ' ')}`);
    return json({ ok: true, message: `Invitation emailed to ${email}. They set a password from the link.` });
  }

  // ----- actions on an existing account -----
  const targetId = body.user_id ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(targetId)) return json({ error: 'Missing user.' }, 400);
  if (targetId === me.id) return json({ error: 'You cannot do this to your own account.' }, 400);
  const { data: target } = await admin.from('profiles').select('id, email, role, status').eq('id', targetId).maybeSingle();
  if (!target) return json({ error: 'Account not found.' }, 404);
  if (!ROLES.includes(target.role)) return json({ error: 'Unknown role.' }, 400);
  if (target.role !== 'user' && !isSuper) return json({ error: 'Only a super admin can manage staff accounts.' }, 403);

  if (action === 'suspend' || action === 'reactivate') {
    const status = action === 'suspend' ? 'suspended' : 'active';
    const reason = action === 'suspend' ? (body.reason ?? '').trim().slice(0, 500) || null : null;
    // Update through the caller's session so RLS, guard_profile and the activity log all apply.
    const { error } = await asCaller.from('profiles').update({ status, suspended_reason: reason }).eq('id', targetId);
    if (error) return json({ error: error.message }, 400);
    // Block (or restore) sign-in and refresh tokens at the auth level.
    const { error: banErr } = await admin.auth.admin.updateUserById(targetId, { ban_duration: action === 'suspend' ? '876000h' : 'none' });
    if (banErr) return json({ error: `Status saved, but sign-in could not be ${action === 'suspend' ? 'blocked' : 'restored'}: ${banErr.message}` }, 500);
    return json({ ok: true });
  }

  if (action === 'reset_password') {
    if (!target.email) return json({ error: 'This account has no email address.' }, 400);
    const { error } = await asCaller.auth.resetPasswordForEmail(target.email, { redirectTo: siteUrl ? `${siteUrl}/reset-password` : undefined });
    if (error) return json({ error: error.message }, 400);
    await log('profile.reset', targetId, `Password reset email sent to ${target.email}`);
    return json({ ok: true });
  }

  if (action === 'delete') {
    if (target.role !== 'user') return json({ error: 'Remove staff access before deleting a staff account.' }, 400);
    // Remove the customer's photos (car-images/<user-id>/<car-id>/...).
    const { data: folders } = await admin.storage.from('car-images').list(targetId, { limit: 1000 });
    for (const f of folders ?? []) {
      const { data: files } = await admin.storage.from('car-images').list(`${targetId}/${f.name}`, { limit: 1000 });
      const paths = (files ?? []).map((x) => `${targetId}/${f.name}/${x.name}`);
      if (paths.length) await admin.storage.from('car-images').remove(paths);
    }
    await log('profile.deleted', targetId, `Deleted account ${target.email}`);
    const { error } = await admin.auth.admin.deleteUser(targetId); // cascades to profile, cars, favourites…
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  return json({ error: 'Unknown action' }, 400);
});
