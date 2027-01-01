import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bookmark, Check, MapPin, Scale, Search, Star, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { formatCurrencyINR } from '@/lib/formatters';
import { resolveFacilityMedia } from '@/lib/images';
import { Reveal } from '@/components/motion/SkylineMotion';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface Category {
  _id: string;
  name: string;
  slug: string;
}

interface Facility {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  amenities?: string[];
  activitiesCount?: number;
  startingPricePaise?: number | null;
  ratingSummary?: { average: number; count: number };
  address?: { city?: string; area?: string };
  images?: string[];
}


export function FacilitiesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [categorySlug, setCategorySlug] = useState(searchParams.get('categorySlug') || '');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  useEffect(() => {
    apiRequest<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.data?.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ facilities: Array<{ _id: string }> }>('/api/users/me/saved-facilities')
      .then((res) => setSavedIds((res.data?.facilities || []).map((f) => f._id)))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = new URLSearchParams();
    const qParam = searchParams.get('q') || '';
    const cParam = searchParams.get('city') || '';
    const catParam = searchParams.get('categorySlug') || '';
    if (qParam) qs.set('q', qParam);
    if (cParam) qs.set('city', cParam);
    if (catParam) qs.set('categorySlug', catParam);

    apiRequest<{ facilities: Facility[] }>(`/api/facilities?${qs.toString()}`)
      .then((res) => {
        if (active) setFacilities(res.data?.facilities || []);
      })
      .catch(() => {
        if (active) setFacilities([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (q.trim()) next.set('q', q.trim());
    if (city.trim()) next.set('city', city.trim());
    if (categorySlug) next.set('categorySlug', categorySlug);
    setSearchParams(next);
  };

  const toggleSave = async (facilityId: string) => {
    if (!user) {
      showToast('Sign in to save favourite facilities', 'info');
      return;
    }
    const already = savedIds.includes(facilityId);
    try {
      const res = await apiRequest<{ facilities: Array<{ _id: string }> }>(
        `/api/users/me/saved-facilities/${encodeURIComponent(facilityId)}`,
        { method: already ? 'DELETE' : 'POST' }
      );
      setSavedIds((res.data?.facilities || []).map((f) => f._id));
      showToast(already ? 'Removed from saved venues' : 'Saved to your favourites', 'success');
    } catch {
      showToast('Unable to update saved venues', 'error');
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const comparedFacilities = facilities.filter((f) => compareIds.includes(f._id));

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Bookable Partner Network</p>
          <h1 className="font-display mt-2 text-3xl font-medium text-[#222321] sm:text-5xl">
            Verified Sports Facilities
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#6F6A62]">
            Filter approved PlayNexa venues, save favourites to your athlete account, and compare up to 3 arenas side-by-side.
          </p>
        </div>
        <Link to="/discover">
          <Button variant="outline" size="sm">Hyderabad Location Map</Button>
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 grid grid-cols-1 gap-3 rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-3.5 shadow-sm sm:grid-cols-2 lg:grid-cols-[1.2fr_0.9fr_0.9fr_auto]"
      >
        <label className="flex items-center gap-2.5 rounded-xl bg-[#F5F1E9] px-3.5 py-2.5 sm:col-span-2 lg:col-span-1">
          <Search className="h-4 w-4 text-[#A88962]" aria-hidden="true" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Venue name or locality..."
            className="w-full bg-transparent text-sm text-[#222321] focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-2.5 rounded-xl bg-[#F5F1E9] px-3.5 py-2.5">
          <MapPin className="h-4 w-4 text-[#A88962]" aria-hidden="true" />
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City (Hyderabad, Bengaluru...)"
            className="w-full bg-transparent text-sm text-[#222321] focus:outline-none"
          />
        </label>
        <select
          aria-label="Filter by sport category"
          value={categorySlug}
          onChange={(e) => setCategorySlug(e.target.value)}
          className="rounded-xl bg-[#F5F1E9] px-3.5 py-2.5 text-sm text-[#222321] focus:outline-none"
        >
          <option value="">All Sports</option>
          {categories.map((c) => (
            <option key={c._id} value={c.slug}>{c.name}</option>
          ))}
        </select>
        <Button type="submit" className="sm:col-span-2 lg:col-span-1">Apply Filters</Button>
      </form>

      {comparedFacilities.length > 0 && (
        <section className="mt-7 rounded-2xl border border-[#A88962]/50 bg-[#EAE3D7] p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[#A88962]" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium">Comparing {comparedFacilities.length} Facilities</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setCompareIds([])}>
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear
            </Button>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {comparedFacilities.map((fac) => (
              <div key={fac._id} className="rounded-xl bg-[#FFFFFF] p-4">
                <div className="font-display text-lg font-medium">{fac.name}</div>
                <div className="text-xs text-[#6F6A62]">{fac.address?.area}, {fac.address?.city}</div>
                <div className="mt-3 flex justify-between text-xs">
                  <span className="text-[#6F6A62]">Starting</span>
                  <span className="font-mono-tabular font-semibold">{fac.startingPricePaise != null ? formatCurrencyINR(fac.startingPricePaise) : '—'}</span>
                </div>
                <div className="mt-1 text-xs text-[#6F6A62]">Amenities: {(fac.amenities || []).slice(0, 4).join(', ')}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-10 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl bg-[#EAE3D7]" />
          ))
        ) : facilities.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-10 text-center">
            <p className="font-display text-2xl text-[#222321]">No matching facilities found</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => { setQ(''); setCity(''); setCategorySlug(''); setSearchParams({}); }}>
              Reset Filters
            </Button>
          </div>
        ) : (
          facilities.map((fac, idx) => {
            const isSelected = compareIds.includes(fac._id);
            const isSaved = savedIds.includes(fac._id);
            const media = resolveFacilityMedia(fac, idx);
            return (
              <Reveal key={fac._id} delayMs={(idx % 6) * 65}>
                <article className="skyline-card group flex h-full flex-col justify-between overflow-hidden rounded-2xl">
                  <div>
                    <div className="relative h-52 overflow-hidden bg-[#EAE3D7]">
                      <img
                        src={media.src}
                        alt={media.alt}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    <div className="absolute left-4 right-4 top-4 flex items-center justify-between">
                      <Badge tone="emerald">Bookable</Badge>
                      <button
                        type="button"
                        onClick={() => toggleSave(fac._id)}
                        aria-label={isSaved ? 'Remove from saved' : 'Save facility'}
                        className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition-colors cursor-pointer ${
                          isSaved ? 'border-[#A88962] bg-[#A88962] text-white' : 'border-white/40 bg-black/40 text-white hover:bg-black/60'
                        }`}
                      >
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="p-6">
                    <div className="flex items-center justify-between text-xs text-[#6F6A62]">
                      <span>{fac.address?.city} · {fac.address?.area}</span>
                      {fac.ratingSummary?.count ? (
                        <span className="font-mono-tabular inline-flex items-center gap-1 font-semibold text-[#222321]">
                          <Star className="h-3 w-3 fill-[#A88962] text-[#A88962]" aria-hidden="true" />
                          {fac.ratingSummary.average} ({fac.ratingSummary.count})
                        </span>
                      ) : null}
                    </div>
                    <h2 className="font-display mt-2 text-2xl font-medium text-[#222321]">{fac.name}</h2>
                    <p className="mt-2 line-clamp-2 text-sm text-[#6F6A62]">{fac.description}</p>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {(fac.amenities || []).slice(0, 3).map((a) => (
                        <Badge key={a} tone="neutral">{a}</Badge>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(34,35,33,0.09)] px-6 py-4">
                  <span className="font-mono-tabular text-sm font-semibold text-[#222321]">
                    {fac.startingPricePaise != null ? `From ${formatCurrencyINR(fac.startingPricePaise)}` : 'Live Rates'}
                  </span>
                  <div className="flex gap-2">
                    <Button size="sm" variant={isSelected ? 'bronze' : 'outline'} onClick={() => toggleCompare(fac._id)}>
                      {isSelected ? <Check className="h-3.5 w-3.5" /> : null}
                      {isSelected ? 'Added' : 'Compare'}
                    </Button>
                    <Link to={`/facilities/${encodeURIComponent(fac.slug)}`}>
                      <Button size="sm">Book</Button>
                    </Link>
                  </div>
                </div>
                </article>
              </Reveal>
            );
          })
        )}
      </div>
    </div>
  );
}
