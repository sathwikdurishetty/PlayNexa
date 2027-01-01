import { connectDatabase, disconnectDatabase } from '../config/db.js';
import {
  BOOKING_MODELS,
  FACILITY_APPROVAL_STATUS,
  FACILITY_VERIFICATION_STATUS,
} from '../config/constants.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Facility } from '../models/Facility.model.js';
import { Activity } from '../models/Activity.model.js';
import { Resource } from '../models/Resource.model.js';
import { MembershipPlan } from '../models/MembershipPlan.model.js';
import { PlatformSetting } from '../models/PlatformSetting.model.js';
import { logger } from '../utils/logger.js';

export const HYDERABAD_SPORTS = [
  {
    name: 'Badminton',
    slug: 'badminton',
    description: 'BWF-grade cushioned wooden and synthetic indoor badminton courts across Hyderabad.',
    iconKey: 'badminton',
    displayOrder: 1,
  },
  {
    name: 'Tennis',
    slug: 'tennis',
    description: 'Floodlit outdoor clay and championship acrylic hardcourt tennis clubs.',
    iconKey: 'tennis',
    displayOrder: 2,
  },
  {
    name: 'Squash',
    slug: 'squash',
    description: 'Acoustic timber-floor and glass-walled indoor tournament squash boxes.',
    iconKey: 'squash',
    displayOrder: 3,
  },
  {
    name: 'Basketball',
    slug: 'basketball',
    description: 'Regulation indoor hardwood courts built for full-court runs and academy drills.',
    iconKey: 'basketball',
    displayOrder: 4,
  },
  {
    name: 'Football',
    slug: 'football',
    description: 'Covered and floodlit 5-a-side artificial turf football pitches across Hyderabad.',
    iconKey: 'football',
    displayOrder: 5,
  },
  {
    name: 'Cricket',
    slug: 'cricket',
    description: 'Floodlit astro-turf box cricket cages and netted cricket turf arenas across Hyderabad.',
    iconKey: 'cricket',
    displayOrder: 6,
  },
  {
    name: 'Table Tennis',
    slug: 'table-tennis',
    description: 'Competition-grade indoor table tennis halls with ITTF-approved tables.',
    iconKey: 'table-tennis',
    displayOrder: 7,
  },
  {
    name: 'Swimming & Aquatics',
    slug: 'swimming-aquatics',
    description: 'Temperature-controlled 8-lane lap swimming decks with certified lifeguards.',
    iconKey: 'swimming',
    displayOrder: 8,
  },
];

