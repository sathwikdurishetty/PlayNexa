import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { PageTransition, ScrollProgressBar } from '@/components/motion/SkylineMotion';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { BrandSplashOverlay } from '@/components/layout/BrandSplashOverlay';
import { LandingPage } from '@/pages/LandingPage';
import { DiscoverPage } from '@/pages/DiscoverPage';
import { SportsPage } from '@/pages/SportsPage';
import { FacilitiesPage } from '@/pages/FacilitiesPage';
import { FacilityDetailPage } from '@/pages/FacilityDetailPage';
import { AboutPage, ContactPage, MembershipsPage } from '@/pages/StaticEditorialPages';
import { BecomePartnerPage } from '@/pages/BecomePartnerPage';
import { OwnerDashboardPage } from '@/pages/OwnerDashboardPage';
import { StaffDashboardPage } from '@/pages/StaffDashboardPage';
import { CheckoutPage } from '@/pages/CheckoutPage';
import { AuthPage } from '@/pages/AuthPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { AiAssistantPage } from '@/pages/AiAssistantPage';
import { AdminConsolePage } from '@/pages/AdminConsolePage';

function LegacyFacilityRedirect() {
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('slug') || params.get('id');
  return <Navigate to={slug ? `/facilities/${encodeURIComponent(slug)}` : '/facilities'} replace />;
}

function PublicLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F1E9] text-[#222321]">
      <ScrollProgressBar />
      <Navbar />
      <main className="flex-1">
        <PageTransition routeKey={location.pathname}>{children}</PageTransition>
      </main>
      <Footer />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <BrandSplashOverlay />
          <Routes>
            {/* Public Marketplace */}
            <Route path="/" element={<PublicLayout><LandingPage /></PublicLayout>} />
            <Route path="/discover" element={<PublicLayout><DiscoverPage /></PublicLayout>} />
            <Route path="/sports" element={<PublicLayout><SportsPage /></PublicLayout>} />
            <Route path="/facilities" element={<PublicLayout><FacilitiesPage /></PublicLayout>} />
            <Route path="/facilities/:slug" element={<PublicLayout><FacilityDetailPage /></PublicLayout>} />
            <Route path="/memberships" element={<PublicLayout><MembershipsPage /></PublicLayout>} />
            <Route path="/about" element={<PublicLayout><AboutPage /></PublicLayout>} />
            <Route path="/contact" element={<PublicLayout><ContactPage /></PublicLayout>} />
            <Route path="/become-a-partner" element={<PublicLayout><BecomePartnerPage /></PublicLayout>} />

            {/* Auth */}
            <Route path="/login" element={<PublicLayout><AuthPage mode="login" /></PublicLayout>} />
            <Route path="/register" element={<PublicLayout><AuthPage mode="register" /></PublicLayout>} />
            <Route path="/staff/register" element={<PublicLayout><AuthPage mode="staff-register" /></PublicLayout>} />
            <Route path="/forgot-password" element={<PublicLayout><AuthPage mode="forgot-password" /></PublicLayout>} />
            <Route path="/admin/login" element={<Navigate to="/login" replace />} />
            <Route path="/partner/login" element={<Navigate to="/login" replace />} />

            {/* Customer */}
            <Route
              path="/dashboard"
              element={
                <PublicLayout>
                  <ProtectedRoute allowedRoles={['customer']}>
                    <DashboardPage />
                  </ProtectedRoute>
                </PublicLayout>
              }
            />
            <Route
              path="/checkout"
              element={
                <PublicLayout>
                  <ProtectedRoute allowedRoles={['customer']}>
                    <CheckoutPage />
                  </ProtectedRoute>
                </PublicLayout>
              }
            />
            <Route
              path="/ai-assistant"
              element={
                <PublicLayout>
                  <ProtectedRoute allowedRoles={['customer', 'super_admin']}>
                    <AiAssistantPage />
                  </ProtectedRoute>
                </PublicLayout>
              }
            />

            {/* Facility Owner */}
            <Route
              path="/owner/dashboard"
              element={
                <PublicLayout>
                  <ProtectedRoute allowedRoles={['facility_owner', 'facility_manager']}>
                    <OwnerDashboardPage />
                  </ProtectedRoute>
                </PublicLayout>
              }
            />

            {/* Approved Staff */}
            <Route
              path="/staff/dashboard"
              element={
                <PublicLayout>
                  <ProtectedRoute allowedRoles={['facility_staff', 'staff']}>
                    <StaffDashboardPage />
                  </ProtectedRoute>
                </PublicLayout>
              }
            />

            {/* Super Admin */}
            <Route
              path="/admin/overview"
              element={
                <ProtectedRoute allowedRoles={['super_admin']}>
                  <AdminConsolePage activeTab="overview" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/approvals"
              element={
                <ProtectedRoute allowedRoles={['super_admin']}>
                  <AdminConsolePage activeTab="approvals" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/bookings"
              element={
                <ProtectedRoute allowedRoles={['super_admin']}>
                  <AdminConsolePage activeTab="bookings" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/facilities"
              element={
                <ProtectedRoute allowedRoles={['super_admin']}>
                  <AdminConsolePage activeTab="facilities" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/memberships"
              element={
                <ProtectedRoute allowedRoles={['super_admin']}>
                  <AdminConsolePage activeTab="memberships" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/governance"
              element={
                <ProtectedRoute allowedRoles={['super_admin']}>
                  <AdminConsolePage activeTab="governance" />
                </ProtectedRoute>
              }
            />

            {/* Legacy MPA redirects */}
            <Route path="/pages/sports.html" element={<Navigate to="/sports" replace />} />
            <Route path="/pages/facilities.html" element={<Navigate to="/facilities" replace />} />
            <Route path="/pages/facility-detail.html" element={<LegacyFacilityRedirect />} />
            <Route path="/pages/login.html" element={<Navigate to="/login" replace />} />
            <Route path="/pages/register.html" element={<Navigate to="/register" replace />} />
            <Route path="/pages/forgot-password.html" element={<Navigate to="/forgot-password" replace />} />
            <Route path="/pages/admin-login.html" element={<Navigate to="/admin/login" replace />} />
            <Route path="/pages/dashboard.html" element={<Navigate to="/dashboard" replace />} />
            <Route path="/pages/checkout.html" element={<Navigate to="/checkout" replace />} />
            <Route path="/pages/ai-assistant.html" element={<Navigate to="/ai-assistant" replace />} />
            <Route path="/pages/admin/overview.html" element={<Navigate to="/admin/overview" replace />} />
            <Route path="/pages/admin/bookings.html" element={<Navigate to="/admin/bookings" replace />} />
            <Route path="/pages/admin/facilities.html" element={<Navigate to="/admin/facilities" replace />} />
            <Route path="/pages/admin/memberships.html" element={<Navigate to="/admin/memberships" replace />} />
            <Route path="/pages/admin/governance.html" element={<Navigate to="/admin/governance" replace />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
