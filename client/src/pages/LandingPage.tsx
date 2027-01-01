import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  MapPin,
  Moon,
  QrCode,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatCurrencyINR } from '@/lib/formatters';
import { HERO_MEDIA, SECTION_MEDIA, resolveFacilityMedia, resolveSportMedia } from '@/lib/images';
import { HeroStagger, ParallaxMedia, Reveal } from '@/components/motion/SkylineMotion';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface SportCategory {
  _id: string;
  name: string;
  slug: string;
  description?: string;
}

interface FacilityItem {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  startingPricePaise?: number | null;
  ratingSummary?: { average: number; count: number };
  address?: { area?: string; city?: string; state?: string };
  amenities?: string[];
  images?: string[];
}

const HYDERABAD_AREAS = [
  'Gachibowli',
  'Madhapur',
  'Kondapur',
  'HITEC City',
  'Jubilee Hills',
  'Banjara Hills',
  'Kukatpally',
  'Miyapur',
  'Secunderabad',
  'Uppal',
  'LB Nagar',
];

export function LandingPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<SportCategory[]>([]);
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);
  const [eveningMode, setEveningMode] = useState(false);
  const [selectedLocality, setSelectedLocality] = useState('Jubilee Hills');

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ categories: SportCategory[] }>('/api/categories'),
      apiRequest<{ facilities: FacilityItem[] }>('/api/facilities?limit=12'),
    ])
      .then(([catRes, facRes]) => {
        if (!active) return;
        setCategories(catRes.data?.categories || []);
        setFacilities(facRes.data?.facilities || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const heroAsset = eveningMode ? HERO_MEDIA.floodlit : HERO_MEDIA.daylight;

  return (
    <div className="bg-[#F5F1E9] text-[#222321]">
      {/* 1. Skyline-Inspired Immersive Hero Section */}
      <section className="relative flex min-h-[82vh] items-end overflow-hidden bg-[#222321] text-[#F5F1E9] sm:min-h-[88vh] lg:min-h-[92vh]">
        <img
          key={heroAsset.id}
          src={heroAsset.src}
          alt={heroAsset.alt}
          className="skyline-hero-media absolute inset-0 h-full w-full object-cover transition-all duration-700"
          style={{ filter: eveningMode ? 'brightness(0.88)' : 'brightness(0.76) sepia(0.08)' }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#222321] via-[#222321]/55 to-[#222321]/35"
        />

        <div className="relative mx-auto w-full max-w-[1320px] px-4 pb-10 pt-24 sm:px-8 sm:pb-16 sm:pt-32 lg:px-10 lg:pb-24">
          <div className="grid items-end gap-8 sm:gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-12">
            <div>
              <HeroStagger step={0}>
                <p className="eyebrow">PlayNexa · Hyderabad &amp; Beyond</p>
              </HeroStagger>
              <HeroStagger step={1}>
                <h1 className="font-display mt-3 text-[2.35rem] font-medium leading-[1.06] tracking-[-0.02em] text-[#FFFFFF] sm:mt-4 sm:text-5xl md:text-6xl lg:text-[4.8rem] lg:leading-[1.03]">
                  Where Every Game <span className="italic text-[#D6BA93]">Finds Its Place.</span>
                </h1>
              </HeroStagger>
              <HeroStagger step={2}>
                <p className="mt-6 max-w-xl text-base leading-relaxed text-[#EAE3D7] sm:text-lg">
                  Discover exceptional sports spaces. Find your court. Make every game count.
                </p>
              </HeroStagger>

              <HeroStagger step={3}>
                <div className="mt-9 flex flex-wrap items-center gap-4">
                  <Link to="/facilities">
                    <Button variant="ivory" size="lg">
                      Explore Facilities
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link to="/become-a-partner">
                    <Button
                      variant="outline"
                      size="lg"
                      className="border-[#F5F1E9]/40 text-[#F5F1E9] hover:border-[#A88962] hover:text-[#FFFFFF]"
                    >
                      Become a Partner
                    </Button>
                  </Link>
                </div>
              </HeroStagger>
            </div>

            {/* Skyline-Inspired Lighting & Location Card */}
            <HeroStagger step={3}>
              <div className="rounded-2xl border border-white/15 bg-[#222321]/78 p-6 backdrop-blur-xl transition-transform duration-300 hover:-translate-y-0.5">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#A88962]">
                      Court Ambience Preview
                    </span>
                    <div className="font-display mt-0.5 text-xl text-[#FFFFFF]">
                      {eveningMode ? 'Evening Floodlit Session · 19:30' : 'Daylight Architectural Hall · 16:00'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEveningMode((m) => !m)}
                    aria-label="Toggle daylight or floodlit arena preview"
                    className="inline-flex items-center gap-2 rounded-full border border-[#A88962]/50 bg-[#F5F1E9]/10 px-3.5 py-2 text-xs font-medium text-[#F5F1E9] transition-all duration-200 hover:bg-[#A88962]/25 cursor-pointer"
                  >
                    {eveningMode ? <Sun className="h-3.5 w-3.5 text-[#D6BA93]" /> : <Moon className="h-3.5 w-3.5 text-[#D6BA93]" />}
                    {eveningMode ? 'Daylight' : 'Floodlit'}
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 text-center sm:gap-4">
                  <div>
                    <div className="font-display text-2xl text-[#FFFFFF] sm:text-3xl">HYD</div>
                    <div className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-[#A7A198] sm:tracking-[0.14em]">Launch City</div>
                  </div>
                  <div>
                    <div className="font-display font-mono-tabular text-2xl text-[#D6BA93] sm:text-3xl">
                      {String(facilities.length || 11).padStart(2, '0')}
                    </div>
                    <div className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-[#A7A198] sm:tracking-[0.14em]">Bookable Venues</div>
                  </div>
                  <div>
                    <div className="font-display font-mono-tabular text-2xl text-[#FFFFFF] sm:text-3xl">QR</div>
                    <div className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-[#A7A198] sm:tracking-[0.14em]">Instant Access</div>
                  </div>
                </div>
              </div>
            </HeroStagger>
          </div>
        </div>
      </section>

      {/* 2. Explore Sports (Image-Led Editorial Layouts with Distinct Category Photography) */}
      <section className="mx-auto max-w-[1320px] px-4 py-14 sm:px-8 sm:py-20 lg:px-10 lg:py-24">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Explore Sports</p>
              <h2 className="font-display mt-2 text-4xl font-medium tracking-tight text-[#222321] sm:text-5xl">
                Curated Sporting Disciplines
              </h2>
            </div>
            <Link to="/sports">
              <Button variant="outline" size="sm">
                View All Sports
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {categories.slice(0, 6).map((cat, idx) => {
            const sportMedia = resolveSportMedia(cat.slug);
            return (
              <Reveal key={cat._id} delayMs={idx * 70}>
                <Link
                  to={`/sports?category=${encodeURIComponent(cat.slug)}`}
                  className="skyline-card group block overflow-hidden rounded-2xl"
                >
                  <div className="relative h-60 overflow-hidden bg-[#EAE3D7]">
                    <img
                      src={sportMedia.src}
                      alt={sportMedia.alt}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#222321]/85 via-[#222321]/20 to-transparent transition-opacity duration-300 group-hover:opacity-95" />
                    <div className="absolute bottom-5 left-6 right-6 flex items-end justify-between text-[#FFFFFF]">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#D6BA93]">
                          Discipline
                        </span>
                        <h3 className="font-display mt-1 text-3xl font-medium">{cat.name}</h3>
                      </div>
                      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-white/10 backdrop-blur-md transition-all duration-300 group-hover:translate-x-1 group-hover:border-[#D6BA93] group-hover:bg-[#A88962]/30">
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                  <div className="p-5">
                    <p className="line-clamp-2 text-sm text-[#6F6A62]">
                      {cat.description || 'Verified indoor and floodlit courts with transparent hourly pricing.'}
                    </p>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* 3. Discover Facilities Near You (Hyderabad Localities + Visual Showcase) */}
      <section className="border-y border-[rgba(34,35,33,0.1)] bg-[#EAE3D7] py-20">
        <div className="mx-auto max-w-[1320px] px-6 sm:px-10">
          <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            <Reveal direction="right">
              <div>
                <p className="eyebrow">Hyderabad Launch Network</p>
                <h2 className="font-display mt-2 text-4xl font-medium text-[#222321] sm:text-5xl">
                  Discover Facilities Across Hyderabad
                </h2>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-[#6F6A62]">
                  Search verified PlayNexa partner courts and discover public sports arenas across Telangana’s premier neighbourhoods—using live browser geolocation or PIN code search.
                </p>

                <div className="mt-7 flex flex-wrap gap-2">
                  {HYDERABAD_AREAS.map((area) => (
                    <button
                      key={area}
                      type="button"
                      onClick={() => setSelectedLocality(area)}
                      className={`rounded-full border px-4 py-2 text-xs font-medium transition-all duration-200 cursor-pointer ${
                        selectedLocality === area
                          ? 'border-[#222321] bg-[#222321] text-[#F5F1E9] shadow-sm'
                          : 'border-[rgba(34,35,33,0.18)] bg-[#F5F1E9] text-[#222321] hover:border-[#A88962] hover:-translate-y-0.5'
                      }`}
                    >
                      {area}
                    </button>
                  ))}
                </div>

                <div className="mt-8 flex flex-wrap gap-3">
                  <Button onClick={() => navigate(`/discover?locality=${encodeURIComponent(selectedLocality)}`)}>
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    Search {selectedLocality}
                  </Button>
                  <Link to="/discover">
                    <Button variant="outline">Use My Live Location</Button>
                  </Link>
                </div>
              </div>
            </Reveal>

            <Reveal direction="left" delayMs={80}>
              <div className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] shadow-[0_20px_50px_rgba(34,35,33,0.07)]">
                <ParallaxMedia intensity={14} className="h-56 w-full">
                  <img
                    src={SECTION_MEDIA.hyderabadDiscovery.src}
                    alt={SECTION_MEDIA.hyderabadDiscovery.alt}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </ParallaxMedia>
                <div className="p-7">
                  <p className="eyebrow">Transparent Marketplace Standard</p>
                  <h3 className="font-display mt-2 text-2xl font-medium text-[#222321]">
                    How PlayNexa Verifies Venues
                  </h3>
                  <div className="mt-4 space-y-3.5 text-sm">
                    <div className="flex items-start gap-3">
                      <Badge tone="emerald">Bookable</Badge>
                      <p className="text-[#6F6A62]">
                        Partner-registered clubs with live court calendars, verified pricing, Cashfree checkout, and QR entry.
                      </p>
                    </div>
                    <div className="flex items-start gap-3">
                      <Badge tone="bronze">Verified</Badge>
                      <p className="text-[#6F6A62]">
                        Address and sporting facilities confirmed by PlayNexa Operations; awaiting court schedule activation.
                      </p>
                    </div>
                    <div className="flex items-start gap-3">
                      <Badge tone="neutral">Discovered</Badge>
                      <p className="text-[#6F6A62]">
                        Publicly listed arenas surfaced via location discovery for exploration and partner claiming.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* 4. Featured Sports Venues (Distinct Facility Photography) */}
      <section className="mx-auto max-w-[1320px] px-4 py-14 sm:px-8 sm:py-20 lg:px-10 lg:py-24">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Verified Partners</p>
              <h2 className="font-display mt-2 text-4xl font-medium text-[#222321] sm:text-5xl">
                Featured Bookable Venues
              </h2>
            </div>
            <Link to="/facilities">
              <Button variant="outline" size="sm">
                Explore All Venues
              </Button>
            </Link>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-7 md:grid-cols-2">
          {facilities.slice(0, 4).map((fac, idx) => {
            const media = resolveFacilityMedia(fac, idx);
            return (
              <Reveal key={fac._id} delayMs={idx * 80}>
                <article className="skyline-card group flex h-full flex-col justify-between overflow-hidden rounded-2xl">
                  <div>
                    <div className="relative h-64 overflow-hidden bg-[#EAE3D7]">
                      <img
                        src={media.src}
                        alt={media.alt}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                      />
                      <div className="absolute left-5 top-5 flex gap-2">
                        <Badge tone="emerald">Bookable</Badge>
                        <Badge tone="charcoal">{fac.address?.city}</Badge>
                      </div>
                    </div>
                    <div className="p-7">
                      <div className="flex items-center justify-between text-xs text-[#6F6A62]">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#A88962]" aria-hidden="true" />
                          {fac.address?.area}, {fac.address?.city}
                        </span>
                        {fac.ratingSummary?.count ? (
                          <span className="font-mono-tabular inline-flex items-center gap-1 font-semibold text-[#222321]">
                            <Star className="h-3.5 w-3.5 fill-[#A88962] text-[#A88962]" aria-hidden="true" />
                            {fac.ratingSummary.average} ({fac.ratingSummary.count})
                          </span>
                        ) : null}
                      </div>
                      <h3 className="font-display mt-3 text-3xl font-medium text-[#222321]">{fac.name}</h3>
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#6F6A62]">
                        {fac.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[rgba(34,35,33,0.09)] px-7 py-5">
                    <div>
                      <span className="block text-[11px] uppercase tracking-wider text-[#A7A198]">From</span>
                      <span className="font-mono-tabular text-lg font-semibold text-[#222321]">
                        {fac.startingPricePaise != null ? formatCurrencyINR(fac.startingPricePaise) : 'Live Rates'}
                      </span>
                    </div>
                    <Link to={`/facilities/${encodeURIComponent(fac.slug)}`}>
                      <Button size="sm">Book Court</Button>
                    </Link>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* 5. How PlayNexa Works */}
      <section className="border-y border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] py-14 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <p className="eyebrow">The Journey</p>
            <h2 className="font-display mt-2 text-4xl font-medium text-[#222321] sm:text-5xl">
              How PlayNexa Works
            </h2>
          </Reveal>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:mt-12 lg:grid-cols-4">
            {[
              { step: '01', title: 'Locate & Discover', text: 'Browse verified courts around Hyderabad by sport, locality, distance, and live pricing.' },
              { step: '02', title: 'Select Court & Slot', text: 'Inspect exact court hours and reserve an available slot with atomic concurrency protection.' },
              { step: '03', title: 'Verified Settlement', text: 'Apply active membership privileges and complete secure Cashfree checkout on the backend.' },
              { step: '04', title: 'Scan QR & Play', text: 'Present your single-use encrypted QR booking pass at reception for instant check-in.' },
            ].map((item, idx) => (
              <Reveal key={item.step} delayMs={idx * 75}>
                <div className="h-full rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#F5F1E9] p-7 transition-transform duration-300 hover:-translate-y-1 hover:border-[#A88962]/60">
                  <div className="font-display text-4xl text-[#A88962]">{item.step}</div>
                  <h3 className="font-display mt-4 text-2xl font-medium text-[#222321]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6F6A62]">{item.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Premium Memberships + 7. Become a Facility Partner (Visual Storytelling Cards) */}
      <section className="mx-auto max-w-[1320px] px-4 py-14 sm:px-8 sm:py-20 lg:px-10 lg:py-24">
        <div className="grid gap-8 lg:grid-cols-2">
          <Reveal>
            <div className="skyline-card group flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-[#EAE3D7]">
              <div>
                <div className="relative h-56 overflow-hidden">
                  <img
                    src={SECTION_MEDIA.memberships.src}
                    alt={SECTION_MEDIA.memberships.alt}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#EAE3D7] via-transparent to-transparent" />
                </div>
                <div className="p-8 sm:p-10">
                  <p className="eyebrow">PlayNexa Memberships</p>
                  <h2 className="font-display mt-2 text-4xl font-medium text-[#222321]">
                    Basic, Premium &amp; Elite Access
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#6F6A62]">
                    Regular players can subscribe to venue-level or platform-configurable plans for automatic checkout discounts, priority slots, and exclusive offers—distinct from standard pay-per-slot bookings.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2">
                    <Badge tone="neutral">Basic · Standard Access</Badge>
                    <Badge tone="bronze">Premium · Member Savings</Badge>
                    <Badge tone="charcoal">Elite · Priority Slots</Badge>
                  </div>
                </div>
              </div>
              <div className="px-8 pb-8 sm:px-10 sm:pb-10">
                <Link to="/memberships">
                  <Button>Explore Memberships</Button>
                </Link>
              </div>
            </div>
          </Reveal>

          <Reveal delayMs={90}>
            <div className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#222321] bg-[#222321] text-[#F5F1E9] transition-transform duration-300 hover:-translate-y-1">
              <div>
                <div className="relative h-56 overflow-hidden">
                  <img
                    src={SECTION_MEDIA.partner.src}
                    alt={SECTION_MEDIA.partner.alt}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#222321] via-[#222321]/20 to-transparent" />
                </div>
                <div className="p-8 sm:p-10">
                  <p className="eyebrow">For Academies &amp; Arenas</p>
                  <h2 className="font-display mt-2 text-4xl font-medium text-[#FFFFFF]">
                    Partner With PlayNexa
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#EAE3D7]/80">
                    Own a badminton academy, tennis club, squash studio, or multi-sport complex? Register or claim your venue, configure individual courts and pricing, scan QR passes at reception, and track Cashfree settlements.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-4 text-xs text-[#D6BA93]">
                    <span className="inline-flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" /> Multi-Court Setup</span>
                    <span className="inline-flex items-center gap-1.5"><QrCode className="h-3.5 w-3.5" /> Staff QR Scanner</span>
                    <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Verified Payouts</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 px-8 pb-8 sm:px-10 sm:pb-10">
                <Link to="/become-a-partner">
                  <Button variant="ivory">Register Your Facility</Button>
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 8. Why PlayNexa, About Visual Feature & Testimonials */}
      <section className="border-t border-[rgba(34,35,33,0.1)] bg-[#EAE3D7]/55 py-24">
        <div className="mx-auto max-w-[1320px] px-6 sm:px-10">
          <div className="grid items-center gap-10 lg:grid-cols-[0.95fr_1.05fr]">
            <Reveal direction="right">
              <ParallaxMedia intensity={18} className="h-80 rounded-2xl border border-[rgba(34,35,33,0.12)] sm:h-96">
                <img
                  src={SECTION_MEDIA.about.src}
                  alt={SECTION_MEDIA.about.alt}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </ParallaxMedia>
            </Reveal>

            <Reveal direction="left" delayMs={80}>
              <div>
                <p className="eyebrow">Why PlayNexa</p>
                <h2 className="font-display mt-2 text-4xl font-medium text-[#222321]">
                  Engineered for Serious Players &amp; Venues
                </h2>
                <div className="mt-7 grid gap-4">
                  {[
                    { icon: CheckCircle2, title: 'Zero Double-Bookings', body: 'Transactional slot locking prevents simultaneous overlapping court reservations.' },
                    { icon: ShieldCheck, title: 'Server-Verified Payments', body: 'Every Cashfree order and webhook signature is verified cryptographically on our backend.' },
                    { icon: Sparkles, title: 'PlayNexa Concierge', body: 'Natural-language discovery grounded in real facility availability and transparent pricing.' },
                  ].map((feat) => (
                    <div key={feat.title} className="flex items-start gap-4 rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-5 transition-transform duration-300 hover:translate-x-1">
                      <feat.icon className="mt-0.5 h-5 w-5 shrink-0 text-[#A88962]" aria-hidden="true" />
                      <div>
                        <h3 className="font-display text-xl font-medium text-[#222321]">{feat.title}</h3>
                        <p className="mt-1 text-sm text-[#6F6A62]">{feat.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>

          <div className="mt-20">
            <Reveal>
              <p className="eyebrow">Community Voices</p>
              <h2 className="font-display mt-2 text-3xl font-medium text-[#222321]">Trusted Across India’s Arenas</h2>
            </Reveal>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                { quote: 'Booking a floodlit turf in Kukatpally for our evening match took under a minute, and QR check-in at the gate was effortless.', author: 'Rohit V.', city: 'Hyderabad' },
                { quote: 'Our academy manages wooden badminton courts in Gachibowli cleanly in the Partner Console without WhatsApp spreadsheets.', author: 'Ananya S.', city: 'Gachibowli Partner' },
                { quote: 'Transparent cancellation windows and automatic member discounts make PlayNexa feel like a luxury club concierge.', author: 'Karthik M.', city: 'Secunderabad' },
              ].map((t, idx) => (
                <Reveal key={t.author} delayMs={idx * 75}>
                  <blockquote className="flex h-full flex-col justify-between rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-7">
                    <p className="text-sm leading-relaxed text-[#222321]">“{t.quote}”</p>
                    <footer className="mt-5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#A88962]">
                      <span>{t.author}</span>
                      <span className="text-[#6F6A62]">{t.city}</span>
                    </footer>
                  </blockquote>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
