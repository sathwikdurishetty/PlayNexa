import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { seedCatalogData } from '../../src/scripts/seedCatalog.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';
import { Resource } from '../../src/models/Resource.model.js';
import { Booking } from '../../src/models/Booking.model.js';
import { releaseExpiredHolds } from '../../src/services/booking.service.js';
import { computeSlotUnitPricePaise } from '../../src/utils/time.util.js';

describe('Phase 5 Flexible Booking Engine & Concurrency Integration Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  afterEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  const registerAndLogin = async (email, fullName = 'Test Athlete') => {
    const payload = { fullName, email, password: 'AthletePassword1!' };
    await request(app).post('/api/auth/register').send(payload);
    const otp = getLastIssuedOtpForTest(email, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email, otp });
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email, password: payload.password });
    return agent;
  };

  const getFutureUtcSlot = (daysAhead = 2, hour = 14) => {
    const d = new Date(Date.now() + daysAhead * 86400000);
    d.setUTCHours(hour, 0, 0, 0);
    return d;
  };

  test('Concurrent double-booking on exclusive resource allows exactly one booking and rejects the second with 409', async () => {
    await seedCatalogData();
    const cricketBox = await Resource.findOne({ name: 'Cricket Box Alpha' });
    const [agentA, agentB] = await Promise.all([
      registerAndLogin('playerA@playnexa.test', 'Player A'),
      registerAndLogin('playerB@playnexa.test', 'Player B'),
    ]);

    const slotStart = getFutureUtcSlot(2, 14).toISOString();

    const [resA, resB] = await Promise.all([
      agentA.post('/api/bookings').send({
        resourceId: String(cricketBox._id),
        startAt: slotStart,
        durationMinutes: 60,
        participantCount: 10,
      }),
      agentB.post('/api/bookings').send({
        resourceId: String(cricketBox._id),
        startAt: slotStart,
        durationMinutes: 60,
        participantCount: 8,
      }),
    ]);

    const statuses = [resA.statusCode, resB.statusCode].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const dateStr = slotStart.slice(0, 10);
    const availRes = await request(app).get(
      `/api/resources/${cricketBox._id}/availability?date=${dateStr}`
    );
    const targetSlot = availRes.body.data.slots.find((s) => s.startAt === slotStart);
    expect(targetSlot.isAvailable).toBe(false);
    expect(targetSlot.remainingCapacity).toBe(0);
  });

  test('Capacity-based resource enforces per-participant capacity limits without overbooking', async () => {
    await seedCatalogData();
    const kartTrack = await Resource.findOne({ name: 'Pro Kart Circuit Grid' });
    const [agentA, agentB] = await Promise.all([
      registerAndLogin('driver1@playnexa.test', 'Driver 1'),
      registerAndLogin('driver2@playnexa.test', 'Driver 2'),
    ]);

    const slotStart = getFutureUtcSlot(3, 12).toISOString();

    // Book 6 seats out of 10
    const first = await agentA.post('/api/bookings').send({
      resourceId: String(kartTrack._id),
      startAt: slotStart,
      durationMinutes: 30,
      participantCount: 6,
    });
    expect(first.statusCode).toBe(201);
    expect(first.body.data.booking.unitsBooked).toBe(6);
    const expectedUnit = computeSlotUnitPricePaise({ resource: kartTrack, slotStartAt: slotStart });
    expect(first.body.data.booking.pricingBreakdown.finalPaise).toBe(6 * expectedUnit);

    // Attempt 5 more seats -> exceeds remaining 4 -> 409 Conflict
    const overbook = await agentB.post('/api/bookings').send({
      resourceId: String(kartTrack._id),
      startAt: slotStart,
      durationMinutes: 30,
      participantCount: 5,
    });
    expect(overbook.statusCode).toBe(409);

    // Book remaining 4 seats -> succeeds
    const exactFit = await agentB.post('/api/bookings').send({
      resourceId: String(kartTrack._id),
      startAt: slotStart,
      durationMinutes: 30,
      participantCount: 4,
    });
    expect(exactFit.statusCode).toBe(201);
  });

  test('Customer data isolation, cancellation capacity release, and expired hold cleanup', async () => {
    await seedCatalogData();
    const simRig = await Resource.findOne({ name: 'F1 Rig #01' });
    const [agentA, agentB] = await Promise.all([
      registerAndLogin('racerA@playnexa.test'),
      registerAndLogin('racerB@playnexa.test'),
    ]);

    const slotStart = getFutureUtcSlot(4, 15).toISOString();
    const createRes = await agentA.post('/api/bookings').send({
      resourceId: String(simRig._id),
      startAt: slotStart,
      durationMinutes: 30,
      participantCount: 1,
    });
    expect(createRes.statusCode).toBe(201);
    const bookingId = createRes.body.data.booking._id;

    // Customer B cannot read or cancel Customer A's booking
    const readOther = await agentB.get(`/api/bookings/${bookingId}`);
    expect(readOther.statusCode).toBe(403);
    const cancelOther = await agentB.post(`/api/bookings/${bookingId}/cancel`).send({});
    expect(cancelOther.statusCode).toBe(403);

    // Customer A cancels -> slot becomes available again
    const cancelOwn = await agentA.post(`/api/bookings/${bookingId}/cancel`).send({ reason: 'Rescheduling' });
    expect(cancelOwn.statusCode).toBe(200);
    expect(cancelOwn.body.data.booking.status).toBe('cancelled');

    // Customer B can now book the freed slot, and expired hold cleanup releases it
    const rebook = await agentB.post('/api/bookings').send({
      resourceId: String(simRig._id),
      startAt: slotStart,
      durationMinutes: 30,
      participantCount: 1,
    });
    expect(rebook.statusCode).toBe(201);

    await Booking.updateOne(
      { _id: rebook.body.data.booking._id },
      { $set: { holdExpiresAt: new Date(Date.now() - 60000) } }
    );
    const released = await releaseExpiredHolds();
    expect(released).toBe(1);

    const afterExpiry = await agentA.post('/api/bookings').send({
      resourceId: String(simRig._id),
      startAt: slotStart,
      durationMinutes: 30,
      participantCount: 1,
    });
    expect(afterExpiry.statusCode).toBe(201);
  });
});
