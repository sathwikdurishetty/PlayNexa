import { apiRequest } from '../core/api.js';
import { formatCurrencyINR } from '../core/formatters.js';
import { showToast, setButtonLoading } from '../core/toast.js';

export const mountBookingWidget = (container, { activity, resource }) => {
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const durations = resource.allowedDurations?.length
    ? resource.allowedDurations
    : [resource.slotDurationMinutes || 60];
  const isCapacity = resource.capacity > 1 || resource.pricing?.unitType === 'per_person';

  container.innerHTML = `
    <div class="grid-2" style="gap:var(--space-6);align-items:start;">
      <div>
        <div style="display:flex;gap:var(--space-3);flex-wrap:wrap;margin-bottom:var(--space-4);">
          <div class="field" style="flex:1;min-width:150px;">
            <label class="field-label" for="bw-date">Date (UTC)</label>
            <input id="bw-date" class="input" type="date" value="${tomorrow}" min="${new Date().toISOString().slice(0, 10)}" />
          </div>
          <div class="field" style="min-width:130px;">
            <label class="field-label" for="bw-duration">Duration</label>
            <select id="bw-duration" class="input">
              ${durations.map((d) => `<option value="${d}">${d} mins</option>`).join('')}
            </select>
          </div>
          <div class="field" style="min-width:130px;">
            <label class="field-label" for="bw-participants">${isCapacity ? 'Seats / Participants' : 'Participants'}</label>
            <input id="bw-participants" class="input" type="number" min="${activity?.minParticipants || 1}" max="${activity?.maxParticipants || 20}" value="${activity?.minParticipants || 1}" />
          </div>
        </div>

        <p class="eyebrow" style="margin-bottom:var(--space-3);">Available Slots</p>
        <div id="bw-slots-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:var(--space-2);"></div>
      </div>

      <aside class="panel" style="padding:var(--space-6);">
        <p class="eyebrow">Reservation Summary</p>
        <div id="bw-quote-box" style="margin-top:var(--space-4);display:flex;flex-direction:column;gap:var(--space-2);">
          <p class="text-muted" style="font-size:var(--text-sm);">Select an available time slot to preview server-validated pricing and membership discounts.</p>
        </div>
        <button id="bw-reserve-btn" type="button" class="btn btn-primary" style="width:100%;margin-top:var(--space-6);" disabled>
          Reserve &amp; Proceed to Payment
        </button>
      </aside>
    </div>
  `;

  const dateInput = document.getElementById('bw-date');
  const durationSelect = document.getElementById('bw-duration');
  const participantsInput = document.getElementById('bw-participants');
  const slotsGrid = document.getElementById('bw-slots-grid');
  const quoteBox = document.getElementById('bw-quote-box');
  const reserveBtn = document.getElementById('bw-reserve-btn');

  let selectedStartAt = null;

  const refreshQuote = async () => {
    if (!selectedStartAt) return;
    try {
      const res = await apiRequest('/api/bookings/quote', {
        method: 'POST',
        body: {
          resourceId: resource._id,
          startAt: selectedStartAt,
          durationMinutes: Number(durationSelect.value),
          participantCount: Number(participantsInput.value),
        },
      });
      const q = res.data.quote;
      const p = q.pricingBreakdown;
      quoteBox.innerHTML = `
        <div class="card-meta-row"><span>Slot</span><span>${new Date(q.startAt).toISOString().slice(11, 16)} UTC</span></div>
        <div class="card-meta-row"><span>Base Amount</span><span>${formatCurrencyINR(p.basePaise)}</span></div>
        ${p.discountPaise ? `<div class="card-meta-row" style="color:#8CD3AA;"><span>Membership (${q.membershipApplied.planName})</span><span>-${formatCurrencyINR(p.discountPaise)}</span></div>` : ''}
        ${p.taxPaise ? `<div class="card-meta-row"><span>Taxes</span><span>${formatCurrencyINR(p.taxPaise)}</span></div>` : ''}
        <hr class="divider" style="margin-block:8px;" />
        <div class="card-meta-row" style="font-size:var(--text-base);color:var(--accent-bronze);"><span>Total Payable</span><span>${formatCurrencyINR(p.finalPaise)}</span></div>
      `;
      reserveBtn.disabled = false;
    } catch (error) {
      if (error.statusCode === 401) {
        quoteBox.innerHTML = `<p class="text-champagne">Please <a href="/pages/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}" style="color:var(--accent-bronze);text-decoration:underline;">sign in</a> to reserve this slot.</p>`;
      } else {
        quoteBox.innerHTML = `<p class="text-muted">${error.message}</p>`;
      }
      reserveBtn.disabled = true;
    }
  };

  const loadAvailability = async () => {
    selectedStartAt = null;
    reserveBtn.disabled = true;
    slotsGrid.innerHTML = `<p class="text-muted">Checking live availability...</p>`;
    try {
      const res = await apiRequest(`/api/resources/${resource._id}/availability?date=${dateInput.value}`);
      const slots = res.data.slots || [];
      if (!slots.length) {
        slotsGrid.innerHTML = `<p class="text-muted">No slots available on this date.</p>`;
        return;
      }

      slotsGrid.innerHTML = slots
        .map(
          (s) => `
          <button
            type="button"
            class="btn btn-outline bw-slot-btn"
            data-start="${s.startAt}"
            ${s.isAvailable ? '' : 'disabled'}
            style="padding:0.55rem 0.65rem;flex-direction:column;gap:2px;opacity:${s.isAvailable ? '1' : '0.35'};"
          >
            <span>${s.startAt.slice(11, 16)} UTC</span>
            <span style="font-size:0.7rem;color:var(--text-champagne);">${
              s.isAvailable
                ? isCapacity
                  ? `${s.remainingCapacity}/${s.maxCapacity} left`
                  : formatCurrencyINR(s.unitPricePaise)
                : 'Unavailable'
            }</span>
          </button>
        `
        )
        .join('');

      slotsGrid.querySelectorAll('.bw-slot-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          slotsGrid.querySelectorAll('.bw-slot-btn').forEach((b) => {
            b.style.borderColor = '';
          });
          btn.style.borderColor = 'var(--accent-bronze)';
          selectedStartAt = btn.dataset.start;
          refreshQuote();
        });
      });
    } catch (error) {
      slotsGrid.innerHTML = `<p class="text-muted">${error.message}</p>`;
    }
  };

  dateInput?.addEventListener('change', loadAvailability);
  durationSelect?.addEventListener('change', refreshQuote);
  participantsInput?.addEventListener('change', refreshQuote);

  reserveBtn?.addEventListener('click', async () => {
    if (!selectedStartAt) return;
    setButtonLoading(reserveBtn, true, 'Locking Slot...');
    try {
      const res = await apiRequest('/api/bookings', {
        method: 'POST',
        body: {
          resourceId: resource._id,
          startAt: selectedStartAt,
          durationMinutes: Number(durationSelect.value),
          participantCount: Number(participantsInput.value),
        },
      });
      window.location.href = `/pages/checkout.html?bookingId=${encodeURIComponent(res.data.booking._id)}`;
    } catch (error) {
      showToast(error.message, 'error');
      await loadAvailability();
    } finally {
      setButtonLoading(reserveBtn, false);
    }
  });

  loadAvailability();
};
