import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const buildLimiter = ({ windowMs, max, message, code = 'RATE_LIMITED' }) =>
  rateLimit({
    windowMs,
    max: env.isTest ? max * 10 : max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        statusCode: 429,
        code,
        message,
        data: null,
      });
    },
  });

export const generalApiLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: 'Too many requests from this IP. Please slow down.',
});

export const authLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: env.isDevelopment ? 40 : 15,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
  code: 'AUTH_RATE_LIMITED',
});

export const refreshLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 120,
  message: 'Too many session refresh attempts. Please sign in again shortly.',
  code: 'REFRESH_RATE_LIMITED',
});

export const otpLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: env.isDevelopment ? 20 : 10,
  message: 'Too many OTP requests. Please wait before requesting another code.',
  code: 'OTP_RATE_LIMITED',
});

export const aiLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'AI assistant request limit reached. Please wait a moment.',
  code: 'AI_RATE_LIMITED',
});
