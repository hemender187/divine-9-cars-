import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** True when the app has real Supabase credentials. Without them the site runs read-only on demo data. */
export const isSupabaseConfigured = Boolean(url && anonKey && !url.includes('YOUR-PROJECT-REF'));

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

export const SUPABASE_URL = url ?? '';
export const SUPABASE_ANON_KEY = anonKey ?? '';
export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined) ?? window.location.origin;

export class BackendNotConfiguredError extends Error {
  constructor() {
    super('The backend is not connected yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local (see README).');
  }
}

/** Use for every write: throws a clear error instead of pretending it worked. */
export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new BackendNotConfiguredError();
  return supabase;
}

/** Turn Supabase/Postgres errors into short human messages. */
export function friendlyError(err: unknown): string {
  if (!err) return 'Something went wrong.';
  const e = err as { message?: string; code?: string };
  const msg = e.message ?? String(err);
  if (e.code === '42501' || /row-level security/i.test(msg)) return 'You do not have permission to do that.';
  if (e.code === '23514' || /check constraint/i.test(msg)) return 'Some details are not valid. Please review the form.';
  if (/Invalid login credentials/i.test(msg)) return 'Email or password is incorrect. Check for typing mistakes (tick “Show password”), or use “Forgot password?” to set a new one.';
  if (/Email not confirmed/i.test(msg)) return 'Please confirm your email address first — check your inbox.';
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Network error. Check your connection and try again.';
  return msg;
}
