import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Compass, ExternalLink, Info, MapPin, Navigation, Search, Star } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatCurrencyINR } from '@/lib/formatters';
import { resolveFacilityMedia } from '@/lib/images';
import { Reveal } from '@/components/motion/SkylineMotion';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface SportOption {
  name: string;
  slug: string;
}

interface DiscoveryConfig {
  googlePlacesConfigured: boolean;
  googleMapsConfigured: boolean;
  googleMapsBrowserKey: string;
  supportedCities?: string[];
  comingSoonCities?: string[];
  defaultLocation: { city: string; state: string; lat: number; lng: number };
  localities: Array<{ name: string; pincode: string; lat: number; lng: number }>;
  availableSports: SportOption[];
}

interface BookableVenue {
  id: string;
  slug: string;
  name: string;
  description?: string;
  address?: { line1?: string; area?: string; city?: string; pincode?: string };
  coordinates: { lat: number; lng: number };
  distanceKm: number;
  sports: string[];
  courtsCount: number;
  startingPricePaise: number | null;
  rating: number;
  ratingCount: number;
  images?: string[];
  statusBadge: 'bookable' | 'verified';
}

interface DiscoveredPlace {
  id: string;
  googlePlaceId: string;
  name: string;
  formattedAddress: string;
  coordinates: { lat: number; lng: number };
  distanceKm: number;
  phone: string | null;
  website: string | null;
  rating: number | null;
  ratingCount: number;
  photoUrl: string | null;
  photoAttributions?: Array<{ displayName: string; uri?: string }>;
  statusBadge: 'discovered';
  claimable: boolean;
}

const CITY_EXPANSION_MESSAGE =
  "PlayNexa is expanding to Bengaluru and other cities. We're working on bringing sports facilities to your location. Stay tuned!";
const ALL_CITIES_BANNER_MESSAGE =
  "PlayNexa is currently available in Hyderabad. We're working on expanding our sports facility network across India. More cities coming soon!";
const LOCATION_COMING_SOON_MESSAGE =
  "Location-based discovery is coming soon! We're working on enabling automatic location detection to help you find sports facilities nearby.";

