import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { seedCatalogData } from '../../src/scripts/seedCatalog.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';
import { Resource } from '../../src/models/Resource.model.js';
import { Booking } from '../../src/models/Booking.model.js';
import { Payment } from '../../src/models/Payment.model.js';
import { setCashfreeClientOverride, getCashfreeCredentials } from '../../src/services/cashfree.client.js';
import { BOOKING_STATUS, PAYMENT_STATUS } from '../../src/config/constants.js';

describe('Cashfree Hosted Checkout Step 1 — Server-Side Order Creation Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  afterEach(async () => {
    setCashfreeClientOverride(null);
    delete process.env.CASHFREE_CLIENT_ID;
    delete process.env.CASHFREE_CLIENT_SECRET;
    delete process.env.CASHFREE_ENV;
    delete process.env.PUBLIC_BASE_URL;
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  const registerAndLogin = async (name, email) => {
    await request(app).post('/api/auth/register').send({
      fullName: name,
      email,
      phone: '+91 9849012345',
      password: 'CashfreeUser1!',
    });
    const otp = getLastIssuedOtpForTest(email, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email, otp });
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email, password: 'CashfreeUser1!' });
    return agent;
  };

  test('Rejects unauthenticated caller and unconfigured Cashfree Sandbox credentials honestly', async () => {
    const unauth = await request(app).post('/api/payments/cashfree/order').send({
      bookingId: '507f1f77bcf86cd799439011',
    });
    expect(unauth.statusCode).toBe(401);

    await seedCatalogData();
    const customer = await registerAndLogin('CF Unconfigured', 'cf.unconf@playnexa.test');
    const resource = await Resource.findOne({ name: 'Cricket Box Alpha' }).lean();
    const startAt = new Date(Date.now() + 2 * 86400000);
    startAt.setUTCHours(11, 0, 0, 0);

    const bookRes = await customer.post('/api/bookings').send({
      resourceId: String(resource._id),
      startAt: startAt.toISOString(),
      durationMinutes: 60,
      participantCount: 10,
    });
    expect(bookRes.statusCode).toBe(201);
    const bookingId = bookRes.body.data.booking._id;

    process.env.CASHFREE_CLIENT_ID = '';
    process.env.CASHFREE_CLIENT_SECRET = '';
    setCashfreeClientOverride(null);

    const res = await customer.post('/api/payments/cashfree/order').send({ bookingId });
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe('CASHFREE_GATEWAY_UNCONFIGURED');
  });

  test('Creates unique Sandbox order using trusted DB pricing, validates ownership, blocks frontend amounts & prevents duplicates', async () => {
    await seedCatalogData();
    const ownerAgent = await registerAndLogin('CF Owner Player', 'cf.player@playnexa.test');
    const otherAgent = await registerAndLogin('CF Other Player', 'cf.other@playnexa.test');

    const resource = await Resource.findOne({ name: 'Cricket Box Alpha' }).lean();
    const startAt = new Date(Date.now() + 3 * 86400000);
    startAt.setUTCHours(12, 0, 0, 0);

    const bookRes = await ownerAgent.post('/api/bookings').send({
      resourceId: String(resource._id),
      startAt: startAt.toISOString(),
      durationMinutes: 60,
      participantCount: 10,
    });
    expect(bookRes.statusCode).toBe(201);
    const booking = bookRes.body.data.booking;
    const bookingId = booking._id;
    const expectedAmountInr = Number((booking.pricingBreakdown.finalPaise / 100).toFixed(2));

    let sdkCallCount = 0;
    let lastPayloadReceived = null;

    setCashfreeClientOverride({
      async PGCreateOrder(payload) {
        sdkCallCount += 1;
        lastPayloadReceived = payload;
        return {
          data: {
            cf_order_id: 'cf_internal_987654',
            order_id: payload.order_id,
            order_amount: payload.order_amount,
            order_currency: payload.order_currency,
            payment_session_id: `session_${payload.order_id}`,
            order_status: 'ACTIVE',
          },
        };
      },
    });

    // Reject frontend-supplied amount tampering via strict schema
    const tampered = await ownerAgent.post('/api/payments/cashfree/order').send({
      bookingId,
      amount: 1,
    });
    expect(tampered.statusCode).toBe(400);
    expect(sdkCallCount).toBe(0);

    // Reject another user trying to pay for someone else's booking
    const forbidden = await otherAgent.post('/api/payments/cashfree/order').send({ bookingId });
    expect(forbidden.statusCode).toBe(403);
    expect(sdkCallCount).toBe(0);

    // Authorized owner creates Cashfree Sandbox order
    process.env.PUBLIC_BASE_URL = 'https://tunnel-demo.playnexa.test/';
    const createRes = await ownerAgent.post('/api/payments/cashfree/order').send({ bookingId });
    expect(createRes.statusCode).toBe(201);
    expect(createRes.body.data.order_id).toMatch(/^CF_/);
    expect(createRes.body.data.payment_session_id).toBe(`session_${createRes.body.data.order_id}`);
    expect(createRes.body.data.environment).toBe('SANDBOX');
    expect(createRes.body.data.order_amount).toBe(expectedAmountInr);
    expect(lastPayloadReceived.order_amount).toBe(expectedAmountInr);
    expect(lastPayloadReceived.order_meta.notify_url).toBe(
      'https://tunnel-demo.playnexa.test/api/payments/webhook'
    );
    expect(sdkCallCount).toBe(1);

    // CASHFREE_ENV switching respects PRODUCTION and defaults safely to SANDBOX
    process.env.CASHFREE_ENV = 'PRODUCTION';
    expect(getCashfreeCredentials().environment).toBe('PRODUCTION');
    process.env.CASHFREE_ENV = 'SANDBOX';
    expect(getCashfreeCredentials().environment).toBe('SANDBOX');

    // Booking must remain pending_payment (NOT confirmed or paid at Step 1)
    const freshBooking = await Booking.findById(bookingId).lean();
    expect(freshBooking.status).toBe(BOOKING_STATUS.PENDING_PAYMENT);

    // Pending payment must be persisted in MongoDB with Cashfree fields
    const storedPayment = await Payment.findOne({ bookingId, gateway: 'cashfree' }).lean();
    expect(storedPayment).toBeTruthy();
    expect(storedPayment.status).toBe(PAYMENT_STATUS.PENDING);
    expect(storedPayment.cashfreeOrderId).toBe(createRes.body.data.order_id);
    expect(storedPayment.cashfreePaymentSessionId).toBe(createRes.body.data.payment_session_id);
    expect(storedPayment.amountPaise).toBe(booking.pricingBreakdown.finalPaise);

    // Duplicate requests reuse existing pending order without calling Cashfree SDK again
    const dupRes = await ownerAgent.post('/api/payments/cashfree/order').send({ bookingId });
    expect(dupRes.statusCode).toBe(200);
    expect(dupRes.body.data.reused).toBe(true);
    expect(dupRes.body.data.order_id).toBe(createRes.body.data.order_id);
    expect(dupRes.body.data.payment_session_id).toBe(createRes.body.data.payment_session_id);
    expect(sdkCallCount).toBe(1);

    const countPending = await Payment.countDocuments({ bookingId, status: PAYMENT_STATUS.PENDING });
    expect(countPending).toBe(1);
  });
});
