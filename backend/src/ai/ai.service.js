import { generateWithTools } from './gemini.client.js';
import { ADMIN_AI_SYSTEM_PROMPT, CUSTOMER_AI_SYSTEM_PROMPT } from './prompts.js';
import {
  adminToolDeclarations,
  customerToolDeclarations,
  executeAdminTool,
  executeCustomerTool,
  getCustomerBookingAndSpendSummaryTool,
  getPersonalizedRecommendationsTool,
  searchFacilitiesAndActivitiesTool,
} from './tools.js';
import { getResourceAvailability } from '../services/availability.service.js';
import { getPlatformOverview, getResourceUtilizationAnalytics } from '../services/analytics.service.js';

const SPORT_KEYWORDS = [
  'box cricket',
  'cricket',
  'basketball',
  'football',
  'turf',
  'badminton',
  'tennis',
  'squash',
  'go-karting',
  'karting',
  'simulator',
  'f1',
  'swimming',
  'volleyball',
];

const CITIES = ['bengaluru', 'bangalore', 'mumbai', 'hyderabad', 'pune', 'delhi'];

export const parseCustomerIntent = (message) => {
  const lower = String(message || '').toLowerCase();

  const matchedSport = SPORT_KEYWORDS.find((k) => lower.includes(k)) || '';
  const matchedCityRaw = CITIES.find((c) => lower.includes(c)) || '';
  const matchedCity = matchedCityRaw === 'bangalore' ? 'bengaluru' : matchedCityRaw;

  const budgetMatch = lower.match(/(?:under|below|max|within|less than)\s*(?:₹|rs\.?|inr)?\s*(\d{2,6})/i);
  const maxBudgetInr = budgetMatch ? Number(budgetMatch[1]) : null;

  const peopleMatch = lower.match(/(\d{1,3})\s*(?:friends|people|players|persons|members|drivers)/i);
  const participantCount = peopleMatch ? Number(peopleMatch[1]) : null;

  const isoDateMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  let targetDate = isoDateMatch ? isoDateMatch[1] : null;
  if (!targetDate) {
    const now = new Date();
    if (lower.includes('tomorrow')) {
      targetDate = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
    } else if (lower.includes('sunday')) {
      const daysUntilSun = (7 - now.getUTCDay()) % 7 || 7;
      targetDate = new Date(now.getTime() + daysUntilSun * 86400000).toISOString().slice(0, 10);
    } else if (lower.includes('weekend') || lower.includes('saturday')) {
      const daysUntilSat = (6 - now.getUTCDay() + 7) % 7 || 7;
      targetDate = new Date(now.getTime() + daysUntilSat * 86400000).toISOString().slice(0, 10);
    } else {
      targetDate = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
    }
  }

  return {
    query: matchedSport || lower,
    city: matchedCity,
    maxBudgetInr,
    participantCount,
    date: targetDate,
  };
};

const runGeminiLoop = async ({ systemInstruction, message, tools, executor, user }) => {
  const contents = [{ role: 'user', parts: [{ text: message }] }];
  let response = await generateWithTools({ systemInstruction, contents, tools });
  if (!response) return null;

  let rounds = 0;
  let lastToolResults = [];

  while (response?.functionCalls?.length && rounds < 4) {
    rounds += 1;
    const callParts = [];
    for (const call of response.functionCalls) {
      const result = await executor(call.name, call.args, user);
      lastToolResults.push({ tool: call.name, result });
      callParts.push({
        functionResponse: {
          name: call.name,
          response: { result },
        },
      });
    }
    contents.push(response.candidates[0].content);
    contents.push({ role: 'user', parts: callParts });
    response = await generateWithTools({ systemInstruction, contents, tools });
    if (!response) return null;
  }

  return {
    reply: response.text || 'Here are the verified PlayNexa options based on live data.',
    toolResults: lastToolResults,
  };
};

const isPersonalSpendOrBookingsQuery = (message) => {
  const lower = String(message || '').toLowerCase();
  const hasPersonalPronoun = /\b(i|my|me|mine)\b/.test(lower);
  const hasSpendOrHistoryTerm =
    /\b(spent|spend|spending|expense|expenses|paid|pay|payment|payments|total|summary|history|receipt|orders?)\b/.test(
      lower
    );
  const hasOwnBookingsPhrase =
    /\b(my bookings?|bookings? i made|how much .*bookings?|bookings? .*cost|spent on)\b/.test(
      lower
    );
  return hasOwnBookingsPhrase || (hasPersonalPronoun && hasSpendOrHistoryTerm);
};

