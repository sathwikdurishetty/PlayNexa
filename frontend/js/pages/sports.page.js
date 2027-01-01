import { apiRequest } from '../core/api.js';
import { formatCurrencyINR } from '../core/formatters.js';
import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initSportsPage = async () => {
  await mountNavbar();
  mountFooter();

  const params = new URLSearchParams(window.location.search);
  let activeCategorySlug = params.get('category') || '';

  const categorySelect = document.getElementById('category-filter');
  const searchInput = document.getElementById('activity-search');
  const strip = document.getElementById('categories-strip');
  const grid = document.getElementById('activities-grid');

  const loadCategories = async () => {
    const res = await apiRequest('/api/categories');
    const categories = res.data?.categories || [];

    categories.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat.slug;
      opt.textContent = cat.name;
      if (cat.slug === activeCategorySlug) opt.selected = true;
      categorySelect.appendChild(opt);
    });

    strip.innerHTML = [
      `<button type="button" class="badge" data-cat="">All Sports</button>`,
      ...categories.map(
        (c) => `<button type="button" class="badge" data-cat="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</button>`
      ),
    ].join('');

    strip.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategorySlug = btn.dataset.cat;
        categorySelect.value = activeCategorySlug;
        loadActivities();
      });
    });
  };

  const loadActivities = async () => {
    const qs = new URLSearchParams();
    if (activeCategorySlug) qs.set('categorySlug', activeCategorySlug);
    if (searchInput.value.trim()) qs.set('q', searchInput.value.trim());

    const res = await apiRequest(`/api/activities?${qs.toString()}`);
    const activities = res.data?.activities || [];

    if (!activities.length) {
      grid.innerHTML = `<div class="panel text-muted">No matching activities found.</div>`;
      return;
    }

    grid.innerHTML = activities
      .map((act) => {
        const facSlug = act.facilityId?.slug || '';
        const price =
          act.startingPricePaise !== null && act.startingPricePaise !== undefined
            ? `From ${formatCurrencyINR(act.startingPricePaise)}`
            : 'See pricing';
        return `
          <article class="editorial-card">
            <div>
              <div class="card-meta-row">
                <span>${escapeHtml(act.categoryId?.name || 'Sport')}</span>
                <span class="badge">${escapeHtml(act.bookingModel.replace('_', ' '))}</span>
              </div>
              <h3 style="margin-top:var(--space-3);">${escapeHtml(act.name)}</h3>
              <p class="text-champagne" style="font-size:var(--text-sm);margin-top:var(--space-1);">
                ${escapeHtml(act.facilityId?.name || '')} · ${escapeHtml(act.facilityId?.address?.city || '')}
              </p>
              <p class="text-muted" style="font-size:var(--text-sm);margin-top:var(--space-2);">
                ${escapeHtml(act.description || '')}
              </p>
            </div>
            <div class="card-meta-row" style="padding-top:var(--space-4);border-top:1px solid var(--border-hairline);">
              <span style="color:var(--accent-bronze);">${escapeHtml(price)}</span>
              <a href="/pages/facility-detail.html?slug=${encodeURIComponent(facSlug)}&activity=${encodeURIComponent(act._id)}" class="btn btn-outline" style="padding:0.45rem 0.9rem;">Book Now</a>
            </div>
          </article>
        `;
      })
      .join('');
  };

  categorySelect?.addEventListener('change', () => {
    activeCategorySlug = categorySelect.value;
    loadActivities();
  });

  searchInput?.addEventListener('input', () => {
    loadActivities();
  });

  await loadCategories();
  await loadActivities();
};

initSportsPage();
