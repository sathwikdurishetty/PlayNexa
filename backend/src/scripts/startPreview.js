import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.model.js';
import { MembershipPlan } from '../models/MembershipPlan.model.js';
import { Facility } from '../models/Facility.model.js';
import { provisionSuperAdmin } from './seedAdmin.js';
import { seedCatalogData } from './seedCatalog.js';
import { createApp } from '../app.js';
import { startExpireHoldsJob, stopExpireHoldsJob } from '../jobs/expireHolds.job.js';
import { startBookingRemindersJob, stopBookingRemindersJob } from '../jobs/bookingReminders.job.js';
import { logger } from '../utils/logger.js';

const startPreviewServer = async () => {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });

  await connectDatabase(replSet.getUri());

  // Seed Super Admin, Demo Customer, Multi-Sport Catalog, and Sample Membership Plan
  await provisionSuperAdmin({
    fullName: 'PlayNexa Super Admin',
    email: 'admin@playnexa.com',
    password: 'PlayNexaAdmin1!',
  });

  const existingDemo = await User.findOne({ email: 'demo@playnexa.com' });
  if (!existingDemo) {
    const passwordHash = await User.hashPassword('PlayNexaDemo1!');
    await User.create({
      fullName: 'Aarav Mehta (Demo Athlete)',
      email: 'demo@playnexa.com',
      phone: '+91 98765 43210',
      passwordHash,
      role: ROLES.CUSTOMER,
      isEmailVerified: true,
      isActive: true,
      preferences: { city: 'Bengaluru', preferredSports: ['cricket', 'motorsports'] },
    });
  }

  await seedCatalogData();

  const { SportsCategory } = await import('../models/SportsCategory.model.js');
  for (const cat of [
    { name: 'Badminton', slug: 'badminton', description: 'BWF-grade synthetic courts and floodlit indoor badminton clubs across Hyderabad.', iconKey: 'racquet', displayOrder: 0 },
    { name: 'Tennis', slug: 'tennis', description: 'Hard, clay, and floodlit championship tennis courts for singles and coaching.', iconKey: 'tennis', displayOrder: 0 },
    { name: 'Squash', slug: 'squash', description: 'Glass-back championship squash courts with climate-controlled galleries.', iconKey: 'squash', displayOrder: 0 },
  ]) {
    await SportsCategory.findOneAndUpdate({ slug: cat.slug }, { $set: cat }, { upsert: true, new: true });
  }

  const hyderabadVenue = await Facility.findOne({ slug: 'aqua-turf-pavilion' });
  const existingOwner = await User.findOne({ email: 'owner@playnexa.com' });
  if (!existingOwner && hyderabadVenue) {
    const ownerHash = await User.hashPassword('PlayNexaOwner1!');
    const ownerUser = await User.create({
      fullName: 'Vikram Reddy (Venue Partner)',
      email: 'owner@playnexa.com',
      phone: '+91 98490 11223',
      passwordHash: ownerHash,
      role: ROLES.FACILITY_OWNER,
      assignedFacilityIds: [hyderabadVenue._id],
      isEmailVerified: true,
      isActive: true,
    });
    hyderabadVenue.ownerId = ownerUser._id;
    await hyderabadVenue.save();
  }

  const apex = await Facility.findOne({ slug: 'apex-arena-bengaluru' });
  if (apex) {
    await MembershipPlan.findOneAndUpdate(
      { facilityId: apex._id, name: 'Apex Gold Pass' },
      {
        $set: {
          facilityId: apex._id,
          name: 'Apex Gold Pass',
          tier: 'gold',
          description: '20% member discount on all Apex Arena sports and priority access.',
          pricePaise: 199900,
          durationDays: 30,
          discountPercent: 20,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
  }

  startExpireHoldsJob();
  startBookingRemindersJob();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info('PlayNexa Preview Server running (ephemeral local replica set)', {
      url: `http://localhost:${env.PORT}`,
      demoCustomer: 'demo@playnexa.com / PlayNexaDemo1!',
      demoOwner: 'owner@playnexa.com / PlayNexaOwner1!',
      superAdmin: 'admin@playnexa.com / PlayNexaAdmin1!',
    });
  });

  const shutdown = async () => {
    stopExpireHoldsJob();
    stopBookingRemindersJob();
    server.close(async () => {
      await disconnectDatabase();
      await replSet.stop();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

startPreviewServer().catch((err) => {
  logger.error('Failed to start PlayNexa Preview Server', { error: err });
  process.exit(1);
});