export const handleCustomerAiChat = async ({ user, message }) => {
  const isPersonalQuery = isPersonalSpendOrBookingsQuery(message);

  const geminiResult = await runGeminiLoop({
    systemInstruction: CUSTOMER_AI_SYSTEM_PROMPT,
    message,
    tools: customerToolDeclarations,
    executor: executeCustomerTool,
    user,
  });

  if (isPersonalQuery) {
    const spendSummary = await getCustomerBookingAndSpendSummaryTool(user);

    if (geminiResult) {
      return {
        mode: 'gemini_ai',
        reply: geminiResult.reply,
        extractedIntent: { type: 'personal_booking_spend' },
        spendSummary,
        recommendations: [],
        suggestedSlots: null,
      };
    }

    const recentLines = spendSummary.recentBookings.map(
      (b) =>
        `• ${b.bookingReference} — ${b.facilityName} (${b.resourceName}): ₹${b.amountInr.toLocaleString('en-IN')} [${b.status}]`
    );

    const lines = [
      `Your Verified PlayNexa Spend Summary (${spendSummary.customerName}):`,
      `• Total Spent on Confirmed Bookings: ₹${spendSummary.totalSpentOnBookingsInr.toLocaleString('en-IN')} (${spendSummary.confirmedBookingsCount} confirmed/completed booking${spendSummary.confirmedBookingsCount === 1 ? '' : 's'})`,
      spendSummary.totalSpentOnMembershipsInr > 0
        ? `• Membership Passes Purchased: ₹${spendSummary.totalSpentOnMembershipsInr.toLocaleString('en-IN')}`
        : null,
      spendSummary.totalSpentOnMembershipsInr > 0
        ? `• Combined Total Paid: ₹${spendSummary.totalSpentOverallInr.toLocaleString('en-IN')}`
        : null,
      spendSummary.pendingBookingsCount > 0
        ? `• Unpaid Pending Checkout Holds: ${spendSummary.pendingBookingsCount} (₹${spendSummary.pendingPaymentInr.toLocaleString('en-IN')}, not counted as paid)`
        : null,
      recentLines.length > 0 ? '\nRecent Bookings:\n' + recentLines.join('\n') : '\nYou have not made any bookings yet.',
    ].filter(Boolean);

    return {
      mode: 'deterministic_fallback',
      reply: lines.join('\n'),
      extractedIntent: { type: 'personal_booking_spend' },
      spendSummary,
      recommendations: [],
      suggestedSlots: null,
    };
  }

  const intent = parseCustomerIntent(message);
  const matchedResources = await searchFacilitiesAndActivitiesTool({
    query: intent.query,
    city: intent.city,
    maxBudgetInr: intent.maxBudgetInr,
    participantCount: intent.participantCount,
  });

  // Check real availability for the top match
  let topAvailability = null;
  if (matchedResources.length > 0) {
    try {
      const avail = await getResourceAvailability({
        resourceId: matchedResources[0].resourceId,
        dateStr: intent.date,
      });
      topAvailability = avail.slots.filter((s) => s.isAvailable).slice(0, 4);
    } catch {
      topAvailability = null;
    }
  }

  if (geminiResult) {
    return {
      mode: 'gemini_ai',
      reply: geminiResult.reply,
      extractedIntent: intent,
      recommendations: matchedResources,
      suggestedSlots: topAvailability,
    };
  }

  // Deterministic fallback when Gemini API key is unconfigured or unreachable
  const reply = matchedResources.length
    ? `Found ${matchedResources.length} verified option(s) matching your criteria${
        intent.maxBudgetInr ? ` under ₹${intent.maxBudgetInr}` : ''
      } for ${intent.date}. Select a venue below to reserve via validated checkout.`
    : `No exact matches were found under your filters. Try expanding your budget or browsing all PlayNexa facilities.`;

  return {
    mode: 'deterministic_fallback',
    reply,
    extractedIntent: intent,
    recommendations: matchedResources,
    suggestedSlots: topAvailability,
  };
};

export const getCustomerRecommendations = async ({ user }) => {
  const items = await getPersonalizedRecommendationsTool(user);
  return { recommendations: items };
};

export const handleAdminAiChat = async ({ message }) => {
  const geminiResult = await runGeminiLoop({
    systemInstruction: ADMIN_AI_SYSTEM_PROMPT,
    message,
    tools: adminToolDeclarations,
    executor: executeAdminTool,
    user: null,
  });

  const [overview, utilization] = await Promise.all([
    getPlatformOverview(),
    getResourceUtilizationAnalytics({ days: 30 }),
  ]);

  if (geminiResult) {
    return {
      mode: 'gemini_ai',
      reply: geminiResult.reply,
      snapshot: overview.kpis,
    };
  }

  const k = overview.kpis;
  const topCategory = overview.charts.bookingsByCategory[0];
  const topFacility = overview.charts.revenueByFacility[0];
  const lowestResource = utilization[0];

  const lines = [
    `Verified Platform Snapshot: ${k.totalCustomers} customers, ${k.approvedFacilities} approved facilities, ${k.totalActivities} activities, ${k.totalResources} resources, ${k.confirmedBookings} confirmed bookings, ₹${Math.round(k.totalRevenuePaise / 100)} collected revenue.`,
    topCategory
      ? `Most Booked Category (Historical): ${topCategory.categoryName} (${topCategory.bookings} bookings).`
      : 'Category Trends: No confirmed bookings recorded yet.',
    topFacility
      ? `Top Revenue Facility (Historical): ${topFacility.facilityName} (₹${Math.round(topFacility.revenuePaise / 100)}).`
      : null,
    lowestResource
      ? `Lowest Utilization Resource (Last 30d): ${lowestResource.resourceName} at ${lowestResource.facilityName} (${lowestResource.bookingsCount} bookings).`
      : null,
  ].filter(Boolean);

  return {
    mode: 'deterministic_fallback',
    reply: lines.join('\n'),
    snapshot: overview.kpis,
  };
};
