import crypto from 'node:crypto';

export const sha256 = (value) =>
  crypto.createHash('sha256').update(String(value)).digest('hex');

export const generateNumericOtp = (digits = 6) => {
  const max = 10 ** digits;
  const min = 10 ** (digits - 1);
  return String(crypto.randomInt(min, max));
};

export const generateRandomToken = (bytes = 32) =>
  crypto.randomBytes(bytes).toString('hex');

export const createHmacSignature = (payload, secret) =>
  crypto.createHmac('sha256', secret).update(String(payload)).digest('hex');

export const timingSafeHexEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return crypto.timingSafeEqual(bufA, bufB);
};
