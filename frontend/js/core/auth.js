import { apiRequest } from './api.js';

export const getCurrentUser = async () => {
  try {
    const res = await apiRequest('/api/users/me');
    return res.data.user;
  } catch {
    return null;
  }
};

export const requirePageRole = async (allowedRoles, loginUrl = '/pages/login.html') => {
  const user = await getCurrentUser();
  if (!user) {
    window.location.href = `${loginUrl}?next=${encodeURIComponent(window.location.pathname)}`;
    return null;
  }
  if (Array.isArray(allowedRoles) && !allowedRoles.includes(user.role)) {
    window.location.href = user.role === 'super_admin' ? '/pages/admin/overview.html' : '/pages/dashboard.html';
    return null;
  }
  return user;
};

export const logoutAndRedirect = async (redirectTo = '/pages/login.html') => {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST', skipAuthRefresh: true });
  } catch {
    // Ignore logout errors and clear local navigation
  }
  window.location.href = redirectTo;
};
