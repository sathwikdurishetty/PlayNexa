import { useEffect, useState } from 'react';

/**
 * 2-second architectural opening curtain matched to PlayNexa's inner Ivory (#F5F1E9),
 * Cream (#EAE3D7), Charcoal (#222321), and Muted Bronze (#A88962) design language.
 * Parts slide in sequentially from the left, then the backdrop parts open at 1.25s -> 2.0s.
 */
export function BrandSplashOverlay() {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (window.location.pathname.startsWith('/checkout') && params.has('order_id')) {
      return false;
    }
    return true;
  });
  const [parting, setParting] = useState(false);

  useEffect(() => {
    if (!visible) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    const partStartMs = reducedMotion ? 150 : 1250;
    const unmountMs = reducedMotion ? 450 : 2000;

    const partTimer = window.setTimeout(() => setParting(true), partStartMs);
    const hideTimer = window.setTimeout(() => setVisible(false), unmountMs);

    return () => {
      window.clearTimeout(partTimer);
      window.clearTimeout(hideTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="presentation"
      onClick={() => {
        setParting(true);
        window.setTimeout(() => setVisible(false), 320);
      }}
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden cursor-pointer ${
        parting ? 'pointer-events-none' : ''
      }`}
    >
      {/* Split Curtains matching Inner UI (#F5F1E9 Ivory & #EAE3D7 Cream with #A88962 Bronze Seam) */}
      <div
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1/2 border-r border-[#A88962]/30 bg-[#F5F1E9] transition-transform duration-700 ease-[cubic-bezier(0.77,0,0.175,1)] ${
          parting ? '-translate-x-full' : 'translate-x-0'
        }`}
      />
      <div
        aria-hidden="true"
        className={`absolute inset-y-0 right-0 w-1/2 bg-[#EAE3D7] transition-transform duration-700 ease-[cubic-bezier(0.77,0,0.175,1)] ${
          parting ? 'translate-x-full' : 'translate-x-0'
        }`}
      />

      {/* Part-by-Part Brand Lockup Entering from the Left */}
      <div
        className={`relative z-10 mx-4 flex w-full max-w-xl flex-col items-start gap-5 rounded-3xl border border-[#A88962]/35 bg-[#FFFFFF]/95 p-6 shadow-[0_28px_80px_rgba(34,35,33,0.12)] backdrop-blur-md transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:flex-row sm:items-center sm:gap-7 sm:p-8 ${
          parting ? '-translate-x-8 opacity-0 scale-[0.98]' : 'translate-x-0 opacity-100 scale-100'
        }`}
      >
        {/* Part 1: Brand Emblem */}
        <div className="playnexa-splash-part-1 shrink-0 overflow-hidden rounded-2xl border border-[#A88962]/45 bg-[#222321] p-1 shadow-[0_14px_34px_rgba(34,35,33,0.18)]">
          <img
            src="/images/playnexa-brand-logo.jpg"
            alt="PlayNexa Brand Emblem"
            className="h-24 w-36 rounded-xl object-cover sm:h-28 sm:w-44"
          />
        </div>

        {/* Parts 2 & 3: Staggered Editorial Brand Details */}
        <div className="min-w-0 flex-1">
          <div className="playnexa-splash-part-2">
            <span className="eyebrow">Hyderabad · Verified Sports Spaces</span>
            <div className="font-display mt-1 text-3xl font-semibold tracking-tight text-[#222321] sm:text-4xl">
              PlayNexa<span className="text-[#A88962]">.</span>
            </div>
          </div>

          <div className="playnexa-splash-part-3 mt-2">
            <p className="text-xs leading-relaxed text-[#6F6A62] sm:text-sm">
              Where Every Game <span className="font-medium italic text-[#8C6F4B]">Finds Its Place.</span>
            </p>
            <div className="mt-4 h-[2px] w-full overflow-hidden rounded-full bg-[#EAE3D7]">
              <div className="playnexa-splash-bar h-full w-full rounded-full bg-gradient-to-r from-[#222321] via-[#A88962] to-[#D6BA93]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
