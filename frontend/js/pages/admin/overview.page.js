import { apiRequest } from '../../core/api.js';
import { formatCurrencyINR, formatDateTime } from '../../core/formatters.js';
import { mountAdminShell } from '../../components/admin-layout.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initAdminOverview = async () => {
  const admin = await mountAdminShell();
  if (!admin) return;

  const kpiGrid = document.getElementById('admin-kpi-grid');
  const chartEl = document.getElementById('chart-categories');
  const auditEl = document.getElementById('recent-audit-table');

  const res = await apiRequest('/api/admin/overview');
  const { kpis, charts, recentAuditLogs } = res.data;

  const cards = [
    { label: 'Total Customers', value: kpis.totalCustomers },
    { label: 'Facilities', value: `${kpis.approvedFacilities} / ${kpis.totalFacilities}` },
    { label: 'Activities & Resources', value: `${kpis.totalActivities} / ${kpis.totalResources}` },
    { label: 'Total Revenue', value: formatCurrencyINR(kpis.totalRevenuePaise) },
  ];

  kpiGrid.innerHTML = cards
    .map(
      (c) => `
      <div class="kpi-card">
        <p class="eyebrow">${c.label}</p>
        <div class="kpi-val">${c.value}</div>
      </div>
    `
    )
    .join('');

  const catBars = charts?.bookingsByCategory || [];
  const maxCount = Math.max(...catBars.map((b) => b.bookings), 1);
  chartEl.innerHTML = catBars.length
    ? catBars
        .map(
          (b) => `
          <div class="chart-bar-row">
            <span>${escapeHtml(b.categoryName)}</span>
            <div class="chart-bar-track"><div class="chart-bar-fill" style="width:${Math.round((b.bookings / maxCount) * 100)}%"></div></div>
            <span>${b.bookings} bookings</span>
          </div>
        `
        )
        .join('')
    : `<p class="text-muted">Booking trend bars populate automatically as bookings are confirmed.</p>`;

  auditEl.innerHTML = recentAuditLogs.length
    ? `
      <table class="data-table">
        <thead><tr><th>Action</th><th>Role</th><th>Collection</th><th>Timestamp</th></tr></thead>
        <tbody>
          ${recentAuditLogs
            .map(
              (log) => `
              <tr>
                <td>${escapeHtml(log.action)}</td>
                <td>${escapeHtml(log.actorRole)}</td>
                <td>${escapeHtml(log.targetCollection || '—')}</td>
                <td>${formatDateTime(log.createdAt)}</td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `
    : `<p class="text-muted" style="padding:var(--space-4);">No audit entries recorded yet.</p>`;

  // AI Admin BI Assistant form (wired to Phase 6 /api/ai/admin/chat)
  const aiForm = document.getElementById('admin-ai-form');
  const aiOut = document.getElementById('admin-ai-response');
  aiForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = document.getElementById('admin-ai-query').value.trim();
    aiOut.innerHTML = `<p class="text-muted">Analyzing PlayNexa metrics...</p>`;
    try {
      const aiRes = await apiRequest('/api/ai/admin/chat', {
        method: 'POST',
        body: { message: query },
      });
      aiOut.innerHTML = `<p style="color:var(--text-ivory);white-space:pre-line;">${escapeHtml(aiRes.data.reply)}</p>`;
    } catch (error) {
      aiOut.innerHTML = `<p class="text-muted">${escapeHtml(error.message)}</p>`;
    }
  });
};

initAdminOverview();
