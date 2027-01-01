import { jest } from '@jest/globals';
import { sanitizeObjectInPlace } from '../../src/middleware/sanitize.middleware.js';
import { redactSensitive } from '../../src/utils/logger.js';
import { validateRequest } from '../../src/middleware/validate.middleware.js';
import { z } from 'zod';

describe('Phase 1 Security & Utility Unit Tests', () => {
  test('sanitizeObjectInPlace strips MongoDB $ operators, dotted keys, and prototype keys', () => {
    const payload = JSON.parse(
      '{"email":"user@playnexa.com","password":{"$ne":""},"nested":{"$gt":0,"ok":true,"a.b":"bad"},"__proto__":{"polluted":true},"items":[{"$where":"sleep(1)","name":"valid"}]}'
    );

    sanitizeObjectInPlace(payload);

    expect(payload.email).toBe('user@playnexa.com');
    expect(payload.password).toEqual({});
    expect(payload.nested).toEqual({ ok: true });
    expect(Object.prototype.hasOwnProperty.call(payload, '__proto__')).toBe(false);
    expect(payload.items).toEqual([{ name: 'valid' }]);
  });

  test('redactSensitive masks passwords, tokens, OTPs, and signatures recursively', () => {
    const input = {
      user: 'alex',
      password: 'plainPassword123',
      otp: '482910',
      headers: {
        authorization: 'Bearer eyJhbGci...',
        cookie: 'pn_refresh=xyz',
      },
      payment: {
        webhook_signature: 'sig_secret',
        amountPaise: 150000,
      },
    };

    const redacted = redactSensitive(input);

    expect(redacted.user).toBe('alex');
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.otp).toBe('[REDACTED]');
    expect(redacted.headers.authorization).toBe('[REDACTED]');
    expect(redacted.headers.cookie).toBe('[REDACTED]');
    expect(redacted.payment.webhook_signature).toBe('[REDACTED]');
    expect(redacted.payment.amountPaise).toBe(150000);
  });

  test('validateRequest passes valid input and rejects invalid input with ApiError', () => {
    const schema = {
      body: z.object({
        name: z.string().min(2),
      }),
    };

    const middleware = validateRequest(schema);

    const nextValid = jest.fn();
    middleware({ body: { name: 'PlayNexa', extraIgnored: 'drop' }, query: {}, params: {} }, {}, nextValid);
    expect(nextValid).toHaveBeenCalledWith();

    const nextInvalid = jest.fn();
    middleware({ body: { name: 'A' }, query: {}, params: {} }, {}, nextInvalid);
    const err = nextInvalid.mock.calls[0][0];
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.details[0].field).toBe('name');
  });
});
