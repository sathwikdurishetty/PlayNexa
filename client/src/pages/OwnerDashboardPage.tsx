import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CalendarCheck, Plus, QrCode, Users, Wallet } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { formatCurrencyINR, formatDateTime } from '@/lib/formatters';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface OwnerOverview {
  kpis: {
    totalFacilities: number;
    approvedFacilities: number;
    pendingApprovals: number;
    totalCourts: number;
    totalBookings: number;
    grossRevenuePaise: number;
    commissionPaise: number;
    netPayoutPaise: number;
    defaultCommissionPercent: number;
  };
  facilities: Array<{
    _id: string;
    name: string;
    slug: string;
    description: string;
    approvalStatus: string;
    commissionPercent?: number | null;
    amenities: string[];
    address: { area?: string; city?: string };
  }>;
  resources: Array<{
    _id: string;
    facilityId: string;
    name: string;
    capacity: number;
    slotDurationMinutes: number;
    isActive: boolean;
    maintenanceStatus: string;
    pricing: { basePricePaise: number };
    categoryId?: { name?: string };
  }>;
  bookings: Array<{
    _id: string;
    bookingReference: string;
    status: string;
    startAt: string;
    customerId?: { fullName?: string; email?: string; phone?: string };
    facilityId?: { name?: string };
    resourceId?: { name?: string };
    pricingBreakdown?: { finalPaise: number };
  }>;
}

interface StaffItem {
  _id: string;
  fullName: string;
  email: string;
  phone?: string;
  businessName?: string | null;
  staffApprovalStatus?: 'pending' | 'approved' | 'rejected' | null;
  isEmailVerified?: boolean;
  isActive: boolean;
}

