import crypto from 'node:crypto';
import cashfreePkg from 'cashfree-pg';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const { Cashfree, CFEnvironment } = cashfreePkg;

let cachedInstance = null;
let cachedKeyFingerprint = null;
let overrideInstance = null;

export const setCashfreeClientOverride = (client) => {
  overrideInstance = client;
};

export const getCashfreeCredentials = () => {
  const rawEnv = String(process.env.CASHFREE_ENV ?? env.CASHFREE_ENV ?? 'SANDBOX')
    .trim()
    .toUpperCase();
  const environment = rawEnv === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX';

  return {
    clientId: (process.env.CASHFREE_CLIENT_ID ?? env.CASHFREE_CLIENT_ID ?? '').trim(),
    clientSecret: (process.env.CASHFREE_CLIENT_SECRET ?? env.CASHFREE_CLIENT_SECRET ?? '').trim(),
    webhookSecret: (process.env.CASHFREE_WEBHOOK_SECRET ?? env.CASHFREE_WEBHOOK_SECRET ?? '').trim(),
    environment,
  };
};

export const getCashfreeNotifyUrl = () => {
  const vercelHost = (
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    ''
  ).trim();
  const vercelBase = vercelHost ? `https://${vercelHost}` : '';
  const baseUrl = (
    process.env.PUBLIC_BASE_URL?.trim() ||
    env.PUBLIC_BASE_URL ||
    process.env.CLIENT_URL?.trim() ||
    (env.CLIENT_URL !== 'http://localhost:5000' ? env.CLIENT_URL : '') ||
    vercelBase ||
    'http://localhost:5000'
  )
    .trim()
    .replace(/\/+$/, '');
  return `${baseUrl}/api/payments/webhook`;
};

export const getCashfreeClient = () => {
  if (overrideInstance) return overrideInstance;

  const { clientId, clientSecret, environment } = getCashfreeCredentials();
  if (!clientId || !clientSecret) {
    throw new ApiError(
      503,
      `Cashfree ${environment === 'PRODUCTION' ? 'Production' : 'Sandbox'} payment gateway is not configured on this server`,
      { code: 'CASHFREE_GATEWAY_UNCONFIGURED' }
    );
  }

  const cfEnvironment =
    environment === 'PRODUCTION' ? CFEnvironment.PRODUCTION : CFEnvironment.SANDBOX;
  const fingerprint = `${environment}:${clientId}:${clientSecret.slice(0, 6)}`;
  if (!cachedInstance || cachedKeyFingerprint !== fingerprint) {
    cachedInstance = new Cashfree(cfEnvironment, clientId, clientSecret);
    cachedKeyFingerprint = fingerprint;
  }

  return cachedInstance;
};

// Backward-compatible export preserving existing callers
export const getCashfreeSandboxClient = getCashfreeClient;

/**
 * Verifies Cashfree webhook HMAC-SHA256 Base64 signature over `${timestamp}${rawBody}`.
 * Uses CASHFREE_CLIENT_SECRET per standard Cashfree PG webhooks (or explicit CASHFREE_WEBHOOK_SECRET override).
 */
export const verifyCashfreeWebhookSignature = ({
  signature,
  rawBody,
  timestamp,
  secretOverride = null,
}) => {
  const creds = getCashfreeCredentials();
  const effectiveSecret = (secretOverride ?? creds.webhookSecret) || creds.clientSecret;

  const normalizedTs = timestamp !== undefined && timestamp !== null ? String(timestamp).trim() : '';
  const normalizedSig = signature ? String(signature).trim() : '';

  if (!effectiveSecret || !normalizedSig || !/^\d+$/.test(normalizedTs) || !rawBody) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', effectiveSecret)
    .update(`${normalizedTs}${String(rawBody)}`)
    .digest('base64');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(normalizedSig, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
};
