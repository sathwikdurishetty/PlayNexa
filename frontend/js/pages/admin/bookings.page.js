import { apiRequest } from '../../core/api.js';
import { formatCurrencyINR, formatDateTime } from '../../core/formatters.js';
import { showToast } from '../../core/toast.js';
import { mountAdminShell } from '../../components/admin-layout.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initAdminBookings = async () => {
  const admin = await mountAdminShell();
  if (!admin) return;

  const loadBookings = async () => {
    const host = document.getElementById('admin-bookings-table');
    try {
      const res = await apiRequest('/api/bookings/admin/all');
      const bookings = res.data?.bookings || [];
      host.innerHTML = bookings.length
        ? `
          <table class="data-table">
            <thead><tr><th>Ref</th><th>Customer</th><th>Facility / Resource</th><th>Start</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              ${bookings
                .map(
                  (b) => `
                  <tr>
                    <td>${escapeHtml(b.bookingReference)}</td>
                    <td>${escapeHtml(b.customerId?.fullName || b.customerId?.email || '')}</td>
                    <td>${escapeHtml(b.facilityId?.name || '')} · ${escapeHtml(b.resourceId?.name || '')}</td>
                    <td>${formatDateTime(b.startAt)}</td>
                    <td>${formatCurrencyINR(b.pricingBreakdown?.finalPaise)}</td>
                    <td><span class="badge">${escapeHtml(b.status)}</span></td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        `
        : `<p class="text-muted" style="padding:var(--space-4);">No bookings recorded yet.</p>`;
    } catch {
      host.innerHTML = `<p class="text-muted" style="padding:var(--space-4);">Bookings module pending initialization.</p>`;
    }
  };

  const loadPayments = async () => {
    const host = document.getElementById('admin-payments-table');
    try {
      const res = await apiRequest('/api/payments/admin/all');
      const payments = res.data?.payments || [];
      host.innerHTML = payments.length
        ? `
          <table class="data-table">
            <thead><tr><th>Order ID</th><th>Customer</th><th>Purpose</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${payments
                .map(
                  (p) => `
                  <tr>
                    <td>${escapeHtml(p.cashfreeOrderId || p.razorpayOrderId || p._id)}</td>
                    <td>${escapeHtml(p.customerId?.email || '')}</td>
                    <td>${escapeHtml(p.purpose)}</td>
                    <td>${formatCurrencyINR(p.amountPaise)}</td>
                    <td><span class="badge">${escapeHtml(p.status)}</span></td>
                    <td>${p.status === 'paid' ? `<button type="button" class="btn btn-outline refund-btn" data-payment-id="${p._id}" style="padding:0.3rem 0.7rem;">Refund</button>` : '—'}</td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        `
        : `<p class="text-muted" style="padding:var(--space-4);">No payment transactions recorded yet.</p>`;

      host.querySelectorAll('.refund-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await apiRequest(`/api/payments/${btn.dataset.paymentId}/refund`, {
              method: 'POST',
              body: { reason: 'Admin initiated refund' },
            });
            showToast('Refund initiated', 'success');
            loadPayments();
          } catch (error) {
            showToast(error.message, 'error');
          }
        });
      });
    } catch {
      host.innerHTML = `<p class="text-muted" style="padding:var(--space-4);">Payments module pending initialization.</p>`;
    }
  };

  document.getElementById('qr-verify-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = document.getElementById('qr-payload-input').value.trim();
    const out = document.getElementById('qr-verify-result');
    try {
      const res = await apiRequest('/api/checkins/verify', {
        method: 'POST',
        body: { qrPayload: raw },
      });
      out.innerHTML = `<div class="badge badge-success">Check-In Confirmed · ${escapeHtml(res.data.bookingReference)}</div>`;
      loadBookings();
    } catch (error) {
      out.innerHTML = `<div class="badge badge-warning">${escapeHtml(error.message)}</div>`;
    }
  });

  await Promise.all([loadBookings(), loadPayments()]);
};

initAdminBookings();
