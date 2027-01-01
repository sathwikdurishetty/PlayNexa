import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Bookmark, Copy, Download, Mail, QrCode, Sparkles, Ticket, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { formatCurrencyINR, formatDateTime } from '@/lib/formatters';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface BookingItem {
  _id: string;
  bookingReference: string;
  status: string;
  startAt: string;
  facilityId?: { name?: string };
  resourceId?: { name?: string };
  pricingBreakdown?: { finalPaise: number };
}

interface QrCredential {
  bookingReference: string;
  facilityName: string;
  resourceName: string;
  qrDataUrl: string;
  qrPayload: string;
  status: string;
  validFrom: string;
  validUntil: string;
}

interface SavedFacility {
  _id: string;
  name: string;
  slug: string;
  address?: { area?: string; city?: string };
}

interface MembershipSub {
  _id: string;
  status: string;
  expiresAt: string;
  planId?: { name?: string; discountPercent?: number };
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

interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

interface PaymentItem {
  _id: string;
  purpose: string;
  status: string;
  amountPaise: number;
}

export function DashboardPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'upcoming' | 'cancelled'>('all');
  const [savedFacilities, setSavedFacilities] = useState<SavedFacility[]>([]);
  const [subs, setSubs] = useState<MembershipSub[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [payments, setPayments] = useState<PaymentItem[]>([]);

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.preferences?.city || 'Hyderabad');
  const [savingProfile, setSavingProfile] = useState(false);