// One distinct approved facility & sport per Hyderabad locality with real verified photography
export const HYDERABAD_LOCALITY_VENUES = [
  {
    facility: {
      name: 'Feathercraft Badminton Academy — Gachibowli',
      slug: 'gachibowli-shuttle-house',
      description:
        'Premier indoor badminton academy in Gachibowli featuring maple-sprung BWF wooden courts and anti-glare LED bays.',
      address: {
        line1: 'Plot 14, Financial District Road, Gachibowli',
        area: 'Gachibowli',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500032',
      },
      coordinates: [78.3489, 17.4401],
      contact: { phone: '+91 40 2300 4101', email: 'desk@gachibowlishuttle.playnexa.com' },
      images: ['/images/real-basketball_a.jpg'],
      amenities: ['BWF Wooden Courts', 'Changing Suites', 'Pro Shop', 'Drinking Water', 'Parking'],
      isFeatured: true,
    },
    categorySlug: 'badminton',
    activity: {
      name: 'Indoor Wooden Badminton Courts',
      slug: 'gachibowli-badminton-courts',
      description: 'Pro-grade indoor badminton courts for singles and doubles hourly play.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 2,
      maxParticipants: 4,
    },
    resources: [
      { name: 'Wood Court A1', resourceType: 'court', basePricePaise: 60000, weekendPricePaise: 75000 },
      { name: 'Wood Court A2', resourceType: 'court', basePricePaise: 60000, weekendPricePaise: 75000 },
    ],
  },
  {
    facility: {
      name: 'Baseline Hardcourt Tennis Club — Madhapur',
      slug: 'madhapur-tennis-pavilion',
      description:
        'Indoor championship blue hardcourt tennis club in Madhapur built for all-weather rallies and private coaching.',
      address: {
        line1: 'Kavuri Hills Phase II, Madhapur',
        area: 'Madhapur',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500081',
      },
      coordinates: [78.3908, 17.4486],
      contact: { phone: '+91 40 2311 5202', email: 'bookings@madhapurtennis.playnexa.com' },
      images: ['/images/wiki-tennis-court.jpg'],
      amenities: ['All-Weather Indoor Courts', 'Ball Machine Rental', 'Viewing Gallery', 'Parking'],
      isFeatured: true,
    },
    categorySlug: 'tennis',
    activity: {
      name: 'Indoor Hardcourt Tennis',
      slug: 'madhapur-indoor-tennis',
      description: 'ITF-paced blue acrylic hardcourts protected from glare and rain.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 2,
      maxParticipants: 4,
    },
    resources: [
      { name: 'Hardcourt 1', resourceType: 'court', basePricePaise: 90000, weekendPricePaise: 110000 },
      { name: 'Hardcourt 2', resourceType: 'court', basePricePaise: 90000, weekendPricePaise: 110000 },
    ],
  },
  {
    facility: {
      name: 'Glasshouse Squash Studio — Kondapur',
      slug: 'kondapur-glass-squash',
      description:
        'Climate-controlled Kondapur squash club featuring WSF-dimension hardwood courts and glass spectator backs.',
      address: {
        line1: 'Botanical Garden Road, Kondapur',
        area: 'Kondapur',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500084',
      },
      coordinates: [78.3568, 17.4622],
      contact: { phone: '+91 40 2304 6303', email: 'play@kondapursquash.playnexa.com' },
      images: ['/images/wiki-squash-sport-.jpg'],
      amenities: ['Climate Control', 'Glass Back Wall', 'Showers', 'Lockers'],
      isFeatured: false,
    },
    categorySlug: 'squash',
    activity: {
      name: 'Championship Squash Boxes',
      slug: 'kondapur-squash-boxes',
      description: 'High-response maple squash courts for 45 and 60-minute match bookings.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 1,
      maxParticipants: 2,
    },
    resources: [
      { name: 'Squash Box Alpha', resourceType: 'court', basePricePaise: 70000, weekendPricePaise: 85000 },
    ],
  },
  {
    facility: {
      name: 'Crestline Hardwood Basketball — HITEC City',
      slug: 'hitec-city-hardwood-arena',
      description:
        'Full-court indoor maple basketball gymnasium near Mindspace HITEC City for evening corporate runs and leagues.',
      address: {
        line1: 'Cyber Towers Junction, HITEC City',
        area: 'HITEC City',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500081',
      },
      coordinates: [78.3772, 17.4435],
      contact: { phone: '+91 40 2319 7404', email: 'arena@hitecthoops.playnexa.com' },
      images: ['/images/sport-basketball.jpg'],
      amenities: ['Maple Hardwood', 'Digital Shot Clock', 'Locker Suites', 'Parking'],
      isFeatured: true,
    },
    categorySlug: 'basketball',
    activity: {
      name: 'Full-Court Hardwood Basketball',
      slug: 'hitec-hardwood-basketball',
      description: 'FIBA-regulated wooden court for 5v5 games and private team practices.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 2,
      maxParticipants: 12,
    },
    resources: [
      { name: 'Arena Maple Court', resourceType: 'court', basePricePaise: 150000, weekendPricePaise: 180000 },
    ],
  },
  {
    facility: {
      name: 'Strikers 5v5 Football Turf — Kukatpally',
      slug: 'kukatpally-turf-park',
      description:
        'Covered FIFA-grade 5-a-side artificial grass turf arena in Kukatpally built for high-tempo evening matches.',
      address: {
        line1: 'KPHB Phase 6 Main Road, Kukatpally',
        area: 'Kukatpally',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500072',
      },
      coordinates: [78.3996, 17.4948],
      contact: { phone: '+91 40 2305 8505', email: 'kickoff@kukatpallyturf.playnexa.com' },
      images: ['/images/wiki-five-a-side-football.jpg'],
      amenities: ['Covered Roof Turf', 'Floodlights', 'Bibs & Footballs', 'Refreshments'],
      isFeatured: false,
    },
    categorySlug: 'football',
    activity: {
      name: 'Covered 5v5 Football Turf',
      slug: 'kukatpally-5v5-football',
      description: 'Shock-absorbent turf pitch open until 11 PM for 5-a-side football.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 6,
      maxParticipants: 12,
    },
    resources: [
      { name: 'Covered Turf Pitch A', resourceType: 'turf', basePricePaise: 140000, weekendPricePaise: 170000 },
    ],
  },
  {
    facility: {
      name: 'Willow Cage Box Cricket — Miyapur',
      slug: 'miyapur-cricket-pavilion',
      description:
        'Covered astro-turf box cricket cage and floodlit net lanes in Miyapur catering to evening corporate and friend squads.',
      address: {
        line1: 'Allwyn Cross Road, Miyapur',
        area: 'Miyapur',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500049',
      },
      coordinates: [78.3614, 17.4968],
      contact: { phone: '+91 40 2304 9606', email: 'nets@miyapurcricket.playnexa.com' },
      images: ['/images/box-cricket-indoor.jpg'],
      amenities: ['Netted Box Cage', 'Astro-Turf Pitch', 'Floodlights', 'Parking'],
      isFeatured: false,
    },
    categorySlug: 'cricket',
    activity: {
      name: 'Indoor Astro-Turf Box Cricket',
      slug: 'miyapur-cricket-nets',
      description: 'Enclosed high-net box cricket pitch with true-bounce astro-turf.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 4,
      maxParticipants: 14,
    },
    resources: [
      { name: 'Turf Lane 1', resourceType: 'cricket_box', basePricePaise: 110000, weekendPricePaise: 135000 },
    ],
  },
  {
    facility: {
      name: 'SpinCraft Table Tennis Lounge — Banjara Hills',
      slug: 'banjara-hills-spin-studio',
      description:
        'Dedicated boutique table tennis hall on Road No. 12 Banjara Hills equipped with ITTF competition tables and robot feeders.',
      address: {
        line1: 'Road No. 12, Banjara Hills',
        area: 'Banjara Hills',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500034',
      },
      coordinates: [78.4347, 17.4156],
      contact: { phone: '+91 40 2331 1707', email: 'studio@banjaratt.playnexa.com' },
      images: ['/images/real-table_tennis_a.jpg'],
      amenities: ['ITTF Match Tables', 'Climate Control', 'Anti-Slip Flooring', 'Valet Parking'],
      isFeatured: false,
    },
    categorySlug: 'table-tennis',
    activity: {
      name: 'Pro Table Tennis Arena',
      slug: 'banjara-table-tennis',
      description: 'Championship competition tables with dedicated barriered match pods.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 2,
      maxParticipants: 4,
    },
    resources: [
      { name: 'Tournament Table 1', resourceType: 'court', basePricePaise: 45000, weekendPricePaise: 55000 },
      { name: 'Tournament Table 2', resourceType: 'court', basePricePaise: 45000, weekendPricePaise: 55000 },
    ],
  },
  {
    facility: {
      name: 'Meridian Olympic Swimming Club — Jubilee Hills',
      slug: 'aqua-turf-pavilion',
      description:
        'Flagship Jubilee Hills aquatic club featuring a temperature-controlled 8-lane Olympic lap pool and recovery suites.',
      address: {
        line1: 'Jubilee Hills Road No. 36',
        area: 'Jubilee Hills',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500033',
      },
      coordinates: [78.4071, 17.4325],
      contact: { phone: '+91 40 2355 7100', email: 'hello@aquapavilion.playnexa.com' },
      images: ['/images/sport-swimming.jpg'],
      amenities: ['Heated 8-Lane Pool', 'Certified Lifeguards', 'Changing Suites', 'Parking'],
      isFeatured: true,
    },
    categorySlug: 'swimming-aquatics',
    activity: {
      name: 'Heated Lap Swimming Session',
      slug: 'heated-lap-swimming',
      description: 'Guided 60-minute temperature-controlled pool access with per-swimmer capacity.',
      bookingModel: BOOKING_MODELS.CAPACITY_SESSION,
      defaultDurationMinutes: 60,
      minParticipants: 1,
      maxParticipants: 15,
    },
    resources: [
      {
        name: 'Olympic Lap Pool Deck',
        resourceType: 'pool_lane',
        capacity: 15,
        unitType: 'per_person',
        basePricePaise: 35000,
        weekendPricePaise: 45000,
      },
    ],
  },
  {
    facility: {
      name: 'ShuttleWorks Badminton Arena — LB Nagar',
      slug: 'lb-nagar-smash-centre',
      description:
        'Dedicated indoor badminton hall near LB Nagar Ring Road featuring tournament-grade wooden and synthetic courts.',
      address: {
        line1: 'Inner Ring Road, LB Nagar',
        area: 'LB Nagar',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500074',
      },
      coordinates: [78.5522, 17.3457],
      contact: { phone: '+91 40 2403 2808', email: 'courts@lbnagarsmash.playnexa.com' },
      images: ['/images/indoor-badminton-hall.jpg'],
      amenities: ['Synthetic BWF Mats', 'Showers', 'Stringing Desk', 'Parking'],
      isFeatured: false,
    },
    categorySlug: 'badminton',
    activity: {
      name: 'Synthetic Mat Badminton Courts',
      slug: 'lb-nagar-badminton',
      description: 'High-grip indoor tournament badminton courts for daily fitness and match play.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 2,
      maxParticipants: 4,
    },
    resources: [
      { name: 'Synthetic Court 1', resourceType: 'court', basePricePaise: 50000, weekendPricePaise: 65000 },
      { name: 'Synthetic Court 2', resourceType: 'court', basePricePaise: 50000, weekendPricePaise: 65000 },
    ],
  },
  {
    facility: {
      name: 'Boundary Turf Box Cricket — Uppal',
      slug: 'uppal-cricket-ground',
      description:
        'Floodlit netted box cricket arena in Uppal with cushioned turf pitches for 6v6 and 8v8 corporate matches.',
      address: {
        line1: 'Stadium Road, Uppal',
        area: 'Uppal',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500039',
      },
      coordinates: [78.5591, 17.4058],
      contact: { phone: '+91 40 2720 3909', email: 'pitch@uppalturf.playnexa.com' },
      images: ['/images/box-cricket-nets.jpg'],
      amenities: ['High-Net Box Cage', 'LED Floodlights', 'Team Dugout', 'Parking'],
      isFeatured: false,
    },
    categorySlug: 'cricket',
    activity: {
      name: 'Floodlit Turf Box Cricket',
      slug: 'uppal-box-cricket',
      description: 'High-netted artificial turf box cricket cages open late under floodlights.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 6,
      maxParticipants: 14,
    },
    resources: [
      { name: 'Uppal Stadium Turf A', resourceType: 'cricket_box', basePricePaise: 120000, weekendPricePaise: 150000 },
    ],
  },
  {
    facility: {
      name: 'Deccan Clay Tennis Club — Secunderabad',
      slug: 'secunderabad-heritage-tennis',
      description:
        'Classic red clay outdoor tennis club in Secunderabad offering crisp morning and floodlit evening court bookings.',
      address: {
        line1: 'Parade Ground Avenue, Secunderabad',
        area: 'Secunderabad',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500003',
      },
      coordinates: [78.4983, 17.4399],
      contact: { phone: '+91 40 2780 4910', email: 'club@secunderabadtennis.playnexa.com' },
      images: ['/images/sport-tennis.jpg'],
      amenities: ['Red Clay Courts', 'Tower Floodlights', 'Club Lounge', 'Parking'],
      isFeatured: false,
    },
    categorySlug: 'tennis',
    activity: {
      name: 'Outdoor Red Clay Tennis',
      slug: 'secunderabad-clay-tennis',
      description: 'Traditional brushed clay courts for singles and doubles tennis.',
      bookingModel: BOOKING_MODELS.TIME_SLOT,
      defaultDurationMinutes: 60,
      minParticipants: 2,
      maxParticipants: 4,
    },
    resources: [
      { name: 'Clay Court 1', resourceType: 'court', basePricePaise: 80000, weekendPricePaise: 100000 },
      { name: 'Clay Court 2', resourceType: 'court', basePricePaise: 80000, weekendPricePaise: 100000 },
    ],
  },
];

