import { Type } from '@google/genai';
import { Facility } from '../models/Facility.model.js';
import { Activity } from '../models/Activity.model.js';
import { Resource } from '../models/Resource.model.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Booking } from '../models/Booking.model.js';
import { Payment } from '../models/Payment.model.js';
import { UserMembership } from '../models/UserMembership.model.js';
import { BOOKING_STATUS, FACILITY_APPROVAL_STATUS, PAYMENT_STATUS } from '../config/constants.js';
import { getResourceAvailability } from '../services/availability.service.js';
import { getPlatformOverview, getResourceUtilizationAnalytics } from '../services/analytics.service.js';

export const customerToolDeclarations = [
  {
    functionDeclarations: [
      {
        name: 'search_facilities_and_activities',
        description:
          'Search PlayNexa approved sports facilities, activities, and resources filtered by sport keyword, city, budget in INR, or participant count.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: { type: Type.STRING, description: 'Sport or activity keyword e.g. box cricket, karting, basketball' },
            city: { type: Type.STRING, description: 'City name e.g. Bengaluru, Mumbai, Hyderabad' },
            maxBudgetInr: { type: Type.NUMBER, description: 'Maximum budget in INR rupees' },
            participantCount: { type: Type.NUMBER, description: 'Number of players or participants' },
          },
        },
      },
      {
        name: 'check_resource_availability',
        description: 'Check real-time available slots and unit pricing for a specific resourceId on a YYYY-MM-DD date.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            resourceId: { type: Type.STRING, description: '24-char MongoDB ObjectId of the resource' },
            date: { type: Type.STRING, description: 'Date in YYYY-MM-DD format' },
          },
          required: ['resourceId', 'date'],
        },
      },
      {
        name: 'get_personalized_recommendations',
        description: 'Retrieve personalized facility & activity recommendations for the logged-in customer.',
        parameters: {
          type: Type.OBJECT,
          properties: {},
        },
      },
      {
        name: 'get_my_booking_and_spend_summary',
        description:
          'Get the logged-in customer\'s own booking counts, confirmed/pending bookings, membership spending, and total amount spent in INR.',
        parameters: {
          type: Type.OBJECT,
          properties: {},
        },
      },
    ],
  },
];

export const adminToolDeclarations = [
  {
    functionDeclarations: [
      {
        name: 'get_platform_overview_stats',
        description: 'Get live platform KPIs, bookings by category, and revenue by facility.',
        parameters: { type: Type.OBJECT, properties: {} },
      },
      {
        name: 'get_resource_utilization_stats',
        description: 'Get booking counts and revenue per resource to identify top and underutilized resources.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            days: { type: Type.NUMBER, description: 'Lookback window in days (default 30)' },
          },
        },
      },
    ],
  },
];

export const searchFacilitiesAndActivitiesTool = async ({
  query = '',
  city = '',
  maxBudgetInr = null,
  participantCount = null,
}) => {
  const facilityFilter = {
    approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
    isActive: true,
  };
  if (city && city.trim()) {
    facilityFilter['address.city'] = { $regex: city.trim(), $options: 'i' };
  }

  const facilities = await Facility.find(facilityFilter).lean();
  const facilityMap = new Map(facilities.map((f) => [String(f._id), f]));
  const facilityIds = facilities.map((f) => f._id);

  if (!facilityIds.length) return [];

  const actFilter = { facilityId: { $in: facilityIds }, isActive: true };
  if (participantCount && Number(participantCount) > 1) {
    actFilter.maxParticipants = { $gte: Number(participantCount) };
  }

  let activities = await Activity.find(actFilter).populate('categoryId', 'name slug').lean();

  if (query && query.trim()) {
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2);
    activities = activities.filter((act) => {
      const fac = facilityMap.get(String(act.facilityId));
      const haystack = `${act.name} ${act.description} ${act.categoryId?.name || ''} ${fac?.name || ''}`.toLowerCase();
      return terms.some((term) => haystack.includes(term));
    });
  }

  const activityIds = activities.map((a) => a._id);
  const resFilter = { activityId: { $in: activityIds }, isActive: true, maintenanceStatus: 'operational' };
  if (maxBudgetInr !== null && maxBudgetInr !== undefined && !Number.isNaN(Number(maxBudgetInr))) {
    resFilter['pricing.basePricePaise'] = { $lte: Math.round(Number(maxBudgetInr) * 100) };
  }

  const resources = await Resource.find(resFilter).sort({ 'pricing.basePricePaise': 1 }).lean();

  return resources.slice(0, 8).map((r) => {
    const act = activities.find((a) => String(a._id) === String(r.activityId));
    const fac = facilityMap.get(String(r.facilityId));
    return {
      resourceId: String(r._id),
      resourceName: r.name,
      resourceType: r.resourceType,
      capacity: r.capacity,
      basePriceInr: Math.round((r.pricing?.basePricePaise || 0) / 100),
      unitType: r.pricing?.unitType || 'per_slot',
      activityId: String(act?._id || ''),
      activityName: act?.name || '',
      bookingModel: act?.bookingModel || 'time_slot',
      categoryName: act?.categoryId?.name || '',
      facilityId: String(fac?._id || ''),
      facilityName: fac?.name || '',
      facilitySlug: fac?.slug || '',
      city: fac?.address?.city || '',
      area: fac?.address?.area || '',
    };
  });
};