export function OwnerDashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'overview' | 'courts' | 'bookings' | 'checkin' | 'staff'>('overview');
  const [data, setData] = useState<OwnerOverview | null>(null);
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState<{ ok: boolean; text: string } | null>(null);

  const loadOwnerData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, stRes] = await Promise.all([
        apiRequest<OwnerOverview>('/api/owner/overview'),
        apiRequest<{ staff: StaffItem[] }>('/api/owner/staff'),
      ]);
      setData(ovRes.data);
      setStaff(stRes.data?.staff || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load partner dashboard', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadOwnerData();
  }, [loadOwnerData]);

  const handleQrVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ bookingReference: string }>('/api/owner/checkins/verify', {
        method: 'POST',
        body: { qrPayload: qrInput.trim() },
      });
      setQrResult({ ok: true, text: `Verified · ${res.data.bookingReference} Checked In` });
      setQrInput('');
      void loadOwnerData();
    } catch (err) {
      setQrResult({ ok: false, text: err instanceof Error ? err.message : 'Verification failed' });
    }
  };

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-[1320px] px-6 py-16 sm:px-10">
        <div className="h-64 animate-pulse rounded-2xl bg-[#EAE3D7]" />
      </div>
    );
  }

  const isStaffOnly = user?.role === 'facility_staff';

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(34,35,33,0.12)] pb-6">
        <div>
          <p className="eyebrow">Facility Partner Console</p>
          <h1 className="font-display mt-1 text-3xl font-medium text-[#222321] sm:text-4xl">
            {user?.fullName || 'Partner Portal'}
          </h1>
        </div>
        {!isStaffOnly && (
          <Link to="/become-a-partner">
            <Button size="sm" variant="outline">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Register Another Facility
            </Button>
          </Link>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Revenue & Overview', icon: Wallet },
          { id: 'courts', label: 'Courts & Availability', icon: Building2 },
          { id: 'bookings', label: 'Reservations', icon: CalendarCheck },
          { id: 'checkin', label: 'QR Check-In', icon: QrCode },
          { id: 'staff', label: 'Staff Access', icon: Users },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              tab === item.id
                ? 'border-[#222321] bg-[#222321] text-[#F5F1E9]'
                : 'border-[rgba(34,35,33,0.15)] bg-[#FFFFFF] text-[#222321] hover:border-[#A88962]'
            }`}
          >
            <item.icon className="h-3.5 w-3.5" aria-hidden="true" />
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="mt-8 space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Gross Bookings Revenue', value: formatCurrencyINR(data.kpis.grossRevenuePaise) },
              { label: 'Platform Commission', value: formatCurrencyINR(data.kpis.commissionPaise) },
              { label: 'Net Partner Payout', value: formatCurrencyINR(data.kpis.netPayoutPaise) },
              { label: 'Total Courts / Reservations', value: `${data.kpis.totalCourts} / ${data.kpis.totalBookings}` },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-6">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6F6A62]">{k.label}</span>
                <div className="font-display font-mono-tabular mt-2 text-3xl text-[#222321]">{k.value}</div>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-6">
            <h2 className="font-display text-2xl font-medium text-[#222321]">Your Registered Facilities</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {data.facilities.map((f) => (
                <div key={f._id} className="rounded-xl border border-[rgba(34,35,33,0.1)] bg-[#F5F1E9] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-xl font-medium">{f.name}</h3>
                    <Badge tone={f.approvalStatus === 'approved' ? 'emerald' : 'warning'}>{f.approvalStatus}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#6F6A62]">{f.address?.area}, {f.address?.city}</p>
                  <p className="mt-2 text-xs text-[#6F6A62]">
                    Commission Rate: {f.commissionPercent ?? data.kpis.defaultCommissionPercent}%
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'courts' && (
        <div className="mt-8 space-y-6">
          {!isStaffOnly && data.facilities.length > 0 && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                try {
                  await apiRequest(`/api/owner/facilities/${fd.get('facilityId')}/courts`, {
                    method: 'POST',
                    body: {
                      name: fd.get('name'),
                      categorySlug: fd.get('categorySlug'),
                      capacity: Number(fd.get('capacity')),
                      slotDurationMinutes: Number(fd.get('slotDurationMinutes')),
                      priceInr: Number(fd.get('priceInr')),
                    },
                  });
                  e.currentTarget.reset();
                  showToast('Court added successfully', 'success');
                  void loadOwnerData();
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Unable to add court', 'error');
                }
              }}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-6"
            >
              <select name="facilityId" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm sm:col-span-2">
                {data.facilities.map((f) => <option key={f._id} value={f._id}>{f.name}</option>)}
              </select>
              <input name="name" required placeholder="Court Name" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              <select name="categorySlug" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm">
                <option value="badminton">Badminton</option>
                <option value="tennis">Tennis</option>
                <option value="squash">Squash</option>
                <option value="football">Football</option>
                <option value="cricket">Cricket</option>
              </select>
              <input name="priceInr" type="number" defaultValue={600} required className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              <input type="hidden" name="capacity" value={1} />
              <input type="hidden" name="slotDurationMinutes" value={60} />
              <Button type="submit" size="sm" className="sm:col-span-2 lg:col-span-1">Add Court</Button>
            </form>
          )}

          <div className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                  <tr><th className="px-5 py-3">Court</th><th className="px-5 py-3">Sport</th><th className="px-5 py-3">Rate</th><th className="px-5 py-3">Slot</th><th className="px-5 py-3">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                  {data.resources.map((r) => (
                    <tr key={r._id}>
                      <td className="px-5 py-3 font-medium">{r.name}</td>
                      <td className="px-5 py-3 text-[#6F6A62]">{r.categoryId?.name}</td>
                      <td className="font-mono-tabular px-5 py-3">{formatCurrencyINR(r.pricing?.basePricePaise)}</td>
                      <td className="font-mono-tabular px-5 py-3">{r.slotDurationMinutes} min</td>
                      <td className="px-5 py-3">
                        <Button
                          size="sm"
                          variant={r.isActive ? 'outline' : 'danger'}
                          disabled={isStaffOnly}
                          onClick={async () => {
                            await apiRequest(`/api/owner/courts/${r._id}`, {
                              method: 'PATCH',
                              body: { isActive: !r.isActive },
                            });
                            void loadOwnerData();
                          }}
                        >
                          {r.isActive ? 'Active' : 'Disabled'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="mt-8 overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
              <tr><th className="px-5 py-3">Ref</th><th className="px-5 py-3">Player</th><th className="px-5 py-3">Court</th><th className="px-5 py-3">Start</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
              {data.bookings.map((b) => (
                <tr key={b._id}>
                  <td className="font-mono-tabular px-5 py-3 text-xs font-semibold">{b.bookingReference}</td>
                  <td className="px-5 py-3">{b.customerId?.fullName || b.customerId?.email}</td>
                  <td className="px-5 py-3 text-[#6F6A62]">{b.resourceId?.name}</td>
                  <td className="font-mono-tabular px-5 py-3 text-xs">{formatDateTime(b.startAt)}</td>
                  <td className="font-mono-tabular px-5 py-3">{formatCurrencyINR(b.pricingBreakdown?.finalPaise)}</td>
                  <td className="px-5 py-3"><Badge>{b.status}</Badge></td>
                  <td className="px-5 py-3">
                    {['confirmed', 'pending_payment'].includes(b.status) ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await apiRequest(`/api/owner/bookings/${b._id}/cancel`, {
                            method: 'POST',
                            body: { reason: 'Cancelled by facility partner' },
                          });
                          showToast('Booking cancelled', 'success');
                          void loadOwnerData();
                        }}
                      >
                        Cancel
                      </Button>
                    ) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'checkin' && (
        <div className="mt-8 max-w-xl rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-5 sm:p-7">
          <h2 className="font-display text-2xl font-medium text-[#222321]">Facility QR Check-In Verification</h2>
          <p className="mt-1 text-sm text-[#6F6A62]">
            Validates booking passes strictly belonging to your facility and rejects duplicates, expired passes, or passes for other venues.
          </p>
          <form onSubmit={handleQrVerify} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input required value={qrInput} onChange={(e) => setQrInput(e.target.value)} placeholder="Paste QR payload token..." className="font-mono-tabular flex-1 rounded-xl border border-[rgba(34,35,33,0.18)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            <Button type="submit">Verify Pass</Button>
          </form>
          {qrResult && (
            <div className="mt-4">
              <Badge tone={qrResult.ok ? 'emerald' : 'danger'}>{qrResult.text}</Badge>
            </div>
          )}
        </div>
      )}

      {tab === 'staff' && (
        <div className="mt-8 space-y-6">
          {!isStaffOnly && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-6">
              <div>
                <h2 className="font-display text-xl font-medium text-[#222321]">Staff Invitation Link</h2>
                <p className="mt-1 text-xs text-[#6F6A62]">
                  Share this link with your reception or operations staff so their joining request links directly to your venue for approval.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  const targetFacility = data.facilities[0];
                  const biz = targetFacility?.name || user?.businessName || '';
                  const params = new URLSearchParams();
                  if (biz) params.set('business', biz);
                  if (targetFacility?._id) params.set('facility', targetFacility._id);
                  const inviteUrl = `${window.location.origin}/staff/register?${params.toString()}`;
                  try {
                    await navigator.clipboard.writeText(inviteUrl);
                    showToast('Staff invitation link copied to clipboard', 'success');
                  } catch {
                    showToast(inviteUrl, 'info');
                  }
                }}
              >
                Copy Staff Invite Link
              </Button>
            </div>
          )}

          {!isStaffOnly && staff.some((s) => s.staffApprovalStatus === 'pending') && (
            <div className="overflow-hidden rounded-2xl border border-[#A88962]/40 bg-[#FFFFFF]">
              <div className="border-b border-[rgba(34,35,33,0.09)] bg-[#EAE3D7]/60 px-5 py-3.5">
                <h3 className="font-display text-lg font-medium text-[#222321]">Pending Staff Joining Requests</h3>
              </div>
              <div className="divide-y divide-[rgba(34,35,33,0.08)]">
                {staff
                  .filter((s) => s.staffApprovalStatus === 'pending')
                  .map((s) => (
                    <div key={s._id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-sm">
                      <div>
                        <div className="font-semibold text-[#222321]">{s.fullName}</div>
                        <div className="text-xs text-[#6F6A62]">
                          {s.email} {s.phone ? `· ${s.phone}` : ''} · Business: {s.businessName || 'Linked Venue'}
                        </div>
                        <div className="mt-1">
                          <Badge tone={s.isEmailVerified ? 'emerald' : 'bronze'}>
                            {s.isEmailVerified ? 'Email Verified' : 'Awaiting Email OTP'}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={async () => {
                            try {
                              await apiRequest(`/api/owner/staff/${s._id}/decision`, {
                                method: 'PATCH',
                                body: { decision: 'approve' },
                              });
                              showToast(`${s.fullName} approved for Staff Dashboard`, 'success');
                              void loadOwnerData();
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'Unable to approve staff', 'error');
                            }
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            try {
                              await apiRequest(`/api/owner/staff/${s._id}/decision`, {
                                method: 'PATCH',
                                body: { decision: 'reject' },
                              });
                              showToast(`Declined request from ${s.fullName}`, 'info');
                              void loadOwnerData();
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'Unable to reject staff', 'error');
                            }
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {!isStaffOnly && data.facilities.length > 0 && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                try {
                  await apiRequest('/api/owner/staff', {
                    method: 'POST',
                    body: {
                      facilityId: fd.get('facilityId'),
                      fullName: fd.get('fullName'),
                      email: fd.get('email'),
                      password: fd.get('password'),
                    },
                  });
                  e.currentTarget.reset();
                  showToast('Staff account created', 'success');
                  void loadOwnerData();
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Unable to add staff', 'error');
                }
              }}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-5"
            >
              <select name="facilityId" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm sm:col-span-2 lg:col-span-1">
                {data.facilities.map((f) => <option key={f._id} value={f._id}>{f.name}</option>)}
              </select>
              <input name="fullName" required placeholder="Staff Name" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              <input name="email" type="email" required placeholder="Staff Email" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              <input name="password" type="password" required placeholder="Password" className="rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-3 py-2 text-sm" />
              <Button type="submit" size="sm" className="sm:col-span-2 lg:col-span-1">Add Staff</Button>
            </form>
          )}

          <div className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                  <tr><th className="px-5 py-3">Name</th><th className="px-5 py-3">Email</th><th className="px-5 py-3">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                  {staff.length === 0 ? (
                    <tr><td colSpan={3} className="px-5 py-6 text-center text-[#6F6A62]">No reception staff accounts added yet.</td></tr>
                  ) : (
                    staff.map((s) => (
                      <tr key={s._id}>
                        <td className="px-5 py-3 font-medium">{s.fullName}</td>
                        <td className="px-5 py-3 text-[#6F6A62]">{s.email}</td>
                        <td className="px-5 py-3">
                          <Badge
                            tone={
                              s.staffApprovalStatus === 'pending'
                                ? 'bronze'
                                : s.staffApprovalStatus === 'rejected' || !s.isActive
                                ? 'danger'
                                : 'emerald'
                            }
                          >
                            {s.staffApprovalStatus === 'pending'
                              ? 'Pending Approval'
                              : s.staffApprovalStatus === 'rejected'
                              ? 'Rejected'
                              : s.isActive
                              ? 'Approved'
                              : 'Disabled'}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
