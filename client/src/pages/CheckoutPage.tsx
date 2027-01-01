import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { load as loadCashfreeSdk, type CashfreeInstance } from '@cashfreepayments/cashfree-js';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  CreditCard,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatCurrencyINR, formatDateTime } from '@/lib/formatters';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

const CASHFREE_V3_CDN_URL = 'https://sdk.cashfree.com/js/v3/cashfree.js';

type CashfreeSdkMode = 'sandbox' | 'production';

declare global {
  interface Window {
    Cashfree?: (options: { mode: CashfreeSdkMode }) => CashfreeInstance;
  }
}

function loadScriptWithFallback(mode: CashfreeSdkMode = 'sandbox'): Promise<CashfreeInstance> {
  return new Promise((resolve, reject) => {
    if (typeof window.Cashfree === 'function') {
      resolve(window.Cashfree({ mode }));
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${CASHFREE_V3_CDN_URL}"]`
    );
    if (existing) {
      existing.remove();
    }

    const script = document.createElement('script');
    script.src = CASHFREE_V3_CDN_URL;
    script.async = true;
    script.onload = () => {
      if (typeof window.Cashfree === 'function') {
        resolve(window.Cashfree({ mode }));
      } else {
        reject(
          new Error(
            'Cashfree script loaded without exposing window.Cashfree. Disable strict script blockers and retry.'
          )
        );
      }
    };
    script.onerror = () => {
      reject(
        new Error(
          'Unable to reach https://sdk.cashfree.com/js/v3/cashfree.js. Check network connectivity or disable ad/script blockers.'
        )
      );
    };
    document.head.appendChild(script);
  });
}

async function initializeCashfreeSdk(mode: CashfreeSdkMode = 'sandbox'): Promise<CashfreeInstance> {
  try {
    const sdk = await loadCashfreeSdk({ mode });
    if (sdk && typeof sdk.checkout === 'function') {
      return sdk;
    }
  } catch {
    // Fallback to explicit script injection & retry
  }
  return loadScriptWithFallback(mode);
}

