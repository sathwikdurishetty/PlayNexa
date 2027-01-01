export interface MediaAsset {
  id: string;
  src: string;
  alt: string;
  category: string;
}

export const HERO_MEDIA = {
  daylight: {
    id: 'hero-daylight',
    src: '/images/wiki-tennis-court.jpg',
    alt: 'Sunlit indoor championship hardcourt tennis pavilion',
    category: 'hero',
  },
  floodlit: {
    id: 'hero-floodlit',
    src: '/images/football-turf.jpg',
    alt: 'Floodlit enclosed rooftop sports turf arena at night',
    category: 'hero',
  },
} as const;

export const SECTION_MEDIA = {
  hyderabadDiscovery: {
    id: 'section-hyderabad-discovery',
    src: '/images/box-cricket-nets.jpg',
    alt: 'Enclosed green artificial turf box cricket and practice nets in daylight',
    category: 'section',
  },
  memberships: {
    id: 'section-memberships',
    src: '/images/section-membership.jpg',
    alt: 'Floodlit glass-walled club racquet courts during evening play',
    category: 'section',
  },
  about: {
    id: 'section-about',
    src: '/images/section-about.jpg',
    alt: 'Indian indoor wooden badminton hall with active evening club play',
    category: 'section',
  },
  partner: {
    id: 'section-partner',
    src: '/images/indoor-badminton-hall.jpg',
    alt: 'Spacious wooden indoor badminton courts ready for partner bookings',
    category: 'section',
  },
  auth: {
    id: 'section-auth',
    src: '/images/football-turf.jpg',
    alt: 'Floodlit enclosed turf sports court under evening lights',
    category: 'section',
  },
} as const;

export const SPORT_MEDIA: Record<string, MediaAsset> = {
  badminton: {
    id: 'sport-badminton',
    src: '/images/real-basketball_a.jpg',
    alt: 'Indoor wooden-floor badminton hall with multi-court nets',
    category: 'badminton',
  },
  tennis: {
    id: 'sport-tennis',
    src: '/images/wiki-tennis-court.jpg',
    alt: 'Indoor blue acrylic hardcourt tennis club facility',
    category: 'tennis',
  },
  squash: {
    id: 'sport-squash',
    src: '/images/wiki-squash-sport-.jpg',
    alt: 'Indoor hardwood and glass-back squash court match',
    category: 'squash',
  },
  basketball: {
    id: 'sport-basketball',
    src: '/images/sport-basketball.jpg',
    alt: 'Indoor maple hardwood basketball court gymnasium',
    category: 'basketball',
  },
  football: {
    id: 'sport-football',
    src: '/images/wiki-five-a-side-football.jpg',
    alt: 'Covered 5-a-side artificial grass football turf arena',
    category: 'football',
  },
  cricket: {
    id: 'sport-cricket',
    src: '/images/box-cricket-indoor.jpg',
    alt: 'Indoor green astro-turf box cricket cage with netted enclosure',
    category: 'cricket',
  },
  'table-tennis': {
    id: 'sport-table-tennis',
    src: '/images/real-table_tennis_a.jpg',
    alt: 'Indoor competition table tennis hall match',
    category: 'table-tennis',
  },
  'swimming-aquatics': {
    id: 'sport-swimming',
    src: '/images/sport-swimming.jpg',
    alt: 'Heated indoor multi-lane lap swimming pool with starting blocks',
    category: 'swimming',
  },
  'racquet-sports': {
    id: 'sport-racquet',
    src: '/images/indoor-badminton-hall.jpg',
    alt: 'Indoor wooden racquet court hall',
    category: 'racquet-sports',
  },
};

