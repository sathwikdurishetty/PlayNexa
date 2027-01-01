import React, { useCallback, useEffect, useState } from 'react';
import { Building2, CalendarCheck, QrCode, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/formatters';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface StaffWorkspace {
  facilities: Array<{
    _id: string;
    name: string;
    approvalStatus: string;
    address?: { area?: string; city?: string };
  }>;
  resources: Array<{
    _id: string;
    name: string;
    maintenanceStatus: string;
    isActive: boolean;
  }>;
  bookings: Array<{
    _id: string;
    bookingReference: string;
    status: string;
    startAt: string;
    customerId?: { fullName?: string; email?: string; phone?: string };
    facilityId?: { name?: string };
    resourceId?: { name?: string };
  }>;
}

export function StaffDashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [workspace, setWorkspace] = useState<StaffWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState<{ ok: boolean; text: string } | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<StaffWorkspace>('/api/owner/overview');
      setWorkspace(res.data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load staff workspace', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleQrVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ bookingReference: string }>('/api/owner/checkins/verify', {
        method: 'POST',
        body: { qrPayload: qrInput.trim() },
      });
      setQrResult({ ok: true, text: `Verified · ${res.data.bookingReference} Checked In` });
      setQrInput('');
      void loadWorkspace();
    } catch (err) {
      setQrResult({ ok: false, text: err instanceof Error ? err.message : 'Verification failed' });
    }
  };

  if (loading || !workspace) {
    return (
      <div className="mx-auto max-w-[1320px] px-6 py-16 sm:px-10">
        <div className="h-64 animate-pulse rounded-2xl bg-[#EAE3D7]" />
      </div>
    );
  }

  const assignedFacility = workspace.facilities[0];

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(34,35,33,0.12)] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="emerald">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Approved Venue Staff
            </Badge>
            {assignedFacility && (
              <Badge tone="bronze">
                <Building2 className="h-3 w-3" aria-hidden="true" />
                {assignedFacility.name}
              </Badge>
            )}
          </div>
          <h1 className="font-display mt-3 text-4xl font-medium text-[#222321]">
            Staff Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#6F6A62]">
            Signed in as {user?.fullName} ({user?.email}). Verify player QR passes and monitor assigned court reservations.
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[0.95fr_1.45fr]">
        {/* QR Verification Card */}
        <div className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-5 sm:p-7">
          <div className="flex items-center gap-2.5 text-[#A88962]">
            <QrCode className="h-5 w-5" aria-hidden="true" />
            <p className="eyebrow">Court Gate Verification</p>
          </div>
          <h2 className="font-display mt-2 text-2xl font-medium text-[#222321]">Verify Player QR Pass</h2>
          <p className="mt-1 text-sm text-[#6F6A62]">
            Validates passes belonging exclusively to your assigned sports venue and blocks duplicate, expired, or cross-facility entries.
          </p>
          <form onSubmit={handleQrVerify} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              required
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Paste booking QR verification token..."
              className="font-mono-tabular flex-1 rounded-xl border border-[rgba(34,35,33,0.18)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
            />
            <Button type="submit">Verify Check-In</Button>
          </form>
          {qrResult && (
            <div className="mt-4">
              <Badge tone={qrResult.ok ? 'emerald' : 'danger'}>{qrResult.text}</Badge>
            </div>
          )}

          <div className="mt-7 border-t border-[rgba(34,35,33,0.1)] pt-5">
            <p className="eyebrow">Assigned Facility &amp; Courts</p>
            <div className="mt-3 space-y-2 text-sm">
              {workspace.facilities.length === 0 ? (
                <p className="text-[#6F6A62]">No assigned facility found.</p>
              ) : (
                workspace.facilities.map((fac) => (
                  <div key={fac._id} className="rounded-xl bg-[#F5F1E9] px-4 py-3">
                    <div className="font-semibold text-[#222321]">{fac.name}</div>
                    <div className="text-xs text-[#6F6A62]">
                      {fac.address?.area || ''} {fac.address?.city ? `· ${fac.address.city}` : ''} · {workspace.resources.length} Courts
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Venue Reservations */}
        <div className="overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF]">
          <div className="flex items-center justify-between border-b border-[rgba(34,35,33,0.1)] px-6 py-4">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-[#A88962]" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium text-[#222321]">Venue Reservations</h2>
            </div>
            <span className="text-xs text-[#6F6A62]">{workspace.bookings.length} recent bookings</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="bg-[#EAE3D7] text-xs uppercase text-[#6F6A62]">
                <tr>
                  <th className="px-5 py-3">Ref</th>
                  <th className="px-5 py-3">Player</th>
                  <th className="px-5 py-3">Court</th>
                  <th className="px-5 py-3">Time</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(34,35,33,0.08)]">
                {workspace.bookings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-[#6F6A62]">
                      No reservations scheduled yet.
                    </td>
                  </tr>
                ) : (
                  workspace.bookings.map((b) => (
                    <tr key={b._id}>
                      <td className="font-mono-tabular px-5 py-3 font-medium text-[#222321]">{b.bookingReference}</td>
                      <td className="px-5 py-3">{b.customerId?.fullName || b.customerId?.email || 'Player'}</td>
                      <td className="px-5 py-3 text-[#6F6A62]">{b.resourceId?.name || b.facilityId?.name || 'Court'}</td>
                      <td className="px-5 py-3 text-[#6F6A62]">{formatDateTime(b.startAt)}</td>
                      <td className="px-5 py-3">
                        <Badge tone={b.status === 'confirmed' || b.status === 'checked_in' ? 'emerald' : 'neutral'}>
                          {b.status}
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
    </div>
  );
}
