import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { seedCatalogData } from '../../src/scripts/seedCatalog.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';
import { Resource } from '../../src/models/Resource.model.js';
import { User } from '../../src/models/User.model.js';
import { QRAccessToken } from '../../src/models/QRAccessToken.model.js';
import { Payment } from '../../src/models/Payment.model.js';
import { ROLES } from '../../src/config/constants.js';
import { setCashfreeClientOverride } from '../../src/services/cashfree.client.js';

describe('Multi-Facility Marketplace, Partner Onboarding & Hyderabad Discovery Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  beforeEach(async () => {
    await seedCatalogData();
    process.env.CASHFREE_CLIENT_ID = 'cf_test_key_marketplace';
    process.env.CASHFREE_CLIENT_SECRET = 'cf_test_secret_marketplace_123';
    delete process.env.GOOGLE_PLACES_API_KEY;

    setCashfreeClientOverride({
      async PGCreateOrder(opts) {
        return {
          data: {
            cf_order_id: 'cf_mkt_order_1',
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
            order_amount: stored ? Number((stored.amountPaise / 100).toFixed(2)) : 1000,
            order_currency: 'INR',
            order_status: 'PAID',
          },
        };
      },
      async PGOrderFetchPayments(orderId) {
        return {
          data: [
            {
              cf_payment_id: 'cf_pay_mkt_001',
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

  test('GET /api/discovery/config and /api/discovery/places return Hyderabad defaults and honest API state', async () => {
    const cfgRes = await request(app).get('/api/discovery/config');
    expect(cfgRes.statusCode).toBe(200);
    expect(cfgRes.body.data.defaultLocation.city).toBe('Hyderabad');
    expect(cfgRes.body.data.localities.length).toBeGreaterThanOrEqual(8);
    expect(cfgRes.body.data.googlePlacesConfigured).toBe(false);
    expect(Array.isArray(cfgRes.body.data.availableSports)).toBe(true);
    const sportNames = cfgRes.body.data.availableSports.map((s) => s.name);
    expect(sportNames).toContain('Football');
    expect(sportNames).toContain('Swimming & Aquatics');
    expect(sportNames).not.toContain('Racing & Motorsports');

    const hydRes = await request(app).get('/api/discovery/places?city=Hyderabad');
    expect(hydRes.statusCode).toBe(200);
    expect(hydRes.body.data.citySupported).toBe(true);
    expect(hydRes.body.data.bookableFacilities.length).toBeGreaterThanOrEqual(1);
    expect(
      hydRes.body.data.bookableFacilities.every((f) => /hyderabad/i.test(f.address?.city || ''))
    ).toBe(true);

    const blrRes = await request(app).get('/api/discovery/places?city=Bengaluru');
    expect(blrRes.statusCode).toBe(200);
    expect(blrRes.body.data.citySupported).toBe(false);
    expect(blrRes.body.data.bookableFacilities).toEqual([]);
    expect(blrRes.body.data.googlePlacesMessage).toContain('PlayNexa is expanding to Bengaluru');

    const bomRes = await request(app).get('/api/discovery/places?city=Mumbai');
    expect(bomRes.statusCode).toBe(200);
    expect(bomRes.body.data.citySupported).toBe(false);
    expect(bomRes.body.data.bookableFacilities).toEqual([]);

    const placesRes = await request(app).get('/api/discovery/places?city=all');
    expect(placesRes.statusCode).toBe(200);
    expect(placesRes.body.data.citySupported).toBe(true);
    expect(placesRes.body.data.googlePlacesConfigured).toBe(false);
    expect(placesRes.body.data.googlePlacesStatus).toBe('not_configured');
    expect(placesRes.body.data.discoveredFacilities).toEqual([]);
    expect(Array.isArray(placesRes.body.data.bookableFacilities)).toBe(true);
    expect(placesRes.body.data.bookableFacilities.length).toBeGreaterThanOrEqual(1);
    expect(
      placesRes.body.data.bookableFacilities.every((f) => /hyderabad/i.test(f.address?.city || ''))
    ).toBe(true);
    expect(typeof placesRes.body.data.bookableFacilities[0].distanceKm).toBe('number');
  });

  test('Partner lifecycle: registration, pending visibility guard, Super Admin approval, commission split & cross-facility QR isolation', async () => {
    // 1. Register Partner A
    const regRes = await request(app).post('/api/partner/register').send({
      fullName: 'Rohan Reddy',
      email: 'rohan.owner@playnexa.test',
      phone: '+91 9848011223',
      password: 'OwnerPassword1!',
    });
    expect(regRes.statusCode).toBe(201);

    const otp = getLastIssuedOtpForTest('rohan.owner@playnexa.test', OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: 'rohan.owner@playnexa.test', otp });

    const ownerAgent = request.agent(app);
    const loginRes = await ownerAgent.post('/api/auth/partner/login').send({
      email: 'rohan.owner@playnexa.test',
      password: 'OwnerPassword1!',
    });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.body.data.user.role).toBe(ROLES.FACILITY_OWNER);

    // 2. Submit new Hyderabad facility (pending approval)
    const submitRes = await ownerAgent.post('/api/partner/facilities').send({
      name: 'Jubilee Racquet House',
      description: 'Boutique indoor courts in Jubilee Hills',
      address: {
        line1: 'Road No 36, Jubilee Hills',
        area: 'Jubilee Hills',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500033',
      },
      coordinates: { lat: 17.4326, lng: 78.4071 },
      courts: [
        {
          name: 'Center Court 1',
          categorySlug: 'badminton',
          priceInr: 1000,
          slotDurationMinutes: 60,
          capacity: 1,
        },
      ],
    });
    expect(submitRes.statusCode).toBe(201);
    const pendingFacility = submitRes.body.data.facility;
    expect(pendingFacility.approvalStatus).toBe('pending');

    // Verify pending facility is hidden from public discovery
    const publicListBefore = await request(app).get('/api/facilities?city=Hyderabad');
    expect(publicListBefore.statusCode).toBe(200);
    expect(publicListBefore.body.data.facilities.map((f) => f.name)).not.toContain('Jubilee Racquet House');

    const pendingResource = await Resource.findOne({ facilityId: pendingFacility._id }).lean();
    expect(pendingResource).toBeTruthy();

    // Verify Customer cannot book unapproved facility
    await request(app).post('/api/auth/register').send({
      fullName: 'Ananya Player',
      email: 'ananya.player@playnexa.test',
      password: 'PlayerPassword1!',
    });
    const custOtp = getLastIssuedOtpForTest('ananya.player@playnexa.test', OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: 'ananya.player@playnexa.test', otp: custOtp });
    const customerAgent = request.agent(app);
    await customerAgent.post('/api/auth/login').send({
      email: 'ananya.player@playnexa.test',
      password: 'PlayerPassword1!',
    });

    const startAt = new Date(Date.now() + 2 * 86400000);
    startAt.setUTCHours(11, 0, 0, 0);
    const blockedBooking = await customerAgent.post('/api/bookings').send({
      resourceId: String(pendingResource._id),
      startAt: startAt.toISOString(),
      durationMinutes: 60,
      participantCount: 1,
    });
    expect([400, 403, 404]).toContain(blockedBooking.statusCode);

    // 3. Super Admin approves facility with custom 12% commission
    const adminPasswordHash = await User.hashPassword('Admin@PlayNexa1!');
    await User.create({
      fullName: 'Super Admin',
      email: 'admin.test@playnexa.com',
      passwordHash: adminPasswordHash,
      role: ROLES.SUPER_ADMIN,
      isEmailVerified: true,
    });
    const adminAgent = request.agent(app);
    const adminLoginRes = await adminAgent.post('/api/auth/admin/login').send({
      email: 'admin.test@playnexa.com',
      password: 'Admin@PlayNexa1!',
    });
    expect(adminLoginRes.statusCode).toBe(200);

    const approveRes = await adminAgent.patch(`/api/admin/facilities/${pendingFacility._id}/approval`).send({
      approvalStatus: 'approved',
      commissionPercent: 12,
    });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body.data.facility.approvalStatus).toBe('approved');
    expect(approveRes.body.data.facility.commissionPercent).toBe(12);

    // Public catalog & discovery now include Jubilee Racquet House with Hyderabad locality filtering
    const publicListAfter = await request(app).get('/api/facilities?city=Hyderabad');
    expect(publicListAfter.body.data.facilities.map((f) => f.name)).toContain('Jubilee Racquet House');

    const hyderabadDiscovery = await request(app).get('/api/discovery/places?city=Hyderabad&locality=Jubilee+Hills');
    expect(hyderabadDiscovery.statusCode).toBe(200);
    expect(hyderabadDiscovery.body.data.bookableFacilities.map((f) => f.name)).toContain('Jubilee Racquet House');

    // 4. Customer books & pays via Cashfree -> verify 12% commission split
    const bookingRes = await customerAgent.post('/api/bookings').send({
      resourceId: String(pendingResource._id),
      startAt: startAt.toISOString(),
      durationMinutes: 60,
      participantCount: 1,
    });
    expect(bookingRes.statusCode).toBe(201);
    const bookingId = bookingRes.body.data.booking._id;

    const orderRes = await customerAgent.post('/api/payments/cashfree/order').send({ bookingId });
    expect(orderRes.statusCode).toBe(201);
    const orderId = orderRes.body.data.order_id;

    const verifyPayRes = await customerAgent.post('/api/payments/cashfree/verify').send({ orderId });
    expect(verifyPayRes.statusCode).toBe(200);
    const qrPayload = verifyPayRes.body.data.qrCredential?.qrPayload;
    expect(typeof qrPayload).toBe('string');

    // Owner A overview reflects gross revenue, 12% commission, 88% net payout
    const overviewRes = await ownerAgent.get('/api/owner/overview');
    expect(overviewRes.statusCode).toBe(200);
    expect(overviewRes.body.data.kpis.grossRevenuePaise).toBeGreaterThanOrEqual(100000);
    expect(overviewRes.body.data.kpis.commissionPaise).toBe(
      Math.round(overviewRes.body.data.kpis.grossRevenuePaise * 0.12)
    );
    expect(overviewRes.body.data.kpis.netPayoutPaise).toBe(
      overviewRes.body.data.kpis.grossRevenuePaise - overviewRes.body.data.kpis.commissionPaise
    );

    // 5. Cross-facility QR check-in isolation: Owner B (another owner) must receive 403
    const otherOwnerPass = await User.hashPassword('OtherOwner1!');
    await User.create({
      fullName: 'Other Owner',
      email: 'other.owner@playnexa.test',
      passwordHash: otherOwnerPass,
      role: ROLES.FACILITY_OWNER,
      isEmailVerified: true,
    });
    const otherOwnerAgent = request.agent(app);
    await otherOwnerAgent.post('/api/auth/partner/login').send({
      email: 'other.owner@playnexa.test',
      password: 'OtherOwner1!',
    });

    const crossCheckInRes = await otherOwnerAgent.post('/api/owner/checkins/verify').send({ qrPayload });
    expect(crossCheckInRes.statusCode).toBe(403);

    // Before check-in window starts, Owner A gets 400 QR_OUTSIDE_WINDOW
    const earlyCheckInRes = await ownerAgent.post('/api/owner/checkins/verify').send({ qrPayload });
    expect(earlyCheckInRes.statusCode).toBe(400);

    // Enter valid check-in window: Authorized Owner A checks in once, duplicate blocked with 409
    await QRAccessToken.updateOne({ bookingId }, { $set: { validFrom: new Date(Date.now() - 60000) } });
    const validCheckInRes = await ownerAgent.post('/api/owner/checkins/verify').send({ qrPayload });
    expect(validCheckInRes.statusCode).toBe(200);

    const dupCheckInRes = await ownerAgent.post('/api/owner/checkins/verify').send({ qrPayload });
    expect(dupCheckInRes.statusCode).toBe(409);
  });
});