export function DiscoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [config, setConfig] = useState<DiscoveryConfig | null>(null);

  const initialCityParam = searchParams.get('city') || 'Hyderabad';
  const isInitialSupportedCity =
    initialCityParam.toLowerCase() === 'hyderabad' || initialCityParam.toLowerCase() === 'all';

  const [city, setCity] = useState(initialCityParam);
  const [locality, setLocality] = useState(
    isInitialSupportedCity ? searchParams.get('locality') || '' : ''
  );
  const [pincode, setPincode] = useState(
    isInitialSupportedCity ? searchParams.get('pincode') || '' : ''
  );
  const [sport, setSport] = useState(searchParams.get('sport') || '');
  const [query, setQuery] = useState(searchParams.get('q') || '');

  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const [availableSports, setAvailableSports] = useState<SportOption[]>([]);
  const [bookable, setBookable] = useState<BookableVenue[]>([]);
  const [discovered, setDiscovered] = useState<DiscoveredPlace[]>([]);
  const [citySupported, setCitySupported] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<DiscoveryConfig>('/api/discovery/config')
      .then((res) => {
        setConfig(res.data);
        if (Array.isArray(res.data?.availableSports)) {
          setAvailableSports(res.data.availableSports);
        }
      })
      .catch(() => {});
  }, []);

  const runDiscovery = useCallback(
    async (overrides?: {
      city?: string;
      locality?: string;
      pincode?: string;
      sport?: string;
      q?: string;
    }) => {
      setLoading(true);
      try {
        const activeCity = overrides?.city ?? city;
        const activeLocality = overrides?.locality ?? locality;
        const activePincode = overrides?.pincode ?? pincode;
        const activeSport = overrides?.sport ?? sport;
        const activeQuery = overrides?.q ?? query;

        const qs = new URLSearchParams();
        if (activeCity) qs.set('city', activeCity);
        if (activeLocality) qs.set('locality', activeLocality);
        if (activePincode.trim()) qs.set('pincode', activePincode.trim());
        if (activeSport.trim()) qs.set('sport', activeSport.trim());
        if (activeQuery.trim()) qs.set('q', activeQuery.trim());

        const res = await apiRequest<{
          citySupported?: boolean;
          availableSports?: SportOption[];
          bookableFacilities: BookableVenue[];
          discoveredFacilities: DiscoveredPlace[];
        }>(`/api/discovery/places?${qs.toString()}`);

        setCitySupported(res.data.citySupported !== false);
        setBookable(res.data.bookableFacilities || []);
        setDiscovered(res.data.discoveredFacilities || []);
        if (Array.isArray(res.data.availableSports)) {
          setAvailableSports(res.data.availableSports);
        }
      } catch {
        setBookable([]);
        setDiscovered([]);
      } finally {
        setLoading(false);
      }
    },
    [city, locality, pincode, sport, query]
  );

  useEffect(() => {
    void runDiscovery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncUrlParams = (nextState: {
    city: string;
    locality: string;
    pincode: string;
    sport: string;
    q: string;
  }) => {
    const next = new URLSearchParams();
    if (nextState.city) next.set('city', nextState.city);
    if (nextState.locality) next.set('locality', nextState.locality);
    if (nextState.pincode) next.set('pincode', nextState.pincode);
    if (nextState.sport) next.set('sport', nextState.sport);
    if (nextState.q) next.set('q', nextState.q);
    setSearchParams(next, { replace: true });
  };

  const handleCityChange = (nextCity: string) => {
    // Switching city resets incompatible locality & PIN code filters
    const nextLocality = '';
    const nextPincode = '';
    setCity(nextCity);
    setLocality(nextLocality);
    setPincode(nextPincode);
    syncUrlParams({
      city: nextCity,
      locality: nextLocality,
      pincode: nextPincode,
      sport,
      q: query,
    });
    void runDiscovery({
      city: nextCity,
      locality: nextLocality,
      pincode: nextPincode,
    });
  };

  const handleBrowserLocationClick = () => {
    setLocationNotice(LOCATION_COMING_SOON_MESSAGE);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    syncUrlParams({ city, locality, pincode, sport, q: query });
    void runDiscovery();
  };

  const isComingSoonCity = city === 'Bengaluru' || city === 'Mumbai' || !citySupported;
  const isAllIndianCities = city === 'all';

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4 sm:gap-6">
        <div>
          <p className="eyebrow">Location Discovery · Hyderabad, Telangana</p>
          <h1 className="font-display mt-2 text-3xl font-medium text-[#222321] sm:text-5xl">
            Discover Sports Spaces Near You
          </h1>
          <p className="mt-2 text-sm text-[#6F6A62]">
            {city === 'Hyderabad'
              ? 'Showing verified PlayNexa partner facilities across Hyderabad, Telangana.'
              : isAllIndianCities
              ? 'Currently serving verified partner venues in Hyderabad, Telangana.'
              : `Viewing expansion status for ${city}.`}
          </p>
        </div>

        <Button type="button" variant="outline" onClick={handleBrowserLocationClick}>
          <Navigation className="h-4 w-4 text-[#A88962]" aria-hidden="true" />
          Use Browser Location
        </Button>
      </div>

      {locationNotice && (
        <div
          role="status"
          className="mt-5 flex items-start gap-3 rounded-2xl border border-[#A88962]/45 bg-[#EAE3D7] p-4 text-sm text-[#222321]"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A88962]" aria-hidden="true" />
          <p>{locationNotice}</p>
        </div>
      )}

      {/* Location & Sport Filter Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="mt-8 grid gap-3 rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.8fr_0.9fr_1fr_auto]"
      >
        <select
          aria-label="Select city"
          value={city}
          onChange={(e) => handleCityChange(e.target.value)}
          className="rounded-xl border border-[rgba(34,35,33,0.14)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm text-[#222321]"
        >
          <option value="Hyderabad">Hyderabad, Telangana</option>
          <option value="Bengaluru">Bengaluru, Karnataka</option>
          <option value="Mumbai">Mumbai, Maharashtra</option>
          <option value="all">All Indian Cities</option>
        </select>

        {isComingSoonCity ? (
          <select
            aria-label="Select locality"
            value=""
            disabled
            className="cursor-not-allowed rounded-xl border border-[rgba(34,35,33,0.12)] bg-[#F5F1E9]/70 px-3.5 py-2.5 text-sm text-[#6F6A62]"
          >
            <option value="">Localities coming soon</option>
          </select>
        ) : (
          <select
            aria-label="Select Hyderabad locality"
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
            className="rounded-xl border border-[rgba(34,35,33,0.14)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm text-[#222321]"
          >
            <option value="">All Hyderabad Localities</option>
            {(config?.localities || []).map((loc) => (
              <option key={loc.name} value={loc.name}>
                {loc.name} ({loc.pincode})
              </option>
            ))}
          </select>
        )}

        <input
          type="text"
          value={pincode}
          disabled={isComingSoonCity}
          onChange={(e) => setPincode(e.target.value)}
          placeholder={isComingSoonCity ? 'PIN coming soon' : 'PIN Code (e.g. 500033)'}
          className="font-mono-tabular rounded-xl border border-[rgba(34,35,33,0.14)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm text-[#222321] disabled:cursor-not-allowed disabled:opacity-60"
        />

        <select
          aria-label="Filter by sport"
          value={sport}
          onChange={(e) => setSport(e.target.value)}
          className="rounded-xl border border-[rgba(34,35,33,0.14)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm text-[#222321]"
        >
          <option value="">All Sports</option>
          {availableSports.map((sp) => (
            <option key={sp.slug} value={sp.name}>
              {sp.name}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Venue or area keyword..."
          className="rounded-xl border border-[rgba(34,35,33,0.14)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm text-[#222321]"
        />

        <Button type="submit" className="sm:col-span-2 lg:col-span-1">
          <Search className="h-4 w-4" aria-hidden="true" />
          Search
        </Button>
      </form>

      {/* Subtle Banner When "All Indian Cities" is Selected */}
      {isAllIndianCities && (
        <div
          role="note"
          className="mt-5 flex items-start gap-3 rounded-2xl border border-[#A88962]/45 bg-[#EAE3D7] p-4 text-sm text-[#222321]"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A88962]" aria-hidden="true" />
          <p>{ALL_CITIES_BANNER_MESSAGE}</p>
        </div>
      )}

      {/* Results Area */}
      <div className="mt-10 space-y-12">
        <section>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="eyebrow">PlayNexa Partner Network</p>
              <h2 className="font-display mt-1 text-3xl font-medium text-[#222321]">
                Bookable &amp; Verified Facilities ({bookable.length})
              </h2>
            </div>
          </div>

          {loading ? (
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <div className="h-64 animate-pulse rounded-2xl bg-[#EAE3D7]" />
              <div className="h-64 animate-pulse rounded-2xl bg-[#EAE3D7]" />
            </div>
          ) : isComingSoonCity ? (
            <div className="mt-6 rounded-2xl border border-[#A88962]/35 bg-[#FFFFFF] p-10 text-center shadow-sm">
              <Badge tone="bronze">Coming Soon</Badge>
              <h3 className="font-display mt-4 text-2xl font-medium text-[#222321]">
                Launching Next in {city}
              </h3>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#6F6A62]">
                {CITY_EXPANSION_MESSAGE}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button onClick={() => handleCityChange('Hyderabad')}>
                  Explore Hyderabad Facilities
                </Button>
                <Link to="/become-a-partner">
                  <Button variant="outline">Register a Facility</Button>
                </Link>
              </div>
            </div>
          ) : bookable.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-8 text-sm text-[#6F6A62]">
              No registered Hyderabad facilities match your current filter selection.{' '}
              <button
                type="button"
                onClick={() => {
                  setLocality('');
                  setPincode('');
                  setSport('');
                  setQuery('');
                  syncUrlParams({ city: 'Hyderabad', locality: '', pincode: '', sport: '', q: '' });
                  void runDiscovery({
                    city: 'Hyderabad',
                    locality: '',
                    pincode: '',
                    sport: '',
                    q: '',
                  });
                }}
                className="font-semibold text-[#A88962] underline cursor-pointer"
              >
                Reset Hyderabad filters
              </button>
              .
            </div>
          ) : (
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              {bookable.map((fac, idx) => {
                const media = resolveFacilityMedia(fac, idx);
                return (
                  <Reveal key={fac.id} delayMs={(idx % 4) * 70}>
                    <article className="skyline-card group flex h-full flex-col justify-between overflow-hidden rounded-2xl">
                      <div>
                        <div className="relative h-48 overflow-hidden bg-[#EAE3D7]">
                          <img
                            src={media.src}
                            alt={media.alt}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                          <div className="absolute left-4 right-4 top-4 flex flex-wrap items-center justify-between gap-2">
                            <Badge tone={fac.statusBadge === 'bookable' ? 'emerald' : 'bronze'}>
                              {fac.statusBadge === 'bookable' ? 'Bookable Online' : 'Verified Facility'}
                            </Badge>
                            <span className="font-mono-tabular inline-flex items-center gap-1 rounded-full bg-[#222321]/75 px-3 py-1 text-xs text-[#F5F1E9] backdrop-blur-md">
                              <Compass className="h-3.5 w-3.5 text-[#D6BA93]" aria-hidden="true" />
                              {fac.distanceKm} km away
                            </span>
                          </div>
                        </div>

                        <div className="p-6">
                          <h3 className="font-display text-2xl font-medium text-[#222321]">{fac.name}</h3>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#6F6A62]">
                            <MapPin className="h-3.5 w-3.5 text-[#A88962]" aria-hidden="true" />
                            {fac.address?.line1}, {fac.address?.area}, {fac.address?.city}{' '}
                            {fac.address?.pincode}
                          </p>
                          <p className="mt-2.5 text-sm text-[#6F6A62]">{fac.description}</p>
                          <div className="mt-4 flex flex-wrap gap-1.5">
                            {fac.sports.map((s) => (
                              <Badge key={s} tone="neutral">
                                {s}
                              </Badge>
                            ))}
                            <Badge tone="neutral">{fac.courtsCount} Court(s)</Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-[rgba(34,35,33,0.09)] px-6 py-4">
                        <div>
                          <span className="text-[11px] uppercase tracking-wider text-[#A7A198]">
                            Starting
                          </span>
                          <div className="font-mono-tabular text-base font-semibold text-[#222321]">
                            {fac.startingPricePaise != null
                              ? formatCurrencyINR(fac.startingPricePaise)
                              : 'Schedule inside'}
                          </div>
                        </div>
                        <Link to={`/facilities/${encodeURIComponent(fac.slug)}`}>
                          <Button size="sm">Book Now</Button>
                        </Link>
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          )}
        </section>

        {/* Public Google Places Discovered Facilities (Explicitly Non-Bookable until Claimed) */}
        {!isComingSoonCity && discovered.length > 0 && (
          <section>
            <div>
              <p className="eyebrow">Public Directory via Google Places</p>
              <h2 className="font-display mt-1 text-3xl font-medium text-[#222321]">
                Discovered Sports Businesses ({discovered.length})
              </h2>
              <p className="mt-1 text-sm text-[#6F6A62]">
                These are publicly listed facilities. Online court booking becomes available once the facility owner claims and configures schedules on PlayNexa.
              </p>
            </div>

            <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {discovered.map((place) => (
                <article
                  key={place.id}
                  className="skyline-card flex flex-col justify-between overflow-hidden rounded-2xl"
                >
                  <div>
                    {place.photoUrl ? (
                      <div className="relative h-44 bg-[#EAE3D7]">
                        <img
                          src={place.photoUrl}
                          alt={place.name}
                          className="h-full w-full object-cover"
                        />
                        {place.photoAttributions?.[0]?.displayName && (
                          <span className="absolute bottom-2 right-2 rounded bg-black/65 px-2 py-0.5 text-[10px] text-white">
                            Photo: {place.photoAttributions[0].displayName}
                          </span>
                        )}
                      </div>
                    ) : null}

                    <div className="p-5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="neutral">Discovered · Not Bookable</Badge>
                        <span className="font-mono-tabular text-xs text-[#6F6A62]">
                          {place.distanceKm} km
                        </span>
                      </div>
                      <h3 className="font-display mt-3 text-xl font-medium text-[#222321]">
                        {place.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#6F6A62]">{place.formattedAddress}</p>
                      {place.rating != null && (
                        <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#222321]">
                          <Star
                            className="h-3.5 w-3.5 fill-[#A88962] text-[#A88962]"
                            aria-hidden="true"
                          />
                          {place.rating} ({place.ratingCount} Google reviews)
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[rgba(34,35,33,0.09)] px-5 py-4">
                    {place.website ? (
                      <a
                        href={place.website}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#6F6A62] hover:text-[#222321]"
                      >
                        Website <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="text-xs text-[#A7A198]">{place.phone || 'Public Listing'}</span>
                    )}
                    <Link
                      to={`/become-a-partner?claim=${encodeURIComponent(place.googlePlaceId)}&name=${encodeURIComponent(place.name)}&address=${encodeURIComponent(place.formattedAddress)}`}
                    >
                      <Button size="sm" variant="outline">
                        Claim Venue
                      </Button>
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
