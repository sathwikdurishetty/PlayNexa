import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, CheckCircle2, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { SECTION_MEDIA } from '@/lib/images';
import { ParallaxMedia } from '@/components/motion/SkylineMotion';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface CourtDraft {
  name: string;
  categorySlug: string;
  capacity: number;
  slotDurationMinutes: number;
  priceInr: number;
}

export function BecomePartnerPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();

  const claimPlaceId = searchParams.get('claim') || '';
  const prefillName = searchParams.get('name') || '';
  const prefillAddress = searchParams.get('address') || '';

  const isPartnerUser =
    user && ['facility_owner', 'facility_manager', 'super_admin'].includes(user.role);

  const [authStep, setAuthStep] = useState<'register' | 'otp' | 'facility'>(
    isPartnerUser ? 'facility' : 'register'
  );
  const [ownerName, setOwnerName] = useState('');
  const [ownerBusinessName, setOwnerBusinessName] = useState(prefillName);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerConfirmPassword, setOwnerConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Facility Submission Form
  const [facilityName, setFacilityName] = useState(prefillName);
  const [line1, setLine1] = useState(prefillAddress);
  const [area, setArea] = useState('Gachibowli');
  const [city, setCity] = useState('Hyderabad');
  const [state, setState] = useState('Telangana');
  const [pincode, setPincode] = useState('500032');
  const [description, setDescription] = useState('');
  const [amenitiesText, setAmenitiesText] = useState('Floodlights, Parking, Changing Rooms, Drinking Water');
  const [businessNote, setBusinessNote] = useState('');
  const [courts, setCourts] = useState<CourtDraft[]>([
    { name: 'Court 1', categorySlug: 'badminton', capacity: 1, slotDurationMinutes: 60, priceInr: 600 },
  ]);
  const [submittedSlug, setSubmittedSlug] = useState<string | null>(null);

  useEffect(() => {
    if (isPartnerUser) {
      setAuthStep('facility');
      if (!facilityName && user?.businessName) {
        setFacilityName(user.businessName);
      }
    }
  }, [isPartnerUser, user?.businessName, facilityName]);

  const handleRegisterOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ownerPassword !== ownerConfirmPassword) {
      showToast('Passwords do not match', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/partner/register', {
        method: 'POST',
        body: {
          fullName: ownerName,
          businessName: ownerBusinessName,
          email: ownerEmail.trim(),
          phone: ownerPhone,
          password: ownerPassword,
          confirmPassword: ownerConfirmPassword,
        },
      });
      if (!facilityName && ownerBusinessName.trim()) {
        setFacilityName(ownerBusinessName.trim());
      }
      setAuthStep('otp');
      showToast('Verification OTP sent to your email', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Partner registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOwnerOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const verifyRes = await apiRequest<{ authenticated?: boolean }>('/api/auth/verify-otp', {
        method: 'POST',
        body: { email: ownerEmail.trim(), otp: otp.trim() },
      });
      if (!verifyRes.data?.authenticated) {
        await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { email: ownerEmail.trim(), password: ownerPassword },
        });
      }
      await refreshUser();
      setAuthStep('facility');
      showToast('Partner account verified and signed in', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'OTP verification failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const endpoint = claimPlaceId ? '/api/partner/facilities/claim' : '/api/partner/facilities';
      const res = await apiRequest<{ facility: { slug: string } }>(endpoint, {
        method: 'POST',
        body: {
          name: facilityName,
          description,
          googlePlaceId: claimPlaceId || null,
          address: { line1, area, city, state, pincode },
          amenities: amenitiesText
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean),
          businessRegistrationNote: businessNote,
          courts,
        },
      });
      setSubmittedSlug(res.data.facility.slug);
      showToast('Facility submitted for Super Admin review!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Facility submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-12 sm:px-10">
      <div className="relative mb-10 overflow-hidden rounded-3xl bg-[#222321] text-[#F5F1E9]">
        <ParallaxMedia intensity={14} className="h-64 w-full sm:h-72">
          <img
            src={SECTION_MEDIA.partner.src}
            alt={SECTION_MEDIA.partner.alt}
            className="skyline-hero-media h-full w-full object-cover opacity-55"
          />
        </ParallaxMedia>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#222321] via-[#222321]/55 to-transparent" />
        <div className="pointer-events-none absolute bottom-7 left-7 right-7 sm:left-9 sm:right-9">
          <Badge tone="bronze">{claimPlaceId ? 'Claim Listed Facility' : 'Facility Partner Onboarding'}</Badge>
          <h1 className="font-display mt-3 text-4xl font-medium text-[#FFFFFF] sm:text-5xl">
            {claimPlaceId ? `Claim ${prefillName || 'Your Facility'}` : 'List Your Sports Facility on PlayNexa'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#EAE3D7]">
            Register your badminton academy, tennis club, squash studio, or multi-sport complex. All partner submissions are reviewed by our Super Admin team before going live for online bookings.
          </p>
        </div>
      </div>

      {submittedSlug ? (
        <div className="rounded-2xl border border-emerald-700/25 bg-[#FFFFFF] p-8 shadow-sm">
          <div className="flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            <h2 className="font-display text-2xl font-medium text-[#222321]">Submission Received</h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[#6F6A62]">
            Your facility has been created with <strong className="text-[#222321]">Pending Approval</strong> status. While pending, it cannot accept customer bookings. Once approved by a Super Admin, players across Hyderabad can reserve your courts immediately.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={() => navigate('/owner/dashboard')}>Open Partner Dashboard</Button>
            <Link to="/discover">
              <Button variant="outline">Back to Discover</Button>
            </Link>
          </div>
        </div>
      ) : authStep === 'register' ? (
        <div className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(34,35,33,0.09)] pb-4">
            <h2 className="font-display text-2xl font-medium text-[#222321]">Step 1 · Create Partner Account</h2>
            <Link to="/login" className="text-xs font-semibold text-[#A88962] underline">
              Already Registered? Sign In
            </Link>
          </div>

          <form onSubmit={handleRegisterOwner} className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Owner Full Name</span>
              <input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Business Name</span>
              <input required value={ownerBusinessName} onChange={(e) => setOwnerBusinessName(e.target.value)} placeholder="e.g. Gachibowli Racquet Pavilion" className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Business Email</span>
              <input required type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Mobile Number</span>
              <input required type="tel" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="+91 98490 00000" className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Password</span>
              <input required type="password" minLength={8} value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Confirm Password</span>
              <input required type="password" minLength={8} value={ownerConfirmPassword} onChange={(e) => setOwnerConfirmPassword(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" isLoading={submitting}>Create Partner Account &amp; Send OTP</Button>
            </div>
          </form>
        </div>
      ) : authStep === 'otp' ? (
        <form onSubmit={handleVerifyOwnerOtp} className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-8">
          <h2 className="font-display text-2xl font-medium text-[#222321]">Verify Partner Email</h2>
          <p className="mt-1 text-sm text-[#6F6A62]">Enter the 6-digit OTP sent to {ownerEmail}.</p>
          <input required value={otp} onChange={(e) => setOtp(e.target.value)} maxLength={6} placeholder="6-digit OTP" className="font-mono-tabular mt-4 w-56 rounded-xl border border-[rgba(34,35,33,0.2)] bg-[#F5F1E9] px-4 py-3 text-center text-lg tracking-widest" />
          <div className="mt-5">
            <Button type="submit" isLoading={submitting}>Verify &amp; Continue</Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmitFacility} className="space-y-6 rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-8">
          <div className="flex items-center justify-between border-b border-[rgba(34,35,33,0.09)] pb-4">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#A88962]" aria-hidden="true" />
              <h2 className="font-display text-2xl font-medium text-[#222321]">Step 2 · Facility &amp; Court Details</h2>
            </div>
            <Badge tone="emerald"><ShieldCheck className="h-3 w-3" /> Owner Verified</Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Business / Facility Name</span>
              <input required value={facilityName} onChange={(e) => setFacilityName(e.target.value)} placeholder="e.g. Gachibowli Racquet Pavilion" className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Street Address</span>
              <input required value={line1} onChange={(e) => setLine1(e.target.value)} placeholder="Plot 12, Financial District Road" className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Locality</span>
              <input required value={area} onChange={(e) => setArea(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">City</span>
              <input required value={city} onChange={(e) => setCity(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">State</span>
              <input required value={state} onChange={(e) => setState(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">PIN Code</span>
              <input required value={pincode} onChange={(e) => setPincode(e.target.value)} className="font-mono-tabular mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Facility Description</span>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe court flooring, lighting, coaching, and amenities..." className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Amenities (comma-separated)</span>
              <input value={amenitiesText} onChange={(e) => setAmenitiesText(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Business Verification Note / GST or Registration Info</span>
              <input value={businessNote} onChange={(e) => setBusinessNote(e.target.value)} placeholder="Optional registration reference for faster approval" className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm" />
            </label>
          </div>

          <div className="border-t border-[rgba(34,35,33,0.1)] pt-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-medium text-[#222321]">Courts &amp; Initial Pricing</h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setCourts((prev) => [
                    ...prev,
                    { name: `Court ${prev.length + 1}`, categorySlug: 'badminton', capacity: 1, slotDurationMinutes: 60, priceInr: 600 },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Court
              </Button>
            </div>

            <div className="mt-4 space-y-3">
              {courts.map((c, idx) => (
                <div key={idx} className="grid items-end gap-3 rounded-xl bg-[#F5F1E9] p-4 sm:grid-cols-[1.2fr_1fr_0.7fr_0.8fr_auto]">
                  <label className="block text-xs">
                    <span className="text-[#6F6A62]">Court Name</span>
                    <input
                      required
                      value={c.name}
                      onChange={(e) => setCourts((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                      className="mt-1 w-full rounded-lg border border-[rgba(34,35,33,0.15)] bg-[#FFFFFF] px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="text-[#6F6A62]">Sport</span>
                    <select
                      value={c.categorySlug}
                      onChange={(e) => setCourts((prev) => prev.map((x, i) => (i === idx ? { ...x, categorySlug: e.target.value } : x)))}
                      className="mt-1 w-full rounded-lg border border-[rgba(34,35,33,0.15)] bg-[#FFFFFF] px-3 py-2 text-sm"
                    >
                      <option value="badminton">Badminton</option>
                      <option value="tennis">Tennis</option>
                      <option value="squash">Squash</option>
                      <option value="football">Football</option>
                      <option value="cricket">Cricket</option>
                      <option value="basketball">Basketball</option>
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="text-[#6F6A62]">Slot (min)</span>
                    <input
                      type="number"
                      value={c.slotDurationMinutes}
                      onChange={(e) => setCourts((prev) => prev.map((x, i) => (i === idx ? { ...x, slotDurationMinutes: Number(e.target.value) } : x)))}
                      className="font-mono-tabular mt-1 w-full rounded-lg border border-[rgba(34,35,33,0.15)] bg-[#FFFFFF] px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="text-[#6F6A62]">Rate (₹)</span>
                    <input
                      type="number"
                      value={c.priceInr}
                      onChange={(e) => setCourts((prev) => prev.map((x, i) => (i === idx ? { ...x, priceInr: Number(e.target.value) } : x)))}
                      className="font-mono-tabular mt-1 w-full rounded-lg border border-[rgba(34,35,33,0.15)] bg-[#FFFFFF] px-3 py-2 text-sm"
                    />
                  </label>
                  {courts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setCourts((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove court"
                      className="rounded-lg p-2 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <Button type="submit" size="lg" isLoading={submitting}>Submit Facility for Approval</Button>
        </form>
      )}
    </div>
  );
}
