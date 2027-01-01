import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Building2,
  CalendarCheck,
  CheckSquare,
  CreditCard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { formatCurrencyINR, formatDateTime } from '@/lib/formatters';
import { QrCheckInScanner } from '@/components/qr/QrCheckInScanner';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

export type AdminTab = 'overview' | 'approvals' | 'bookings' | 'facilities' | 'memberships' | 'governance';

export function AdminConsolePage({ activeTab }: { activeTab: AdminTab }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [overview, setOverview] = useState<{
    kpis: {
      totalCustomers: number;
      approvedFacilities: number;
      totalFacilities: number;
      totalActivities: number;
      totalResources: number;
      totalRevenuePaise: number;
    };
    charts?: { bookingsByCategory: Array<{ categoryName: string; bookings: number }> };
    recentAuditLogs: Array<{ action: string; actorRole: string; targetCollection?: string; createdAt: string }>;
  } | null>(null);
  const [aiQuery, setAiQuery] = useState('');
  const [aiReply, setAiReply] = useState('Ask natural-language questions over live PlayNexa statistics.');
  const [aiLoading, setAiLoading] = useState(false);

  const [bookings, setBookings] = useState<Array<{
    _id: string;
    bookingReference: string;
    status: string;
    startAt: string;
    customerId?: { fullName?: string; email?: string };
    facilityId?: { name?: string };
    resourceId?: { name?: string };
    pricingBreakdown?: { finalPaise: number };
  }>>([]);
  const [payments, setPayments] = useState<Array<{
    _id: string;
    cashfreeOrderId?: string;
    razorpayOrderId?: string;
    gateway?: string;
    purpose: string;
    amountPaise: number;
    commissionPaise?: number;
    status: string;
    customerId?: { email?: string };
  }>>([]);
  const [bookingSearch, setBookingSearch] = useState('');
  const [recentCheckIns, setRecentCheckIns] = useState<Array<{
    _id: string;
    checkedInAt: string;
    verificationMethod?: string;
    bookingId?: { bookingReference?: string; startAt?: string; status?: string };
    facilityId?: { name?: string };
    verifiedByAdminId?: { fullName?: string; email?: string };
  }>>([]);
  const [refundId, setRefundId] = useState<string | null>(null);

  const [categories, setCategories] = useState<Array<{ _id: string; name: string }>>([]);
  const [facilities, setFacilities] = useState<Array<{
    _id: string;
    name: string;
    approvalStatus: string;
    isActive: boolean;
    commissionPercent?: number | null;
    address?: { city?: string; area?: string };
    ownerId?: { fullName?: string; email?: string };
  }>>([]);
  const [owners, setOwners] = useState<Array<{ _id: string; fullName: string; email: string; phone?: string; assignedFacilityIds?: Array<{ name?: string }> }>>([]);
  const [activities, setActivities] = useState<Array<{ _id: string; name: string; facilityId?: { name?: string } }>>([]);
  const [resources, setResources] = useState<Array<{ _id: string; name: string; capacity: number; maintenanceStatus: string; pricing?: { basePricePaise: number }; facilityId?: { name?: string }; activityId?: { name?: string } }>>([]);

  const [plans, setPlans] = useState<Array<{ _id: string; name: string; tier: string; pricePaise: number; discountPercent: number; durationDays: number; facilityId?: { name?: string } }>>([]);
  const [reviews, setReviews] = useState<Array<{ _id: string; rating: number; comment: string; isPublished: boolean; customerId?: { fullName?: string }; facilityId?: { name?: string } }>>([]);

  const [settings, setSettings] = useState({
    platformName: 'PlayNexa',
    supportEmail: '',
    defaultHoldMinutes: 10,
    taxPercent: 0,
    defaultCommissionPercent: 10,
  });
  const [customers, setCustomers] = useState<Array<{ _id: string; fullName: string; email: string; isEmailVerified: boolean; isActive: boolean }>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ action: string; actorRole: string; targetCollection?: string; createdAt: string; actorId?: { email?: string } }>>([]);

  const loadTab = useCallback(async () => {
    try {
      if (activeTab === 'overview') {
        const res = await apiRequest<typeof overview>('/api/admin/overview');
        setOverview(res.data);
      } else if (activeTab === 'approvals') {
        const [fRes, oRes] = await Promise.all([
          apiRequest<{ facilities: typeof facilities }>('/api/admin/facilities'),
          apiRequest<{ owners: typeof owners }>('/api/admin/owners'),
        ]);
        setFacilities(fRes.data?.facilities || []);
        setOwners(oRes.data?.owners || []);
      } else if (activeTab === 'bookings') {
        const [bRes, pRes, cRes] = await Promise.all([
          apiRequest<{ bookings: typeof bookings }>('/api/bookings/admin/all'),
          apiRequest<{ payments: typeof payments }>('/api/payments/admin/all'),
          apiRequest<{ checkIns: typeof recentCheckIns }>('/api/checkins?limit=20'),
        ]);
        setBookings(bRes.data?.bookings || []);
        setPayments(pRes.data?.payments || []);
        setRecentCheckIns(cRes.data?.checkIns || []);
      } else if (activeTab === 'facilities') {
        const [cRes, fRes, aRes, rRes] = await Promise.all([
          apiRequest<{ categories: typeof categories }>('/api/admin/categories'),
          apiRequest<{ facilities: typeof facilities }>('/api/admin/facilities'),
          apiRequest<{ activities: typeof activities }>('/api/admin/activities'),
          apiRequest<{ resources: typeof resources }>('/api/admin/resources'),
        ]);
        setCategories(cRes.data?.categories || []);
        setFacilities(fRes.data?.facilities || []);
        setActivities(aRes.data?.activities || []);
        setResources(rRes.data?.resources || []);
      } else if (activeTab === 'memberships') {
        const [fRes, rRes, pRes] = await Promise.all([
          apiRequest<{ facilities: typeof facilities }>('/api/admin/facilities'),
          apiRequest<{ reviews: typeof reviews }>('/api/admin/reviews'),
          apiRequest<{ plans: typeof plans }>('/api/memberships/plans?includeInactive=true'),
        ]);
        setFacilities(fRes.data?.facilities || []);
        setReviews(rRes.data?.reviews || []);
        setPlans(pRes.data?.plans || []);
      } else if (activeTab === 'governance') {
        const [sRes, cRes, aRes] = await Promise.all([
          apiRequest<{ settings: typeof settings }>('/api/admin/settings'),
          apiRequest<{ customers: typeof customers }>('/api/admin/customers'),
          apiRequest<{ logs: typeof auditLogs }>('/api/admin/audit-logs'),
        ]);
        if (sRes.data?.settings) setSettings((prev) => ({ ...prev, ...sRes.data.settings }));
        setCustomers(cRes.data?.customers || []);
        setAuditLogs(aRes.data?.logs || []);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load admin data', 'error');
    }
  }, [activeTab, showToast]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const handleAdminAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    try {
      const res = await apiRequest<{ reply: string }>('/api/ai/admin/chat', {
        method: 'POST',
        body: { message: aiQuery.trim() },
      });
      setAiReply(res.data.reply);
    } catch (err) {
      setAiReply(err instanceof Error ? err.message : 'AI error');
    } finally {
      setAiLoading(false);
    }
  };

  const confirmRefund = async () => {
    if (!refundId) return;
    try {
      await apiRequest(`/api/payments/${encodeURIComponent(refundId)}/refund`, {
        method: 'POST',
        body: { reason: 'Admin initiated refund' },
      });
      showToast('Refund initiated', 'success');
      setRefundId(null);
      void loadTab();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Refund failed', 'error');
    }
  };

  const navItems = [
    { to: '/admin/overview', label: 'Platform Overview', icon: Activity },
    { to: '/admin/approvals', label: 'Partner Approvals', icon: CheckSquare },
    { to: '/admin/bookings', label: 'Bookings & QR', icon: CalendarCheck },
    { to: '/admin/facilities', label: 'Catalog & Venues', icon: Building2 },
    { to: '/admin/memberships', label: 'Memberships & Reviews', icon: CreditCard },
    { to: '/admin/governance', label: 'Users & Governance', icon: Settings },
  ];

  const catBars = overview?.charts?.bookingsByCategory || [];
  const maxBookings = Math.max(...catBars.map((b) => b.bookings), 1);

  const filteredBookings = bookings.filter((b) => {
    const term = bookingSearch.trim().toLowerCase();
    if (!term) return true;
    return (
      b.bookingReference.toLowerCase().includes(term) ||
      (b.customerId?.email || '').toLowerCase().includes(term) ||
      (b.facilityId?.name || '').toLowerCase().includes(term)
    );
  });

  return (
    <div className="grid min-h-screen bg-[#F5F1E9] text-[#222321] lg:grid-cols-[260px_1fr]">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col justify-between bg-[#222321] p-5 text-[#F5F1E9] transition-transform lg:static lg:w-auto lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div>
          <div className="flex items-center justify-between">
            <Link to="/" className="font-display text-2xl font-semibold text-[#FFFFFF]">
              PlayNexa<span className="text-[#A88962]">.</span>
            </Link>
            <button type="button" onClick={() => setSidebarOpen(false)} className="p-1 text-[#A7A198] lg:hidden cursor-pointer">
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1 text-[11px] uppercase tracking-widest text-[#A7A198]">Super Admin Governance</p>

          <nav className="mt-8 space-y-1.5" aria-label="Admin Navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#A88962] text-[#FFFFFF]'
                      : 'text-[#EAE3D7]/80 hover:bg-white/10 hover:text-[#FFFFFF]'
                  )
                }
              >
                <item.icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="border-t border-white/10 pt-4 text-xs text-[#A7A198]">
          <div className="flex items-center gap-2 text-[#F5F1E9]">
            <ShieldCheck className="h-4 w-4 text-[#A88962]" aria-hidden="true" />
            <span className="truncate">{user?.email}</span>
          </div>
          <Button
            variant="ivory"
            size="sm"
            className="mt-3 w-full"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign Out
          </Button>
        </div>
      </aside>

      <main className="min-w-0 p-6 sm:p-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(34,35,33,0.12)] pb-5">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSidebarOpen(true)} className="rounded-xl border border-[rgba(34,35,33,0.2)] p-2 lg:hidden cursor-pointer">
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="eyebrow">Root Marketplace Governance</p>
              <h1 className="font-display text-3xl font-medium capitalize text-[#222321]">{activeTab}</h1>
            </div>
          </div>
          <Link to="/facilities"><Button variant="outline" size="sm">View Public Marketplace</Button></Link>
        </div>

        {activeTab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Total Registered Users', val: overview.kpis.totalCustomers },
                { label: 'Verified / Total Facilities', val: `${overview.kpis.approvedFacilities} / ${overview.kpis.totalFacilities}` },
                { label: 'Activities / Bookable Courts', val: `${overview.kpis.totalActivities} / ${overview.kpis.totalResources}` },
                { label: 'Booking Revenue', val: formatCurrencyINR(overview.kpis.totalRevenuePaise) },
              ].map((k) => (
                <div key={k.label} className="rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">{k.label}</span>
                  <div className="font-display font-mono-tabular mt-2 text-3xl text-[#222321]">{k.val}</div>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-6">
                <p className="eyebrow">Analytics</p>
                <h2 className="font-display mt-1 text-2xl font-medium">Bookings by Sport</h2>
                <div className="mt-4 space-y-3">
                  {catBars.length === 0 ? (
                    <p className="text-sm text-[#6F6A62]">No confirmed bookings yet.</p>
                  ) : (
                    catBars.map((b) => (
                      <div key={b.categoryName} className="grid grid-cols-[100px_1fr_44px] items-center gap-3 text-xs sm:grid-cols-[130px_1fr_60px]">
                        <span className="truncate font-medium">{b.categoryName}</span>
                        <div className="h-2.5 overflow-hidden rounded-full bg-[#EAE3D7]">
                          <div className="h-full rounded-full bg-[#A88962]" style={{ width: `${Math.round((b.bookings / maxBookings) * 100)}%` }} />
                        </div>
                        <span className="font-mono-tabular text-right font-semibold">{b.bookings}</span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-6">
                <p className="eyebrow">Executive BI</p>
                <h2 className="font-display mt-1 text-2xl font-medium">PlayNexa Admin AI</h2>
                <form onSubmit={handleAdminAi} className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <input required value={aiQuery} onChange={(e) => setAiQuery(e.target.value)} placeholder="Which sport received the most bookings?" className="flex-1 rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm" />
                  <Button type="submit" size="sm" isLoading={aiLoading}><Sparkles className="h-3.5 w-3.5" /> Ask</Button>
                </form>
                <div className="mt-4 rounded-xl bg-[#F5F1E9] p-4 text-sm whitespace-pre-line text-[#222321]">{aiReply}</div>
              </section>
            </div>

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4"><h2 className="font-display text-xl font-medium">Recent Audit Trail</h2></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Action</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Collection</th><th className="px-5 py-3">Timestamp</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {overview.recentAuditLogs.map((log, i) => (
                      <tr key={i}>
                        <td className="px-5 py-3 font-medium">{log.action}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{log.actorRole}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{log.targetCollection || '—'}</td>
                        <td className="font-mono-tabular px-5 py-3 text-xs text-[#6F6A62]">{formatDateTime(log.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'approvals' && (
          <div className="space-y-8">
            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4">
                <h2 className="font-display text-2xl font-medium">Facility Approvals &amp; Commission Rates</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Facility</th><th className="px-5 py-3">Owner</th><th className="px-5 py-3">City</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Commission %</th><th className="px-5 py-3">Actions</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {facilities.map((f) => (
                      <tr key={f._id}>
                        <td className="px-5 py-3 font-medium">{f.name}</td>
                        <td className="px-5 py-3 text-xs text-[#6F6A62]">{f.ownerId?.email || 'Platform Seeded'}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{f.address?.area}, {f.address?.city}</td>
                        <td className="px-5 py-3"><Badge tone={f.approvalStatus === 'approved' ? 'emerald' : 'warning'}>{f.approvalStatus}</Badge></td>
                        <td className="font-mono-tabular px-5 py-3">{f.commissionPercent ?? 10}%</td>
                        <td className="px-5 py-3">
                          <div className="flex gap-2">
                            {f.approvalStatus !== 'approved' && (
                              <Button
                                size="sm"
                                variant="bronze"
                                onClick={async () => {
                                  await apiRequest(`/api/admin/facilities/${f._id}/approval`, {
                                    method: 'PATCH',
                                    body: { approvalStatus: 'approved', commissionPercent: f.commissionPercent ?? 10 },
                                  });
                                  showToast('Facility approved & now bookable', 'success');
                                  void loadTab();
                                }}
                              >
                                Approve
                              </Button>
                            )}
                            {f.approvalStatus !== 'suspended' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  await apiRequest(`/api/admin/facilities/${f._id}/approval`, {
                                    method: 'PATCH',
                                    body: { approvalStatus: 'suspended', rejectionReason: 'Suspended by Super Admin' },
                                  });
                                  showToast('Facility suspended', 'info');
                                  void loadTab();
                                }}
                              >
                                Suspend
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4"><h2 className="font-display text-2xl font-medium">Registered Facility Owners</h2></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Owner</th><th className="px-5 py-3">Email</th><th className="px-5 py-3">Phone</th><th className="px-5 py-3">Facilities</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {owners.length === 0 ? (
                      <tr><td colSpan={4} className="px-5 py-6 text-center text-[#6F6A62]">No facility owners registered yet.</td></tr>
                    ) : (
                      owners.map((o) => (
                        <tr key={o._id}>
                          <td className="px-5 py-3 font-medium">{o.fullName}</td>
                          <td className="px-5 py-3 text-[#6F6A62]">{o.email}</td>
                          <td className="px-5 py-3 text-[#6F6A62]">{o.phone || '—'}</td>
                          <td className="px-5 py-3 text-xs">{(o.assignedFacilityIds || []).map((f) => f.name).join(', ') || 'Pending'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'bookings' && (
          <div className="space-y-6">
            <QrCheckInScanner
              endpoint="/api/checkins/verify"
              title="Admin QR Check-In Verifier"
              subtitle="Scan player booking QR codes via live camera, uploaded QR pass image, or manual payload token."
              onVerified={() => void loadTab()}
            />

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(34,35,33,0.09)] px-6 py-4">
                <h2 className="font-display text-xl font-medium">All Bookings</h2>
                <input type="search" value={bookingSearch} onChange={(e) => setBookingSearch(e.target.value)} placeholder="Filter by ref, email, venue..." className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3.5 py-2 text-xs" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Ref</th><th className="px-5 py-3">Customer</th><th className="px-5 py-3">Venue · Court</th><th className="px-5 py-3">Start</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Status</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {filteredBookings.map((b) => (
                      <tr key={b._id}>
                        <td className="font-mono-tabular px-5 py-3 text-xs font-semibold">{b.bookingReference}</td>
                        <td className="px-5 py-3">{b.customerId?.fullName || b.customerId?.email}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">
                          {[b.facilityId?.name, b.resourceId?.name].filter(Boolean).join(' · ') || 'Legacy Venue'}
                        </td>
                        <td className="font-mono-tabular px-5 py-3 text-xs">{formatDateTime(b.startAt)}</td>
                        <td className="font-mono-tabular px-5 py-3">{formatCurrencyINR(b.pricingBreakdown?.finalPaise)}</td>
                        <td className="px-5 py-3"><Badge>{b.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4">
                <h2 className="font-display text-xl font-medium">Recent QR Check-Ins</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Booking Ref</th><th className="px-5 py-3">Venue</th><th className="px-5 py-3">Verified By</th><th className="px-5 py-3">Method</th><th className="px-5 py-3">Checked In At</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {recentCheckIns.length === 0 ? (
                      <tr><td colSpan={5} className="px-5 py-6 text-center text-[#6F6A62]">No QR check-ins recorded yet.</td></tr>
                    ) : (
                      recentCheckIns.map((ci) => (
                        <tr key={ci._id}>
                          <td className="font-mono-tabular px-5 py-3 text-xs font-semibold">{ci.bookingId?.bookingReference || '—'}</td>
                          <td className="px-5 py-3 text-[#6F6A62]">{ci.facilityId?.name || '—'}</td>
                          <td className="px-5 py-3 text-xs text-[#6F6A62]">{ci.verifiedByAdminId?.fullName || ci.verifiedByAdminId?.email || 'Admin'}</td>
                          <td className="px-5 py-3"><Badge tone="bronze">{ci.verificationMethod || 'qr_scan'}</Badge></td>
                          <td className="font-mono-tabular px-5 py-3 text-xs">{formatDateTime(ci.checkedInAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4"><h2 className="font-display text-xl font-medium">Payments, Commissions &amp; Refunds</h2></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Order ID</th><th className="px-5 py-3">Customer</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Commission</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {payments.map((p) => (
                      <tr key={p._id}>
                        <td className="font-mono-tabular px-5 py-3 text-xs">
                          {p.cashfreeOrderId || p.razorpayOrderId || p._id}
                        </td>
                        <td className="px-5 py-3">{p.customerId?.email}</td>
                        <td className="font-mono-tabular px-5 py-3">{formatCurrencyINR(p.amountPaise)}</td>
                        <td className="font-mono-tabular px-5 py-3 text-[#A88962]">{formatCurrencyINR(p.commissionPaise || 0)}</td>
                        <td className="px-5 py-3"><Badge>{p.status}</Badge></td>
                        <td className="px-5 py-3">
                          {p.status === 'paid' ? <Button size="sm" variant="outline" onClick={() => setRefundId(p._id)}>Refund</Button> : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'facilities' && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  try {
                    await apiRequest('/api/admin/categories', { method: 'POST', body: { name: fd.get('name'), description: fd.get('description') } });
                    e.currentTarget.reset();
                    showToast('Sports category created', 'success');
                    void loadTab();
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Error creating category', 'error');
                  }
                }}
                className="space-y-3 rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-6"
              >
                <h2 className="font-display text-xl font-medium">New Sports Category</h2>
                <input name="name" required placeholder="Category Name" className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm" />
                <input name="description" placeholder="Short description" className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm" />
                <Button type="submit" size="sm">Create Category</Button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  try {
                    await apiRequest('/api/admin/facilities', {
                      method: 'POST',
                      body: { name: fd.get('name'), address: { line1: fd.get('line1'), city: fd.get('city'), state: fd.get('state') }, approvalStatus: 'approved', isActive: true },
                    });
                    e.currentTarget.reset();
                    showToast('Facility created', 'success');
                    void loadTab();
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Error creating facility', 'error');
                  }
                }}
                className="space-y-3 rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-6"
              >
                <h2 className="font-display text-xl font-medium">New Partner Facility</h2>
                <input name="name" required placeholder="Facility Name" className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm" />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input name="line1" required placeholder="Address" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
                  <input name="city" required placeholder="City" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
                  <input name="state" required placeholder="State" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
                </div>
                <Button type="submit" size="sm">Create Facility</Button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  try {
                    await apiRequest('/api/admin/activities', {
                      method: 'POST',
                      body: { facilityId: fd.get('facilityId'), categoryId: fd.get('categoryId'), name: fd.get('name'), bookingModel: fd.get('bookingModel') },
                    });
                    e.currentTarget.reset();
                    showToast('Activity created', 'success');
                    void loadTab();
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Error creating activity', 'error');
                  }
                }}
                className="space-y-3 rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-6"
              >
                <h2 className="font-display text-xl font-medium">New Activity</h2>
                <select name="facilityId" className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm">
                  {facilities.map((f) => <option key={f._id} value={f._id}>{f.name}</option>)}
                </select>
                <select name="categoryId" className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm">
                  {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input name="name" required placeholder="Activity Name" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
                  <select name="bookingModel" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm">
                    <option value="time_slot">time_slot</option>
                    <option value="capacity_session">capacity_session</option>
                    <option value="duration_based">duration_based</option>
                  </select>
                </div>
                <Button type="submit" size="sm">Create Activity</Button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const cap = Number(fd.get('capacity'));
                  try {
                    await apiRequest('/api/admin/resources', {
                      method: 'POST',
                      body: {
                        activityId: fd.get('activityId'),
                        name: fd.get('name'),
                        capacity: cap,
                        pricing: { unitType: cap > 1 ? 'per_person' : 'per_slot', basePricePaise: Math.round(Number(fd.get('basePriceRupees')) * 100) },
                      },
                    });
                    e.currentTarget.reset();
                    showToast('Resource created', 'success');
                    void loadTab();
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Error creating resource', 'error');
                  }
                }}
                className="space-y-3 rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-6"
              >
                <h2 className="font-display text-xl font-medium">New Court / Resource</h2>
                <select name="activityId" className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3.5 py-2.5 text-sm">
                  {activities.map((a) => <option key={a._id} value={a._id}>{a.name} ({a.facilityId?.name})</option>)}
                </select>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input name="name" required placeholder="Court Name" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
                  <input name="capacity" type="number" min={1} defaultValue={1} required className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
                  <input name="basePriceRupees" type="number" min={50} defaultValue={1000} required className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
                </div>
                <Button type="submit" size="sm">Create Court</Button>
              </form>
            </div>

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4"><h2 className="font-display text-xl font-medium">All Courts &amp; Resources</h2></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Court</th><th className="px-5 py-3">Facility</th><th className="px-5 py-3">Activity</th><th className="px-5 py-3">Capacity</th><th className="px-5 py-3">Rate</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {resources.map((r) => (
                      <tr key={r._id}>
                        <td className="px-5 py-3 font-medium">{r.name}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{r.facilityId?.name}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{r.activityId?.name}</td>
                        <td className="font-mono-tabular px-5 py-3">{r.capacity}</td>
                        <td className="font-mono-tabular px-5 py-3">{formatCurrencyINR(r.pricing?.basePricePaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'memberships' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                try {
                  await apiRequest('/api/memberships/plans', {
                    method: 'POST',
                    body: {
                      facilityId: (fd.get('facilityId') as string) || null,
                      name: fd.get('name'),
                      tier: fd.get('tier'),
                      pricePaise: Math.round(Number(fd.get('priceRupees')) * 100),
                      durationDays: Number(fd.get('durationDays')),
                      discountPercent: Number(fd.get('discountPercent')),
                    },
                  });
                  e.currentTarget.reset();
                  showToast('Membership plan published', 'success');
                  void loadTab();
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Error creating plan', 'error');
                }
              }}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-6"
            >
              <select name="facilityId" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm sm:col-span-2">
                <option value="">All Hyderabad Venues (Citywide)</option>
                {facilities.map((f) => <option key={f._id} value={f._id}>{f.name}</option>)}
              </select>
              <input name="name" required placeholder="Plan Name" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              <select name="tier" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm">
                <option value="basic">basic</option>
                <option value="premium">premium</option>
                <option value="elite">elite</option>
                <option value="silver">silver</option>
                <option value="gold">gold</option>
              </select>
              <input name="priceRupees" type="number" defaultValue={1499} required className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              <input name="discountPercent" type="number" defaultValue={15} required className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              <input type="hidden" name="durationDays" value={30} />
              <Button type="submit" size="sm" className="sm:col-span-2 lg:col-span-6 lg:w-fit">Publish Membership Plan</Button>
            </form>

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4"><h2 className="font-display text-xl font-medium">Membership Plans</h2></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Plan</th><th className="px-5 py-3">Facility</th><th className="px-5 py-3">Tier</th><th className="px-5 py-3">Price</th><th className="px-5 py-3">Discount</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {plans.map((p) => (
                      <tr key={p._id}>
                        <td className="px-5 py-3 font-medium">{p.name}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{p.facilityId?.name || 'All'}</td>
                        <td className="px-5 py-3"><Badge tone="bronze">{p.tier}</Badge></td>
                        <td className="font-mono-tabular px-5 py-3">{formatCurrencyINR(p.pricePaise)}</td>
                        <td className="font-mono-tabular px-5 py-3 text-emerald-700">{p.discountPercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4"><h2 className="font-display text-xl font-medium">Reviews Moderation</h2></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Customer</th><th className="px-5 py-3">Facility</th><th className="px-5 py-3">Rating</th><th className="px-5 py-3">Comment</th><th className="px-5 py-3">Visibility</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {reviews.map((r) => (
                      <tr key={r._id}>
                        <td className="px-5 py-3">{r.customerId?.fullName}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{r.facilityId?.name}</td>
                        <td className="font-mono-tabular px-5 py-3 text-[#A88962]">{r.rating} ★</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{r.comment}</td>
                        <td className="px-5 py-3">
                          <Button
                            size="sm"
                            variant={r.isPublished ? 'outline' : 'danger'}
                            onClick={async () => {
                              await apiRequest(`/api/admin/reviews/${r._id}/visibility`, { method: 'PATCH', body: { isPublished: !r.isPublished } });
                              showToast('Review visibility updated', 'success');
                              void loadTab();
                            }}
                          >
                            {r.isPublished ? 'Visible' : 'Hidden'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'governance' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest('/api/admin/settings', { method: 'PUT', body: settings });
                  showToast('Platform settings saved', 'success');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Save failed', 'error');
                }
              }}
              className="grid gap-4 rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF] p-6 sm:grid-cols-5"
            >
              <label className="block">
                <span className="text-xs text-[#6F6A62]">Platform Name</span>
                <input value={settings.platformName} onChange={(e) => setSettings({ ...settings, platformName: e.target.value })} className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs text-[#6F6A62]">Support Email</span>
                <input value={settings.supportEmail} onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })} className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs text-[#6F6A62]">Hold Window (min)</span>
                <input type="number" value={settings.defaultHoldMinutes} onChange={(e) => setSettings({ ...settings, defaultHoldMinutes: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs text-[#6F6A62]">Tax %</span>
                <input type="number" value={settings.taxPercent} onChange={(e) => setSettings({ ...settings, taxPercent: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs text-[#6F6A62]">Default Commission %</span>
                <input type="number" value={settings.defaultCommissionPercent} onChange={(e) => setSettings({ ...settings, defaultCommissionPercent: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              </label>
              <Button type="submit" size="sm" className="sm:w-fit">Save Settings</Button>
            </form>

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4"><h2 className="font-display text-xl font-medium">Customer Accounts</h2></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Name</th><th className="px-5 py-3">Email</th><th className="px-5 py-3">Verified</th><th className="px-5 py-3">Status</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {customers.map((c) => (
                      <tr key={c._id}>
                        <td className="px-5 py-3">{c.fullName}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{c.email}</td>
                        <td className="px-5 py-3">{c.isEmailVerified ? 'Yes' : 'No'}</td>
                        <td className="px-5 py-3">
                          <Button
                            size="sm"
                            variant={c.isActive ? 'outline' : 'danger'}
                            onClick={async () => {
                              await apiRequest(`/api/admin/customers/${c._id}/status`, { method: 'PATCH', body: { isActive: !c.isActive } });
                              showToast('Customer status updated', 'success');
                              void loadTab();
                            }}
                          >
                            {c.isActive ? 'Active' : 'Suspended'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.1)] bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] px-6 py-4"><h2 className="font-display text-xl font-medium">Audit Logs</h2></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                    <tr><th className="px-5 py-3">Action</th><th className="px-5 py-3">Actor</th><th className="px-5 py-3">Target</th><th className="px-5 py-3">Timestamp</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                    {auditLogs.map((l, idx) => (
                      <tr key={idx}>
                        <td className="px-5 py-3 font-medium">{l.action}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{l.actorId?.email || l.actorRole}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{l.targetCollection || '—'}</td>
                        <td className="font-mono-tabular px-5 py-3 text-xs text-[#6F6A62]">{formatDateTime(l.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>

      {refundId && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#222321]/75 p-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-[#FFFFFF] p-6 shadow-xl">
            <h3 className="font-display text-xl font-medium">Confirm Cashfree Refund?</h3>
            <p className="mt-2 text-sm text-[#6F6A62]">This will initiate an immediate Cashfree refund for this transaction.</p>
            <div className="mt-5 flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setRefundId(null)}>Cancel</Button>
              <Button variant="danger" className="flex-1" onClick={confirmRefund}>Initiate Refund</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
