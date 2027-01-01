import { apiRequest } from '../../core/api.js';
import { formatDateTime } from '../../core/formatters.js';
import { showToast } from '../../core/toast.js';
import { mountAdminShell } from '../../components/admin-layout.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initGovernance = async () => {
  const admin = await mountAdminShell();
  if (!admin) return;

  const loadGovernance = async () => {
    const [setRes, custRes, auditRes] = await Promise.all([
      apiRequest('/api/admin/settings'),
      apiRequest('/api/admin/customers'),
      apiRequest('/api/admin/audit-logs'),
    ]);

    const s = setRes.data.settings;
    document.getElementById('set-name').value = s.platformName || 'PlayNexa';
    document.getElementById('set-email').value = s.supportEmail || '';
    document.getElementById('set-hold').value = s.defaultHoldMinutes ?? 10;
    document.getElementById('set-tax').value = s.taxPercent ?? 0;

    const customers = custRes.data.customers || [];
    document.getElementById('admin-customers-table').innerHTML = customers.length
      ? `
        <table class="data-table">
          <thead><tr><th>Name</th><th>Email</th><th>Verified</th><th>Status</th></tr></thead>
          <tbody>
            ${customers
              .map(
                (c) => `
                <tr>
                  <td>${escapeHtml(c.fullName)}</td>
                  <td>${escapeHtml(c.email)}</td>
                  <td>${c.isEmailVerified ? 'Yes' : 'No'}</td>
                  <td><button type="button" class="btn btn-outline toggle-cust-btn" data-id="${c._id}" data-active="${c.isActive}" style="padding:0.35rem 0.7rem;">${c.isActive ? 'Active' : 'Suspended'}</button></td>
                </tr>
              `
              )
              .join('')}
          </tbody>
        </table>
      `
      : `<p class="text-muted" style="padding:var(--space-4);">No registered customers yet.</p>`;

    document.querySelectorAll('.toggle-cust-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiRequest(`/api/admin/customers/${btn.dataset.id}/status`, {
          method: 'PATCH',
          body: { isActive: btn.dataset.active !== 'true' },
        });
        showToast('Customer status updated', 'success');
        loadGovernance();
      });
    });

    const logs = auditRes.data.logs || [];
    document.getElementById('admin-audit-table').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Action</th><th>Actor</th><th>Target</th><th>Timestamp</th></tr></thead>
        <tbody>
          ${logs
            .map(
              (l) => `
              <tr>
                <td>${escapeHtml(l.action)}</td>
                <td>${escapeHtml(l.actorId?.email || l.actorRole)}</td>
                <td>${escapeHtml(l.targetCollection || '—')}</td>
                <td>${formatDateTime(l.createdAt)}</td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `;
  };

  document.getElementById('platform-settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: {
          platformName: fd.get('platformName'),
          supportEmail: fd.get('supportEmail'),
          defaultHoldMinutes: Number(fd.get('defaultHoldMinutes')),
          taxPercent: Number(fd.get('taxPercent')),
        },
      });
      showToast('Platform settings saved', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  await loadGovernance();
};

initGovernance();
