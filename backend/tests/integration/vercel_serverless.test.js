import http from 'node:http';
import crypto from 'node:crypto';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import handler from '../../../api/index.js';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { setCashfreeClientOverride } from '../../src/services/cashfree.client.js';

describe('Vercel Serverless Entrypoint, MongoDB Caching & Cron Endpoint Tests', () => {
  let replSet = null;
  let originalMongoUri = null;
  let originalCronSecret = null;

  beforeAll(async () => {
    originalMongoUri = process.env.MONGODB_URI;
    originalCronSecret = process.env.CRON_SECRET;

    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    process.env.MONGODB_URI = replSet.getUri();
  }, 120000);

  afterAll(async () => {
    await disconnectDatabase();
    if (replSet) {
      await replSet.stop();
      replSet = null;
    }
    if (originalMongoUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalMongoUri;
    }
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
  });

  test('connectDatabase caches active connection across warm invocations', async () => {
    await disconnectDatabase();
    const first = await connectDatabase({ requireUri: true });
    const second = await connectDatabase({ requireUri: true });
    expect(first).toBe(second);
    expect(mongoose.connection.readyState).toBe(1);
  });

  test('api/index.js handles /api/health, preserves rawBody for Cashfree webhooks, and protects /api/cron/reminders', async () => {
    const server = http.createServer((req, res) => handler(req, res));

    const healthRes = await request(server).get('/api/health');
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.body.data.database.state).toBe('connected');

    const facRes = await request(server).get('/api/facilities');
    expect(facRes.statusCode).toBe(200);
    expect(facRes.body.success).toBe(true);

    // Cron endpoint rejects when CRON_SECRET is unconfigured
    delete process.env.CRON_SECRET;
    const unconfiguredCron = await request(server).get('/api/cron/reminders');
    expect(unconfiguredCron.statusCode).toBe(503);

    // Cron endpoint rejects wrong bearer token and succeeds with valid CRON_SECRET
    process.env.CRON_SECRET = 'test_vercel_cron_secret_12345';
    const unauthorizedCron = await request(server)
      .get('/api/cron/reminders')
      .set('Authorization', 'Bearer wrong-token');
    expect(unauthorizedCron.statusCode).toBe(401);

    const authorizedCron = await request(server)
      .get('/api/cron/reminders')
      .set('Authorization', 'Bearer test_vercel_cron_secret_12345');
    expect(authorizedCron.statusCode).toBe(200);
    expect(authorizedCron.body.success).toBe(true);
    expect(typeof authorizedCron.body.data.releasedHolds).toBe('number');
    expect(typeof authorizedCron.body.data.remindersProcessed).toBe('number');

    // Cashfree webhook rawBody signature check through serverless handler
    const webhookSecret = 'cf_whsec_serverless_check_999';
    process.env.CASHFREE_WEBHOOK_SECRET = webhookSecret;
    setCashfreeClientOverride(null);

    const payloadString = '{\n  "type": "PAYMENT_FAILED_WEBHOOK",\n  "data": { "order": { "order_id": "CF_MISSING_1" }, "payment": { "payment_status": "FAILED" } }\n}';
    const ts = String(Date.now());
    const signature = crypto
      .createHmac('sha256', webhookSecret)
      .update(`${ts}${payloadString}`)
      .digest('base64');

    const webhookRes = await request(server)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-timestamp', ts)
      .set('x-webhook-signature', signature)
      .send(payloadString);

    expect(webhookRes.statusCode).toBe(200);
    expect(webhookRes.body.data.handled).toBe(false);
    expect(webhookRes.body.data.event).toBe('PAYMENT_FAILED_WEBHOOK');

    // Invalid signature must be rejected cleanly with 401
    const badWebhookRes = await request(server)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-timestamp', ts)
      .set('x-webhook-signature', 'invalid-signature')
      .send(payloadString);
    expect(badWebhookRes.statusCode).toBe(401);

    // Same-origin Vercel request (Origin matches X-Forwarded-Host) passes CORS even without CORS_ORIGINS listing it
    const sameOriginRes = await request(server)
      .post('/api/bookings')
      .set('Origin', 'https://play-nexa-nu.vercel.app')
      .set('X-Forwarded-Host', 'play-nexa-nu.vercel.app')
      .set('X-Forwarded-Proto', 'https')
      .send({});
    expect(sameOriginRes.statusCode).toBe(401); // Reaches auth guard rather than 403 CORS error

    // Untrusted cross-site Origin must still be rejected by CORS
    const evilOriginRes = await request(server)
      .post('/api/bookings')
      .set('Origin', 'https://evil.example')
      .set('X-Forwarded-Host', 'play-nexa-nu.vercel.app')
      .set('X-Forwarded-Proto', 'https')
      .send({});
    expect(evilOriginRes.statusCode).toBe(403);
    expect(evilOriginRes.body.message).toMatch(/CORS origin denied/i);
  });
});
