import { env } from '../config/env.js';
import { Facility } from '../models/Facility.model.js';
import { Activity } from '../models/Activity.model.js';
import { Resource } from '../models/Resource.model.js';
import { FACILITY_APPROVAL_STATUS } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';

export const HYDERABAD_DEFAULT_CENTER = Object.freeze({
  city: 'Hyderabad',
  state: 'Telangana',
  country: 'India',
  lat: 17.385,
  lng: 78.4867,
});

export const HYDERABAD_LOCALITIES = Object.freeze([
  { name: 'Gachibowli', pincode: '500032', lat: 17.4401, lng: 78.3489 },
  { name: 'Madhapur', pincode: '500081', lat: 17.4486, lng: 78.3908 },
  { name: 'Kondapur', pincode: '500084', lat: 17.4622, lng: 78.3568 },
  { name: 'HITEC City', pincode: '500081', lat: 17.4435, lng: 78.3772 },
  { name: 'Kukatpally', pincode: '500072', lat: 17.4948, lng: 78.3996 },
  { name: 'Miyapur', pincode: '500049', lat: 17.4968, lng: 78.3614 },
  { name: 'Banjara Hills', pincode: '500034', lat: 17.4156, lng: 78.4347 },
  { name: 'Jubilee Hills', pincode: '500033', lat: 17.4325, lng: 78.4071 },
  { name: 'LB Nagar', pincode: '500074', lat: 17.3457, lng: 78.5522 },
  { name: 'Uppal', pincode: '500039', lat: 17.4058, lng: 78.5591 },
  { name: 'Secunderabad', pincode: '500003', lat: 17.4399, lng: 78.4983 },
]);

export const haversineDistanceKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};

const getDynamicSportsForSupportedFacilities = async (cityRegex = /^hyderabad$/i) => {
  const hyderabadFacilities = await Facility.find({
    approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
    isActive: true,
    'address.city': cityRegex,
  })
    .select('_id')
    .lean();

  if (hyderabadFacilities.length === 0) {
    return [];
  }

  const facIds = hyderabadFacilities.map((f) => f._id);
  const [activities, resources] = await Promise.all([
    Activity.find({ facilityId: { $in: facIds }, isActive: true })
      .populate('categoryId', 'name slug')
      .lean(),
    Resource.find({ facilityId: { $in: facIds }, isActive: true })
      .populate('categoryId', 'name slug')
      .lean(),
  ]);

  const bySlug = new Map();
  for (const item of [...activities, ...resources]) {
    const cat = item?.categoryId;
    if (cat?.name && cat?.slug && !bySlug.has(cat.slug)) {
      bySlug.set(cat.slug, { name: cat.name, slug: cat.slug });
    }
  }

  return Array.from(bySlug.values()).sort((a, b) => a.name.localeCompare(b.name));
};

export const getDiscoveryConfig = async () => {
  const availableSports = await getDynamicSportsForSupportedFacilities();
  return {
    googlePlacesConfigured: Boolean(env.GOOGLE_PLACES_API_KEY),
    googleMapsConfigured: Boolean(env.GOOGLE_MAPS_BROWSER_KEY),
    googleMapsBrowserKey: env.GOOGLE_MAPS_BROWSER_KEY || '',
    supportedCities: ['Hyderabad'],
    comingSoonCities: ['Bengaluru', 'Mumbai'],
    defaultLocation: HYDERABAD_DEFAULT_CENTER,
    localities: HYDERABAD_LOCALITIES,
    availableSports,
  };
};

