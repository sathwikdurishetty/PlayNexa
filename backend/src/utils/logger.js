import { env } from '../config/env.js';

const SENSITIVE_KEY_PATTERN =
  /(password|pass|secret|token|authorization|cookie|otp|signature|apikey|api_key|key_secret|client_secret|client_id|credential)/i;

export const redactSensitive = (value, seen = new WeakSet()) => {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(env.isProduction ? {} : { stack: value.stack }),
    };
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, seen));
  }

  const sanitized = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = redactSensitive(val, seen);
    }
  }
  return sanitized;
};

const writeLog = (level, message, meta = {}) => {
  if (env.isTest && level !== 'error') {
    return;
  }

  const payload = {
    timestamp: new Date().toISOString(),
    level,
    service: env.APP_NAME,
    message,
    ...redactSensitive(meta),
  };

  const serialized = JSON.stringify(payload);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
};

export const logger = Object.freeze({
  info: (message, meta) => writeLog('info', message, meta),
  warn: (message, meta) => writeLog('warn', message, meta),
  error: (message, meta) => writeLog('error', message, meta),
});
