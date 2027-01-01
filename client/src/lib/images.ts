export interface MediaAsset {
  id: string;
  src: string;
  alt: string;
  category: string;
}

export const HERO_MEDIA = {
  daylight: {
    id: 'hero-daylight',
    src: '/images/real-tennis_a.jpg',
    alt: 'Overhead photograph of a sunlit championship blue tennis court in match play',
    category: 'hero',
  },
  floodlit: {
    id: 'hero-floodlit',
    src: '/images/real-cricket_b.jpg',
    alt: 'Evening floodlit Indian cricket stadium under night sky',
    category: 'hero',
  },
} as const;

export const SECTION_MEDIA = {
  hyderabadDiscovery: {
    id: 'section-hyderabad-discovery',
    src: '/images/wiki-multi-purpose-stadium.jpg',
    alt: 'Modern architectural multi-sport pavilion complex exterior',
    category: 'section',
  },
  memberships: {
    id: 'section-memberships',
    src: '/images/real-badminton_a.jpg',
    alt: 'Players shaking hands at the net on an indoor club court after a match',
    category: 'section',
  },
  about: {
    id: 'section-about',
    src: '/images/wiki-futsal.jpg',
    alt: 'Competitive indoor court athletes in active match play',
    category: 'section',
  },
  partner: {
    id: 'section-partner',
    src: '/images/wiki-table-tennis.jpg',
    alt: 'Indoor championship arena with professional tournament flooring and seating',
    category: 'section',
  },
  auth: {
    id: 'section-auth',
    src: '/images/wiki-tennis-court.jpg',
    alt: 'Indoor sunlit blue hardcourt tennis pavilion with structural steel trusses',
    category: 'section',
  },
} as const;

export const SPORT_MEDIA: Record<string, MediaAsset> = {
  badminton: {
    id: 'sport-badminton',
    src: '/images/real-basketball_a.jpg',
    alt: 'Real indoor wooden-floor badminton hall with multi-court nets',
    category: 'badminton',
  },
  tennis: {
    id: 'sport-tennis',
    src: '/images/wiki-tennis-court.jpg',
    alt: 'Real indoor blue hardcourt tennis club facility',
    category: 'tennis',
  },
  squash: {
    id: 'sport-squash',
    src: '/images/wiki-squash-sport-.jpg',
    alt: 'Real indoor hardwood and glass squash court match',
    category: 'squash',
  },
  basketball: {
    id: 'sport-basketball',
    src: '/images/wiki-basketball-court.jpg',
    alt: 'Real indoor hardwood basketball court arena',
    category: 'basketball',
  },
  football: {
    id: 'sport-football',
    src: '/images/wiki-five-a-side-football.jpg',
    alt: 'Covered 5-a-side artificial grass football turf arena with players',
    category: 'football',
  },
  cricket: {
    id: 'sport-cricket',
    src: '/images/wiki-rajiv-gandhi-international-cricket-stadium.jpg',
    alt: 'Rajiv Gandhi International Cricket Stadium ground in Uppal, Hyderabad',
    category: 'cricket',
  },
  'table-tennis': {
    id: 'sport-table-tennis',
    src: '/images/real-table_tennis_a.jpg',
    alt: 'Tournament indoor table tennis match with professional tables',
    category: 'table-tennis',
  },
  'swimming-aquatics': {
    id: 'sport-swimming',
    src: '/images/wiki-olympic-size-swimming-pool.jpg',
    alt: 'Indoor Olympic lap swimming pool with marked lanes and starting blocks',
    category: 'swimming',
  },
  'racquet-sports': {
    id: 'sport-racquet',
    src: '/images/wiki-badminton.jpg',
    alt: 'Indoor tournament badminton racquet court match',
    category: 'racquet-sports',
  },
};

export const VENUE_BY_SLUG: Record<string, MediaAsset> = {
  'gachibowli-shuttle-house': {
    id: 'venue-gachibowli',
    src: '/images/real-basketball_a.jpg',
    alt: 'Gachibowli Shuttle House indoor wooden badminton courts',
    category: 'facility',
  },
  'lb-nagar-smash-centre': {
    id: 'venue-lb-nagar',
    src: '/images/wiki-badminton.jpg',
    alt: 'LB Nagar Smash Court Centre tournament badminton courts',
    category: 'facility',
  },
  'madhapur-tennis-pavilion': {
    id: 'venue-madhapur',
    src: '/images/wiki-tennis-court.jpg',
    alt: 'Madhapur Tennis Pavilion indoor blue hardcourts',
    category: 'facility',
  },
  'secunderabad-heritage-tennis': {
    id: 'venue-secunderabad',
    src: '/images/real-tennis_b.jpg',
    alt: 'Secunderabad Heritage Tennis Club red clay courts',
    category: 'facility',
  },
  'kondapur-glass-squash': {
    id: 'venue-kondapur',
    src: '/images/wiki-squash-sport-.jpg',
    alt: 'Kondapur Glass Squash Studio timber-floored squash box',
    category: 'facility',
  },
  'hitec-city-hardwood-arena': {
    id: 'venue-hitec',
    src: '/images/wiki-basketball-court.jpg',
    alt: 'HITEC City Hardwood Arena indoor basketball gymnasium',
    category: 'facility',
  },
  'kukatpally-turf-park': {
    id: 'venue-kukatpally',
    src: '/images/wiki-five-a-side-football.jpg',
    alt: 'Kukatpally 5v5 Turf Park covered artificial grass football pitch',
    category: 'facility',
  },
  'miyapur-cricket-pavilion': {
    id: 'venue-miyapur',
    src: '/images/real-cricket_a.jpg',
    alt: 'Miyapur Cricket Pavilion grass pitch and clubhouse',
    category: 'facility',
  },
  'uppal-cricket-ground': {
    id: 'venue-uppal',
    src: '/images/wiki-rajiv-gandhi-international-cricket-stadium.jpg',
    alt: 'Uppal Turf & Cricket Ground open stadium pitch in Hyderabad',
    category: 'facility',
  },
  'banjara-hills-spin-studio': {
    id: 'venue-banjara',
    src: '/images/real-table_tennis_a.jpg',
    alt: 'Banjara Hills Spin Studio indoor table tennis hall',
    category: 'facility',
  },
  'aqua-turf-pavilion': {
    id: 'venue-jubilee-hills',
    src: '/images/wiki-olympic-size-swimming-pool.jpg',
    alt: 'Aqua & Turf Pavilion Jubilee Hills Olympic lap pool and sports suites',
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