export const discoverFacilitiesAndPlaces = async ({
  q = '',
  city = 'Hyderabad',
  locality = '',
  pincode = '',
  sport = '',
  lat = '',
  lng = '',
  radiusKm = 25,
  includeDiscovered = 'true',
} = {}) => {
  const requestedCity = String(city || 'Hyderabad').trim();
  const isAllCities = requestedCity.toLowerCase() === 'all';
  const isHyderabad = requestedCity.toLowerCase() === 'hyderabad';
  const availableSports = await getDynamicSportsForSupportedFacilities();

  const hasCoords = lat !== '' && lng !== '' && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng));
  const matchedLocality = HYDERABAD_LOCALITIES.find(
    (l) =>
      (locality && l.name.toLowerCase() === locality.toLowerCase()) ||
      (pincode && l.pincode === pincode.trim())
  );

  const searchLat = hasCoords
    ? Number(lat)
    : matchedLocality?.lat ?? HYDERABAD_DEFAULT_CENTER.lat;
  const searchLng = hasCoords
    ? Number(lng)
    : matchedLocality?.lng ?? HYDERABAD_DEFAULT_CENTER.lng;

  // Non-launched cities return an honest empty state without exposing other cities' facilities
  if (!isHyderabad && !isAllCities) {
    return {
      center: { lat: searchLat, lng: searchLng, city: requestedCity, locality: '' },
      supportedCity: 'Hyderabad',
      requestedCity,
      citySupported: false,
      availableSports,
      googlePlacesConfigured: Boolean(env.GOOGLE_PLACES_API_KEY),
      googlePlacesStatus: 'coming_soon',
      googlePlacesMessage:
        "PlayNexa is expanding to Bengaluru and other cities. We're working on bringing sports facilities to your location. Stay tuned!",
      bookableFacilities: [],
      discoveredFacilities: [],
    };
  }

  // 1. Fetch Verified & Bookable PlayNexa Facilities from MongoDB strictly for Hyderabad
  const mongoFilter = {
    approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
    isActive: true,
    'address.city': { $regex: '^hyderabad$', $options: 'i' },
  };
  if (locality && locality.trim()) {
    mongoFilter['address.area'] = { $regex: locality.trim(), $options: 'i' };
  }
  if (pincode && pincode.trim()) {
    mongoFilter['address.pincode'] = pincode.trim();
  }
  if (q && q.trim()) {
    const regex = { $regex: q.trim(), $options: 'i' };
    mongoFilter.$or = [
      { name: regex },
      { description: regex },
      { 'address.area': regex },
      { 'address.city': regex },
      { 'address.line1': regex },
    ];
  }

  const verifiedFacilities = await Facility.find(mongoFilter).lean();
  const facIds = verifiedFacilities.map((f) => f._id);

  const [activities, resources] = await Promise.all([
    Activity.find({ facilityId: { $in: facIds }, isActive: true })
      .populate('categoryId', 'name slug')
      .lean(),
    Resource.find({ facilityId: { $in: facIds }, isActive: true }).lean(),
  ]);

  const claimedGoogleIds = new Set(
    verifiedFacilities.map((f) => f.googlePlaceId).filter(Boolean)
  );

  let partnerVenues = verifiedFacilities
    .map((fac) => {
      const fActs = activities.filter((a) => String(a.facilityId) === String(fac._id));
      const fRes = resources.filter((r) => String(r.facilityId) === String(fac._id));
      const sportNames = Array.from(
        new Set(fActs.map((a) => a.categoryId?.name).filter(Boolean))
      );
      const minPrice = fRes.length
        ? Math.min(...fRes.map((r) => r.pricing?.basePricePaise ?? 0))
        : null;
      const [facLng, facLat] = fac.location?.coordinates || [searchLng, searchLat];
      const distanceKm = haversineDistanceKm(searchLat, searchLng, facLat, facLng);
      const isBookable = fRes.length > 0;

      return {
        id: String(fac._id),
        slug: fac.slug,
        name: fac.name,
        description: fac.description,
        address: fac.address,
        coordinates: { lat: facLat, lng: facLng },
        distanceKm,
        sports: sportNames,
        courtsCount: fRes.length,
        startingPricePaise: minPrice,
        rating: fac.ratingSummary?.average || 0,
        ratingCount: fac.ratingSummary?.count || 0,
        images: fac.images || [],
        amenities: fac.amenities || [],
        statusBadge: isBookable ? 'bookable' : 'verified',
        isBookable,
        isVerified: true,
        claimable: false,
        googlePlaceId: fac.googlePlaceId || null,
      };
    })
    .filter((v) => {
      if (!sport || !sport.trim()) return true;
      const s = sport.trim().toLowerCase();
      return v.sports.some((sp) => sp.toLowerCase().includes(s));
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  // 2. Query Real Google Places API (New) if configured and requested
  let discoveredPlaces = [];
  let googlePlacesStatus = env.GOOGLE_PLACES_API_KEY ? 'ok' : 'not_configured';
  let googlePlacesMessage = env.GOOGLE_PLACES_API_KEY
    ? 'Live public listings retrieved from Google Places API'
    : 'GOOGLE_PLACES_API_KEY is not configured in environment. Showing verified PlayNexa partner facilities only.';

  if (env.GOOGLE_PLACES_API_KEY && includeDiscovered !== 'false') {
    const queryParts = [
      sport ? `${sport} court` : 'badminton tennis squash sports arena',
      q || '',
      locality || '',
      pincode || '',
      city || 'Hyderabad',
      'Telangana India',
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    try {
      const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.websiteUri,places.photos,places.types',
        },
        body: JSON.stringify({
          textQuery: queryParts,
          maxResultCount: 15,
          locationBias: {
            circle: {
              center: { latitude: searchLat, longitude: searchLng },
              radius: Math.min(Math.max(Number(radiusKm) || 20, 2), 50) * 1000,
            },
          },
        }),
      });

      if (!response.ok) {
        googlePlacesStatus = 'api_error';
        googlePlacesMessage = `Google Places API returned HTTP ${response.status}.`;
      } else {
        const json = await response.json();
        const places = Array.isArray(json.places) ? json.places : [];
        discoveredPlaces = places
          .filter((p) => p.id && !claimedGoogleIds.has(p.id))
          .map((p) => {
            const pLat = p.location?.latitude ?? searchLat;
            const pLng = p.location?.longitude ?? searchLng;
            const firstPhoto = p.photos?.[0]?.name || null;
            const attributions = (p.photos?.[0]?.authorAttributions || []).map((a) => ({
              displayName: a.displayName,
              uri: a.uri,
            }));

            return {
              id: `gplace_${p.id}`,
              googlePlaceId: p.id,
              name: p.displayName?.text || 'Sports Facility',
              formattedAddress: p.formattedAddress || '',
              coordinates: { lat: pLat, lng: pLng },
              distanceKm: haversineDistanceKm(searchLat, searchLng, pLat, pLng),
              phone: p.nationalPhoneNumber || null,
              website: p.websiteUri || null,
              rating: typeof p.rating === 'number' ? p.rating : null,
              ratingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
              photoUrl: firstPhoto
                ? `/api/discovery/photo?name=${encodeURIComponent(firstPhoto)}`
                : null,
              photoAttributions: attributions,
              statusBadge: 'discovered',
              isBookable: false,
              isVerified: false,
              claimable: true,
            };
          })
          .sort((a, b) => a.distanceKm - b.distanceKm);
      }
    } catch {
      googlePlacesStatus = 'network_error';
      googlePlacesMessage = 'Unable to reach Google Places API from server.';
    }
  }

  return {
    center: {
      lat: searchLat,
      lng: searchLng,
      city: isAllCities ? 'all' : 'Hyderabad',
      locality: locality || '',
    },
    supportedCity: 'Hyderabad',
    requestedCity,
    citySupported: true,
    availableSports,
    googlePlacesConfigured: Boolean(env.GOOGLE_PLACES_API_KEY),
    googlePlacesStatus,
    googlePlacesMessage,
    bookableFacilities: partnerVenues,
    discoveredFacilities: discoveredPlaces,
  };
};

export const fetchGooglePlacePhoto = async ({ name, maxWidthPx = 900 }) => {
  if (!env.GOOGLE_PLACES_API_KEY) {
    throw ApiError.badRequest(
      'Google Places API key is not configured',
      null,
      'GOOGLE_PLACES_NOT_CONFIGURED'
    );
  }
  if (!name || !/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(name)) {
    throw ApiError.badRequest('Invalid Google Place photo resource name', null, 'INVALID_PHOTO_REF');
  }

  const width = Math.min(Math.max(Number(maxWidthPx) || 900, 200), 1600);
  const url = `https://places.googleapis.com/v1/${name}/media?maxWidthPx=${width}&key=${encodeURIComponent(
    env.GOOGLE_PLACES_API_KEY
  )}`;

  const upstream = await fetch(url);
  if (!upstream.ok) {
    throw ApiError.notFound('Place photo unavailable', 'PHOTO_UNAVAILABLE');
  }

  const contentType = upstream.headers.get('content-type') || 'image/jpeg';
  const arrayBuf = await upstream.arrayBuffer();
  return { contentType, buffer: Buffer.from(arrayBuf) };
};
