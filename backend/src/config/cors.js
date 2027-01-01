import { env } from './env.js';
import { ApiError } from '../utils/ApiError.js';

const buildAllowedOrigins = () => {
  const allowed = new Set(env.corsOrigins);

  const dynamicCsv = process.env.CORS_ORIGINS || '';
  for (const item of dynamicCsv.split(',')) {
    const trimmed = item.trim();
    if (trimmed) allowed.add(trimmed);
  }

  for (const url of [process.env.CLIENT_URL, process.env.PUBLIC_BASE_URL]) {
    if (url && url.trim()) {
      allowed.add(url.trim().replace(/\/+$/, ''));
    }
  }

  for (const host of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (host && host.trim()) {
      allowed.add(`https://${host.trim()}`);
    }
  }

  return allowed;
};

const isSameOriginAsRequest = (origin, req) => {
  const rawHost = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '')
    .split(',')[0]
    .trim();
  if (!rawHost) return false;

  const rawProto = String(
    req?.headers?.['x-forwarded-proto'] || (req?.secure ? 'https' : 'http')
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  return origin === `${rawProto}://${rawHost}` || origin === `https://${rawHost}`;
};

const BASE_CORS_CONFIG = {
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['X-Request-Id'],
  maxAge: 600,
};

export const corsOptionsDelegate = (req, callback) => {
  const origin = req?.headers?.origin;
  if (!origin) {
    return callback(null, { ...BASE_CORS_CONFIG, origin: true });
  }

  const allowed = buildAllowedOrigins();
  if (allowed.has(origin) || isSameOriginAsRequest(origin, req)) {
    return callback(null, { ...BASE_CORS_CONFIG, origin: true });
  }

  return callback(ApiError.forbidden(`CORS origin denied: ${origin}`));
};

export const corsOptions = {
  ...BASE_CORS_CONFIG,
  origin(origin, callback) {
    if (!origin || buildAllowedOrigins().has(origin)) {
      return callback(null, true);
    }
    return callback(ApiError.forbidden(`CORS origin denied: ${origin}`));
  },
};
