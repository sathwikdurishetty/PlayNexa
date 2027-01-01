import { apiRequest } from '../../core/api.js';
import { formatCurrencyINR } from '../../core/formatters.js';
import { showToast } from '../../core/toast.js';
import { mountAdminShell } from '../../components/admin-layout.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initAdminMemberships = async () => {
  const admin = await mountAdminShell();
  if (!admin) return;

  const loadData = async () => {
    const [facRes, revRes] = await Promise.all([
      apiRequest('/api/admin/facilities'),
      apiRequest('/api/admin/reviews'),
    ]);

    const facilities = facRes.data.facilities || [];
    document.getElementById('plan-facility-select').innerHTML = facilities
      .map((f) => `<option value="${f._id}">${escapeHtml(f.name)}</option>`)
      .join('');

    const reviews = revRes.data.reviews || [];
    document.getElementById('admin-reviews-table').innerHTML = reviews.length
      ? `
        <table class="data-table">
          <thead><tr><th>Customer</th><th>Facility</th><th>Rating</th><th>Comment</th><th>Published</th></tr></thead>
          <tbody>
            ${reviews
              .map(
                (r) => `
                <tr>
                  <td>${escapeHtml(r.customerId?.fullName || '')}</td>
                  <td>${escapeHtml(r.facilityId?.name || '')}</td>
                  <td>${r.rating} ★</td>
                  <td>${escapeHtml(r.comment)}</td>
                  <td><button type="button" class="btn btn-outline mod-rev-btn" data-id="${r._id}" data-pub="${r.isPublished}" style="padding:0.35rem 0.7rem;">${r.isPublished ? 'Visible' : 'Hidden'}</button></td>
                </tr>
              `
              )
              .join('')}
          </tbody>
        </table>
      `
      : `<p class="text-muted" style="padding:var(--space-4);">No reviews submitted yet.</p>`;

    document.querySelectorAll('.mod-rev-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiRequest(`/api/admin/reviews/${btn.dataset.id}/visibility`, {
          method: 'PATCH',
          body: { isPublished: btn.dataset.pub !== 'true' },
        });
        showToast('Review visibility updated', 'success');
        loadData();
      });
    });

    try {
      const plansRes = await apiRequest('/api/memberships/plans?includeInactive=true');
      const plans = plansRes.data?.plans || [];
      document.getElementById('admin-plans-table').innerHTML = plans.length
        ? `
          <table class="data-table">
            <thead><tr><th>Plan</th><th>Facility</th><th>Tier</th><th>Price</th><th>Discount</th><th>Duration</th></tr></thead>
            <tbody>
              ${plans
                .map(
                  (p) => `
                  <tr>
                    <td>${escapeHtml(p.name)}</td>
                    <td>${escapeHtml(p.facilityId?.name || 'All')}</td>
                    <td>${escapeHtml(p.tier)}</td>
                    <td>${formatCurrencyINR(p.pricePaise)}</td>
                    <td>${p.discountPercent}%</td>
                    <td>${p.durationDays} days</td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        `
        : `<p class="text-muted" style="padding:var(--space-4);">No membership plans created yet.</p>`;
    } catch {
      document.getElementById('admin-plans-table').innerHTML = `<p class="text-muted" style="padding:var(--space-4);">Membership API pending initialization.</p>`;
    }
  };

  document.getElementById('create-plan-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiRequest('/api/memberships/plans', {
        method: 'POST',
        body: {
          facilityId: fd.get('facilityId'),
          name: fd.get('name'),
          tier: fd.get('tier'),
          pricePaise: Math.round(Number(fd.get('priceRupees')) * 100),
          durationDays: Number(fd.get('durationDays')),
          discountPercent: Number(fd.get('discountPercent')),
        },
      });
      e.target.reset();
      showToast('Membership plan published', 'success');
      loadData();
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  await loadData();
};

initAdminMemberships();
