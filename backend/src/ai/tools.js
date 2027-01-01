import { Type } from '@google/genai';
import { Facility } from '../models/Facility.model.js';
import { Activity } from '../models/Activity.model.js';
import { Resource } from '../models/Resource.model.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Booking } from '../models/Booking.model.js';
import { FACILITY_APPROVAL_STATUS } from '../config/constants.js';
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
