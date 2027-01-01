import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { BOOKING_MODELS, FACILITY_APPROVAL_STATUS } from '../config/constants.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Facility } from '../models/Facility.model.js';
import { Activity } from '../models/Activity.model.js';
import { Resource } from '../models/Resource.model.js';
import { seedHyderabadMarketplace } from './seedHyderabad.js';
import { logger } from '../utils/logger.js';

export const seedCatalogData = async () => {
  const categorySpecs = [
    {
      name: 'Cricket',
      slug: 'cricket',
      description: 'Box cricket arenas, automated bowling nets, and high-output night practice pitches.',
      iconKey: 'cricket',
      displayOrder: 1,
    },
    {
      name: 'Basketball',
      slug: 'basketball',
      description: 'FIBA-grade hardwood indoor courts, floodlit outdoor half-courts, and coaching sessions.',
      iconKey: 'basketball',
      displayOrder: 2,
    },
    {
      name: 'Football',
      slug: 'football',
      description: 'FIFA-certified 5-a-side & 7-a-side synthetic turfs with drainage and floodlighting.',
      iconKey: 'football',
      displayOrder: 3,
    },
    {
      name: 'Racquet Sports',
      slug: 'racquet-sports',
      description: 'BWF synthetic badminton courts, glass-back squash courts, tennis, and table tennis.',
      iconKey: 'racquet',
      displayOrder: 4,
    },
    {
      name: 'Racing & Motorsports',
      slug: 'racing-motorsports',
      description: 'Outdoor floodlit go-karting circuits and force-feedback F1-style racing simulators.',
      iconKey: 'motorsport',
      displayOrder: 5,
    },
    {
      name: 'Swimming & Aquatics',
      slug: 'swimming-aquatics',
      description: 'Temperature-controlled lap pools and guided aquatic fitness sessions.',
      iconKey: 'swimming',
      displayOrder: 6,
    },
  ];

  const categoriesBySlug = {};
  for (const spec of categorySpecs) {
    const doc = await SportsCategory.findOneAndUpdate(
      { slug: spec.slug },
      { $setOnInsert: spec },
      { upsert: true, new: true }
    );
    categoriesBySlug[spec.slug] = doc;
  }

  const facilitySpecs = [
    {
      name: 'Apex Arena Bengaluru',
      slug: 'apex-arena-bengaluru',
      description:
        'Flagship multi-sport performance campus featuring floodlit box cricket cages, FIFA-grade turf, and championship basketball hardwood.',
      address: {
        line1: '100 Feet Road, Indiranagar',
        area: 'Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560038',
      },
      location: { type: 'Point', coordinates: [77.6412, 12.9784] },
      contact: { phone: '+91 80 4120 9900', email: 'concierge@apexarena.playnexa.com' },
      amenities: ['Floodlights', 'Locker Rooms', 'Equipment Rental', 'Cafe Lounge', 'Parking'],
      isFeatured: true,
      approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
      isActive: true,
    },
    {
      name: 'Velocity Motorsport Park',
      slug: 'velocity-motorsport-park',
      description:
        'Commercial karting circuit and precision F1 telemetry simulator lounge built for competitive laps and group Grand Prix sessions.',
      address: {
        line1: 'Sarjapur Main Road, Bellandur',
        area: 'Bellandur',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560103',
      },
      location: { type: 'Point', coordinates: [77.6762, 12.9279] },
      contact: { phone: '+91 80 4890 2211', email: 'grid@velocitypark.playnexa.com' },
      amenities: ['Race Telemetry', 'Helmet & Suit Gear', 'Briefing Lounge', 'Valet Parking'],
      isFeatured: true,
      approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
      isActive: true,
    },
    {
      name: 'Obsidian Racquet Club',
      slug: 'obsidian-racquet-club',
      description:
        'Acoustic-engineered indoor racquet complex offering cushioned BWF badminton courts, pro squash boxes, and table tennis studios.',
      address: {
        line1: 'Bandra West, Linking Road',
        area: 'Bandra',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
      },
      location: { type: 'Point', coordinates: [72.8347, 19.0607] },
      contact: { phone: '+91 22 6640 8820', email: 'desk@obsidianclub.playnexa.com' },
      amenities: ['Climate Control', 'Pro Shop', 'Showers', 'Physio Zone'],
      isFeatured: true,
      approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
      isActive: true,
    },
    {
      name: 'Aqua & Turf Pavilion',
      slug: 'aqua-turf-pavilion',
      description:
        'Integrated aquatic & outdoor turf center featuring an 8-lane heated pool alongside 5-a-side football and cricket net lanes.',
      address: {
        line1: 'Jubilee Hills Road No. 36',
        area: 'Jubilee Hills',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500033',
      },
      location: { type: 'Point', coordinates: [78.4071, 17.4325] },
      contact: { phone: '+91 40 2355 7100', email: 'hello@aquapavilion.playnexa.com' },
      amenities: ['Heated Pool', 'Lifeguards', 'Changing Suites', 'Parking'],
      isFeatured: true,
      approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
      isActive: true,
    },
  ];

  const facilitiesBySlug = {};
  for (const spec of facilitySpecs) {
    const doc = await Facility.findOneAndUpdate(
      { slug: spec.slug },
      { $setOnInsert: spec },
      { upsert: true, new: true }
    );
    facilitiesBySlug[spec.slug] = doc;
  }

  const activitySpecs = [
    {
      facilitySlug: 'apex-arena-bengaluru',
      categorySlug: 'cricket',
      name: 'Box Cricket Arena',
      slug: 'box-cricket-arena',
      description: 'High-bounce astro-turf enclosed box cricket for up to 12 players per match.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 6,
      maxParticipants: 14,
      resources: [
        { name: 'Cricket Box Alpha', resourceType: 'cricket_box', capacity: 1, basePricePaise: 120000, weekendPricePaise: 150000 },
        { name: 'Cricket Box Beta', resourceType: 'cricket_box', capacity: 1, basePricePaise: 140000, weekendPricePaise: 170000 },
      ],
    },
    {
      facilitySlug: 'apex-arena-bengaluru',
      categorySlug: 'basketball',
      name: 'Indoor Hardwood Basketball',
      slug: 'indoor-hardwood-basketball',
      description: 'Shock-absorbent maple court for full-court runs and skills training.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 2,
      maxParticipants: 12,
      resources: [
        { name: 'Maple Court 1', resourceType: 'court', capacity: 1, basePricePaise: 160000, weekendPricePaise: 190000 },
      ],
    },
    {
      facilitySlug: 'velocity-motorsport-park',
      categorySlug: 'racing-motorsports',
      name: 'Go-Karting Grand Prix Session',
      slug: 'go-karting-session',
      description: '15-minute timed circuit heats with live lap telemetry. Book per driver seat.',
      bookingModel: BOOKING_MODELS.CAPACITY_SESSION,
      defaultDurationMinutes: 30,
      minParticipants: 1,
      maxParticipants: 10,
      resources: [
        {
          name: 'Pro Kart Circuit Grid',
          resourceType: 'kart_track',
          capacity: 10,
          unitType: 'per_person',
          basePricePaise: 65000,
          weekendPricePaise: 80000,
          slotDurationMinutes: 30,
          allowedDurations: [30],
        },
      ],
    },
    {
      facilitySlug: 'velocity-motorsport-park',
      categorySlug: 'racing-motorsports',
      name: 'F1 Telemetry Racing Simulator',
      slug: 'f1-racing-simulator',
      description: 'Direct-drive motion cockpit with laser-scanned Grand Prix circuits.',
      bookingModel: BOOKING_MODELS.CONFIGURABLE_SESSION,
      defaultDurationMinutes: 30,
      minParticipants: 1,
      maxParticipants: 1,
      resources: [
        {
          name: 'F1 Rig #01',
          resourceType: 'simulator',
          capacity: 1,
          unitType: 'per_slot',
          basePricePaise: 45000,
          weekendPricePaise: 55000,
          slotDurationMinutes: 30,
          allowedDurations: [30, 60],
        },
        {
          name: 'F1 Rig #02',
          resourceType: 'simulator',
          capacity: 1,
          unitType: 'per_slot',
          basePricePaise: 45000,
          weekendPricePaise: 55000,
          slotDurationMinutes: 30,
          allowedDurations: [30, 60],
        },
      ],
    },
    {
      facilitySlug: 'obsidian-racquet-club',
      categorySlug: 'racquet-sports',
      name: 'BWF Badminton Courts',
      slug: 'bwf-badminton-courts',
      description: 'Pro-grade synthetic mats with anti-glare overhead lighting.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 2,
      maxParticipants: 4,
      resources: [
        { name: 'Court Noir 1', resourceType: 'court', capacity: 1, basePricePaise: 70000, weekendPricePaise: 90000 },
        { name: 'Court Noir 2', resourceType: 'court', capacity: 1, basePricePaise: 70000, weekendPricePaise: 90000 },
      ],
    },
    {
      facilitySlug: 'aqua-turf-pavilion',
      categorySlug: 'football',
      name: '5-a-Side Floodlit Football Turf',
      slug: 'five-a-side-football-turf',
      description: 'All-weather shock-padded turf built for fast-paced 5v5 matches.',
      bookingModel: BOOKING_MODELS.PARTICIPANT_BASED,
      defaultDurationMinutes: 60,
      minParticipants: 6,
      maxParticipants: 12,
      resources: [
        { name: 'Turf Pitch North', resourceType: 'turf', capacity: 1, basePricePaise: 180000, weekendPricePaise: 220000 },
      ],
    },
    {
      facilitySlug: 'aqua-turf-pavilion',
      categorySlug: 'swimming-aquatics',
      name: 'Heated Lap Swimming Session',
      slug: 'heated-lap-swimming',
      description: 'Guided 60-minute temperature-controlled pool access with per-swimmer capacity.',
      bookingModel: BOOKING_MODELS.CAPACITY_SESSION,
      defaultDurationMinutes: 60,
      minParticipants: 1,
      maxParticipants: 15,
      resources: [
        {
          name: 'Olympic Lap Pool Deck',
          resourceType: 'pool_lane',
          capacity: 15,
          unitType: 'per_person',
          basePricePaise: 35000,
          weekendPricePaise: 45000,
          slotDurationMinutes: 60,
          allowedDurations: [60],
        },
      ],
    },
  ];

  for (const actSpec of activitySpecs) {
    const facility = facilitiesBySlug[actSpec.facilitySlug];
    const category = categoriesBySlug[actSpec.categorySlug];

    const activity = await Activity.findOneAndUpdate(
      { facilityId: facility._id, slug: actSpec.slug },
      {
        $setOnInsert: {
          facilityId: facility._id,
          categoryId: category._id,
          name: actSpec.name,
          slug: actSpec.slug,
          description: actSpec.description,
          bookingModel: actSpec.bookingModel,
          defaultDurationMinutes: actSpec.defaultDurationMinutes,
          minParticipants: actSpec.minParticipants,
          maxParticipants: actSpec.maxParticipants,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );

    for (const resSpec of actSpec.resources) {
      await Resource.findOneAndUpdate(
        { facilityId: facility._id, name: resSpec.name },
        {
          $setOnInsert: {
            facilityId: facility._id,
            activityId: activity._id,
            categoryId: category._id,
            name: resSpec.name,
            resourceType: resSpec.resourceType,
            capacity: resSpec.capacity,
            pricing: {
              unitType: resSpec.unitType || 'per_slot',
              basePricePaise: resSpec.basePricePaise,
              weekendPricePaise: resSpec.weekendPricePaise || null,
              currency: 'INR',
            },
            slotDurationMinutes: resSpec.slotDurationMinutes || 60,
            allowedDurations: resSpec.allowedDurations || [60],
            maintenanceStatus: 'operational',
            isActive: true,
          },
        },
        { upsert: true, new: true }
      );
    }
  }

  return {
    categoriesCount: Object.keys(categoriesBySlug).length,
    facilitiesCount: Object.keys(facilitiesBySlug).length,
  };
};

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/scripts/seedCatalog.js');

if (isDirectRun) {
  (async () => {
    try {
      await connectDatabase({ requireUri: true });
      const summary = env.isTest
        ? await seedCatalogData()
        : await seedHyderabadMarketplace();
      logger.info('PlayNexa catalog seeded successfully', summary);
    } catch (error) {
      logger.error('Catalog seed failed', { error });
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  })();
}
