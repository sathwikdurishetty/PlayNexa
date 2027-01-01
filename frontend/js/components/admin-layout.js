import { requirePageRole, logoutAndRedirect } from '../core/auth.js';

const ADMIN_LINKS = [
  { href: '/pages/admin/overview.html', label: 'Overview & AI BI' },
  { href: '/pages/admin/facilities.html', label: 'Catalog & Facilities' },
  { href: '/pages/admin/bookings.html', label: 'Bookings, QR & Payments' },
  { href: '/pages/admin/memberships.html', label: 'Memberships & Reviews' },
  { href: '/pages/admin/governance.html', label: 'Customers, Audit & Settings' },
];

export const mountAdminShell = async () => {
  const admin = await requirePageRole(['super_admin'], '/pages/admin-login.html');
  if (!admin) return null;

  const sidebar = document.getElementById('admin-sidebar');
  if (sidebar) {
    const currentPath = window.location.pathname;
    sidebar.innerHTML = `
      <div>
        <a href="/" class="brand-mark">
          <span class="brand-name" style="font-size:1.5rem;">PLAYNEXA<span class="brand-dot">.</span></span>
        </a>
        <p class="eyebrow" style="margin-top:6px;">Super Admin Console</p>
        <nav class="admin-nav">
          ${ADMIN_LINKS.map(
            (link) =>
              `<a href="${link.href}" class="${currentPath === link.href ? 'is-active' : ''}">${link.label}</a>`
          ).join('')}
        </nav>
      </div>
      <div style="border-top:1px solid var(--border-hairline);padding-top:var(--space-4);">
        <p style="font-size:var(--text-sm);color:var(--text-ivory);">${admin.fullName}</p>
        <p class="text-muted" style="font-size:var(--text-xs);margin-bottom:var(--space-3);">${admin.email}</p>
        <button id="admin-logout-btn" type="button" class="btn btn-outline" style="width:100%;padding:0.55rem;">Sign Out</button>
      </div>
    `;

    document
      .getElementById('admin-logout-btn')
      ?.addEventListener('click', () => logoutAndRedirect('/pages/admin-login.html'));
  }

  return admin;
};
