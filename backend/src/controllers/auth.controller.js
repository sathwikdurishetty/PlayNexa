import { COOKIE_NAMES, ROLES } from '../config/constants.js';
import {
  getAccessCookieOptions,
  getClearCookieOptions,
  getRefreshCookieOptions,
} from '../config/cookies.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as authService from '../services/auth.service.js';

const getRequestContext = (req) => ({
  ipAddress: req.ip || '',
  userAgent: req.headers['user-agent'] || '',
});

const attachAuthCookies = (res, { accessToken, refreshToken }) => {
  res.cookie(COOKIE_NAMES.ACCESS_TOKEN, accessToken, getAccessCookieOptions());
  res.cookie(COOKIE_NAMES.REFRESH_TOKEN, refreshToken, getRefreshCookieOptions());
};

const clearAuthCookies = (res) => {
  res.clearCookie(COOKIE_NAMES.ACCESS_TOKEN, getClearCookieOptions('/api'));
  res.clearCookie(COOKIE_NAMES.REFRESH_TOKEN, getClearCookieOptions('/api/auth'));
};

export const register = asyncHandler(async (req, res) => {
  const result = await authService.registerCustomer(req.body, getRequestContext(req));
  return ApiResponse.created(
    res,
    result,
    'Registration successful. Please verify your email using the OTP sent to your inbox.'
  );
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const { user, authenticated, accessToken, refreshToken } = await authService.verifyEmailOtp(
    req.body,
    getRequestContext(req)
  );
  if (authenticated && accessToken && refreshToken) {
    attachAuthCookies(res, { accessToken, refreshToken });
  }
  return ApiResponse.ok(
    res,
    { user, authenticated: Boolean(authenticated) },
    authenticated
      ? 'Email verified and signed in successfully.'
      : 'Email verified successfully. Awaiting facility owner approval.'
  );
});

export const resendOtp = asyncHandler(async (req, res) => {
  const result = await authService.resendEmailVerificationOtp(req.body);
  return ApiResponse.ok(res, result, result.message);
});

export const loginCustomer = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.loginUser(
    {
      ...req.body,
      expectedRole: null,
    },
    getRequestContext(req)
  );
  attachAuthCookies(res, { accessToken, refreshToken });
  return ApiResponse.ok(res, { user, accessToken }, 'Login successful');
});

export const loginAdmin = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.loginUser(
    { ...req.body, expectedRole: ROLES.SUPER_ADMIN },
    getRequestContext(req)
  );
  attachAuthCookies(res, { accessToken, refreshToken });
  return ApiResponse.ok(res, { user, accessToken }, 'Super Admin authentication successful');
});

export const loginPartner = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.loginUser(
    {
      ...req.body,
      expectedRole: [ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER, ROLES.FACILITY_STAFF],
    },
    getRequestContext(req)
  );
  attachAuthCookies(res, { accessToken, refreshToken });
  return ApiResponse.ok(res, { user, accessToken }, 'Facility partner login successful');
});

export const getSessionState = asyncHandler(async (req, res) => {
  if (req.user) {
    return ApiResponse.ok(res, { authenticated: true, user: req.user }, 'Session active');
  }

  const rawRefreshToken = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
  if (!rawRefreshToken) {
    return ApiResponse.ok(res, { authenticated: false, user: null }, 'No active session');
  }

  try {
    const { user, accessToken, refreshToken } = await authService.refreshAuthSession(
      { rawRefreshToken },
      getRequestContext(req)
    );
    attachAuthCookies(res, { accessToken, refreshToken });
    return ApiResponse.ok(res, { authenticated: true, user }, 'Session restored');
  } catch {
    clearAuthCookies(res);
    return ApiResponse.ok(res, { authenticated: false, user: null }, 'No active session');
  }
});

export const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
  try {
    const { user, accessToken, refreshToken } = await authService.refreshAuthSession(
      { rawRefreshToken },
      getRequestContext(req)
    );
    attachAuthCookies(res, { accessToken, refreshToken });
    return ApiResponse.ok(res, { user, accessToken }, 'Session refreshed');
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
});

export const logout = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
  await authService.logoutSession(
    {
      sessionId: req.auth?.sessionId,
      rawRefreshToken,
      userId: req.auth?.userId,
    },
    getRequestContext(req)
  );
  clearAuthCookies(res);
  return ApiResponse.ok(res, null, 'Logged out successfully');
});

export const logoutAll = asyncHandler(async (req, res) => {
  await authService.logoutAllSessions(
    { userId: req.auth.userId },
    getRequestContext(req)
  );
  clearAuthCookies(res);
  return ApiResponse.ok(res, null, 'Signed out from all active sessions');
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.requestPasswordReset(req.body, getRequestContext(req));
  return ApiResponse.ok(res, result, result.message);
});

export const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPasswordWithOtp(req.body, getRequestContext(req));
  clearAuthCookies(res);
  return ApiResponse.ok(res, null, 'Password reset successful. Please log in with your new password.');
});

export const getSessions = asyncHandler(async (req, res) => {
  const sessions = await authService.listUserSessions(req.auth.userId);
  return ApiResponse.ok(res, { sessions }, 'Active sessions retrieved');
});
