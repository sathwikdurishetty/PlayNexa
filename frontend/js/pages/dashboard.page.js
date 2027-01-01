import { apiRequest } from '../core/api.js';
import { requirePageRole } from '../core/auth.js';
import { formatCurrencyINR, formatDateTime } from '../core/formatters.js';
import { showToast, setButtonLoading } from '../core/toast.js';
import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initCustomerDashboard = async () => {
  await mountNavbar();
  mountFooter();

  const user = await requirePageRole(['customer'], '/pages/login.html');
  if (!user) return;

  document.getElementById('dash-welcome').textContent = `Welcome, ${user.fullName}`;
  document.getElementById('prof-name').value = user.fullName || '';
  document.getElementById('prof-phone').value = user.phone || '';
  document.getElementById('prof-city').value = user.preferences?.city || '';

  const profileForm = document.getElementById('profile-form');
  profileForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = profileForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true, 'Saving...');
    try {
      await apiRequest('/api/users/me', {
        method: 'PATCH',
        body: {
          fullName: document.getElementById('prof-name').value,
          phone: document.getElementById('prof-phone').value,
          preferences: {
            city: document.getElementById('prof-city').value,
          },
        },
      });
      showToast('Profile preferences saved', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Notifications
  const loadNotifications = async () => {
    const listEl = document.getElementById('my-notifications-list');
    try {
      const res = await apiRequest('/api/notifications');
      const { notifications, unreadCount } = res.data;
      document.getElementById('stat-notifications').textContent = String(unreadCount || 0);
      if (!notifications.length) {
        listEl.innerHTML = `<p class="text-muted">No notifications yet.</p>`;
        return;
      }
      listEl.innerHTML = notifications
        .slice(0, 6)
        .map(
          (n) => `
          <div class="panel" style="padding:var(--space-4);opacity:${n.isRead ? '0.65' : '1'};">
            <div class="card-meta-row">
              <span>${escapeHtml(n.title)}</span>
              <span>${formatDateTime(n.createdAt)}</span>
            </div>
            <p class="text-muted" style="font-size:var(--text-sm);margin-top:4px;">${escapeHtml(n.message)}</p>
          </div>
        `
        )
        .join('');
    } catch {
      listEl.innerHTML = `<p class="text-muted">Unable to load notifications.</p>`;
    }
  };

  document.getElementById('mark-all-read-btn')?.addEventListener('click', async () => {
    await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
    await loadNotifications();
    showToast('Notifications marked as read', 'success');
  });

  // Recommended Facilities (filtered by preferred city if set)
  const loadRecommendations = async () => {
    const grid = document.getElementById('recommended-facilities-grid');
    try {
      const qs = user.preferences?.city ? `?city=${encodeURIComponent(user.preferences.city)}&limit=3` : '?limit=3';
      const res = await apiRequest(`/api/facilities${qs}`);
      const facilities = res.data?.facilities || [];
      grid.innerHTML = facilities.length
        ? facilities
            .map(
              (f) => `
              <a href="/pages/facility-detail.html?slug=${encodeURIComponent(f.slug)}" class="editorial-card">
                <div>
                  <p class="eyebrow">${escapeHtml(f.address?.city || '')}</p>
                  <h3 style="margin-top:var(--space-2);">${escapeHtml(f.name)}</h3>
                </div>
                <div class="card-meta-row">
                  <span style="color:var(--accent-bronze);">${f.startingPricePaise !== null ? `From ${formatCurrencyINR(f.startingPricePaise)}` : 'Explore'}</span>
                  <span>→</span>
                </div>
              </a>
            `
            )
            .join('')
        : `<p class="text-muted">Explore facilities to build personalized recommendations.</p>`;
    } catch {
      grid.innerHTML = '';
    }
  };

  // Bookings, Memberships, Payments (wired fully in Phases 5, 7, 8)
  const loadBookings = async () => {
    const el = document.getElementById('my-bookings-list');
    try {
      const res = await apiRequest('/api/bookings/my');
      const bookings = res.data?.bookings || [];
      const upcoming = bookings.filter((b) => ['confirmed', 'pending_payment'].includes(b.status));
      document.getElementById('stat-upcoming').textContent = String(upcoming.length);

      if (!bookings.length) {
        el.innerHTML = `<p class="text-muted">No bookings yet. <a href="/pages/facilities.html" style="color:var(--accent-bronze);">Explore facilities</a></p>`;
        return;
      }

      el.innerHTML = bookings
        .slice(0, 8)
        .map(
          (b) => `
          <div class="panel" style="padding:var(--space-4);">
            <div class="card-meta-row">
              <span>${escapeHtml(b.bookingReference)} · ${escapeHtml(b.status.toUpperCase())}</span>
              <span style="color:var(--accent-bronze);">${formatCurrencyINR(b.pricingBreakdown?.finalPaise)}</span>
            </div>
            <p style="margin-top:6px;">${escapeHtml(b.facilityId?.name || '')} — ${escapeHtml(b.resourceId?.name || '')}</p>
            <p class="text-muted" style="font-size:var(--text-xs);margin-top:4px;">${formatDateTime(b.startAt)}</p>
            <div style="display:flex;gap:var(--space-2);margin-top:var(--space-3);flex-wrap:wrap;">
              ${b.status === 'confirmed' ? `<button type="button" class="btn btn-primary view-qr-btn" data-booking-id="${b._id}" style="padding:0.4rem 0.85rem;">QR Pass</button>` : ''}
              ${b.status === 'pending_payment' ? `<a href="/pages/checkout.html?bookingId=${encodeURIComponent(b._id)}" class="btn btn-primary" style="padding:0.4rem 0.85rem;">Complete Payment</a>` : ''}
              ${['confirmed', 'pending_payment'].includes(b.status) ? `<button type="button" class="btn btn-outline cancel-booking-btn" data-booking-id="${b._id}" style="padding:0.4rem 0.85rem;">Cancel</button>` : ''}
            </div>
          </div>
        `
        )
        .join('');

      el.querySelectorAll('.cancel-booking-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await apiRequest(`/api/bookings/${btn.dataset.bookingId}/cancel`, {
              method: 'POST',
              body: { reason: 'Customer cancelled from dashboard' },
            });
            showToast('Booking cancelled', 'success');
            loadBookings();
          } catch (error) {
            showToast(error.message, 'error');
          }
        });
      });

      const { openBookingQrModal } = await import('../components/qr-modal.js').catch(() => ({
        openBookingQrModal: null,
      }));
      el.querySelectorAll('.view-qr-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (openBookingQrModal) {
            openBookingQrModal(btn.dataset.bookingId);
          }
        });
      });
    } catch {
      el.innerHTML = `<p class="text-muted">Bookings module initializing.</p>`;
    }
  };

  const loadMemberships = async () => {
    const el = document.getElementById('my-memberships-list');
    try {
      const [myRes, plansRes] = await Promise.all([
        apiRequest('/api/memberships/my'),
        apiRequest('/api/memberships/plans'),
      ]);
      const subs = myRes.data?.memberships || [];
      const plans = plansRes.data?.plans || [];
      const activeSubs = subs.filter((s) => s.status === 'active');
      document.getElementById('stat-memberships').textContent = String(activeSubs.length);

      const activeHtml = activeSubs
        .map(
          (s) => `
          <div class="panel" style="padding:var(--space-4);border-color:var(--border-bronze);">
            <div class="card-meta-row">
              <span>${escapeHtml(s.planId?.name || 'Active Plan')}</span>
              <span class="badge badge-success">${s.planId?.discountPercent || 0}% OFF</span>
            </div>
            <p class="text-muted" style="font-size:var(--text-xs);margin-top:4px;">Valid until ${formatDateTime(s.expiresAt)}</p>
          </div>
        `
        )
        .join('');

      const availableHtml = plans
        .slice(0, 4)
        .map(
          (p) => `
          <div class="panel" style="padding:var(--space-4);">
            <div class="card-meta-row">
              <span>${escapeHtml(p.name)} (${escapeHtml(p.tier)})</span>
              <span style="color:var(--accent-bronze);">${formatCurrencyINR(p.pricePaise)}</span>
            </div>
            <p class="text-muted" style="font-size:var(--text-xs);margin-top:4px;">${p.discountPercent}% booking discount · ${p.durationDays} days · ${escapeHtml(p.facilityId?.name || 'Multi-facility')}</p>
            <button type="button" class="btn btn-outline buy-plan-btn" data-plan-id="${p._id}" style="margin-top:var(--space-3);padding:0.4rem 0.9rem;">Subscribe</button>
          </div>
        `
        )
        .join('');

      el.innerHTML = (activeHtml || '') + (availableHtml || `<p class="text-muted">No membership plans available yet.</p>`);
      el.querySelectorAll('.buy-plan-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.location.href = `/pages/checkout.html?planId=${encodeURIComponent(btn.dataset.planId)}`;
        });
      });
    } catch {
      el.innerHTML = `<p class="text-muted">Membership plans coming online.</p>`;
    }
  };

  const loadPayments = async () => {
    const el = document.getElementById('my-payments-list');
    try {
      const res = await apiRequest('/api/payments/my');
      const payments = res.data?.payments || [];
      if (!payments.length) {
        el.innerHTML = `<p class="text-muted">No payment records yet.</p>`;
        return;
      }
      el.innerHTML = payments
        .slice(0, 5)
        .map(
          (p) => `
          <div class="panel" style="padding:var(--space-3);">
            <div class="card-meta-row">
              <span>${escapeHtml(p.purpose)} · ${escapeHtml(p.status.toUpperCase())}</span>
              <span style="color:var(--accent-bronze);">${formatCurrencyINR(p.amountPaise)}</span>
            </div>
          </div>
        `
        )
        .join('');
    } catch {
      el.innerHTML = `<p class="text-muted">No payment records yet.</p>`;
    }
  };

  await Promise.all([loadNotifications(), loadRecommendations(), loadBookings(), loadMemberships(), loadPayments()]);
};

initCustomerDashboard();