export const HYDERABAD_MEMBERSHIP_PLANS = [
  {
    name: 'Basic Access Pass',
    tier: 'basic',
    description:
      'Essential Hyderabad player pass offering 5% automatic savings and priority digital QR gate entry across all 11 localities.',
    pricePaise: 49900,
    durationDays: 30,
    discountPercent: 5,
    benefits: [
      '5% instant discount on Hyderabad court bookings',
      'Instant encrypted QR pass generation',
      'Flexible cancellation window tracking',
    ],
    isActive: true,
  },
  {
    name: 'Premium Player Pass',
    tier: 'premium',
    description:
      'Ideal for weekly badminton, tennis, squash, and turf athletes seeking 15% savings across every Hyderabad venue.',
    pricePaise: 149900,
    durationDays: 30,
    discountPercent: 15,
    benefits: [
      '15% automatic discount across all 11 Hyderabad localities',
      'Valid for badminton, tennis, squash, football & cricket',
      'Instant Cashfree activation & member ledger',
    ],
    isActive: true,
  },
  {
    name: 'Elite Club Pass',
    tier: 'elite',
    description:
      'Top-tier citywide membership granting 25% savings across all PlayNexa Hyderabad courts plus flagship club privileges.',
    pricePaise: 299900,
    durationDays: 30,
    discountPercent: 25,
    benefits: [
      '25% automatic discount on every eligible Hyderabad booking',
      'Priority booking access where enabled by partner venues',
      'VIP aquatic & multi-sport club coverage across Hyderabad',
    ],
    isActive: true,
  },
];

