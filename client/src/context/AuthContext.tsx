import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

export type UserRole = 'customer' | 'super_admin' | 'facility_owner' | 'facility_manager' | 'facility_staff' | 'staff';

export interface PlayNexaUser {
  _id: string;
  fullName: string;
  email: string;
  phone?: string;
  businessName?: string | null;
  staffApprovalStatus?: 'pending' | 'approved' | 'rejected' | null;
  role: UserRole;
  isEmailVerified?: boolean;
  isActive?: boolean;
  preferences?: {
    city?: string;
    preferredSports?: string[];
  };
}

export function getDashboardPathForRole(role?: UserRole | string): string {
  switch (role) {
    case 'super_admin':
      return '/admin/overview';
    case 'facility_owner':
    case 'facility_manager':
      return '/owner/dashboard';
    case 'facility_staff':
    case 'staff':
      return '/staff/dashboard';
    default:
      return '/dashboard';
  }
}

interface AuthContextValue {
  user: PlayNexaUser | null;
  loading: boolean;
  refreshUser: () => Promise<PlayNexaUser | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PlayNexaUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async (): Promise<PlayNexaUser | null> => {
    try {
      const res = await apiRequest<{ authenticated: boolean; user: PlayNexaUser | null }>(
        '/api/auth/session',
        { skipAuthRefresh: true }
      );
      const nextUser = res.data?.user || null;
      setUser(nextUser);
      return nextUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // Ignore logout transport errors when clearing client state
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
