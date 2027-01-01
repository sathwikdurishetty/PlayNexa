import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatCurrencyINR } from '@/lib/formatters';
import { SECTION_MEDIA } from '@/lib/images';
import { ParallaxMedia, Reveal } from '@/components/motion/SkylineMotion';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface MembershipPlan {
  _id: string;
  name: string;
  tier: string;
  description?: string;
  pricePaise: number;
  durationDays: number;
  discountPercent: number;
  benefits?: string[];
  facilityId?: { name?: string };
}

export function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-14 sm:px-10">
      <div className="relative mb-12 overflow-hidden rounded-3xl bg-[#222321] text-[#F5F1E9]">
        <ParallaxMedia intensity={18} className="h-72 w-full sm:h-80">
          <img
            src={SECTION_MEDIA.about.src}
            alt={SECTION_MEDIA.about.alt}
            className="skyline-hero-media h-full w-full object-cover opacity-65"
          />
        </ParallaxMedia>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#222321] via-[#222321]/50 to-transparent" />
        <div className="pointer-events-none absolute bottom-8 left-8 right-8">
          <p className="eyebrow">About PlayNexa</p>
          <h1 className="font-display mt-2 text-4xl font-medium text-[#FFFFFF] sm:text-5xl">
            Elevating Sports Infrastructure Across India.
          </h1>
        </div>
      </div>

      <Reveal>
        <p className="text-base leading-relaxed text-[#6F6A62]">
          PlayNexa connects players with independent badminton academies, tennis clubs, squash centres, and multi-sport complexes—starting in Hyderabad, Telangana and expanding across major Indian cities. Every reservation runs through transactional slot locking, cryptographic Cashfree verification, and single-use HMAC QR credentials.
        </p>
      </Reveal>

      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {[
          { title: 'Multi-Vendor Marketplace', desc: 'Independent sports facilities own their pricing, courts, operating hours, and settlements.' },
          { title: 'Honest Location Discovery', desc: 'Distinguishes publicly discovered spaces from verified bookable PlayNexa partner courts.' },
          { title: 'Built for Scale', desc: 'Role-isolated portals for Customers, Facility Owners, Reception Staff, and Super Admins.' },
        ].map((item) => (
          <div key={item.title} className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-6">
            <ShieldCheck className="h-5 w-5 text-[#A88962]" aria-hidden="true" />
            <h2 className="font-display mt-3 text-2xl font-medium text-[#222321]">{item.title}</h2>
            <p className="mt-2 text-sm text-[#6F6A62]">{item.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MembershipsPage() {
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    apiRequest<{ plans: MembershipPlan[] }>('/api/memberships/plans')
      .then((res) => {
        const fetched = res.data?.plans || [];
        setPlans(fetched);
        const preferred = fetched.find((p) => p.tier === 'premium') || fetched[0];
        if (preferred) setSelectedPlanId(preferred._id);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const proceedToCheckout = (planId: string) => {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/checkout?planId=${planId}`)}`);
    } else {
      navigate(`/checkout?planId=${encodeURIComponent(planId)}`);
    }
  };

  const selectedPlan = plans.find((p) => p._id === selectedPlanId) || null;

  const tierFallbackBenefits: Record<string, string[]> = {
    basic: [
      'Instant Hyderabad court reservations',
      'Encrypted single-use QR entry pass',
      'Automatic 5% member discount at checkout',
    ],
    premium: [
      '15% automatic savings across Hyderabad courts',
      'All 11 localities & 8 sports covered',
      'Instant Cashfree settlement & activation',
    ],
    elite: [
      '25% maximum member discount across Hyderabad',
      'Priority slot & aquatics club access',
      'Exclusive partner academy member perks',
    ],
  };

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10 lg:py-14">
      <div className="relative mb-10 overflow-hidden rounded-3xl bg-[#222321] text-[#F5F1E9] sm:mb-12">
        <ParallaxMedia intensity={16} className="h-56 w-full sm:h-72">
          <img
            src={SECTION_MEDIA.memberships.src}
            alt={SECTION_MEDIA.memberships.alt}
            className="skyline-hero-media h-full w-full object-cover opacity-65"
          />
        </ParallaxMedia>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#222321] via-[#222321]/50 to-transparent" />
        <div className="pointer-events-none absolute bottom-5 left-5 right-5 sm:bottom-8 sm:left-8 sm:right-8">
          <p className="eyebrow">PlayNexa Privileges · Hyderabad</p>
          <h1 className="font-display mt-2 text-3xl font-medium text-[#FFFFFF] sm:text-5xl">
            Choose Your Membership
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#EAE3D7]">
            Select Basic, Premium, or Elite below. Verified savings apply automatically when booking any court across Hyderabad.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl bg-[#EAE3D7]" />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-8 text-sm text-[#6F6A62]">
          No active membership plans published yet. Normal pay-per-slot booking remains available across all Hyderabad venues.
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {plans.map((p) => {
              const isSelected = selectedPlanId === p._id;
              const isElite = p.tier === 'elite';
              const isPremium = p.tier === 'premium';
              const perks = p.benefits && p.benefits.length > 0 ? p.benefits : tierFallbackBenefits[p.tier] || tierFallbackBenefits.basic;

              return (
                <div
                  key={p._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedPlanId(p._id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedPlanId(p._id);
                    }
                  }}
                  className={`group relative flex cursor-pointer flex-col justify-between rounded-2xl border p-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-2 hover:shadow-[0_24px_56px_rgba(34,35,33,0.14)] sm:p-7 ${
                    isElite
                      ? 'bg-[#222321] text-[#F5F1E9] hover:border-[#D6BA93]'
                      : 'bg-[#FFFFFF] text-[#222321] hover:border-[#A88962]'
                  } ${
                    isSelected
                      ? 'border-[#A88962] ring-2 ring-[#A88962]/45 shadow-[0_20px_50px_rgba(168,137,98,0.16)]'
                      : isElite
                      ? 'border-[#222321]'
                      : 'border-[rgba(34,35,33,0.14)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={isElite ? 'bronze' : isPremium ? 'charcoal' : 'neutral'}>
                        {p.tier.toUpperCase()}
                      </Badge>
                      <span
                        className={`font-mono-tabular rounded-full px-3 py-1 text-xs font-semibold transition-transform duration-300 group-hover:scale-105 ${
                          isElite
                            ? 'bg-[#A88962]/20 text-[#D6BA93]'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {p.discountPercent}% OFF COURTS
                      </span>
                    </div>

                    <h2
                      className={`font-display mt-5 text-3xl font-medium ${
                        isElite ? 'text-[#FFFFFF]' : 'text-[#222321]'
                      }`}
                    >
                      {p.name}
                    </h2>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span
                        className={`font-display font-mono-tabular text-4xl font-medium ${
                          isElite ? 'text-[#D6BA93]' : 'text-[#A88962]'
                        }`}
                      >
                        {formatCurrencyINR(p.pricePaise)}
                      </span>
                      <span className={isElite ? 'text-xs text-[#A7A198]' : 'text-xs text-[#6F6A62]'}>
                        / {p.durationDays} days
                      </span>
                    </div>

                    <p
                      className={`mt-3 text-sm leading-relaxed ${
                        isElite ? 'text-[#EAE3D7]/80' : 'text-[#6F6A62]'
                      }`}
                    >
                      {p.description}
                    </p>

                    <ul className="mt-5 space-y-2.5 text-sm">
                      {perks.map((perk) => (
                        <li key={perk} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#A88962]" aria-hidden="true" />
                          <span className={isElite ? 'text-[#EAE3D7]' : 'text-[#222321]'}>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-7 border-t border-current/10 pt-5">
                    <Button
                      size="lg"
                      variant={isElite ? 'ivory' : isSelected ? 'primary' : 'outline'}
                      className="w-full transition-transform duration-200 group-hover:scale-[1.01]"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPlanId(p._id);
                        proceedToCheckout(p._id);
                      }}
                    >
                      {isSelected ? 'Selected · Pay with Cashfree' : `Select ${p.tier} Plan`}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedPlan && (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#A88962]/50 bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
              <div>
                <p className="eyebrow">Selected Plan Ready for Settlement</p>
                <div className="font-display mt-1 text-2xl font-medium text-[#222321]">
                  {selectedPlan.name} · {formatCurrencyINR(selectedPlan.pricePaise)} ({selectedPlan.discountPercent}% court savings)
                </div>
              </div>
              <Button size="lg" onClick={() => proceedToCheckout(selectedPlan._id)}>
                Continue to Cashfree Checkout
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function ContactPage() {
  const { showToast } = useToast();
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSent(true);
    showToast('Inquiry received by PlayNexa Hyderabad Concierge', 'success');
  };

  return (
    <div className="mx-auto max-w-5xl px-6 py-16 sm:px-10">
      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <p className="eyebrow">Concierge &amp; Partnerships</p>
          <h1 className="font-display mt-2 text-4xl font-medium text-[#222321] sm:text-5xl">Contact PlayNexa</h1>
          <p className="mt-4 text-sm leading-relaxed text-[#6F6A62]">
            Questions about facility onboarding in Hyderabad, corporate tournaments, or booking support? Reach our team directly.
          </p>
          <div className="mt-8 space-y-4 text-sm text-[#222321]">
            <p className="flex items-center gap-3"><MapPin className="h-4 w-4 text-[#A88962]" /> Road No. 36, Jubilee Hills, Hyderabad, Telangana 500033</p>
            <p className="flex items-center gap-3"><Mail className="h-4 w-4 text-[#A88962]" /> concierge@playnexa.com</p>
            <p className="flex items-center gap-3"><Phone className="h-4 w-4 text-[#A88962]" /> +91 40 2355 7100</p>
          </div>
          <div className="mt-8">
            <Link to="/become-a-partner">
              <Button variant="outline" size="sm">Register a Sports Facility</Button>
            </Link>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-7">
          <h2 className="font-display text-2xl font-medium text-[#222321]">Send a Message</h2>
          {sent ? (
            <p className="rounded-xl bg-[#EAE3D7] p-4 text-sm text-[#222321]">
              Thank you. Our Hyderabad partner &amp; player concierge team has logged your message.
            </p>
          ) : (
            <>
              <input required placeholder="Your Name" className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-3 text-sm" />
              <input required type="email" placeholder="Email Address" className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-3 text-sm" />
              <textarea required rows={4} placeholder="How can we help?" className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-3 text-sm" />
              <Button type="submit" className="w-full">Submit Inquiry</Button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
