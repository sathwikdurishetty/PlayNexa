import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { seedCatalogData } from '../../src/scripts/seedCatalog.js';
import { provisionSuperAdmin } from '../../src/scripts/seedAdmin.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';
import { Resource } from '../../src/models/Resource.model.js';
import { Facility } from '../../src/models/Facility.model.js';
import { setCashfreeClientOverride } from '../../src/services/cashfree.client.js';

describe('Phase 8 QR Credentials, Check-In Verification & Memberships Integration Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  beforeEach(() => {
    process.env.CASHFREE_CLIENT_ID = 'cf_test_key_phase8';
    process.env.CASHFREE_CLIENT_SECRET = 'cf_test_secret_phase8_12345';

    let seq = 0;
    setCashfreeClientOverride({
      async PGCreateOrder(opts) {
        seq += 1;
        return {
          data: {
            cf_order_id: `cf_p8_${seq}`,
            order_id: opts.order_id,
            order_amount: opts.order_amount,
            order_currency: opts.order_currency,
            payment_session_id: `session_${opts.order_id}`,
            order_status: 'ACTIVE',
          },
        };
      },
      async PGFetchOrder(orderId) {
        const stored = await import('../../src/models/Payment.model.js').then((m) =>
          m.Payment.findOne({ cashfreeOrderId: orderId }).lean()
        );
        return {
          data: {
            order_id: orderId,
            order_amount: stored ? Number((stored.amountPaise / 100).toFixed(2)) : 1500,
            order_currency: 'INR',
            order_status: 'PAID',
          },
        };
      },
      async PGOrderFetchPayments(orderId) {
        return {
          data: [
            {
              cf_payment_id: `cf_pay_${orderId}`,
              order_id: orderId,
              payment_status: 'SUCCESS',
              payment_group: 'upi',
            },
          ],
        };
      },
    });
  });

  afterEach(async () => {
    setCashfreeClientOverride(null);
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  const setupActorsAndCatalog = async () => {
    await seedCatalogData();
    await provisionSuperAdmin({
      fullName: 'QR Admin',
      email: 'qr-admin@playnexa.com',
      password: 'QrAdminPassword1!',
    });

    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/admin/login').send({
      email: 'qr-admin@playnexa.com',
      password: 'QrAdminPassword1!',
    });

    const registerLogin = async (email, fullName) => {
      await request(app).post('/api/auth/register').send({
        fullName,
        email,
        password: 'AthletePassword1!',
      });
      const otp = getLastIssuedOtpForTest(email, OTP_PURPOSES.EMAIL_VERIFY);
      await request(app).post('/api/auth/verify-otp').send({ email, otp });
      const agent = request.agent(app);
      await agent.post('/api/auth/login').send({ email, password: 'AthletePassword1!' });
      return agent;
    };

    const [agentA, agentB] = await Promise.all([
      registerLogin('athleteA@playnexa.test', 'Athlete A'),
      registerLogin('athleteB@playnexa.test', 'Athlete B'),
    ]);

    return { adminAgent, agentA, agentB };
  };

  test('Confirmed booking issues non-PII QR pass, blocks cross-customer access, verifies once, and blocks duplicate check-in', async () => {
    const { adminAgent, agentA, agentB } = await setupActorsAndCatalog();

    const resource = await Resource.findOne({ name: 'Cricket Box Alpha' });
    const startAt = new Date(Date.now() + 2 * 86400000);
    startAt.setUTCHours(18, 0, 0, 0);

    const bookRes = await agentA.post('/api/bookings').send({
      resourceId: String(resource._id),
      startAt: startAt.toISOString(),
      durationMinutes: 60,
      participantCount: 10,
    });
    const bookingId = bookRes.body.data.booking._id;

    const orderRes = await agentA.post('/api/payments/cashfree/order').send({ bookingId });
    const orderId = orderRes.body.data.order_id;

    await agentA.post('/api/payments/cashfree/verify').send({ orderId });

    // Customer B cannot access Customer A's QR pass
    const forbiddenQr = await agentB.get(`/api/qr/booking/${bookingId}`);
    expect(forbiddenQr.statusCode).toBe(403);

    // Customer A gets valid QR image & non-PII payload
    const qrRes = await agentA.get(`/api/qr/booking/${bookingId}`);
    expect(qrRes.statusCode).toBe(200);
    expect(qrRes.body.data.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(qrRes.body.data.qrPayload).not.toContain('athleteA@playnexa.test');
    expect(qrRes.body.data.qrPayload).not.toContain('Athlete A');

    // Customer cannot call admin check-in endpoint
    const custCheckIn = await agentA
      .post('/api/checkins/verify')
      .send({ qrPayload: qrRes.body.data.qrPayload, ignoreTimeWindow: true });
    expect(custCheckIn.statusCode).toBe(403);

    // Tampered QR signature rejected
    const tampered = JSON.parse(qrRes.body.data.qrPayload);
    tampered.s = 'f'.repeat(64);
    const tamperedRes = await adminAgent
      .post('/api/checkins/verify')
      .send({ qrPayload: JSON.stringify(tampered), ignoreTimeWindow: true });
    expect(tamperedRes.statusCode).toBe(400);
    expect(tamperedRes.body.code).toBe('INVALID_QR_SIGNATURE');

    // Valid Super Admin check-in succeeds and returns enriched booking details
    const validCheckIn = await adminAgent
      .post('/api/checkins/verify')
      .send({ qrPayload: qrRes.body.data.qrPayload, verificationMethod: 'qr_scan', ignoreTimeWindow: true });
    expect(validCheckIn.statusCode).toBe(200);
    expect(validCheckIn.body.data.customerName).toBe('Athlete A');
    expect(validCheckIn.body.data.facilityName).toBe('Apex Arena Bengaluru');
    expect(validCheckIn.body.data.resourceName).toBe('Cricket Box Alpha');
    expect(validCheckIn.body.data.verificationMethod).toBe('qr_scan');

    // Duplicate check-in scan is strictly blocked
    const dupCheckIn = await adminAgent
      .post('/api/checkins/verify')
      .send({ qrPayload: qrRes.body.data.qrPayload, ignoreTimeWindow: true });
    expect(dupCheckIn.statusCode).toBe(409);
    expect(dupCheckIn.body.code).toBe('QR_ALREADY_USED');
  });

  test('Membership plan purchase activates membership and automatically discounts eligible bookings', async () => {
    const { adminAgent, agentA } = await setupActorsAndCatalog();

    const apex = await Facility.findOne({ slug: 'apex-arena-bengaluru' });
    const resource = await Resource.findOne({ facilityId: apex._id, name: 'Cricket Box Alpha' });

    const planRes = await adminAgent.post('/api/memberships/plans').send({
      facilityId: String(apex._id),
      name: 'Apex Gold Pass',
      tier: 'gold',
      pricePaise: 199900,
      durationDays: 30,
      discountPercent: 20,
    });
    expect(planRes.statusCode).toBe(201);
    const planId = planRes.body.data.plan._id;

    // Purchase membership via verified Cashfree order
    const orderRes = await agentA.post('/api/memberships/purchase/order').send({ planId });
    expect(orderRes.statusCode).toBe(201);
    const orderId = orderRes.body.data.order_id;

    const verifyRes = await agentA.post('/api/memberships/purchase/verify').send({ orderId });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.data.membership.status).toBe('active');

    // Booking quote & hold at Apex Arena automatically receives 20% membership discount
    const startAt = new Date(Date.now() + 2 * 86400000);
    startAt.setUTCHours(10, 0, 0, 0);

    const quoteRes = await agentA.post('/api/bookings/quote').send({
      resourceId: String(resource._id),
      startAt: startAt.toISOString(),
      durationMinutes: 60,
      participantCount: 10,
    });
    expect(quoteRes.statusCode).toBe(200);
    const p = quoteRes.body.data.quote.pricingBreakdown;
    expect(p.discountPaise).toBe(Math.round((p.basePaise * 20) / 100));
    expect(p.finalPaise).toBe(p.basePaise - p.discountPaise);
  });
});
