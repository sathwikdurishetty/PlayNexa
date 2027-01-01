import { apiRequest } from '../core/api.js';
import { formatCurrencyINR } from '../core/formatters.js';
import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initFacilitiesPage = async () => {
  await mountNavbar();
  mountFooter();

  const form = document.getElementById('facility-filter-form');
  const searchInput = document.getElementById('fac-search');
  const cityInput = document.getElementById('fac-city');
  const categorySelect = document.getElementById('fac-category');
  const grid = document.getElementById('facilities-grid');
  const compareSection = document.getElementById('compare-section');
  const compareGrid = document.getElementById('compare-grid');
  const clearCompareBtn = document.getElementById('clear-compare-btn');

  let loadedFacilities = [];
  const compareIds = new Set();

  const catRes = await apiRequest('/api/categories');
  (catRes.data?.categories || []).forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.slug;
    opt.textContent = c.name;
    categorySelect.appendChild(opt);
  });

  const renderCompare = () => {
    if (compareIds.size === 0) {
      compareSection.style.display = 'none';
      return;
    }
    compareSection.style.display = 'block';
    const items = loadedFacilities.filter((f) => compareIds.has(f._id));
    compareGrid.innerHTML = items
      .map(
        (fac) => `
        <div class="panel">
          <h3 class="font-display" style="font-size:1.45rem;">${escapeHtml(fac.name)}</h3>
          <p class="text-champagne" style="font-size:var(--text-sm);margin-top:4px;">${escapeHtml(fac.address?.city || '')} · ${escapeHtml(fac.address?.area || '')}</p>
          <hr class="divider" />
          <p class="text-muted" style="font-size:var(--text-sm);">Activities: ${fac.activitiesCount || 0}</p>
          <p class="text-muted" style="font-size:var(--text-sm);">Starting Price: ${fac.startingPricePaise !== null ? formatCurrencyINR(fac.startingPricePaise) : '—'}</p>
          <p class="text-muted" style="font-size:var(--text-sm);">Amenities: ${escapeHtml((fac.amenities || []).join(', ') || 'Standard')}</p>
        </div>
      `
      )
      .join('');
  };

  const loadFacilities = async () => {
    const qs = new URLSearchParams();
    if (searchInput.value.trim()) qs.set('q', searchInput.value.trim());
    if (cityInput.value.trim()) qs.set('city', cityInput.value.trim());
    if (categorySelect.value) qs.set('categorySlug', categorySelect.value);

    const res = await apiRequest(`/api/facilities?${qs.toString()}`);
    loadedFacilities = res.data?.facilities || [];

    if (!loadedFacilities.length) {
      grid.innerHTML = `<div class="panel text-muted">No facilities match your filter criteria.</div>`;
      return;
    }

    grid.innerHTML = loadedFacilities
      .map((fac) => {
        const starting =
          fac.startingPricePaise !== null && fac.startingPricePaise !== undefined
            ? `From ${formatCurrencyINR(fac.startingPricePaise)}`
            : 'Pricing inside';
        return `
          <article class="editorial-card">
            <div>
              <div class="card-meta-row">
                <span>${escapeHtml(fac.address?.city || '')} · ${escapeHtml(fac.address?.area || '')}</span>
                <span class="badge">${fac.ratingSummary?.count ? `${fac.ratingSummary.average} ★ (${fac.ratingSummary.count})` : 'Verified Venue'}</span>
              </div>
              <h3 style="margin-top:var(--space-3);">${escapeHtml(fac.name)}</h3>
              <p class="text-muted" style="font-size:var(--text-sm);margin-top:var(--space-2);">${escapeHtml(fac.description || '')}</p>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:var(--space-4);">
                ${(fac.amenities || []).slice(0, 4).map((a) => `<span class="badge">${escapeHtml(a)}</span>`).join('')}
              </div>
            </div>
            <div class="card-meta-row" style="padding-top:var(--space-4);border-top:1px solid var(--border-hairline);">
              <span style="color:var(--accent-bronze);">${escapeHtml(starting)}</span>
              <div style="display:flex;gap:var(--space-2);">
                <button type="button" class="btn btn-outline compare-btn" data-id="${fac._id}" style="padding:0.45rem 0.9rem;">Compare</button>
                <a href="/pages/facility-detail.html?slug=${encodeURIComponent(fac.slug)}" class="btn btn-primary" style="padding:0.45rem 0.9rem;">Explore</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('.compare-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (compareIds.has(id)) {
          compareIds.delete(id);
        } else {
          if (compareIds.size >= 2) {
            const first = compareIds.values().next().value;
            compareIds.delete(first);
          }
          compareIds.add(id);
        }
        renderCompare();
      });
    });
  };

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadFacilities();
  });

  clearCompareBtn?.addEventListener('click', () => {
    compareIds.clear();
    renderCompare();
  });

  await loadFacilities();
};

initFacilitiesPage();
