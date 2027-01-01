import { apiRequest } from '../core/api.js';
import { formatDateTime } from '../core/formatters.js';
import { showToast } from '../core/toast.js';

export const openBookingQrModal = async (bookingId) => {
  const root = document.getElementById('qr-modal-root');
  if (!root) return;

  try {
    const res = await apiRequest(`/api/qr/booking/${encodeURIComponent(bookingId)}`);
    const qr = res.data;

    root.innerHTML = `
      <div id="qr-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,0.78);z-index:100;display:flex;align-items:center;justify-content:center;padding:24px;">
        <div class="panel-elevated" style="max-width:420px;width:100%;text-align:center;">
          <p class="eyebrow">PlayNexa Access Pass</p>
          <h3 class="font-display" style="font-size:1.65rem;margin-top:6px;">${qr.bookingReference}</h3>
          <p class="text-champagne" style="font-size:var(--text-sm);margin-top:4px;">${qr.facilityName} · ${qr.resourceName}</p>
          <div style="margin:20px auto;display:inline-block;padding:12px;border:1px solid var(--border-bronze);background:#09090B;">
            <img src="${qr.qrDataUrl}" alt="PlayNexa Booking QR Pass" width="220" height="220" />
          </div>
          <p class="text-muted" style="font-size:var(--text-xs);">Status: ${qr.status.toUpperCase()} · Valid ${formatDateTime(qr.validFrom)} to ${formatDateTime(qr.validUntil)}</p>
          <div style="display:flex;gap:var(--space-3);margin-top:var(--space-6);">
            <button id="copy-qr-payload-btn" type="button" class="btn btn-outline" style="flex:1;">Copy Token</button>
            <button id="close-qr-modal-btn" type="button" class="btn btn-primary" style="flex:1;">Close</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('close-qr-modal-btn')?.addEventListener('click', () => {
      root.innerHTML = '';
    });
    document.getElementById('qr-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'qr-backdrop') root.innerHTML = '';
    });
    document.getElementById('copy-qr-payload-btn')?.addEventListener('click', async () => {
      await navigator.clipboard?.writeText(qr.qrPayload);
      showToast('QR payload copied for verification testing', 'success');
    });
  } catch (error) {
    showToast(error.message, 'error');
  }
};