export const VENUE_BY_SLUG: Record<string, MediaAsset> = {
  'gachibowli-shuttle-house': {
    id: 'venue-gachibowli',
    src: '/images/real-basketball_a.jpg',
    alt: 'Feathercraft Badminton Academy — Gachibowli indoor wooden courts',
    category: 'facility',
  },
  'lb-nagar-smash-centre': {
    id: 'venue-lb-nagar',
    src: '/images/indoor-badminton-hall.jpg',
    alt: 'ShuttleWorks Badminton Arena — LB Nagar indoor wooden courts',
    category: 'facility',
  },
  'madhapur-tennis-pavilion': {
    id: 'venue-madhapur',
    src: '/images/wiki-tennis-court.jpg',
    alt: 'Baseline Hardcourt Tennis Club — Madhapur indoor blue hardcourts',
    category: 'facility',
  },
  'secunderabad-heritage-tennis': {
    id: 'venue-secunderabad',
    src: '/images/sport-tennis.jpg',
    alt: 'Deccan Clay Tennis Club — Secunderabad red clay courts',
    category: 'facility',
  },
  'kondapur-glass-squash': {
    id: 'venue-kondapur',
    src: '/images/wiki-squash-sport-.jpg',
    alt: 'Glasshouse Squash Studio — Kondapur hardwood squash court',
    category: 'facility',
  },
  'hitec-city-hardwood-arena': {
    id: 'venue-hitec',
    src: '/images/sport-basketball.jpg',
    alt: 'Crestline Hardwood Basketball — HITEC City indoor basketball court',
    category: 'facility',
  },
  'kukatpally-turf-park': {
    id: 'venue-kukatpally',
    src: '/images/wiki-five-a-side-football.jpg',
    alt: 'Strikers 5v5 Football Turf — Kukatpally covered artificial grass pitch',
    category: 'facility',
  },
  'miyapur-cricket-pavilion': {
    id: 'venue-miyapur',
    src: '/images/box-cricket-indoor.jpg',
    alt: 'Willow Cage Box Cricket — Miyapur indoor green turf box cricket cage',
    category: 'facility',
  },
  'uppal-cricket-ground': {
    id: 'venue-uppal',
    src: '/images/box-cricket-nets.jpg',
    alt: 'Boundary Turf Box Cricket — Uppal netted turf box cricket lanes',
    category: 'facility',
  },
  'banjara-hills-spin-studio': {
    id: 'venue-banjara',
    src: '/images/real-table_tennis_a.jpg',
    alt: 'SpinCraft Table Tennis Lounge — Banjara Hills indoor match tables',
    category: 'facility',
  },
  'aqua-turf-pavilion': {
    id: 'venue-jubilee-hills',
    src: '/images/sport-swimming.jpg',
    alt: 'Meridian Olympic Swimming Club — Jubilee Hills heated lap pool',
    category: 'facility',
  },
};

const DISTINCT_VENUE_FALLBACKS: MediaAsset[] = Object.values(VENUE_BY_SLUG);

export function resolveSportMedia(slugOrName?: string): MediaAsset {
  const key = String(slugOrName || '').toLowerCase().trim();
  if (SPORT_MEDIA[key]) return SPORT_MEDIA[key];
  if (key.includes('table')) return SPORT_MEDIA['table-tennis'];
  if (key.includes('badminton') || key.includes('shuttle')) return SPORT_MEDIA.badminton;
  if (key.includes('tennis')) return SPORT_MEDIA.tennis;
  if (key.includes('squash')) return SPORT_MEDIA.squash;
  if (key.includes('cricket')) return SPORT_MEDIA.cricket;
  if (key.includes('football') || key.includes('turf') || key.includes('futsal')) return SPORT_MEDIA.football;
  if (key.includes('basketball') || key.includes('hoop')) return SPORT_MEDIA.basketball;
  if (key.includes('swim') || key.includes('aqua') || key.includes('pool')) return SPORT_MEDIA['swimming-aquatics'];
  if (key.includes('racquet') || key.includes('padel')) return SPORT_MEDIA['racquet-sports'];
  return SPORT_MEDIA.badminton;
}

export function resolveFacilityMedia(
  facility?: { slug?: string; name?: string; images?: string[] } | null,
  index = 0
): MediaAsset {
  if (facility?.slug && VENUE_BY_SLUG[facility.slug]) {
    return VENUE_BY_SLUG[facility.slug];
  }
  const uploaded = facility?.images?.find((src) => Boolean(src && src.trim()));
  if (uploaded) {
    return {
      id: `facility-img-${facility?.slug || index}`,
      src: uploaded,
      alt: `${facility?.name || 'PlayNexa Venue'} photograph`,
      category: 'facility',
    };
  }
  return DISTINCT_VENUE_FALLBACKS[index % DISTINCT_VENUE_FALLBACKS.length];
}
