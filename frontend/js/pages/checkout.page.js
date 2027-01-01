import { apiRequest } from '../api.js';
import { initLayout } from '../components/layout.js';
import { showToast } from '../components/toast.js';
import { formatCurrencyINR, formatDateTime, escapeHtml } from '../utils/format.js';

initLayout({ requireAuth: true }).then(async ({ user }) => {
  if (!user) return;
  const params = new URLSearchParams(window.location.search);
  const bookingId = params.get('bookingId');
  const planId = params.get('planId');
  const host = document.getElementById('checkout-content');

  const launchCashfreeModal = async ({ order, verifyEndpoint, onSuccessRedirect }) => {
    if (typeof window.Cashfree !== 'function') {
      showToast('Cashfree Checkout script failed to load. Check your network connection.', 'error');
      return;
    }

    const cashfree = window.Cashfree({ mode: 'sandbox' });
    const result = await cashfree.checkout({
      paymentSessionId: order.payment_session_id,
      redirectTarget: '_modal',
    });

    if (result?.error) {
      showToast(result.error.message || 'Checkout closed before completion.', 'info');
      return;
    }

    const verifyRes = await apiRequest(verifyEndpoint, {
      method: 'POST',
      body: { orderId: order.order_id },
    });

    if (verifyRes.data?.verified) {
      showToast('Payment verified via Cashfree!', 'success');
      setTimeout(() => {
        window.location.href = onSuccessRedirect;
      }, 900);
    } else {
      showToast(verifyRes.data?.message || 'Payment not confirmed yet.', 'info');
    }
  };

  try {
    if (bookingId) {
      const res = await apiRequest(`/api/bookings/${encodeURIComponent(bookingId)}`);
      const b = res.data.booking;

      host.innerHTML = `
        <h2 style="font-size:1.35rem;margin-bottom:var(--space-2);">${escapeHtml(b.facilityId?.name || '')} — ${escapeHtml(b.resourceId?.name || '')}</h2>
        <p class="text-muted" style="font-size:var(--text-sm);">Ref: <strong>${escapeHtml(b.bookingReference)}</strong> · ${formatDateTime(b.startAt)}</p>
        <div class="divider"></div>
        <div style="display:grid;gap:var(--space-3);font-size:var(--text-sm);">
          <div style="display:flex;justify-content:space-between;"><span class="text-muted">Base Amount</span><span>${formatCurrencyINR(b.pricingBreakdown.basePaise)}</span></div>
          ${b.pricingBreakdown.discountPaise > 0 ? `<div style="display:flex;justify-content:space-between;color:var(--accent-gold);"><span>Membership Discount</span><span>-${formatCurrencyINR(b.pricingBreakdown.discountPaise)}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;font-size:var(--text-lg);font-weight:700;padding-top:var(--space-3);border-top:1px solid var(--border-subtle);">
            <span>Total Payable</span><span style="color:var(--accent-gold);">${formatCurrencyINR(b.pricingBreakdown.finalPaise)}</span>
          </div>
        </div>
        ${
          b.status === 'pending_payment'
            ? `<button id="pay-booking-btn" type="button" class="btn btn-primary" style="width:100%;margin-top:var(--space-6);">Pay Now (Cashfree Hosted Checkout)</button>`
            : `<a href="/pages/dashboard.html" class="btn btn-outline" style="width:100%;margin-top:var(--space-6);">Return to Dashboard</a>`
        }
      `;

      const payBtn = document.getElementById('pay-booking-btn');
      if (payBtn) {
        payBtn.addEventListener('click', async () => {
          payBtn.disabled = true;
          try {
            const orderRes = await apiRequest('/api/payments/cashfree/order', {
              method: 'POST',
              body: { bookingId: b._id },
            });
            await launchCashfreeModal({
              order: orderRes.data,
              verifyEndpoint: '/api/payments/cashfree/verify',
              onSuccessRedirect: '/pages/dashboard.html',
            });
          } catch (err) {
            showToast(err.message, 'error');
          } finally {
            payBtn.disabled = false;
          }
        });
      }
      return;
    }

    if (planId) {
      const plansRes = await apiRequest('/api/memberships/plans');
      const plan = (plansRes.data.plans || []).find((p) => p._id === planId);
      if (!plan) {
        host.innerHTML = `<p class="text-muted">Membership plan not found.</p>`;
        return;
      }

      host.innerHTML = `
        <span class="badge badge-gold">${escapeHtml(plan.tier)} Membership</span>
        <h2 style="font-size:1.35rem;margin-top:var(--space-3);">${escapeHtml(plan.name)}</h2>
        <p class="text-muted" style="font-size:var(--text-sm);margin-top:var(--space-2);">${plan.discountPercent}% discount for ${plan.durationDays} days at ${escapeHtml(plan.facilityId?.name || 'All Partner Venues')}</p>
        <div class="divider"></div>
        <div style="display:flex;justify-content:space-between;font-size:var(--text-lg);font-weight:700;">
          <span>Total Payable</span><span style="color:var(--accent-gold);">${formatCurrencyINR(plan.pricePaise)}</span>
        </div>
        <button id="pay-plan-btn" type="button" class="btn btn-primary" style="width:100%;margin-top:var(--space-6);">Pay Now via Cashfree</button>
      `;

      document.getElementById('pay-plan-btn').addEventListener('click', async () => {
        try {
          const orderRes = await apiRequest('/api/memberships/purchase/order', {
            method: 'POST',
            body: { planId: plan._id },
          });
          await launchCashfreeModal({
            order: orderRes.data,
            verifyEndpoint: '/api/memberships/purchase/verify',
            onSuccessRedirect: '/pages/dashboard.html#memberships',
          });
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
      return;
    }

    host.innerHTML = `<p class="text-muted">No booking or membership selected for checkout.</p>`;
  } catch (err) {
    host.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
  }
});
