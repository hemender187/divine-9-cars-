import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CONSENT_VERSION } from '@/lib/consent';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, requireSupabase, SITE_URL } from '@/lib/supabase';
import { getProfile } from '@/api/misc';
import type { Profile, Role } from '@/lib/types';

export type Permission = 'cars' | 'enquiries' | 'website' | 'customers' | 'categories' | 'config' | 'roles';
const PERMS: Record<Role, Permission[]> = {
  user: [],
  editor: ['cars', 'enquiries', 'website'],
  admin: ['cars', 'enquiries', 'website', 'customers', 'categories', 'config'],
  super_admin: ['cars', 'enquiries', 'website', 'customers', 'categories', 'config', 'roles'],
};
export const ROLE_LABEL: Record<Role, string> = { user: 'Customer', editor: 'Editor', admin: 'Admin', super_admin: 'Super admin' };

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isAdmin: boolean;
  isStaff: boolean;
  role: Role | null;
  can: (p: Permission) => boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsConfirmation: boolean; alreadyRegistered: boolean }>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) { setProfile(null); return; }
    try { setProfile(await getProfile(s.user.id)); } catch { setProfile(null); }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // Defer the DB call so it doesn't run inside the auth callback.
      setTimeout(() => void loadProfile(s), 0);
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const value = useMemo<AuthState>(() => ({
    session,
    user: session?.user ?? null,
    profile,
    // UI convenience only — admin rights are enforced by Postgres RLS and SQL functions.
    isAdmin: !!profile && profile.status === 'active' && (profile.role === 'admin' || profile.role === 'super_admin'),
    isStaff: !!profile && profile.status === 'active' && profile.role !== 'user',
    role: profile?.role ?? null,
    can: (p: Permission) => !!profile && profile.status === 'active' && PERMS[profile.role].includes(p),
    loading,
    async signIn(email, password) {
      const { error } = await requireSupabase().auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signUp(email, password, fullName) {
      const { data, error } = await requireSupabase().auth.signUp({
        email, password,
        options: { data: { full_name: fullName, consent_version: CONSENT_VERSION, consent_at: new Date().toISOString() }, emailRedirectTo: `${SITE_URL}/login` },
      });
      if (error) throw error;
      // Supabase hides whether an email exists: an already-confirmed email comes back as a user with no identities.
      const alreadyRegistered = !!data.user && (data.user.identities?.length ?? 0) === 0;
      return { needsConfirmation: !data.session, alreadyRegistered };
    },
    async signOut() {
      await requireSupabase().auth.signOut();
      setProfile(null);
    },
    async sendPasswordReset(email) {
      const { error } = await requireSupabase().auth.resetPasswordForEmail(email, { redirectTo: `${SITE_URL}/reset-password` });
      if (error) throw error;
    },
    async updatePassword(password) {
      const { error } = await requireSupabase().auth.updateUser({ password });
      if (error) throw error;
    },
    async refreshProfile() { await loadProfile(session); },
  }), [session, profile, loading, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
