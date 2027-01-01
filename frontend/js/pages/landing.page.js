import { apiRequest } from '../core/api.js';
import { formatCurrencyINR } from '../core/formatters.js';
import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';

const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const renderCategories = (categories) => {
  const grid = document.getElementById('popular-sports-grid');
  const counter = document.getElementById('hero-categories-count');
  if (counter) counter.textContent = String(categories.length || 0);
  if (!grid) return;

  if (!categories.length) {
    grid.innerHTML = `<div class="panel text-muted">No sports categories configured yet. Super Admin can create categories dynamically.</div>`;
    return;
  }

  grid.innerHTML = categories
    .slice(0, 6)
    .map(
      (cat) => `
      <a href="/pages/sports.html?category=${encodeURIComponent(cat.slug)}" class="editorial-card">
        <div>
          <span class="badge">${escapeHtml(cat.slug)}</span>
          <h3 style="margin-top:var(--space-4);">${escapeHtml(cat.name)}</h3>
          <p class="text-muted" style="margin-top:var(--space-2);font-size:var(--text-sm);">
            ${escapeHtml(cat.description || 'Explore verified venues and live availability.')}
          </p>
        </div>
        <div class="card-meta-row" style="margin-top:var(--space-4);">
          <span>Explore Discipline</span>
          <span style="color:var(--accent-bronze);">→</span>
        </div>
      </a>
    `
    )
    .join('');
};

const renderFacilities = (facilities) => {
  const grid = document.getElementById('featured-facilities-grid');
  const counter = document.getElementById('hero-facilities-count');
  if (counter) counter.textContent = String(facilities.length || 0);
  if (!grid) return;

  if (!facilities.length) {
    grid.innerHTML = `<div class="panel text-muted">No approved facilities published yet.</div>`;
    return;
  }

  grid.innerHTML = facilities
    .slice(0, 4)
    .map((fac) => {
      const priceLabel =
        fac.startingPricePaise !== null && fac.startingPricePaise !== undefined
          ? `From ${formatCurrencyINR(fac.startingPricePaise)}`
          : 'Pricing inside';
      return `
        <a href="/pages/facility-detail.html?slug=${encodeURIComponent(fac.slug)}" class="editorial-card">
          <div>
            <div class="card-meta-row">
              <span>${escapeHtml(fac.address?.city || '')} · ${escapeHtml(fac.address?.area || '')}</span>
              <span class="badge">${fac.activitiesCount || 0} Activities</span>
            </div>
            <h3 style="margin-top:var(--space-3);">${escapeHtml(fac.name)}</h3>
            <p class="text-muted" style="margin-top:var(--space-2);font-size:var(--text-sm);">
              ${escapeHtml(fac.description || '')}
            </p>
          </div>
          <div class="card-meta-row" style="padding-top:var(--space-4);border-top:1px solid var(--border-hairline);">
            <span style="color:var(--accent-bronze);">${escapeHtml(priceLabel)}</span>
            <span>View Resources →</span>
          </div>
        </a>
      `;
    })
    .join('');
};

const initLanding = async () => {
  await mountNavbar();
  mountFooter();

  try {
    const [catRes, facRes] = await Promise.all([
      apiRequest('/api/categories'),
      apiRequest('/api/facilities?limit=8'),
    ]);
    renderCategories(catRes.data?.categories || []);
    renderFacilities(facRes.data?.facilities || []);
  } catch {
    renderCategories([]);
    renderFacilities([]);
  }
};

initLanding();
