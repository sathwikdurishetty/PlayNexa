import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, MapPin, Search } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatCurrencyINR } from '@/lib/formatters';
import { resolveSportMedia } from '@/lib/images';
import { ParallaxMedia, Reveal } from '@/components/motion/SkylineMotion';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
}

interface Activity {
  _id: string;
  name: string;
  description?: string;
  bookingModel: string;
  startingPricePaise?: number | null;
  categoryId?: { name?: string; slug?: string };
  facilityId?: { name?: string; slug?: string; address?: { city?: string; area?: string } };
}

export function SportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  const activeCategory = searchParams.get('category') || '';
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [cityFilter, setCityFilter] = useState('');
  const [maxPriceInr, setMaxPriceInr] = useState('');

  useEffect(() => {
    apiRequest<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.data?.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (activeCategory) qs.set('categorySlug', activeCategory);
        if (query.trim()) qs.set('q', query.trim());
        const res = await apiRequest<{ activities: Activity[] }>(`/api/activities?${qs.toString()}`);
        if (active) setActivities(res.data?.activities || []);
      } catch {
        if (active) setActivities([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [activeCategory, query]);

  const setCategory = (slug: string) => {
    const next = new URLSearchParams(searchParams);
    if (slug) next.set('category', slug);
    else next.delete('category');
    setSearchParams(next);
  };

  const filteredActivities = activities.filter((act) => {
    if (cityFilter && !(act.facilityId?.address?.city || '').toLowerCase().includes(cityFilter.toLowerCase())) {
      return false;
    }
    if (maxPriceInr && act.startingPricePaise != null && act.startingPricePaise > Number(maxPriceInr) * 100) {
      return false;
    }
    return true;
  });

  const bannerMedia = resolveSportMedia(activeCategory || 'badminton');
  const activeCatObj = categories.find((c) => c.slug === activeCategory);

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      {/* Dynamic Sport-Specific Editorial Banner */}
      <div className="relative mb-10 overflow-hidden rounded-3xl bg-[#222321] text-[#F5F1E9]">
        <ParallaxMedia intensity={16} className="h-56 w-full sm:h-72">
          <img
            key={bannerMedia.id}
            src={bannerMedia.src}
            alt={bannerMedia.alt}
            className="skyline-hero-media h-full w-full object-cover opacity-60"
          />
        </ParallaxMedia>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#222321] via-[#222321]/55 to-transparent" />
        <div className="pointer-events-none absolute bottom-5 left-5 right-5 sm:bottom-7 sm:left-10 sm:right-10">
          <p className="eyebrow">Sports Discovery</p>
          <h1 className="font-display mt-2 text-3xl font-medium text-[#FFFFFF] sm:text-5xl">
            {activeCatObj ? activeCatObj.name : 'Every Discipline. Curated Spaces.'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#EAE3D7]">
            {activeCatObj?.description ||
              'Explore Badminton, Tennis, Squash, Cricket, Football, Basketball, Swimming, and Motorsports across verified partner arenas.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategory('')}
            className={`rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer ${
              !activeCategory
                ? 'border-[#222321] bg-[#222321] text-[#F5F1E9]'
                : 'border-[rgba(34,35,33,0.16)] bg-[#FFFFFF] text-[#222321] hover:border-[#A88962]'
            }`}
          >
            All Sports
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id}
              type="button"
              onClick={() => setCategory(cat.slug)}
              className={`rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer ${
                activeCategory === cat.slug
                  ? 'border-[#222321] bg-[#222321] text-[#F5F1E9]'
                  : 'border-[rgba(34,35,33,0.16)] bg-[#FFFFFF] text-[#222321] hover:border-[#A88962]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="grid w-full grid-cols-1 gap-2.5 sm:flex sm:w-auto sm:flex-wrap">
          <label className="flex w-full items-center gap-2 rounded-full border border-[rgba(34,35,33,0.16)] bg-[#FFFFFF] px-4 py-2 sm:w-auto">
            <Search className="h-4 w-4 shrink-0 text-[#A88962]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search sport or court..."
              className="w-full bg-transparent text-sm text-[#222321] focus:outline-none sm:w-44"
            />
          </label>
          <input
            type="text"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            placeholder="City (Hyderabad...)"
            className="w-full rounded-full border border-[rgba(34,35,33,0.16)] bg-[#FFFFFF] px-4 py-2 text-sm text-[#222321] sm:w-40"
          />
          <input
            type="number"
            value={maxPriceInr}
            onChange={(e) => setMaxPriceInr(e.target.value)}
            placeholder="Max ₹"
            className="font-mono-tabular w-full rounded-full border border-[rgba(34,35,33,0.16)] bg-[#FFFFFF] px-4 py-2 text-sm text-[#222321] sm:w-28"
          />
        </div>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-[#EAE3D7]" />
          ))
        ) : filteredActivities.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-10 text-center">
            <p className="font-display text-2xl text-[#222321]">No matching sports available</p>
            <p className="mt-1 text-sm text-[#6F6A62]">Try another discipline or clear your city/budget filters.</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setQuery('');
                setCityFilter('');
                setMaxPriceInr('');
                setCategory('');
              }}
            >
              Reset Filters
            </Button>
          </div>
        ) : (
          filteredActivities.map((act, idx) => {
            const media = resolveSportMedia(act.categoryId?.slug || act.name);
            return (
              <Reveal key={act._id} delayMs={(idx % 6) * 60}>
                <article className="skyline-card group flex h-full flex-col justify-between overflow-hidden rounded-2xl">
                  <div>
                    <div className="relative h-44 overflow-hidden bg-[#EAE3D7]">
                      <img
                        src={media.src}
                        alt={media.alt}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute left-4 top-4 flex gap-2">
                        <Badge tone="bronze">{act.categoryId?.name || 'Sport'}</Badge>
                        <Badge tone="charcoal">{act.bookingModel.replace('_', ' ')}</Badge>
                      </div>
                    </div>

                    <div className="p-6">
                      <h2 className="font-display text-2xl font-medium text-[#222321]">{act.name}</h2>
                      <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#A88962]">
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        {act.facilityId?.name} · {act.facilityId?.address?.city}
                      </p>
                      <p className="mt-2.5 line-clamp-2 text-sm text-[#6F6A62]">{act.description}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[rgba(34,35,33,0.09)] px-6 py-4">
                    <span className="font-mono-tabular text-sm font-semibold text-[#222321]">
                      {act.startingPricePaise != null ? `From ${formatCurrencyINR(act.startingPricePaise)}` : 'Live Rates'}
                    </span>
                    <Link
                      to={`/facilities/${encodeURIComponent(act.facilityId?.slug || '')}?activity=${encodeURIComponent(act._id)}`}
                    >
                      <Button size="sm" variant="outline">
                        Book Now
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </Link>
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