export const getPersonalizedRecommendationsTool = async (user) => {
  const pastBookings = await Booking.find({ customerId: user._id })
    .sort({ createdAt: -1 })
    .limit(10)
    .select('categoryId facilityId')
    .lean();

  const preferredCatIds = new Set([
    ...(user.favouriteCategoryIds || []).map((id) => String(id)),
    ...pastBookings.map((b) => String(b.categoryId)),
  ]);

  const preferredSports = (user.preferences?.preferredSports || []).map((s) => s.toLowerCase());
  const preferredCity = user.preferences?.city || '';
  const maxBudgetPaise = user.preferences?.maxBudgetPaise ?? null;

  const [facilities, categories, resources] = await Promise.all([
    Facility.find({ approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED, isActive: true }).lean(),
    SportsCategory.find({ isActive: true }).lean(),
    Resource.find({ isActive: true, maintenanceStatus: 'operational' })
      .populate('activityId', 'name bookingModel')
      .populate('categoryId', 'name slug')
      .lean(),
  ]);

  const facMap = new Map(facilities.map((f) => [String(f._id), f]));
  const catMap = new Map(categories.map((c) => [String(c._id), c]));

  const scored = resources
    .filter((r) => facMap.has(String(r.facilityId)))
    .map((r) => {
      const fac = facMap.get(String(r.facilityId));
      const cat = catMap.get(String(r.categoryId?._id || r.categoryId));
      let score = (fac.ratingSummary?.average || 4) * 2;
      const reasons = [];

      if (preferredCity && fac.address?.city?.toLowerCase() === preferredCity.toLowerCase()) {
        score += 10;
        reasons.push(`Located in your preferred city (${fac.address.city})`);
      }
      if (preferredCatIds.has(String(cat?._id))) {
        score += 8;
        reasons.push(`Matches your ${cat?.name} activity history/favourites`);
      }
      if (preferredSports.some((s) => `${cat?.name} ${r.activityId?.name}`.toLowerCase().includes(s))) {
        score += 6;
        reasons.push('Matches your preferred sports');
      }
      if (maxBudgetPaise !== null && r.pricing.basePricePaise <= maxBudgetPaise) {
        score += 5;
        reasons.push(`Within your ₹${Math.round(maxBudgetPaise / 100)} budget`);
      }
      if (!reasons.length) {
        reasons.push('Top-rated verified PlayNexa experience');
      }

      return {
        score,
        reasons,
        resourceId: String(r._id),
        resourceName: r.name,
        activityName: r.activityId?.name || '',
        categoryName: cat?.name || '',
        facilityName: fac.name,
        facilitySlug: fac.slug,
        city: fac.address?.city || '',
        basePriceInr: Math.round(r.pricing.basePricePaise / 100),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return scored;
};

export const getCustomerBookingAndSpendSummaryTool = async (user) => {
  if (!user?._id) {
    return {
      totalBookingsCount: 0,
      confirmedBookingsCount: 0,
      pendingBookingsCount: 0,
      cancelledBookingsCount: 0,
      totalSpentOnBookingsInr: 0,
      totalSpentOnMembershipsInr: 0,
      totalSpentOverallInr: 0,
      pendingPaymentInr: 0,
      recentBookings: [],
    };
  }

  const [bookings, paidPayments, activeMemberships] = await Promise.all([
    Booking.find({ customerId: user._id })
      .populate('facilityId', 'name address.area')
      .populate('resourceId', 'name')
      .sort({ createdAt: -1 })
      .lean(),
    Payment.find({ customerId: user._id, status: PAYMENT_STATUS.PAID }).lean(),
    UserMembership.find({
      customerId: user._id,
      status: 'active',
      expiresAt: { $gt: new Date() },
    })
      .populate('planId', 'name discountPercent')
      .lean(),
  ]);

  const paidBookingIds = new Set();
  let totalSpentOnBookingsPaise = 0;
  let totalSpentOnMembershipsPaise = 0;

  for (const p of paidPayments) {
    if (p.purpose === 'membership') {
      totalSpentOnMembershipsPaise += Number(p.amountPaise || 0);
    } else {
      totalSpentOnBookingsPaise += Number(p.amountPaise || 0);
      if (p.bookingId) paidBookingIds.add(String(p.bookingId));
    }
  }

  const settledStatuses = new Set([
    BOOKING_STATUS.CONFIRMED,
    BOOKING_STATUS.CHECKED_IN,
    BOOKING_STATUS.COMPLETED,
  ]);

  let confirmedBookingsCount = 0;
  let pendingBookingsCount = 0;
  let cancelledBookingsCount = 0;
  let pendingPaymentPaise = 0;

  for (const b of bookings) {
    if (settledStatuses.has(b.status)) {
      confirmedBookingsCount += 1;
      if (!paidBookingIds.has(String(b._id))) {
        totalSpentOnBookingsPaise += Number(b.pricingBreakdown?.finalPaise || 0);
      }
    } else if (b.status === BOOKING_STATUS.PENDING_PAYMENT) {
      pendingBookingsCount += 1;
      pendingPaymentPaise += Number(b.pricingBreakdown?.finalPaise || 0);
    } else {
      cancelledBookingsCount += 1;
    }
  }

  const totalSpentOnBookingsInr = Math.round(totalSpentOnBookingsPaise / 100);
  const totalSpentOnMembershipsInr = Math.round(totalSpentOnMembershipsPaise / 100);
  const totalSpentOverallInr = Math.round(
    (totalSpentOnBookingsPaise + totalSpentOnMembershipsPaise) / 100
  );

  return {
    customerName: user.fullName || user.email,
    totalBookingsCount: bookings.length,
    confirmedBookingsCount,
    pendingBookingsCount,
    cancelledBookingsCount,
    totalSpentOnBookingsInr,
    totalSpentOnMembershipsInr,
    totalSpentOverallInr,
    pendingPaymentInr: Math.round(pendingPaymentPaise / 100),
    activeMemberships: activeMemberships.map((m) => ({
      planName: m.planId?.name || 'Membership Pass',
      discountPercent: m.planId?.discountPercent || 0,
      expiresAt: m.expiresAt,
    })),
    recentBookings: bookings.slice(0, 6).map((b) => ({
      bookingReference: b.bookingReference,
      facilityName: b.facilityId?.name || 'Booked Venue',
      resourceName: b.resourceId?.name || 'Court',
      status: b.status,
      amountInr: Math.round(Number(b.pricingBreakdown?.finalPaise || 0) / 100),
      startAt: b.startAt,
    })),
  };
};

export const executeCustomerTool = async (name, args, user) => {
  if (name === 'search_facilities_and_activities') {
    return searchFacilitiesAndActivitiesTool(args || {});
  }
  if (name === 'check_resource_availability') {
    return getResourceAvailability({ resourceId: args.resourceId, dateStr: args.date });
  }
  if (name === 'get_personalized_recommendations') {
    return getPersonalizedRecommendationsTool(user);
  }
  if (name === 'get_my_booking_and_spend_summary') {
    return getCustomerBookingAndSpendSummaryTool(user);
  }
  return { error: `Unknown tool ${name}` };
};

export const executeAdminTool = async (name, args) => {
  if (name === 'get_platform_overview_stats') {
    return getPlatformOverview();
  }
  if (name === 'get_resource_utilization_stats') {
    return getResourceUtilizationAnalytics({ days: args?.days });
  }
  return { error: `Unknown admin tool ${name}` };
};