export const seedHyderabadMarketplace = async () => {
  // 1. Remove any non-Hyderabad facilities and their activities/resources cleanly
  const nonHydFacilities = await Facility.find({
    'address.city': { $not: /^hyderabad$/i },
  })
    .select('_id name address.city')
    .lean();
  const nonHydIds = nonHydFacilities.map((f) => f._id);

  let removedNonHydFacilities = 0;
  if (nonHydIds.length > 0) {
    await Promise.all([
      Activity.deleteMany({ facilityId: { $in: nonHydIds } }),
      Resource.deleteMany({ facilityId: { $in: nonHydIds } }),
    ]);
    const delRes = await Facility.deleteMany({ _id: { $in: nonHydIds } });
    removedNonHydFacilities = delRes.deletedCount || 0;
  }

  // 2. Accept/approve all pending facility requests in Hyderabad
  const approvedPendingRes = await Facility.updateMany(
    { approvalStatus: { $ne: FACILITY_APPROVAL_STATUS.APPROVED } },
    {
      $set: {
        approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
        verificationStatus: FACILITY_VERIFICATION_STATUS.BOOKABLE,
        isActive: true,
      },
    }
  );

  // 3. Seed Hyderabad-only Sports Categories and delete obsolete non-Hyderabad categories
  const hyderabadSlugs = HYDERABAD_SPORTS.map((s) => s.slug);
  await SportsCategory.deleteMany({ slug: { $nin: hyderabadSlugs } });

  const categoriesBySlug = {};
  for (const spec of HYDERABAD_SPORTS) {
    const cat = await SportsCategory.findOneAndUpdate(
      { slug: spec.slug },
      {
        $setOnInsert: { slug: spec.slug, iconKey: spec.iconKey, displayOrder: spec.displayOrder },
        $set: { name: spec.name, description: spec.description, isActive: true },
      },
      { upsert: true, new: true }
    );
    categoriesBySlug[spec.slug] = cat;
  }

  // 4. Clean up legacy mismatched activities on Aqua / Meridian Club so Jubilee Hills focuses cleanly on Aquatics (1 sport, 1 facility)
  const existingAqua = await Facility.findOne({ slug: 'aqua-turf-pavilion' }).select('_id').lean();
  if (existingAqua) {
    const oldFootballActs = await Activity.find({
      facilityId: existingAqua._id,
      slug: 'five-a-side-football-turf',
    })
      .select('_id')
      .lean();
    if (oldFootballActs.length > 0) {
      const oldActIds = oldFootballActs.map((a) => a._id);
      await Resource.deleteMany({ activityId: { $in: oldActIds } });
      await Activity.deleteMany({ _id: { $in: oldActIds } });
    }
  }

  // 5. Upsert all 11 Hyderabad locality facilities, 1 sport activity & bookable courts
  const facilitiesCount = [];
  for (const entry of HYDERABAD_LOCALITY_VENUES) {
    const { facility: facSpec, categorySlug, activity: actSpec, resources } = entry;
    const category = categoriesBySlug[categorySlug];

    const facDoc = await Facility.findOneAndUpdate(
      { slug: facSpec.slug },
      {
        $setOnInsert: {
          slug: facSpec.slug,
          address: facSpec.address,
          location: { type: 'Point', coordinates: facSpec.coordinates },
          contact: facSpec.contact,
          isFeatured: facSpec.isFeatured,
        },
        $set: {
          name: facSpec.name,
          description: facSpec.description,
          amenities: facSpec.amenities,
          images: facSpec.images,
          approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
          verificationStatus: FACILITY_VERIFICATION_STATUS.BOOKABLE,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
    facilitiesCount.push(facDoc.slug);

    const actDoc = await Activity.findOneAndUpdate(
      { facilityId: facDoc._id, slug: actSpec.slug },
      {
        $setOnInsert: {
          facilityId: facDoc._id,
          categoryId: category._id,
          slug: actSpec.slug,
          bookingModel: actSpec.bookingModel,
          defaultDurationMinutes: actSpec.defaultDurationMinutes,
          minParticipants: actSpec.minParticipants,
          maxParticipants: actSpec.maxParticipants,
        },
        $set: {
          name: actSpec.name,
          description: actSpec.description,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );

    for (const resSpec of resources) {
      await Resource.findOneAndUpdate(
        { facilityId: facDoc._id, name: resSpec.name },
        {
          $setOnInsert: {
            facilityId: facDoc._id,
            activityId: actDoc._id,
            categoryId: category._id,
            name: resSpec.name,
            resourceType: resSpec.resourceType || 'court',
            capacity: resSpec.capacity || 1,
            pricing: {
              unitType: resSpec.unitType || 'per_slot',
              basePricePaise: resSpec.basePricePaise,
              weekendPricePaise: resSpec.weekendPricePaise || null,
              currency: 'INR',
            },
            slotDurationMinutes: resSpec.slotDurationMinutes || 60,
            maintenanceStatus: 'operational',
            isActive: true,
          },
          $set: {
            allowedDurations: resSpec.allowedDurations || [60, 120, 180],
          },
        },
        { upsert: true, new: true }
      );
    }
  }

  // 6. Seed 3 PlayNexa Hyderabad Membership Plans (Basic, Premium, Elite) idempotently
  for (const planSpec of HYDERABAD_MEMBERSHIP_PLANS) {
    await MembershipPlan.findOneAndUpdate(
      { name: planSpec.name, facilityId: null },
      { $setOnInsert: { ...planSpec, facilityId: null } },
      { upsert: true, new: true }
    );
  }

  // 7. Configure Platform Fee (5%) & GST (18%) globally for transparent checkout breakdown
  await PlatformSetting.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        platformName: 'PlayNexa',
        supportEmail: 'support@playnexa.com',
        defaultHoldMinutes: 10,
        defaultCommissionPercent: 10,
      },
      $set: {
        platformFeePercent: 5,
        taxPercent: 18,
      },
    },
    { upsert: true, new: true }
  );

  return {
    removedNonHydFacilities,
    approvedPendingFacilities: approvedPendingRes.modifiedCount || 0,
    hyderabadCategoriesCount: Object.keys(categoriesBySlug).length,
    hyderabadLocalitiesSeeded: facilitiesCount.length,
    membershipPlansCount: await MembershipPlan.countDocuments({ isActive: true }),
  };
};

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/scripts/seedHyderabad.js');

if (isDirectRun) {
  (async () => {
    try {
      await connectDatabase({ requireUri: true });
      const summary = await seedHyderabadMarketplace();
      logger.info('PlayNexa Hyderabad marketplace seeded cleanly', summary);
    } catch (error) {
      logger.error('Hyderabad marketplace seed failed', { error });
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  })();
}
