import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { seedCatalogData } from '../../src/scripts/seedCatalog.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';
import { Resource } from '../../src/models/Resource.model.js';
import { Payment } from '../../src/models/Payment.model.js';
import { setCashfreeClientOverride } from '../../src/services/cashfree.client.js';

describe('Phase 9 End-to-End Security, Negative Authorization & Review Integration Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  beforeEach(() => {
    process.env.CASHFREE_CLIENT_ID = 'cf_test_key_phase9';
    process.env.CASHFREE_CLIENT_SECRET = 'cf_test_secret_phase9_12345';
    setCashfreeClientOverride({
      async PGCreateOrder(opts) {
        return {
          data: {
            cf_order_id: 'cf_p9_1',
            order_id: opts.order_id,
            order_amount: opts.order_amount,
            order_currency: opts.order_currency,
            payment_session_id: `session_${opts.order_id}`,
            order_status: 'ACTIVE',
          },
        };
      },
      async PGFetchOrder(orderId) {
        const stored = await Payment.findOne({ cashfreeOrderId: orderId }).lean();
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
              cf_payment_id: 'cf_pay_rev_1',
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

  test('All protected endpoints reject unauthenticated requests with 401', async () => {
    const protectedRequests = [
      request(app).get('/api/users/me'),
      request(app).get('/api/bookings/my'),
      request(app).get('/api/payments/my'),
      request(app).get('/api/memberships/my'),
      request(app).get('/api/notifications'),
      request(app).post('/api/ai/customer/chat').send({ message: 'hi' }),
      request(app).post('/api/ai/admin/chat').send({ message: 'hi' }),
      request(app).get('/api/admin/overview'),
      request(app).get('/api/checkins'),
    ];

    const responses = await Promise.all(protectedRequests);
    for (const res of responses) {
      expect(res.statusCode).toBe(401);
    }
  });

  test('Customer role is blocked with 403 across all admin & check-in routes', async () => {
    await request(app).post('/api/auth/register').send({
      fullName: 'Sec Tester',
      email: 'sec@playnexa.test',
      password: 'SecPassword1!',
    });
    const otp = getLastIssuedOtpForTest('sec@playnexa.test', OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: 'sec@playnexa.test', otp });

    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({
      email: 'sec@playnexa.test',
      password: 'SecPassword1!',
    });

    const adminOnlyRequests = [
      agent.get('/api/admin/overview'),
      agent.get('/api/admin/customers'),
      agent.get('/api/admin/audit-logs'),
      agent.get('/api/bookings/admin/all'),
      agent.get('/api/payments/admin/all'),
      agent.get('/api/checkins'),
      agent.post('/api/ai/admin/chat').send({ message: 'revenue?' }),
      agent.post('/api/memberships/plans').send({ name: 'Hack', pricePaise: 1 }),
    ];

    const responses = await Promise.all(adminOnlyRequests);
    for (const res of responses) {
      expect(res.statusCode).toBe(403);
    }
  });

  test('NoSQL operator injection on login fails cleanly without bypassing authentication', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: { $ne: '' },
      password: { $gt: '' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  test('Verified booking review updates facility rating summary and rejects unconfirmed or duplicate reviews', async () => {
    await seedCatalogData();
    await request(app).post('/api/auth/register').send({
      fullName: 'Reviewer',
      email: 'rev@playnexa.test',
      password: 'RevPassword1!',
    });
    const otp = getLastIssuedOtpForTest('rev@playnexa.test', OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: 'rev@playnexa.test', otp });

    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'rev@playnexa.test', password: 'RevPassword1!' });

    const resource = await Resource.findOne({ name: 'Cricket Box Alpha' });
    const startAt = new Date(Date.now() + 2 * 86400000);
    startAt.setUTCHours(11, 0, 0, 0);

    const bookRes = await agent.post('/api/bookings').send({
      resourceId: String(resource._id),
      startAt: startAt.toISOString(),
      durationMinutes: 60,
      participantCount: 10,
    });
    const bookingId = bookRes.body.data.booking._id;

    // Pending booking cannot be reviewed
    const earlyReview = await agent.post('/api/reviews').send({
      bookingId,
      rating: 5,
      comment: 'Premature review',
    });
    expect(earlyReview.statusCode).toBe(400);

    // Complete payment -> confirm booking
    const orderRes = await agent.post('/api/payments/cashfree/order').send({ bookingId });
    const orderId = orderRes.body.data.order_id;
    await agent.post('/api/payments/cashfree/verify').send({ orderId });

    const revRes = await agent.post('/api/reviews').send({
      bookingId,
      rating: 5,
      comment: 'Top-tier floodlights and pitch bounce.',
    });
    expect(revRes.statusCode).toBe(201);

    // Duplicate review rejected
    const dupRev = await agent.post('/api/reviews').send({
      bookingId,
      rating: 4,
      comment: 'Duplicate',
    });
    expect(dupRev.statusCode).toBe(409);

    // Facility rating summary updated
    const facRes = await request(app).get('/api/facilities/apex-arena-bengaluru');
    expect(facRes.body.data.facility.ratingSummary.average).toBe(5);
    expect(facRes.body.data.facility.ratingSummary.count).toBe(1);
  });

  test('All frontend customer and admin HTML routes serve cleanly', async () => {
    const htmlRoutes = [
      '/',
      '/pages/login.html',
      '/pages/register.html',
      '/pages/forgot-password.html',
      '/pages/admin-login.html',
      '/pages/sports.html',
      '/pages/facilities.html',
      '/pages/facility-detail.html',
      '/pages/checkout.html',
      '/pages/dashboard.html',
      '/pages/ai-assistant.html',
      '/pages/admin/overview.html',
      '/pages/admin/facilities.html',
      '/pages/admin/bookings.html',
      '/pages/admin/memberships.html',
      '/pages/admin/governance.html',
    ];

    for (const route of htmlRoutes) {
      const res = await request(app).get(route);
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
    }
  });
});
