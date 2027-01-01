import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, CheckCircle2, Eye, EyeOff, Lock, ShieldCheck, User, Users } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { SECTION_MEDIA } from '@/lib/images';
import { getDashboardPathForRole, useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';

export type AuthMode = 'login' | 'register' | 'forgot-password' | 'staff-register';
type RegisterTrack = 'customer' | 'owner';

export function AuthPage({ mode }: { mode: AuthMode }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading, refreshUser } = useAuth();
  const errorRef = useRef<HTMLDivElement>(null);

  const [alert, setAlert] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [registerTrack, setRegisterTrack] = useState<RegisterTrack>(
    searchParams.get('type') === 'business' ? 'owner' : 'customer'
  );
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState(searchParams.get('business') || '');
  const [invitedFacilityId] = useState(searchParams.get('facility') || '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [step, setStep] = useState<'form' | 'otp' | 'pending_approval'>('form');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    setAlert(null);
    setStep('form');
    setOtpDigits(['', '', '', '', '', '']);
    setPassword('');
    setConfirmPassword('');
    if (mode === 'register') {
      setRegisterTrack(searchParams.get('type') === 'business' ? 'owner' : 'customer');
    }
    if (mode === 'staff-register') {
      setBusinessName(searchParams.get('business') || '');
    }
  }, [mode, searchParams]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const showError = (message: string) => {
    setAlert({ type: 'error', message });
    window.setTimeout(() => errorRef.current?.focus(), 20);
  };

  const resolvePostLoginRoute = (role: string) => {
    const defaultDashboard = getDashboardPathForRole(role);
    const next = searchParams.get('next');
    if (!next || !next.startsWith('/')) {
      return defaultDashboard;
    }

    if (role === 'customer' && (next.startsWith('/checkout') || next.startsWith('/facilities') || next.startsWith('/dashboard') || next.startsWith('/ai-assistant'))) {
      return next;
    }
    if ((role === 'facility_owner' || role === 'facility_manager') && (next.startsWith('/owner') || next.startsWith('/become-a-partner'))) {
      return next;
    }
    if (role === 'facility_staff' && next.startsWith('/staff')) {
      return next;
    }
    if (role === 'super_admin' && next.startsWith('/admin')) {
      return next;
    }
    return defaultDashboard;
  };

  useEffect(() => {
    if (
      !authLoading &&
      user &&
      step === 'form' &&
      !submitting &&
      (mode === 'login' || mode === 'register' || mode === 'staff-register')
    ) {
      navigate(resolvePostLoginRoute(user.role), { replace: true });
    }
  }, [authLoading, user, step, submitting, mode]);

  const handleOtpChange = (index: number, raw: string) => {
    const digit = raw.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    if (digit && index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) otpRefs.current[index - 1]?.focus();
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    setOtpDigits(Array.from({ length: 6 }, (_, i) => pasted[i] || ''));
    otpRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAlert(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: { role: string } }>('/api/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      await refreshUser();
      const role = res.data?.user?.role || 'customer';
      navigate(resolvePostLoginRoute(role), { replace: true });
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAlert(null);
    if (password !== confirmPassword) {
      showError('Passwords do not match. Please enter matching passwords.');
      return;
    }

    setSubmitting(true);
    try {
      const isBusinessOwner = registerTrack === 'owner';
      const endpoint = isBusinessOwner ? '/api/partner/register' : '/api/auth/register';
      await apiRequest(endpoint, {
        method: 'POST',
        body: isBusinessOwner
          ? {
              fullName,
              businessName,
              email: email.trim(),
              phone,
              password,
              confirmPassword,
            }
          : {
              fullName,
              email: email.trim(),
              phone,
              password,
              confirmPassword,
            },
      });
      setStep('otp');
      setResendCooldown(60);
      setAlert({ type: 'success', message: `Verification code sent to ${email.trim()}.` });
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStaffRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAlert(null);
    if (password !== confirmPassword) {
      showError('Passwords do not match. Please enter matching passwords.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/partner/staff/register', {
        method: 'POST',
        body: {
          fullName,
          email: email.trim(),
          phone,
          businessName,
          ...(invitedFacilityId ? { facilityId: invitedFacilityId } : {}),
          password,
          confirmPassword,
        },
      });
      setStep('otp');
      setResendCooldown(60);
      setAlert({ type: 'success', message: `Verification code sent to ${email.trim()}.` });
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Staff registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAlert(null);
    setSubmitting(true);
    try {
      const verifyRes = await apiRequest<{
        user?: { role?: string };
        authenticated?: boolean;
      }>('/api/auth/verify-otp', {
        method: 'POST',
        body: { email: email.trim(), otp: otpDigits.join('') },
      });

      const verifiedRole = verifyRes.data?.user?.role;
      if (mode === 'staff-register' || verifiedRole === 'facility_staff' || verifiedRole === 'staff') {
        setStep('pending_approval');
        setAlert(null);
        return;
      }

      const sessionUser = await refreshUser();
      const finalRole =
        sessionUser?.role ||
        verifiedRole ||
        (registerTrack === 'owner' ? 'facility_owner' : 'customer');
      navigate(resolvePostLoginRoute(finalRole), { replace: true });
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setAlert(null);
    try {
      await apiRequest('/api/auth/resend-otp', { method: 'POST', body: { email: email.trim() } });
      setResendCooldown(60);
      setAlert({ type: 'success', message: 'A fresh 6-digit verification code has been sent.' });
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Unable to resend OTP');
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAlert(null);
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: email.trim() },
      });
      setStep('otp');
      setResendCooldown(60);
      setAlert({ type: 'success', message: res.message });
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Unable to send recovery code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAlert(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: { email: email.trim(), otp: otpDigits.join(''), newPassword },
      });
      setAlert({ type: 'success', message: 'Password updated! Redirecting to Sign In...' });
      window.setTimeout(() => navigate('/login'), 900);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Unable to reset password');
    } finally {
      setSubmitting(false);
    }
  };

  const heading =
    mode === 'staff-register'
      ? step === 'otp'
        ? 'Verify Staff Email'
        : step === 'pending_approval'
        ? 'Awaiting Owner Approval'
        : 'Staff Registration'
      : mode === 'register'
      ? step === 'otp'
        ? 'Verify Your Email'
        : 'Get Started with PlayNexa'
      : mode === 'forgot-password'
      ? step === 'otp'
        ? 'Enter Recovery Code'
        : 'Reset Password'
      : 'Sign In to PlayNexa';

  const eyebrowText =
    mode === 'staff-register'
      ? 'Venue Team Onboarding'
      : mode === 'register'
      ? registerTrack === 'owner'
        ? 'Sports Business Partner'
        : 'Player Registration'
      : 'Unified Account Access';

  const otpInputsRow = (labelPrefix: string) => (
    <div className="grid grid-cols-6 gap-2">
      {otpDigits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            otpRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          maxLength={1}
          aria-label={`${labelPrefix} ${idx + 1}`}
          value={digit}
          onChange={(e) => handleOtpChange(idx, e.target.value)}
          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
          onPaste={handleOtpPaste}
          className="font-mono-tabular h-12 rounded-xl border border-[rgba(34,35,33,0.2)] bg-[#F5F1E9] text-center text-lg font-semibold text-[#222321] focus:border-[#A88962] focus:outline-none"
        />
      ))}
    </div>
  );

  return (
    <div className="grid min-h-[calc(100vh-80px)] lg:grid-cols-[1.05fr_0.95fr]">
      {/* Left Architectural Visual Panel */}
      <div className="relative hidden overflow-hidden bg-[#222321] lg:flex lg:flex-col lg:justify-between lg:p-14">
        <img
          src={SECTION_MEDIA.auth.src}
          alt={SECTION_MEDIA.auth.alt}
          className="skyline-hero-media absolute inset-0 h-full w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#222321] via-[#222321]/55 to-[#222321]/65" />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#A88962]/50 bg-[#222321]/70 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-[#D6BA93]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {mode === 'staff-register' ? 'Facility Staff Access' : 'PlayNexa Account Access'}
          </span>
        </div>

        <div className="relative max-w-lg text-[#F5F1E9]">
          <h2 className="font-display text-5xl font-medium leading-[1.08]">
            Where Every Game <span className="italic text-[#D6BA93]">Finds Its Place.</span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#EAE3D7]/85">
            One unified entrance for athletes, venue partners, and operations teams—secured with JWT authentication, OTP verification, and role-isolated dashboards.
          </p>
        </div>
      </div>

      {/* Right Warm Ivory Form Panel */}
      <div className="flex items-center justify-center bg-[#F5F1E9] px-6 py-12 sm:px-10">
        <div className="w-full max-w-md rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-8 shadow-[0_24px_60px_rgba(34,35,33,0.06)]">
          <p className="eyebrow">{eyebrowText}</p>
          <h1 className="font-display mt-2 text-3xl font-medium text-[#222321]">{heading}</h1>

          {alert && (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className={`mt-5 rounded-xl border p-3.5 text-sm ${
                alert.type === 'success'
                  ? 'border-emerald-600/30 bg-emerald-50 text-emerald-800'
                  : 'border-red-600/30 bg-red-50 text-red-700'
              }`}
            >
              {alert.message}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@playnexa.com"
                  className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-3 text-sm text-[#222321] focus:border-[#A88962] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Password</span>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-3 pr-11 text-sm text-[#222321] focus:border-[#A88962] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6F6A62] hover:text-[#222321] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </label>

              <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
                <Lock className="h-4 w-4" aria-hidden="true" />
                Sign In
              </Button>
            </form>
          )}

          {mode === 'register' && step === 'form' && (
            <div className="mt-5">
              {/* Two Primary Registration Options */}
              <div
                role="tablist"
                aria-label="Registration options"
                className="grid grid-cols-2 gap-2 rounded-xl border border-[rgba(34,35,33,0.12)] bg-[#F5F1E9] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={registerTrack === 'customer'}
                  onClick={() => {
                    setRegisterTrack('customer');
                    setAlert(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    registerTrack === 'customer'
                      ? 'bg-[#222321] text-[#FFFFFF] shadow-sm'
                      : 'text-[#6F6A62] hover:text-[#222321]'
                  }`}
                >
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  Customer Account
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={registerTrack === 'owner'}
                  onClick={() => {
                    setRegisterTrack('owner');
                    setAlert(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    registerTrack === 'owner'
                      ? 'bg-[#222321] text-[#FFFFFF] shadow-sm'
                      : 'text-[#6F6A62] hover:text-[#222321]'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Sports Business
                </button>
              </div>

              <p className="mt-3 text-xs text-[#6F6A62]">
                {registerTrack === 'owner'
                  ? 'Register your sports business to manage courts, schedules, pricing, and staff.'
                  : 'Create a customer account to book courts, save venues, and access QR court passes.'}
              </p>

              <form onSubmit={handleRegister} className="mt-4 space-y-3.5">
                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Full Name</span>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                  />
                </label>

                {registerTrack === 'owner' && (
                  <label className="block">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Business Name</span>
                    <input
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Jubilee Racquet House"
                      className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                    />
                  </label>
                )}

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Email</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">
                    {registerTrack === 'owner' ? 'Mobile Number' : 'Mobile Number (Optional)'}
                  </span>
                  <input
                    type="tel"
                    required={registerTrack === 'owner'}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98490 00000"
                    className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Password</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars, upper, lower & number"
                    className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Confirm Password</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                  />
                </label>

                <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
                  {registerTrack === 'owner' ? 'Register Sports Business & Send OTP' : 'Create Account & Send OTP'}
                </Button>
              </form>
            </div>
          )}

          {mode === 'staff-register' && step === 'form' && (
            <form onSubmit={handleStaffRegister} className="mt-5 space-y-3.5">
              <div className="rounded-xl border border-[#A88962]/30 bg-[#F5F1E9] p-3 text-xs text-[#6F6A62]">
                Submit your venue team request below. Your facility owner must approve your request before your Staff Dashboard unlocks.
              </div>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Full Name</span>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Mobile Number</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98490 00000"
                  className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Business Name</span>
                <input
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  readOnly={Boolean(invitedFacilityId && searchParams.get('business'))}
                  placeholder="Registered sports facility or business name"
                  className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Password</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Confirm Password</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
                />
              </label>
              <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
                <Users className="h-4 w-4" aria-hidden="true" />
                Submit Staff Request &amp; Send OTP
              </Button>
            </form>
          )}

          {(mode === 'register' || mode === 'staff-register') && step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="mt-6 space-y-5">
              {otpInputsRow('OTP digit')}
              <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
                Verify &amp; Activate
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                disabled={resendCooldown > 0}
                onClick={handleResendOtp}
              >
                {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
              </Button>
            </form>
          )}

          {mode === 'staff-register' && step === 'pending_approval' && (
            <div className="mt-6 space-y-4 rounded-xl border border-emerald-700/25 bg-emerald-50/70 p-5">
              <div className="flex items-center gap-2 text-emerald-800">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <p className="font-semibold">Email Verified · Request Submitted</p>
              </div>
              <p className="text-sm leading-relaxed text-[#222321]">
                Your staff joining request for <strong>{businessName}</strong> has been sent to the facility owner. You will be able to sign in through the unified Sign In page once approved.
              </p>
              <Link to="/login" className="block">
                <Button variant="outline" size="sm" className="w-full">
                  Return to Sign In
                </Button>
              </Link>
            </div>
          )}

          {mode === 'forgot-password' && step === 'form' && (
            <form onSubmit={handleForgotSubmit} className="mt-6 space-y-4">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">Account Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-3 text-sm"
                />
              </label>
              <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
                Send Recovery OTP
              </Button>
            </form>
          )}

          {mode === 'forgot-password' && step === 'otp' && (
            <form onSubmit={handleResetSubmit} className="mt-6 space-y-4">
              {otpInputsRow('Recovery code digit')}
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6F6A62]">New Password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] px-4 py-3 text-sm"
                />
              </label>
              <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
                Update Password
              </Button>
            </form>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(34,35,33,0.1)] pt-5 text-xs text-[#6F6A62]">
            {mode === 'login' ? (
              <>
                <Link to="/register" className="hover:text-[#A88962]">Get Started</Link>
                <Link to="/forgot-password" className="hover:text-[#A88962]">Forgot Password?</Link>
                <Link to="/staff/register" className="hover:text-[#A88962]">Staff Registration</Link>
              </>
            ) : (
              <>
                <Link to="/login" className="hover:text-[#A88962]">Back to Sign In</Link>
                {mode !== 'register' && (
                  <Link to="/register" className="hover:text-[#A88962]">Get Started</Link>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
