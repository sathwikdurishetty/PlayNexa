import { env } from './env.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const getAccessCookieOptions = () => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: 'lax',
  path: '/api',
  maxAge: FIFTEEN_MINUTES_MS,
});

export const getRefreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: 'lax',
  path: '/api/auth',
  maxAge: SEVEN_DAYS_MS,
});

export const getClearCookieOptions = (path = '/api') => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: 'lax',
  path,
});
