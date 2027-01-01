import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, MapPin, Moon, ShieldCheck, Star, Sun, Users } from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { formatCurrencyINR, formatSlotRange, formatSlotTime } from '@/lib/formatters';
import { HERO_MEDIA, resolveFacilityMedia } from '@/lib/images';
import { HeroStagger, Reveal } from '@/components/motion/SkylineMotion';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface Activity {
  _id: string;
  name: string;
  bookingModel: string;
  minParticipants?: number;
  maxParticipants?: number;
}

interface Resource {
  _id: string;
  activityId: string;
  name: string;
  resourceType: string;
  capacity: number;
  slotDurationMinutes: number;
  allowedDurations?: number[];
  pricing?: { basePricePaise: number; unitType: string };
}

interface Facility {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  amenities?: string[];
  images?: string[];
  ratingSummary?: { average: number; count: number };
  bookingPolicy?: { cancellationWindowHours?: number; refundPercent?: number };
  address?: { line1?: string; area?: string; city?: string; state?: string; pincode?: string };
}

interface ReviewItem {
  _id: string;
  rating: number;
  comment?: string;
  customerId?: { fullName?: string };
}

interface SlotItem {
  startAt: string;
  endAt: string;
  isAvailable: boolean;
  remainingCapacity: number;
  maxCapacity: number;
  unitPricePaise: number;
}

interface QuoteData {
  startAt: string;
  membershipApplied?: { planName: string } | null;
  pricingBreakdown: {
    basePaise: number;
    durationOfferPercent?: number;
    durationOfferPaise?: number;
    membershipDiscountPaise?: number;
    discountPaise: number;
    platformFeePercent?: number;
    platformFeePaise?: number;
    taxPercent?: number;
    taxPaise: number;
    finalPaise: number;
  };
}