interface BookingDetail {
  _id: string;
  bookingReference: string;
  status: string;
  startAt: string;
  endAt?: string;
  participantCount: number;
  unitsBooked: number;
  facilityId?: { name?: string };
  resourceId?: { name?: string };
  activityId?: { name?: string };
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

interface MembershipPlan {
  _id: string;
  name: string;
  tier: string;
  discountPercent: number;
  durationDays: number;
  pricePaise: number;
  facilityId?: { name?: string };
}

interface CashfreeOrderResponse {
  order_id: string;
  payment_session_id: string;
  order_amount: number;
  order_currency: string;
  environment: 'SANDBOX' | 'PRODUCTION';
  paymentId: string;
}

interface CashfreeVerifyResponse {
  verified: boolean;
  status: 'paid' | 'failed' | 'pending';
  terminalStatus?: string;
  message?: string;
  booking?: BookingDetail;
}

type PaymentUiState = 'idle' | 'creating_order' | 'checkout_open' | 'verifying' | 'success' | 'failed' | 'pending';

export function CheckoutPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const bookingId = searchParams.get('bookingId');
  const planId = searchParams.get('planId');
  const returnedOrderId = searchParams.get('order_id');

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [plan, setPlan] = useState<MembershipPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sdkReady, setSdkReady] = useState(false);
  const [sdkMode, setSdkMode] = useState<CashfreeSdkMode>('sandbox');
  const [sdkError, setSdkError] = useState<string | null>(null);
  const cashfreeRef = useRef<CashfreeInstance | null>(null);
  const cashfreeModeRef = useRef<CashfreeSdkMode>('sandbox');

  const [paymentState, setPaymentState] = useState<PaymentUiState>('idle');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(returnedOrderId);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const inFlightRef = useRef(false);
  const verifiedReturnRef = useRef<string | null>(null);

  const ensureSdkInitialized = useCallback(async (mode: CashfreeSdkMode = 'sandbox'): Promise<CashfreeInstance> => {
    if (
      cashfreeRef.current &&
      typeof cashfreeRef.current.checkout === 'function' &&
      cashfreeModeRef.current === mode
    ) {
      return cashfreeRef.current;
    }
    setSdkError(null);
    const instance = await initializeCashfreeSdk(mode);
    cashfreeRef.current = instance;
    cashfreeModeRef.current = mode;
    setSdkMode(mode);
    setSdkReady(true);
    return instance;
  }, []);

  useEffect(() => {
    let active = true;
    void ensureSdkInitialized('sandbox').catch((err) => {
      if (!active) return;
      setSdkReady(false);
      setSdkError(err instanceof Error ? err.message : 'Unable to load Cashfree SDK');
    });
    return () => {
      active = false;
    };
  }, [ensureSdkInitialized]);

  const verifyWithBackend = useCallback(
    async (orderId: string, kind: 'booking' | 'membership') => {
      setPaymentState('verifying');
      setStatusMessage('Verifying payment status securely with Cashfree...');
      try {
        const endpoint =
          kind === 'booking' ? '/api/payments/cashfree/verify' : '/api/memberships/purchase/verify';
        const res = await apiRequest<CashfreeVerifyResponse>(endpoint, {
          method: 'POST',
          body: { orderId },
        });
        const data = res.data;

        if (data.booking) {
          setBooking(data.booking);
        }

        if (data.verified && data.status === 'paid') {
          setPaymentState('success');
          setStatusMessage(
            kind === 'booking'
              ? 'Payment verified via Cashfree. Your booking is confirmed and your QR pass is ready.'
              : 'Membership payment verified! Your PlayNexa membership privileges are now active.'
          );
          showToast('Payment verified successfully!', 'success');
        } else if (data.status === 'pending') {
          setPaymentState('pending');
          setStatusMessage(
            data.message ||
              'Payment is pending confirmation at Cashfree. Your booking is not yet confirmed.'
          );
        } else {
          setPaymentState('failed');
          setStatusMessage(
            data.message ||
              'Payment was not completed or failed at Cashfree. Your booking remains unpaid.'
          );
        }
      } catch (err) {
        setPaymentState('failed');
        const msg = err instanceof Error ? err.message : 'Unable to verify payment status';
        setStatusMessage(msg);
        showToast(msg, 'error');
      }
    },
    [showToast]
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        if (bookingId) {
          const res = await apiRequest<{ booking: BookingDetail }>(
            `/api/bookings/${encodeURIComponent(bookingId)}`
          );
          if (!active) return;
          setBooking(res.data.booking);
          if (res.data.booking?.status === 'confirmed') {
            setPaymentState('success');
            setStatusMessage('Booking payment confirmed. Your QR pass is ready in My Bookings.');
          }
        } else if (planId) {
          const res = await apiRequest<{ plans: MembershipPlan[] }>('/api/memberships/plans');
          const found = (res.data?.plans || []).find((p) => p._id === planId) || null;
          if (!found) throw new Error('Membership plan not found');
          if (active) setPlan(found);
        } else {
          setLoadError('No booking or membership selected for checkout.');
        }
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : 'Unable to load checkout');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [bookingId, planId]);

  // Handle redirect return from Cashfree Hosted Checkout (?order_id=CF_...)
  useEffect(() => {
    if (!returnedOrderId || verifiedReturnRef.current === returnedOrderId) return;
    verifiedReturnRef.current = returnedOrderId;
    setActiveOrderId(returnedOrderId);
    const kind: 'booking' | 'membership' | null = bookingId ? 'booking' : planId ? 'membership' : null;
    if (kind) {
      void verifyWithBackend(returnedOrderId, kind);
    }
  }, [returnedOrderId, bookingId, planId, verifyWithBackend]);

  const startCashfreeCheckout = async (kind: 'booking' | 'membership') => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setPaymentState('creating_order');
    setStatusMessage('Initializing Cashfree SDK and preparing your order...');

    try {
      const orderEndpoint =
        kind === 'booking' ? '/api/payments/cashfree/order' : '/api/memberships/purchase/order';
      const orderBody = kind === 'booking' ? { bookingId: booking?._id } : { planId: plan?._id };

      const orderRes = await apiRequest<CashfreeOrderResponse>(orderEndpoint, {
        method: 'POST',
        body: orderBody,
      });

      const {
        order_id: orderId,
        payment_session_id: paymentSessionId,
        environment,
      } = orderRes.data;
      if (!orderId || !paymentSessionId) {
        throw new Error('Server did not return a valid Cashfree payment session.');
      }

      const targetMode: CashfreeSdkMode = environment === 'PRODUCTION' ? 'production' : 'sandbox';
      const cashfree = await ensureSdkInitialized(targetMode);

      setActiveOrderId(orderId);
      setPaymentState('checkout_open');
      setStatusMessage('Redirecting to Cashfree Hosted Checkout...');

      const result = await cashfree.checkout({
        paymentSessionId,
        redirectTarget: '_self',
      });

      if (result?.error) {
        setPaymentState('failed');
        setStatusMessage(
          result.error.message || 'Checkout closed before completing payment.'
        );
        showToast('Checkout was not completed. Booking remains pending payment.', 'info');
        return;
      }

      if (result?.paymentDetails) {
        await verifyWithBackend(orderId, kind);
      }
    } catch (err) {
      setPaymentState('failed');
      const msg = err instanceof Error ? err.message : 'Unable to start Cashfree checkout';
      setStatusMessage(msg);
      showToast(msg, 'error');
    } finally {
      inFlightRef.current = false;
    }
  };

  const resetForRetry = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('order_id');
    setSearchParams(next, { replace: true });
    setPaymentState('idle');
    setStatusMessage('');
  };

  const isBusy =
    paymentState === 'creating_order' ||
    paymentState === 'checkout_open' ||
    paymentState === 'verifying';
  const currentKind: 'booking' | 'membership' = booking ? 'booking' : 'membership';

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="eyebrow">Secure Checkout</p>
            <h1 className="font-display mt-1 text-3xl font-medium text-[#222321] sm:text-4xl">
              {plan && !booking ? 'Complete Membership Purchase' : 'Complete Your Booking'}
            </h1>
          </div>
          <Badge tone={sdkError ? 'neutral' : 'emerald'}>
            <Lock className="h-3 w-3" aria-hidden="true" />
            {sdkMode === 'production'
              ? sdkReady
                ? 'Cashfree Production Ready'
                : 'Cashfree Production Secured'
              : sdkReady
              ? 'Cashfree Sandbox Ready'
              : 'Cashfree Sandbox Secured'}
          </Badge>
        </div>

        {/* 3-Step Reservation Progress */}
        <ol className="grid grid-cols-3 gap-2 rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-3 text-xs">
          <li className="flex items-center gap-2 font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>1. {plan && !booking ? 'Plan Selected' : 'Slot Locked'}</span>
          </li>
          <li className={`flex items-center justify-center gap-2 font-semibold ${paymentState === 'success' ? 'text-emerald-700' : 'text-[#222321]'}`}>
            <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${paymentState === 'success' ? 'bg-emerald-100 text-emerald-800' : 'bg-[#222321] text-[#F5F1E9]'}`}>2</span>
            <span>Review &amp; Pay</span>
          </li>
          <li className={`flex items-center justify-end gap-2 font-medium ${paymentState === 'success' ? 'text-emerald-700 font-semibold' : 'text-[#A7A198]'}`}>
            <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${paymentState === 'success' ? 'bg-emerald-100 text-emerald-800' : 'bg-[#EAE3D7] text-[#6F6A62]'}`}>3</span>
            <span>{plan && !booking ? 'Pass Active' : 'QR Entry Pass'}</span>
          </li>
        </ol>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-[#EAE3D7]" />
      ) : loadError ? (
        <div className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-7 text-sm text-[#6F6A62]">
          {loadError}
        </div>
      ) : booking || plan ? (
        <div className="rounded-2xl border border-[#A88962]/50 bg-[#FFFFFF] p-5 shadow-[0_24px_60px_rgba(34,35,33,0.08)] sm:p-8">
          {/* Booking or Membership Summary */}
          {booking ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tabular text-xs font-semibold text-[#6F6A62]">
                  Ref: {booking.bookingReference}
                </span>
                <Badge tone={booking.status === 'confirmed' ? 'emerald' : 'bronze'}>
                  {booking.status}
                </Badge>
              </div>
              <h2 className="font-display mt-3 text-3xl font-medium text-[#222321]">
                {booking.facilityId?.name} — {booking.resourceId?.name}
              </h2>
              <p className="mt-1 text-sm text-[#6F6A62]">
                {booking.activityId?.name} · {formatDateTime(booking.startAt)}
              </p>
              <p className="mt-1 text-xs text-[#A7A198]">
                Participants / Units: {booking.participantCount} ({booking.unitsBooked} unit(s) reserved)
              </p>

              <div className="my-6 h-px bg-[rgba(34,35,33,0.1)]" />

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-[#6F6A62]">
                  <span>Base Court Amount</span>
                  <span className="font-mono-tabular text-[#222321]">
                    {formatCurrencyINR(booking.pricingBreakdown.basePaise)}
                  </span>
                </div>
                {(booking.pricingBreakdown.durationOfferPaise || 0) > 0 && (
                  <div className="flex justify-between font-medium text-emerald-700">
                    <span>Multi-Hour Offer ({booking.pricingBreakdown.durationOfferPercent || 30}% Off)</span>
                    <span className="font-mono-tabular">
                      -{formatCurrencyINR(booking.pricingBreakdown.durationOfferPaise)}
                    </span>
                  </div>
                )}
                {(booking.pricingBreakdown.membershipDiscountPaise || 0) > 0 ? (
                  <div className="flex justify-between text-emerald-700">
                    <span>Membership Discount</span>
                    <span className="font-mono-tabular">
                      -{formatCurrencyINR(booking.pricingBreakdown.membershipDiscountPaise)}
                    </span>
                  </div>
                ) : !(booking.pricingBreakdown.durationOfferPaise || 0) && booking.pricingBreakdown.discountPaise > 0 ? (
                  <div className="flex justify-between text-emerald-700">
                    <span>Membership Discount</span>
                    <span className="font-mono-tabular">
                      -{formatCurrencyINR(booking.pricingBreakdown.discountPaise)}
                    </span>
                  </div>
                ) : null}
                {(booking.pricingBreakdown.platformFeePaise || 0) > 0 && (
                  <div className="flex justify-between text-[#6F6A62]">
                    <span>Platform Fee ({booking.pricingBreakdown.platformFeePercent || 5}%)</span>
                    <span className="font-mono-tabular text-[#222321]">
                      {formatCurrencyINR(booking.pricingBreakdown.platformFeePaise)}
                    </span>
                  </div>
                )}
                {booking.pricingBreakdown.taxPaise > 0 && (
                  <div className="flex justify-between text-[#6F6A62]">
                    <span>GST ({booking.pricingBreakdown.taxPercent || 18}%)</span>
                    <span className="font-mono-tabular text-[#222321]">
                      {formatCurrencyINR(booking.pricingBreakdown.taxPaise)}
                    </span>
                  </div>
                )}
                <div className="my-3 h-px bg-[rgba(34,35,33,0.12)]" />
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold text-[#222321]">Total Payable</span>
                  <span className="font-display font-mono-tabular text-3xl font-medium text-[#A88962]">
                    {formatCurrencyINR(booking.pricingBreakdown.finalPaise)}
                  </span>
                </div>
              </div>
            </>
          ) : plan ? (
            <>
              <Badge tone="bronze">{plan.tier} Membership</Badge>
              <h2 className="font-display mt-3 text-3xl font-medium text-[#222321]">{plan.name}</h2>
              <p className="mt-1.5 text-sm text-[#6F6A62]">
                {plan.discountPercent}% booking discount for {plan.durationDays} days across{' '}
                {plan.facilityId?.name || 'All Hyderabad Venues'}
              </p>
              <div className="my-6 h-px bg-[rgba(34,35,33,0.1)]" />
              <div className="flex items-baseline justify-between">
                <span className="font-semibold text-[#222321]">Total Payable</span>
                <span className="font-display font-mono-tabular text-3xl text-[#A88962]">
                  {formatCurrencyINR(plan.pricePaise)}
                </span>
              </div>
            </>
          ) : null}

          {/* Explicit SDK Preload Error Warning (with retry) */}
          {sdkError && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-600/30 bg-amber-50 p-4 text-xs text-amber-900">
              <span>{sdkError}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void ensureSdkInitialized(sdkMode).catch((err) =>
                    setSdkError(err instanceof Error ? err.message : 'Retry failed')
                  );
                }}
              >
                Retry SDK Load
              </Button>
            </div>
          )}

          {/* Payment Processing Indicator */}
          {isBusy && (
            <div
              role="status"
              className="mt-6 flex items-center gap-3 rounded-xl border border-[#A88962]/35 bg-[#F5F1E9] p-4 text-sm text-[#222321]"
            >
              <Loader2 className="h-4 w-4 animate-spin text-[#A88962]" aria-hidden="true" />
              <span>{statusMessage || 'Processing payment...'}</span>
            </div>
          )}

          {/* Success Screen */}
          {paymentState === 'success' && (
            <div className="mt-6 rounded-xl border border-emerald-700/25 bg-emerald-50/70 p-5">
              <div className="flex items-center gap-2.5 text-emerald-800">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <h3 className="font-display text-xl font-medium">
                  {booking ? 'Booking Confirmed' : 'Membership Activated'}
                </h3>
              </div>
              {booking && (
                <p className="font-mono-tabular mt-1.5 text-xs font-semibold text-emerald-900">
                  Confirmation Reference: {booking.bookingReference}
                </p>
              )}
              <p className="mt-1.5 text-sm text-emerald-800">{statusMessage}</p>
              <Link to={booking ? '/dashboard' : '/dashboard#memberships'} className="mt-4 block">
                <Button size="lg" className="w-full">
                  {booking ? 'View QR Pass & My Bookings' : 'Go to My Memberships'}
                </Button>
              </Link>
            </div>
          )}

          {/* Pending Payment Screen */}
          {paymentState === 'pending' && (
            <div className="mt-6 rounded-xl border border-[#A88962]/45 bg-[#EAE3D7]/60 p-5">
              <div className="flex items-center gap-2.5 text-[#222321]">
                <Clock3 className="h-5 w-5 text-[#A88962]" aria-hidden="true" />
                <h3 className="font-display text-xl font-medium">Payment Pending Confirmation</h3>
              </div>
              <p className="mt-1.5 text-sm text-[#6F6A62]">{statusMessage}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                {activeOrderId && (
                  <Button
                    size="sm"
                    onClick={() => void verifyWithBackend(activeOrderId, currentKind)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Re-check Status
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={resetForRetry}>
                  Retry Payment
                </Button>
              </div>
            </div>
          )}

          {/* Failure / Cancellation Screen */}
          {paymentState === 'failed' && (
            <div className="mt-6 rounded-xl border border-red-600/30 bg-red-50/75 p-5">
              <div className="flex items-center gap-2.5 text-red-800">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
                <h3 className="font-display text-xl font-medium">Payment Not Completed</h3>
              </div>
              <p className="mt-1.5 text-sm text-red-700">{statusMessage}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  size="sm"
                  onClick={() => {
                    resetForRetry();
                    void startCashfreeCheckout(currentKind);
                  }}
                >
                  Retry Payment
                </Button>
                {activeOrderId && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void verifyWithBackend(activeOrderId, currentKind)}
                  >
                    Check Last Status
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Primary Pay Now Action */}
          {paymentState !== 'success' && paymentState !== 'pending' && (
            <>
              {(booking && booking.status !== 'pending_payment') ? (
                <Link to="/dashboard" className="mt-7 block">
                  <Button variant="outline" size="lg" className="w-full">
                    Return to My Bookings
                  </Button>
                </Link>
              ) : (
                <Button
                  size="lg"
                  className="mt-7 w-full"
                  disabled={isBusy}
                  isLoading={isBusy}
                  onClick={() => void startCashfreeCheckout(currentKind)}
                >
                  {booking ? (
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  )}
                  Pay Now
                </Button>
              )}
              <p className="mt-3 text-center text-xs text-[#6F6A62]">
                Supports UPI, Credit/Debit Cards &amp; Net Banking via Cashfree Hosted Checkout.
              </p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
