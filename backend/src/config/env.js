import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..', '..', '..');

dotenv.config({ path: path.join(projectRoot, '.env') });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    APP_NAME: z.string().trim().min(1).default('PlayNexa'),
    CLIENT_URL: z.string().url().default('http://localhost:5000'),
    PUBLIC_BASE_URL: z.string().url().optional().or(z.literal('')).default(''),
    CORS_ORIGINS: z.string().default('http://localhost:5000,http://127.0.0.1:5000'),

    MONGODB_URI: z.string().trim().optional().default(''),

    JWT_ACCESS_SECRET: z
      .string()
      .default('dev-only-access-secret-change-in-production-32chars'),
    JWT_REFRESH_SECRET: z
      .string()
      .default('dev-only-refresh-secret-change-in-production-32chars'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
    COOKIE_SECURE: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true'),

    QR_HMAC_SECRET: z
      .string()
      .default('dev-only-qr-hmac-secret-change-in-production-32chars'),

    GEMINI_API_KEY: z.string().optional().default(''),
    GEMINI_MODEL: z.string().default('gemini-2.5-flash'),

    CASHFREE_CLIENT_ID: z.string().optional().default(''),
    CASHFREE_CLIENT_SECRET: z.string().optional().default(''),
    CASHFREE_WEBHOOK_SECRET: z.string().optional().default(''),
    CASHFREE_ENV: z.enum(['SANDBOX', 'PRODUCTION']).default('SANDBOX'),

    GOOGLE_PLACES_API_KEY: z.string().optional().default(''),
    GOOGLE_MAPS_BROWSER_KEY: z.string().optional().default(''),

    SMTP_HOST: z.string().optional().default(''),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true'),
    SMTP_USER: z.string().optional().default(''),
    SMTP_PASS: z.string().optional().default(''),
    SMTP_FROM: z.string().optional().default(''),
    EMAIL_FROM: z.string().default('PlayNexa <no-reply@playnexa.com>'),
    CRON_SECRET: z.string().optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.MONGODB_URI || data.MONGODB_URI.includes('<username>') || data.MONGODB_URI.includes('<cluster>')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MONGODB_URI'],
          message: 'Valid production MONGODB_URI is required in production',
        });
      }
      for (const secretField of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'QR_HMAC_SECRET']) {
        if (!data[secretField] || data[secretField].length < 32 || data[secretField].startsWith('dev-only-')) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [secretField],
            message: `${secretField} must be a strong >= 32 character secret in production`,
          });
        }
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formatted = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${formatted}`);
}

const raw = parsed.data;
const vercelDeploymentHost = (
  process.env.VERCEL_PROJECT_PRODUCTION_URL ||
  process.env.VERCEL_URL ||
  ''
).trim();
const vercelOrigin = vercelDeploymentHost ? `https://${vercelDeploymentHost}` : '';
const resolvedClientUrl = (
  process.env.CLIENT_URL?.trim() ||
  vercelOrigin ||
  raw.CLIENT_URL
)
  .trim()
  .replace(/\/+$/, '');
const resolvedPublicBaseUrl = (
  process.env.PUBLIC_BASE_URL?.trim() ||
  resolvedClientUrl ||
  'http://localhost:5000'
)
  .trim()
  .replace(/\/+$/, '');

const corsSet = new Set(
  raw.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
);
if (resolvedClientUrl) corsSet.add(resolvedClientUrl);
if (resolvedPublicBaseUrl) corsSet.add(resolvedPublicBaseUrl);
if (process.env.VERCEL_URL?.trim()) corsSet.add(`https://${process.env.VERCEL_URL.trim()}`);
if (process.env.VERCEL_BRANCH_URL?.trim()) {
  corsSet.add(`https://${process.env.VERCEL_BRANCH_URL.trim()}`);
}
if (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
  corsSet.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`);
}

export const env = Object.freeze({
  ...raw,
  CLIENT_URL: resolvedClientUrl,
  PUBLIC_BASE_URL: resolvedPublicBaseUrl,
  publicBaseUrl: resolvedPublicBaseUrl,
  smtpFrom: (raw.SMTP_FROM || raw.EMAIL_FROM || 'PlayNexa <no-reply@playnexa.com>').trim(),
  isProduction: raw.NODE_ENV === 'production',
  isDevelopment: raw.NODE_ENV === 'development',
  isTest: raw.NODE_ENV === 'test',
  cookieSecure: raw.NODE_ENV === 'production' ? true : Boolean(raw.COOKIE_SECURE),
  corsOrigins: Array.from(corsSet),
  projectRoot,
});
