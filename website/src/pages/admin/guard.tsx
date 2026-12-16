import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '@/components/ui';
import { useAuth, type Permission } from '@/context/AuthContext';
import { isSupabaseConfigured } from '@/lib/supabase';

/** Redirects anyone who is not active staff to the admin login. Real enforcement is in the database. */
export function RequireStaff({ children, perm }: { children: ReactNode; perm?: Permission }) {
  const { user, profile, loading, isStaff, can } = useAuth();
  const location = useLocation();
  if (!isSupabaseConfigured) return <Navigate to="/admin/login" replace />;
  if (loading || (user && !profile)) return <Spinner label="Checking access" />;
  if (!user || !isStaff) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  if (perm && !can(perm)) return (
    <div className="rounded-card border border-line bg-white p-8 text-center">
      <h1 className="text-xl font-bold">You don’t have access to this section</h1>
      <p className="mt-2 text-sm text-ink-muted">Ask a super admin to change your role if you need it.</p>
    </div>
  );
  return <>{children}</>;
}