export function FacilityDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [facility, setFacility] = useState<Facility | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [eveningPreview, setEveningPreview] = useState(false);
  const [selectedResource, setSelectedResource] = useState<Resource | null>(null);
  const [date, setDate] = useState(
    () => searchParams.get('date') || new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [duration, setDuration] = useState<number>(60);
  const [participants, setParticipants] = useState<number>(1);
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedStartAt, setSelectedStartAt] = useState<string | null>(searchParams.get('startAt'));
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [quoteNotice, setQuoteNotice] = useState<{ type: 'auth' | 'error'; message: string } | null>(null);
  const [reserving, setReserving] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setLoadError(null);
    apiRequest<{
      facility: Facility;
      activities: Activity[];
      resources: Resource[];
      reviews: ReviewItem[];
    }>(`/api/facilities/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!active) return;
        const data = res.data;
        setFacility(data.facility);
        setActivities(data.activities || []);
        setResources(data.resources || []);
        setReviews(data.reviews || []);

        const preResourceId = searchParams.get('resourceId');
        const preActivityId = searchParams.get('activity');
        const initialRes =
          data.resources.find((r) => r._id === preResourceId) ||
          data.resources.find((r) => String(r.activityId) === String(preActivityId)) ||
          data.resources[0] ||
          null;

        if (initialRes) {
          setSelectedResource(initialRes);
          const act = data.activities.find((a) => String(a._id) === String(initialRes.activityId));
          setDuration(initialRes.allowedDurations?.[0] || initialRes.slotDurationMinutes || 60);
          setParticipants(act?.minParticipants || 1);
        }
      })
      .catch((err: unknown) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Unable to load facility');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const loadAvailability = useCallback(async (resourceId: string, targetDate: string) => {
    setSlotsLoading(true);
    setQuote(null);
    setQuoteNotice(null);
    try {
      const res = await apiRequest<{ slots: SlotItem[] }>(
        `/api/resources/${encodeURIComponent(resourceId)}/availability?date=${encodeURIComponent(targetDate)}`
      );
      setSlots(res.data?.slots || []);
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedResource) return;
    void loadAvailability(selectedResource._id, date);
  }, [selectedResource, date, loadAvailability]);

  useEffect(() => {
    if (!selectedResource || !selectedStartAt) return;
    setQuoteNotice(null);
    apiRequest<{ quote: QuoteData }>('/api/bookings/quote', {
      method: 'POST',
      body: {
        resourceId: selectedResource._id,
        startAt: selectedStartAt,
        durationMinutes: duration,
        participantCount: participants,
      },
    })
      .then((res) => setQuote(res.data.quote))
      .catch((err) => {
        setQuote(null);
        if (err instanceof ApiClientError && err.statusCode === 401) {
          setQuoteNotice({
            type: 'auth',
            message: 'Sign in to preview membership privileges and seal this reservation.',
          });
        } else {
          setQuoteNotice({
            type: 'error',
            message: err instanceof Error ? err.message : 'Unable to calculate quote',
          });
        }
      });
  }, [selectedResource, selectedStartAt, duration, participants]);

  const handleReserve = async () => {
    if (!selectedResource || !selectedStartAt) return;
    setReserving(true);
    try {
      const res = await apiRequest<{ booking: { _id: string } }>('/api/bookings', {
        method: 'POST',
        body: {
          resourceId: selectedResource._id,
          startAt: selectedStartAt,
          durationMinutes: duration,
          participantCount: participants,
        },
      });
      navigate(`/checkout?bookingId=${encodeURIComponent(res.data.booking._id)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reserve slot', 'error');
      await loadAvailability(selectedResource._id, date);
    } finally {
      setReserving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1320px] px-6 py-16 sm:px-10">
        <div className="h-72 animate-pulse rounded-2xl bg-[#EAE3D7]" />
      </div>
    );
  }

  if (loadError || !facility) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-20 text-center">
        <h1 className="font-display text-3xl text-[#222321]">{loadError || 'Facility not found'}</h1>
        <Link to="/facilities" className="mt-5 inline-block"><Button variant="outline">Back to Facilities</Button></Link>
      </div>
    );
  }

  const activeActivity = selectedResource
    ? activities.find((a) => String(a._id) === String(selectedResource.activityId))
    : undefined;
  const durations = selectedResource?.allowedDurations?.length
    ? selectedResource.allowedDurations
    : [selectedResource?.slotDurationMinutes || 60];
  const isCapacity = (selectedResource?.capacity || 1) > 1 || selectedResource?.pricing?.unitType === 'per_person';

  const activeVenueMedia = resolveFacilityMedia(facility, 0);
  const bannerSrc = eveningPreview ? HERO_MEDIA.floodlit.src : activeVenueMedia.src;

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      {/* Architectural Venue Banner with Skyline Day/Evening Ambience Toggle */}
      <section className="relative overflow-hidden rounded-3xl bg-[#222321] text-[#F5F1E9]">
        <img
          key={bannerSrc}
          src={bannerSrc}
          alt={activeVenueMedia.alt}
          className="skyline-hero-media absolute inset-0 h-full w-full object-cover opacity-50 transition-all duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#222321] via-[#222321]/65 to-transparent" />

        <div className="relative flex flex-col justify-between gap-6 p-5 sm:p-8 lg:flex-row lg:items-end lg:p-12">
          <HeroStagger step={0} className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone="emerald">Bookable Partner</Badge>
              <Badge tone="charcoal">
                <MapPin className="h-3 w-3 text-[#A88962]" aria-hidden="true" />
                {facility.address?.area}, {facility.address?.city}
              </Badge>
              <Badge tone="bronze">
                <Star className="h-3 w-3 fill-[#A88962]" aria-hidden="true" />
                {facility.ratingSummary?.count ? `${facility.ratingSummary.average} (${facility.ratingSummary.count})` : 'Verified Venue'}
              </Badge>
            </div>
            <h1 className="font-display mt-4 text-4xl font-medium text-[#FFFFFF] sm:text-5xl">
              {facility.name}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#EAE3D7]">{facility.description}</p>
            <p className="mt-2 text-xs text-[#A7A198]">
              {facility.address?.line1}, {facility.address?.city}, {facility.address?.state} {facility.address?.pincode}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {(facility.amenities || []).map((a) => (
                <span key={a} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs text-[#F5F1E9]">{a}</span>
              ))}
            </div>
          </HeroStagger>

          <div className="flex flex-col items-start gap-3 lg:items-end">
            <button
              type="button"
              onClick={() => setEveningPreview((e) => !e)}
              className="inline-flex items-center gap-2 rounded-full border border-[#A88962]/60 bg-[#222321]/75 px-4 py-2 text-xs font-medium text-[#F5F1E9] backdrop-blur-md cursor-pointer"
            >
              {eveningPreview ? <Sun className="h-3.5 w-3.5 text-[#D6BA93]" /> : <Moon className="h-3.5 w-3.5 text-[#D6BA93]" />}
              {eveningPreview ? 'Preview Daylight Hall' : 'Preview Floodlit Court'}
            </button>
            <div className="rounded-2xl border border-white/15 bg-[#222321]/80 p-4 text-xs text-[#EAE3D7] backdrop-blur-md">
              <div className="flex items-center gap-1.5 font-semibold text-[#FFFFFF]">
                <ShieldCheck className="h-4 w-4 text-[#A88962]" /> Cancellation Policy
              </div>
              <p className="mt-1 text-[#A7A198]">
                Cancel {facility.bookingPolicy?.cancellationWindowHours ?? 6}h+ prior for {facility.bookingPolicy?.refundPercent ?? 80}% refund.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Step 1: Select Court / Resource */}
      <Reveal>
        <section className="mt-12">
        <p className="eyebrow">Step 1 · Select Court or Resource</p>
        <h2 className="font-display mt-1 text-3xl font-medium text-[#222321]">Available Courts &amp; Pricing</h2>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {resources.map((resItem) => {
            const act = activities.find((a) => String(a._id) === String(resItem.activityId));
            const active = selectedResource?._id === resItem._id;
            return (
              <button
                key={resItem._id}
                type="button"
                onClick={() => {
                  setSelectedResource(resItem);
                  setSelectedStartAt(null);
                  setDuration(resItem.allowedDurations?.[0] || resItem.slotDurationMinutes || 60);
                  setParticipants(act?.minParticipants || 1);
                }}
                className={`rounded-2xl border p-6 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#A88962] bg-[#FFFFFF] shadow-[0_18px_40px_rgba(34,35,33,0.08)]'
                    : 'border-[rgba(34,35,33,0.12)] bg-[#EAE3D7]/55 hover:bg-[#FFFFFF]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Badge tone={active ? 'bronze' : 'neutral'}>{act?.name || 'Sport'}</Badge>
                  <span className="text-[11px] uppercase tracking-wider text-[#6F6A62]">
                    {resItem.slotDurationMinutes} min
                  </span>
                </div>
                <h3 className="font-display mt-3 text-2xl font-medium text-[#222321]">{resItem.name}</h3>
                <div className="mt-4 flex items-center justify-between border-t border-[rgba(34,35,33,0.09)] pt-3">
                  <span className="font-mono-tabular text-base font-semibold text-[#222321]">
                    {formatCurrencyINR(resItem.pricing?.basePricePaise)}
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#A88962]">
                    {active ? 'Selected' : 'Select →'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        </section>
      </Reveal>

      {/* Step 2 & 3: Live Slots & Skyline Booking Form Contract */}
      {selectedResource && (
        <section key={`${selectedResource._id}-${date}`} className="skyline-step-enter mt-12 grid gap-8 lg:grid-cols-[1.3fr_0.9fr] lg:items-start">
          <div className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-5 sm:p-7">
            <p className="eyebrow">Step 2 · Date &amp; Available Slots</p>
            <h2 className="font-display mt-1 text-3xl font-medium text-[#222321]">{selectedResource.name}</h2>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <label className="rounded-xl border border-[rgba(34,35,33,0.14)] bg-[#F5F1E9] px-3.5 py-2.5">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6F6A62]">
                  <Calendar className="h-3 w-3 text-[#A88962]" /> Date
                </span>
                <input
                  type="date"
                  value={date}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelectedStartAt(null);
                  }}
                  className="font-mono-tabular mt-1 w-full bg-transparent text-sm text-[#222321] focus:outline-none"
                />
              </label>

              <label className="rounded-xl border border-[rgba(34,35,33,0.14)] bg-[#F5F1E9] px-3.5 py-2.5">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6F6A62]">
                  <Clock className="h-3 w-3 text-[#A88962]" /> Duration
                </span>
                <select
                  value={duration}
                  onChange={(e) => {
                    setDuration(Number(e.target.value));
                    setSelectedStartAt(null);
                  }}
                  className="mt-1 w-full bg-transparent text-sm text-[#222321] focus:outline-none"
                >
                  {durations.map((d) => (
                    <option key={d} value={d}>
                      {d >= 60 && d % 60 === 0 ? `${d / 60} ${d === 60 ? 'hr' : 'hrs'} (${d} mins)` : `${d} mins`}
                      {d >= 120 ? ' · 30% OFF' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="rounded-xl border border-[rgba(34,35,33,0.14)] bg-[#F5F1E9] px-3.5 py-2.5">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6F6A62]">
                  <Users className="h-3 w-3 text-[#A88962]" /> {isCapacity ? 'Seats' : 'Players'}
                </span>
                <input
                  type="number"
                  min={activeActivity?.minParticipants || 1}
                  max={activeActivity?.maxParticipants || 20}
                  value={participants}
                  onChange={(e) => setParticipants(Number(e.target.value) || 1)}
                  className="font-mono-tabular mt-1 w-full bg-transparent text-sm text-[#222321] focus:outline-none"
                />
              </label>
            </div>

            {/* Interactive Duration Pills (Up to 3 hrs with 30% Off Offer on 2+ hrs) */}
            {durations.length > 1 && (
              <div className="mt-4 flex flex-wrap items-center gap-2.5 rounded-xl border border-[#A88962]/30 bg-[#F5F1E9]/70 p-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6F6A62]">
                  Session Length:
                </span>
                {durations.map((d) => {
                  const active = duration === d;
                  const hrsLabel = d >= 60 && d % 60 === 0 ? `${d / 60} ${d === 60 ? 'Hour' : 'Hours'}` : `${d} mins`;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDuration(d);
                        setSelectedStartAt(null);
                      }}
                      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'border-[#222321] bg-[#222321] text-[#F5F1E9] shadow-sm'
                          : 'border-[rgba(34,35,33,0.16)] bg-[#FFFFFF] text-[#222321] hover:border-[#A88962]'
                      }`}
                    >
                      <span>{hrsLabel}</span>
                      {d >= 120 && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${active ? 'bg-[#A88962] text-[#FFFFFF]' : 'bg-emerald-100 text-emerald-800'}`}>
                          30% OFF
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-6">
              {slotsLoading ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="h-16 animate-pulse rounded-xl bg-[#EAE3D7]" />
                  ))}
                </div>
              ) : slots.length === 0 ? (
                <p className="rounded-xl bg-[#F5F1E9] p-6 text-center text-sm text-[#6F6A62]">
                  No slots available on this date.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {slots.map((slot, idx) => {
                    const stepMinutes = selectedResource.slotDurationMinutes || 60;
                    const neededBlocks = Math.max(1, Math.round(duration / stepMinutes));
                    const startMs = new Date(slot.startAt).getTime();
                    let canBookDuration = true;
                    let totalBasePaise = 0;

                    for (let k = 0; k < neededBlocks; k += 1) {
                      const nextSlot = slots[idx + k];
                      if (
                        !nextSlot ||
                        !nextSlot.isAvailable ||
                        new Date(nextSlot.startAt).getTime() !== startMs + k * stepMinutes * 60 * 1000
                      ) {
                        canBookDuration = false;
                        break;
                      }
                      totalBasePaise += nextSlot.unitPricePaise || 0;
                    }

                    const effectivePricePaise =
                      duration >= 120
                        ? Math.round((totalBasePaise * 70) / 100)
                        : totalBasePaise;
                    const { local } = formatSlotTime(slot.startAt);
                    const isPicked = selectedStartAt === slot.startAt;

                    return (
                      <button
                        key={slot.startAt}
                        type="button"
                        disabled={!canBookDuration}
                        onClick={() => setSelectedStartAt(slot.startAt)}
                        className={`rounded-xl border p-3.5 text-left transition-all ${
                          !canBookDuration
                            ? 'cursor-not-allowed border-[rgba(34,35,33,0.08)] bg-[#F5F1E9]/60 opacity-40'
                            : isPicked
                            ? 'cursor-pointer border-[#222321] bg-[#222321] text-[#F5F1E9] shadow-[0_12px_28px_rgba(34,35,33,0.18)]'
                            : 'cursor-pointer border-[rgba(34,35,33,0.14)] bg-[#F5F1E9]/60 hover:border-[#A88962] hover:bg-[#FFFFFF]'
                        }`}
                      >
                        <div className="font-mono-tabular text-sm font-semibold">{local}</div>
                        <div className={`font-mono-tabular mt-1 text-xs ${isPicked ? 'text-[#D6BA93]' : 'text-[#6F6A62]'}`}>
                          {canBookDuration ? (
                            isCapacity ? (
                              `${slot.remainingCapacity}/${slot.maxCapacity} left · ${formatCurrencyINR(effectivePricePaise)}`
                            ) : duration >= 120 ? (
                              <>
                                <span>{formatCurrencyINR(effectivePricePaise)}</span>{' '}
                                <span className="line-through opacity-60">{formatCurrencyINR(totalBasePaise)}</span>
                              </>
                            ) : (
                              formatCurrencyINR(effectivePricePaise)
                            )
                          ) : slot.isAvailable ? (
                            `Needs ${duration / 60}h window`
                          ) : (
                            'Booked'
                          )}
                        </div>
                        <div className={`mt-0.5 text-[10px] uppercase tracking-wider ${isPicked ? 'text-[#EAE3D7]/80' : 'text-[#A7A198]'}`}>
                          {canBookDuration
                            ? duration >= 120
                              ? `${duration / 60} hrs · 30% OFF`
                              : `${duration} min · Available`
                            : 'Unavailable'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Professional Reservation Summary */}
          <aside className="rounded-2xl border border-[#A88962]/45 bg-[#FFFFFF] p-5 shadow-[0_24px_60px_rgba(34,35,33,0.08)] sm:p-7 lg:sticky lg:top-28">
            <div className="flex items-center justify-between border-b border-[rgba(34,35,33,0.1)] pb-4">
              <div>
                <p className="eyebrow">Reservation Summary</p>
                <h3 className="font-display mt-1 text-2xl font-medium text-[#222321]">{selectedResource.name}</h3>
                {activeActivity?.name && (
                  <p className="mt-0.5 text-xs text-[#6F6A62]">{activeActivity.name}</p>
                )}
              </div>
              <Badge tone="bronze">Instant Lock</Badge>
            </div>

            {!selectedStartAt ? (
              <p className="mt-5 text-sm text-[#6F6A62]">
                Select an available time slot on the left to review pricing, apply any active membership discount, and proceed to payment.
              </p>
            ) : quoteNotice?.type === 'auth' ? (
              <div className="mt-5 space-y-4">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-[#6F6A62]">
                    <span>Date</span>
                    <span className="font-mono-tabular font-medium text-[#222321]">{date}</span>
                  </div>
                  <div className="flex justify-between text-[#6F6A62]">
                    <span>Time Slot</span>
                    <span className="font-mono-tabular font-semibold text-[#222321]">
                      {formatSlotRange(selectedStartAt, duration)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#6F6A62]">
                    <span>Duration</span>
                    <span className="font-mono-tabular text-[#222321]">{duration} mins</span>
                  </div>
                </div>
                <div className="rounded-xl border border-[#A88962]/30 bg-[#F5F1E9] p-4 text-xs leading-relaxed text-[#6F6A62]">
                  Sign in with your PlayNexa account to apply membership privileges, lock this slot, and complete Cashfree checkout.
                </div>
                <Link
                  to={`/login?next=${encodeURIComponent(
                    `/facilities/${facility.slug}?resourceId=${encodeURIComponent(selectedResource._id)}&date=${encodeURIComponent(date)}&startAt=${encodeURIComponent(selectedStartAt)}`
                  )}`}
                  className="block"
                >
                  <Button size="lg" className="w-full">
                    Sign In to Complete Booking →
                  </Button>
                </Link>
              </div>
            ) : quoteNotice?.type === 'error' ? (
              <div role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{quoteNotice.message}</div>
            ) : quote ? (
              <div className="mt-5 space-y-2.5 text-sm">
                <div className="flex justify-between text-[#6F6A62]">
                  <span>Date</span>
                  <span className="font-mono-tabular font-medium text-[#222321]">{date}</span>
                </div>
                <div className="flex justify-between text-[#6F6A62]">
                  <span>Time Window</span>
                  <span className="font-mono-tabular font-semibold text-[#222321]">
                    {formatSlotRange(quote.startAt, duration)}
                  </span>
                </div>
                <div className="flex justify-between text-[#6F6A62]">
                  <span>Court Rate ({duration} min)</span>
                  <span className="font-mono-tabular text-[#222321]">{formatCurrencyINR(quote.pricingBreakdown.basePaise)}</span>
                </div>
                {(quote.pricingBreakdown.durationOfferPaise || 0) > 0 && (
                  <div className="flex justify-between font-medium text-emerald-700">
                    <span>Multi-Hour Offer ({quote.pricingBreakdown.durationOfferPercent || 30}% Off)</span>
                    <span className="font-mono-tabular">-{formatCurrencyINR(quote.pricingBreakdown.durationOfferPaise)}</span>
                  </div>
                )}
                {(quote.pricingBreakdown.membershipDiscountPaise ?? quote.pricingBreakdown.discountPaise) > 0 &&
                  quote.membershipApplied && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Membership ({quote.membershipApplied.planName})</span>
                      <span className="font-mono-tabular">
                        -{formatCurrencyINR(quote.pricingBreakdown.membershipDiscountPaise ?? quote.pricingBreakdown.discountPaise)}
                      </span>
                    </div>
                  )}
                {(quote.pricingBreakdown.platformFeePaise || 0) > 0 && (
                  <div className="flex justify-between text-[#6F6A62]">
                    <span>Platform Fee ({quote.pricingBreakdown.platformFeePercent || 5}%)</span>
                    <span className="font-mono-tabular text-[#222321]">
                      {formatCurrencyINR(quote.pricingBreakdown.platformFeePaise)}
                    </span>
                  </div>
                )}
                {quote.pricingBreakdown.taxPaise > 0 && (
                  <div className="flex justify-between text-[#6F6A62]">
                    <span>GST ({quote.pricingBreakdown.taxPercent || 18}%)</span>
                    <span className="font-mono-tabular text-[#222321]">{formatCurrencyINR(quote.pricingBreakdown.taxPaise)}</span>
                  </div>
                )}
                <div className="my-3 h-px bg-[rgba(34,35,33,0.12)]" />
                <div className="flex justify-between text-lg font-semibold text-[#222321]">
                  <span>Total Payable</span>
                  <span className="font-display font-mono-tabular text-2xl text-[#A88962]">
                    {formatCurrencyINR(quote.pricingBreakdown.finalPaise)}
                  </span>
                </div>
                <p className="pt-2 text-[11px] text-[#6F6A62]">
                  Confirming locks this court exclusively during checkout and unlocks your QR pass once payment succeeds.
                </p>
              </div>
            ) : (
              <div className="mt-5 h-24 animate-pulse rounded-xl bg-[#EAE3D7]" />
            )}

            {quoteNotice?.type !== 'auth' && (
              <Button size="lg" className="mt-6 w-full" isLoading={reserving} disabled={!quote || reserving} onClick={handleReserve}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Confirm &amp; Proceed to Payment
              </Button>
            )}
          </aside>
        </section>
      )}

      {/* Verified Customer Reviews */}
      <section className="mt-14">
        <p className="eyebrow">Player Impressions</p>
        <h2 className="font-display mt-1 text-3xl font-medium text-[#222321]">Verified Reviews</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {reviews.length === 0 ? (
            <div className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-6 text-sm text-[#6F6A62]">
              No verified reviews yet.
            </div>
          ) : (
            reviews.map((rev) => (
              <article key={rev._id} className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-6">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#222321]">{rev.customerId?.fullName || 'Verified Player'}</span>
                  <span className="font-mono-tabular font-semibold text-[#A88962]">{rev.rating} ★</span>
                </div>
                <p className="mt-2.5 text-sm text-[#6F6A62]">{rev.comment}</p>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
