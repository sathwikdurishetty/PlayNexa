import { useEffect, useState } from 'react';

/**
 * 2-second cinematic PlayNexa opening animation shown on initial website load.
 * Skips automatically when returning from Cashfree checkout redirects (?order_id=...).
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
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (!visible) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    const fadeStartMs = reducedMotion ? 200 : 1500;
    const unmountMs = reducedMotion ? 450 : 2000;

    const fadeTimer = window.setTimeout(() => setFadingOut(true), fadeStartMs);
    const hideTimer = window.setTimeout(() => setVisible(false), unmountMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="presentation"
      onClick={() => {
        setFadingOut(true);
        window.setTimeout(() => setVisible(false), 260);
      }}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#070511] px-6 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
        fadingOut ? 'pointer-events-none scale-[1.03] opacity-0' : 'scale-100 opacity-100'
      }`}
    >
      {/* Subtle radial violet stadium aura behind the brand crest */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[420px] w-[420px] rounded-full bg-radial from-[#7C3AED]/28 via-[#4C1D95]/12 to-transparent blur-3xl sm:h-[560px] sm:w-[560px]"
      />

      <div className="playnexa-splash-logo relative w-full max-w-[340px] sm:max-w-[460px]">
        <div className="relative overflow-hidden rounded-3xl shadow-[0_32px_90px_rgba(124,58,237,0.32)]">
          <img
            src="/images/playnexa-brand-logo.jpg"
            alt="PlayNexa — Where Every Game Finds Its Place"
            className="block h-auto w-full object-contain"
          />
          <div
            aria-hidden="true"
            className="playnexa-splash-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          />
        </div>

        {/* 2-second loading reveal bar */}
        <div className="mx-auto mt-6 h-[2.5px] w-48 overflow-hidden rounded-full bg-white/15">
          <div className="playnexa-splash-bar h-full w-full rounded-full bg-gradient-to-r from-[#A855F7] via-[#E9D5FF] to-[#A88962]" />
        </div>
        <p className="mt-3 text-center text-[10px] font-semibold uppercase tracking-[0.26em] text-[#D8B4FE]/75">
          Entering PlayNexa
        </p>
      </div>
    </div>
  );
}