  const [qrModal, setQrModal] = useState<QrCredential | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    const [bRes, sRes, mMyRes, mPlansRes, nRes, pRes] = await Promise.allSettled([
      apiRequest<{ bookings: BookingItem[] }>('/api/bookings/my'),
      apiRequest<{ facilities: SavedFacility[] }>('/api/users/me/saved-facilities'),
      apiRequest<{ memberships: MembershipSub[] }>('/api/memberships/my'),
      apiRequest<{ plans: MembershipPlan[] }>('/api/memberships/plans'),
      apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),
      apiRequest<{ payments: PaymentItem[] }>('/api/payments/my'),
    ]);

    if (bRes.status === 'fulfilled') setBookings(bRes.value.data?.bookings || []);
    if (sRes.status === 'fulfilled') setSavedFacilities(sRes.value.data?.facilities || []);
    if (mMyRes.status === 'fulfilled') setSubs(mMyRes.value.data?.memberships || []);
    if (mPlansRes.status === 'fulfilled') setPlans(mPlansRes.value.data?.plans || []);
    if (nRes.status === 'fulfilled') {
      setNotifications(nRes.value.data?.notifications || []);
      setUnreadCount(nRes.value.data?.unreadCount || 0);
    }
    if (pRes.status === 'fulfilled') setPayments(pRes.value.data?.payments || []);
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQrModal(null);
        setCancelConfirmId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest('/api/users/me', {
        method: 'PATCH',
        body: { fullName, phone, preferences: { city } },
      });
      await refreshUser();
      showToast('Profile preferences saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const openQrModal = async (bookingId: string) => {
    try {
      const res = await apiRequest<QrCredential>(`/api/qr/booking/${encodeURIComponent(bookingId)}`);
      setQrModal(res.data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load QR pass', 'error');
    }
  };

  const handleResendConfirmation = async (bookingId: string) => {
    try {
      const res = await apiRequest<{ delivery?: { status?: string; sent?: boolean } }>(
        `/api/bookings/${encodeURIComponent(bookingId)}/resend-confirmation`,
        { method: 'POST' }
      );
      const st = res.data?.delivery?.status;
      if (st === 'sent') {
        showToast('Confirmation & QR email sent to your inbox', 'success');
      } else if (st === 'skipped') {
        showToast('SMTP email is not configured on this preview server', 'info');
      } else {
        showToast('Confirmation email retry failed; try again shortly', 'error');
      }
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to resend email', 'error');
    }
  };

  const confirmCancelBooking = async () => {
    if (!cancelConfirmId) return;
    try {
      await apiRequest(`/api/bookings/${encodeURIComponent(cancelConfirmId)}/cancel`, {
        method: 'POST',
        body: { reason: 'Customer cancelled from dashboard' },
      });
      showToast('Booking cancelled', 'success');
      setCancelConfirmId(null);
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not cancel booking', 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      await loadDashboard();
      showToast('Notifications marked as read', 'success');
    } catch {
      // ignore
    }
  };

  const upcomingCount = bookings.filter((b) => ['confirmed', 'pending_payment'].includes(b.status)).length;
  const activeSubs = subs.filter((s) => s.status === 'active');

  const visibleBookings = bookings.filter((b) => {
    if (bookingFilter === 'upcoming') return ['confirmed', 'pending_payment'].includes(b.status);
    if (bookingFilter === 'cancelled') return b.status === 'cancelled';
    return true;
  });

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(34,35,33,0.12)] pb-6">
        <div>
          <p className="eyebrow">Player Account</p>
          <h1 className="font-display mt-1 text-3xl font-medium text-[#222321] sm:text-4xl">
            Welcome, {user?.fullName || 'Player'}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/facilities"><Button size="sm">New Booking</Button></Link>
          <Link to="/ai-assistant">
            <Button variant="outline" size="sm">
              <Sparkles className="h-3.5 w-3.5 text-[#A88962]" aria-hidden="true" /> Ask PlayNexa AI
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[
          { label: 'Upcoming Reservations', val: upcomingCount },
          { label: 'Active Memberships', val: activeSubs.length },
          { label: 'Saved Venues', val: savedFacilities.length },
          { label: 'Unread Alerts', val: unreadCount },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-4 sm:p-6">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6F6A62] sm:text-[11px]">{k.label}</span>
            <div className="font-display font-mono-tabular mt-2 text-2xl text-[#222321] sm:text-3xl">{k.val}</div>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 sm:gap-8 lg:grid-cols-2">
        {/* My Bookings */}
        <section className="rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Reservations &amp; Passes</p>
              <h2 className="font-display mt-1 text-2xl font-medium text-[#222321]">My Bookings</h2>
            </div>
            <div className="flex rounded-full border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] p-1 text-xs">
              {(['all', 'upcoming', 'cancelled'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setBookingFilter(tab)}
                  className={`rounded-full px-3 py-1 font-semibold capitalize transition-colors cursor-pointer ${
                    bookingFilter === tab ? 'bg-[#222321] text-[#F5F1E9]' : 'text-[#6F6A62]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {visibleBookings.length === 0 ? (
              <p className="text-sm text-[#6F6A62]">
                No bookings yet. <Link to="/facilities" className="font-semibold text-[#A88962] underline">Explore facilities</Link>
              </p>
            ) : (
              visibleBookings.map((b) => (
                <div key={b._id} className="rounded-xl border border-[rgba(34,35,33,0.1)] bg-[#F5F1E9]/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-[#6F6A62]">{b.bookingReference}</span>
                    <div className="flex items-center gap-2">
                      <Badge tone={b.status === 'confirmed' ? 'emerald' : b.status === 'pending_payment' ? 'bronze' : 'neutral'}>
                        {b.status}
                      </Badge>
                      <span className="font-mono-tabular text-sm font-semibold text-[#222321]">
                        {formatCurrencyINR(b.pricingBreakdown?.finalPaise)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 font-medium text-[#222321]">{b.facilityId?.name} — {b.resourceId?.name}</div>
                  <div className="font-mono-tabular mt-0.5 text-xs text-[#6F6A62]">{formatDateTime(b.startAt)}</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {b.status === 'confirmed' && (
                      <>
                        <Button size="sm" onClick={() => openQrModal(b._id)}>
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> View QR Pass
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void handleResendConfirmation(b._id)}>
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Resend QR Email
                        </Button>
                      </>
                    )}
                    {b.status === 'pending_payment' && (
                      <Button size="sm" variant="bronze" onClick={() => navigate(`/checkout?bookingId=${encodeURIComponent(b._id)}`)}>
                        Complete Payment
                      </Button>
                    )}
                    {['confirmed', 'pending_payment'].includes(b.status) && (
                      <Button size="sm" variant="outline" onClick={() => setCancelConfirmId(b._id)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Profile Settings & Saved Facilities */}
        <div className="space-y-6 sm:space-y-8">
          <section className="rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-5 sm:p-7">
            <p className="eyebrow">Profile</p>
            <h2 className="font-display mt-1 text-2xl font-medium text-[#222321]">Player Preferences</h2>
            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Full Name</span>
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Phone</span>
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Preferred City</span>
                <input value={city} onChange={(e) => setCity(e.target.value)} className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
              </label>
              <Button type="submit" isLoading={savingProfile}>Save Profile</Button>
            </form>
          </section>

          <section className="rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-7">
            <div className="flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-[#A88962]" aria-hidden="true" />
              <h2 className="font-display text-2xl font-medium text-[#222321]">Saved Facilities</h2>
            </div>
            <div className="mt-4 space-y-2.5">
              {savedFacilities.length === 0 ? (
                <p className="text-sm text-[#6F6A62]">Bookmark facilities while browsing to access them quickly here.</p>
              ) : (
                savedFacilities.map((f) => (
                  <Link key={f._id} to={`/facilities/${encodeURIComponent(f.slug)}`} className="flex items-center justify-between rounded-xl bg-[#F5F1E9] px-4 py-3 text-sm hover:bg-[#EAE3D7]">
                    <span className="font-medium text-[#222321]">{f.name}</span>
                    <span className="text-xs text-[#6F6A62]">{f.address?.city} →</span>
                  </Link>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Memberships */}
        <section id="memberships" className="rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-7">
          <p className="eyebrow">Privileges</p>
          <h2 className="font-display mt-1 text-2xl font-medium text-[#222321]">Memberships</h2>
          <div className="mt-5 space-y-3">
            {activeSubs.map((s) => (
              <div key={s._id} className="rounded-xl border border-emerald-700/30 bg-emerald-50 p-4">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#222321]">{s.planId?.name || 'Active Plan'}</span>
                  <Badge tone="emerald">{s.planId?.discountPercent || 0}% OFF</Badge>
                </div>
                <p className="mt-1 text-xs text-emerald-800">Valid until {formatDateTime(s.expiresAt)}</p>
              </div>
            ))}
            {plans.map((p) => (
              <div key={p._id} className="rounded-xl border border-[rgba(34,35,33,0.12)] bg-[#F5F1E9]/60 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#A88962] hover:bg-[#FFFFFF] hover:shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-[#222321]">{p.name} ({p.tier})</div>
                    <div className="text-xs text-[#6F6A62]">{p.discountPercent}% off · {p.durationDays} days · {p.facilityId?.name || 'All Hyderabad Venues'}</div>
                  </div>
                  <span className="font-mono-tabular font-semibold text-[#222321]">{formatCurrencyINR(p.pricePaise)}</span>
                </div>
                <Button size="sm" variant="outline" className="mt-3" onClick={() => navigate(`/checkout?planId=${encodeURIComponent(p._id)}`)}>
                  Pay with Cashfree
                </Button>
              </div>
            ))}
          </div>
        </section>

        {/* Notifications & Payments */}
        <section className="rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Ledger &amp; Alerts</p>
              <h2 className="font-display mt-1 text-2xl font-medium text-[#222321]">Notifications &amp; Payments</h2>
            </div>
            <Button size="sm" variant="outline" onClick={handleMarkAllRead}>
              <Bell className="h-3.5 w-3.5" aria-hidden="true" /> Mark Read
            </Button>
          </div>
          <div className="mt-5 space-y-2.5">
            {notifications.slice(0, 5).map((n) => (
              <div key={n._id} className={`rounded-xl bg-[#F5F1E9] p-3.5 text-xs ${n.isRead ? 'opacity-65' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-1 font-semibold text-[#222321]">
                  <span>{n.title}</span>
                  <span className="text-[#6F6A62]">{formatDateTime(n.createdAt)}</span>
                </div>
                <p className="mt-1 text-[#6F6A62]">{n.message}</p>
              </div>
            ))}
          </div>
          <div className="my-5 h-px bg-[rgba(34,35,33,0.1)]" />
          <p className="eyebrow mb-3">Payment History</p>
          <div className="space-y-2">
            {payments.length === 0 ? (
              <p className="text-sm text-[#6F6A62]">No payment records yet.</p>
            ) : (
              payments.slice(0, 5).map((p) => (
                <div key={p._id} className="flex justify-between rounded-xl bg-[#F5F1E9] px-4 py-2.5 text-xs">
                  <span className="uppercase text-[#222321]">{p.purpose} · {p.status}</span>
                  <span className="font-mono-tabular font-semibold text-[#A88962]">{formatCurrencyINR(p.amountPaise)}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* QR Booking Pass Modal */}
      {qrModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => { if (e.target === e.currentTarget) setQrModal(null); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#222321]/75 p-5 backdrop-blur-sm"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#A88962]/50 bg-[#FFFFFF] p-5 text-center shadow-2xl sm:p-7">
            <div className="flex items-center justify-between">
              <Badge tone="emerald"><Ticket className="h-3 w-3" /> {qrModal.status}</Badge>
              <button type="button" onClick={() => setQrModal(null)} aria-label="Close QR dialog" className="p-1 text-[#6F6A62] hover:text-[#222321] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="font-display font-mono-tabular mt-3 text-xl font-medium text-[#222321] sm:text-2xl">{qrModal.bookingReference}</h3>
            <p className="mt-1 text-sm text-[#6F6A62]">{qrModal.facilityName} · {qrModal.resourceName}</p>
            <div className="my-5 inline-block rounded-2xl border border-[#A88962]/35 bg-[#F5F1E9] p-3">
              <img src={qrModal.qrDataUrl} alt="PlayNexa Booking QR Pass" className="h-44 w-44 sm:h-52 sm:w-52" />
            </div>
            <p className="font-mono-tabular text-xs text-[#6F6A62]">Valid {formatDateTime(qrModal.validFrom)} → {formatDateTime(qrModal.validUntil)}</p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Button variant="outline" className="flex-1" onClick={async () => { await navigator.clipboard?.writeText(qrModal.qrPayload); showToast('QR token copied', 'success'); }}>
                <Copy className="h-3.5 w-3.5" /> Copy Token
              </Button>
              <a href={qrModal.qrDataUrl} download={`${qrModal.bookingReference}.png`} className="flex-1">
                <Button className="w-full"><Download className="h-3.5 w-3.5" /> Download</Button>
              </a>
            </div>
          </div>
        </div>
      )}

      {cancelConfirmId && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#222321]/75 p-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-[#FFFFFF] p-6 shadow-xl">
            <h3 className="font-display text-xl font-medium text-[#222321]">Cancel Reservation?</h3>
            <p className="mt-2 text-sm text-[#6F6A62]">This releases your slot according to the facility cancellation window.</p>
            <div className="mt-5 flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setCancelConfirmId(null)}>Keep Booking</Button>
              <Button variant="danger" className="flex-1" onClick={confirmCancelBooking}>Confirm Cancel</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
