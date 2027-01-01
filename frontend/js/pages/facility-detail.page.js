import { apiRequest } from '../core/api.js';
import { formatCurrencyINR } from '../core/formatters.js';
import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initFacilityDetail = async () => {
  await mountNavbar();
  mountFooter();

  const params = new URLSearchParams(window.location.search);
  const slugOrId = params.get('slug') || params.get('id');
  const heroEl = document.getElementById('facility-hero');
  const resourcesGrid = document.getElementById('facility-resources-grid');
  const reviewsGrid = document.getElementById('facility-reviews-grid');

  if (!slugOrId) {
    heroEl.innerHTML = `<p class="text-muted">Facility parameter missing. <a href="/pages/facilities.html" style="color:var(--accent-bronze);">Browse facilities</a></p>`;
    return;
  }

  try {
    const res = await apiRequest(`/api/facilities/${encodeURIComponent(slugOrId)}`);
    const { facility, activities, resources, reviews } = res.data;

    heroEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:var(--space-6);">
        <div>
          <p class="eyebrow">${escapeHtml(facility.address?.city || '')} · ${escapeHtml(facility.address?.area || '')}</p>
          <h1 class="font-display" style="font-size:clamp(2rem,3.6vw,3rem);margin-top:var(--space-2);">${escapeHtml(facility.name)}</h1>
          <p class="text-champagne" style="margin-top:var(--space-3);max-width:700px;">${escapeHtml(facility.description || '')}</p>
          <p class="text-muted" style="margin-top:var(--space-3);font-size:var(--text-sm);">
            ${escapeHtml(facility.address?.line1 || '')}, ${escapeHtml(facility.address?.city || '')}, ${escapeHtml(facility.address?.state || '')}
          </p>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:var(--space-2);">
          <span class="badge">${facility.ratingSummary?.count ? `${facility.ratingSummary.average} ★ (${facility.ratingSummary.count} reviews)` : 'New Partner Venue'}</span>
          <span class="text-muted" style="font-size:var(--text-xs);">Cancel up to ${facility.bookingPolicy?.cancellationWindowHours ?? 6}h prior (${facility.bookingPolicy?.refundPercent ?? 80}% refund)</span>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:var(--space-6);">
        ${(facility.amenities || []).map((a) => `<span class="badge">${escapeHtml(a)}</span>`).join('')}
      </div>
    `;

    if (!resources.length) {
      resourcesGrid.innerHTML = `<div class="panel text-muted">No active bookable resources configured at this facility yet.</div>`;
    } else {
      resourcesGrid.innerHTML = resources
        .map((resource) => {
          const activity = activities.find((a) => String(a._id) === String(resource.activityId));
          return `
            <article class="editorial-card">
              <div>
                <div class="card-meta-row">
                  <span>${escapeHtml(activity?.name || 'Activity')}</span>
                  <span class="badge">${escapeHtml((activity?.bookingModel || 'time_slot').replace('_', ' '))}</span>
                </div>
                <h3 style="margin-top:var(--space-3);">${escapeHtml(resource.name)}</h3>
                <p class="text-muted" style="font-size:var(--text-sm);margin-top:var(--space-2);">
                  Type: ${escapeHtml(resource.resourceType.replace('_', ' '))} · Capacity: ${resource.capacity} · Slot: ${resource.slotDurationMinutes} min
                </p>
              </div>
              <div class="card-meta-row" style="padding-top:var(--space-4);border-top:1px solid var(--border-hairline);">
                <span style="color:var(--accent-bronze);">${formatCurrencyINR(resource.pricing?.basePricePaise)} / ${escapeHtml((resource.pricing?.unitType || 'per_slot').replace('_', ' '))}</span>
                <button type="button" class="btn btn-primary select-resource-btn" data-resource-id="${resource._id}" style="padding:0.45rem 1rem;">Check Availability</button>
              </div>
            </article>
          `;
        })
        .join('');
    }

    if (!reviews.length) {
      reviewsGrid.innerHTML = `<div class="panel text-muted">No verified customer reviews yet.</div>`;
    } else {
      reviewsGrid.innerHTML = reviews
        .map(
          (rev) => `
          <article class="panel">
            <div class="card-meta-row">
              <span>${escapeHtml(rev.customerId?.fullName || 'Verified Athlete')}</span>
              <span style="color:var(--accent-bronze);">${rev.rating} ★</span>
            </div>
            <p class="text-champagne" style="margin-top:var(--space-3);font-size:var(--text-sm);">${escapeHtml(rev.comment || '')}</p>
          </article>
        `
        )
        .join('');
    }

    // Hook for Phase 5 interactive booking widget
    const { mountBookingWidget } = await import('../components/booking-widget.js').catch(() => ({
      mountBookingWidget: null,
    }));

    resourcesGrid.querySelectorAll('.select-resource-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const resource = resources.find((r) => r._id === btn.dataset.resourceId);
        const activity = activities.find((a) => String(a._id) === String(resource?.activityId));
        const section = document.getElementById('booking-engine-section');
        const titleEl = document.getElementById('booking-resource-title');
        const mountEl = document.getElementById('booking-widget-mount');

        section.style.display = 'block';
        titleEl.textContent = `${resource.name} — ${activity?.name || ''}`;
        if (mountBookingWidget) {
          mountBookingWidget(mountEl, { facility, activity, resource });
        } else {
          mountEl.innerHTML = `<p class="text-muted">Live availability engine loading...</p>`;
        }
        section.scrollIntoView({ behavior: 'smooth' });
      });
    });
  } catch (error) {
    heroEl.innerHTML = `<p class="text-muted">${escapeHtml(error.message)}</p>`;
  }
};

initFacilityDetail();
