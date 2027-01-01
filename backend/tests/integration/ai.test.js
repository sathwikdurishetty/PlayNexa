import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { seedCatalogData } from '../../src/scripts/seedCatalog.js';
import { provisionSuperAdmin } from '../../src/scripts/seedAdmin.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';
import { Resource } from '../../src/models/Resource.model.js';
import { Booking } from '../../src/models/Booking.model.js';
import { BOOKING_STATUS } from '../../src/config/constants.js';
import { setAiClientOverride } from '../../src/ai/gemini.client.js';

describe('Phase 6 Gemini AI Intelligence & Security Integration Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  afterEach(async () => {
    setAiClientOverride(null);
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  const setupActors = async () => {
    await seedCatalogData();
    await provisionSuperAdmin({
      fullName: 'Root Admin',
      email: 'admin-ai@playnexa.com',
      password: 'AdminAiPassword1!',
    });

    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/admin/login').send({
      email: 'admin-ai@playnexa.com',
      password: 'AdminAiPassword1!',
    });

    const custPayload = {
      fullName: 'Kabir Sen',
      email: 'kabir@playnexa.test',
      password: 'CustomerAiPassword1!',
    };
    await request(app).post('/api/auth/register').send(custPayload);
    const otp = getLastIssuedOtpForTest(custPayload.email, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: custPayload.email, otp });

    const customerAgent = request.agent(app);
    await customerAgent.post('/api/auth/login').send({
      email: custPayload.email,
      password: custPayload.password,
    });

    return { adminAgent, customerAgent };
  };

  test('Natural-language discovery finds matching box cricket & budget simulator options with graceful fallback', async () => {
    const { customerAgent } = await setupActors();

    const cricketRes = await customerAgent.post('/api/ai/customer/chat').send({
      message: 'I want to play box cricket this Sunday with 10 friends under ₹1500',
    });
    expect(cricketRes.statusCode).toBe(200);
    expect(cricketRes.body.data.mode).toBe('deterministic_fallback');
    expect(cricketRes.body.data.extractedIntent.maxBudgetInr).toBe(1500);
    expect(cricketRes.body.data.extractedIntent.participantCount).toBe(10);
    expect(cricketRes.body.data.recommendations.length).toBeGreaterThanOrEqual(1);
    expect(
      cricketRes.body.data.recommendations.every((r) => r.basePriceInr <= 1500)
    ).toBe(true);

    const simRes = await customerAgent.post('/api/ai/customer/chat').send({
      message: 'Find racing simulators below ₹500',
    });
    expect(simRes.statusCode).toBe(200);
    expect(simRes.body.data.recommendations.some((r) => r.resourceName.includes('F1 Rig'))).toBe(true);
  });

  test('Gemini tool-calling loop executes authorized search tool and handles SDK failure fallback', async () => {
    const { customerAgent } = await setupActors();

    // Mock Gemini client performing a function call and returning final grounded answer
    let callCount = 0;
    setAiClientOverride({
      models: {
        async generateContent() {
          callCount += 1;
          if (callCount === 1) {
            return {
              functionCalls: [
                {
                  name: 'search_facilities_and_activities',
                  args: { query: 'karting', city: 'Bengaluru' },
                },
              ],
              candidates: [{ content: { role: 'model', parts: [{ text: 'calling tool' }] } }],
            };
          }
          return {
            text: 'Velocity Motorsport Park in Bengaluru offers Pro Kart Circuit Grid at ₹650 per driver.',
          };
        },
      },
    });

    const geminiRes = await customerAgent.post('/api/ai/customer/chat').send({
      message: 'Find go-karting in Bengaluru',
    });
    expect(geminiRes.statusCode).toBe(200);
    expect(geminiRes.body.data.mode).toBe('gemini_ai');
    expect(geminiRes.body.data.reply).toContain('Velocity Motorsport Park');

    // Simulate Gemini SDK outage -> graceful fallback still succeeds
    setAiClientOverride({
      models: {
        async generateContent() {
          throw new Error('Gemini API quota exceeded');
        },
      },
    });

    const fallbackRes = await customerAgent.post('/api/ai/customer/chat').send({
      message: 'Find go-karting in Bengaluru',
    });
    expect(fallbackRes.statusCode).toBe(200);
    expect(fallbackRes.body.data.mode).toBe('deterministic_fallback');
    expect(fallbackRes.body.data.recommendations.length).toBeGreaterThanOrEqual(1);
  });

  test('Customer is blocked from Super Admin AI BI endpoint, while Super Admin gets verified analytics', async () => {
    const { adminAgent, customerAgent } = await setupActors();

    const blocked = await customerAgent.post('/api/ai/admin/chat').send({
      message: 'Which facilities have the highest revenue?',
    });
    expect(blocked.statusCode).toBe(403);

    const adminRes = await adminAgent.post('/api/ai/admin/chat').send({
      message: 'Which sport received the most bookings this month?',
    });
    expect(adminRes.statusCode).toBe(200);
    expect(adminRes.body.data.snapshot.approvedFacilities).toBe(4);
    expect(adminRes.body.data.reply).toContain('Verified Platform Snapshot');
  });

  test('Personalized recommendations endpoint returns explainable recommendations', async () => {
    const { customerAgent } = await setupActors();

    await customerAgent.patch('/api/users/me').send({
      preferences: { city: 'Mumbai', preferredSports: ['badminton'] },
    });

    const recRes = await customerAgent.get('/api/ai/recommendations');
    expect(recRes.statusCode).toBe(200);
    expect(recRes.body.data.recommendations.length).toBeGreaterThan(0);
    expect(recRes.body.data.recommendations[0].city).toBe('Mumbai');
  });

  test('Personal spend & booking query returns only the logged-in customer verified spend summary without venue search cards', async () => {
    const { customerAgent } = await setupActors();
    const cricketBox = await Resource.findOne({ name: 'Cricket Box Alpha' });
    const slotStart = new Date(Date.now() + 2 * 86400000);
    slotStart.setUTCHours(11, 0, 0, 0);

    const bookRes = await customerAgent.post('/api/bookings').send({
      resourceId: String(cricketBox._id),
      startAt: slotStart.toISOString(),
      durationMinutes: 60,
      participantCount: 10,
    });
    expect(bookRes.statusCode).toBe(201);
    const bookingId = bookRes.body.data.booking._id;
    await Booking.updateOne({ _id: bookingId }, { $set: { status: BOOKING_STATUS.CONFIRMED } });

    const spendRes = await customerAgent.post('/api/ai/customer/chat').send({
      message: 'how much i spent on the bookings',
    });
    expect(spendRes.statusCode).toBe(200);
    expect(spendRes.body.data.recommendations).toEqual([]);
    expect(spendRes.body.data.spendSummary.confirmedBookingsCount).toBe(1);
    expect(spendRes.body.data.spendSummary.totalSpentOnBookingsInr).toBeGreaterThan(0);
    expect(spendRes.body.data.reply).toContain('Total Spent on Confirmed Bookings');
  });
});
