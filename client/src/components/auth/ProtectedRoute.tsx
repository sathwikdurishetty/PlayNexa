import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getDashboardPathForRole, useAuth, type UserRole } from '@/context/AuthContext';

export function ProtectedRoute({
  allowedRoles,
  loginPath = '/login',
  children,
}: {
  allowedRoles?: UserRole[];
  loginPath?: string;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#D6C7B2]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#B88E56] border-t-transparent" />
          <span>Verifying secure session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`${loginPath}?next=${next}`} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  return <>{children}</>;
}
