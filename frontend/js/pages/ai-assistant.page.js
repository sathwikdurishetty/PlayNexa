import { apiRequest } from '../core/api.js';
import { requirePageRole } from '../core/auth.js';
import { setButtonLoading } from '../core/toast.js';
import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initAiPage = async () => {
  await mountNavbar();
  mountFooter();

  const user = await requirePageRole(['customer', 'super_admin'], '/pages/login.html');
  if (!user) return;

  const feed = document.getElementById('ai-chat-feed');
  const form = document.getElementById('ai-chat-form');
  const input = document.getElementById('ai-chat-input');
  const recsGrid = document.getElementById('ai-personal-recs');

  const appendMessage = (sender, text, recommendations = []) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'panel';
    wrapper.style.padding = 'var(--space-4)';

    const recsHtml = recommendations.length
      ? `<div class="grid-2" style="margin-top:var(--space-4);gap:var(--space-3);">
          ${recommendations
            .map(
              (r) => `
              <div class="panel" style="padding:var(--space-4);background:var(--bg-void);">
                <div class="card-meta-row">
                  <span>${escapeHtml(r.facilityName)} · ${escapeHtml(r.city)}</span>
                  <span style="color:var(--accent-bronze);">₹${r.basePriceInr}</span>
                </div>
                <h3 class="font-display" style="font-size:1.25rem;margin-top:4px;">${escapeHtml(r.resourceName)}</h3>
                <p class="text-muted" style="font-size:var(--text-xs);margin-top:2px;">${escapeHtml(r.activityName)} · Capacity ${r.capacity}</p>
                <a href="/pages/facility-detail.html?slug=${encodeURIComponent(r.facilitySlug)}" class="btn btn-outline" style="margin-top:var(--space-3);padding:0.4rem 0.8rem;">Select &amp; Book</a>
              </div>
            `
            )
            .join('')}
        </div>`
      : '';

    wrapper.innerHTML = `
      <p class="eyebrow">${escapeHtml(sender)}</p>
      <p style="margin-top:6px;white-space:pre-line;color:var(--text-ivory);">${escapeHtml(text)}</p>
      ${recsHtml}
    `;
    feed.appendChild(wrapper);
    wrapper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    if (!message) return;

    appendMessage('You', message);
    input.value = '';
    const btn = form.querySelector('button[type="submit"]');
    setButtonLoading(btn, true, 'Thinking...');

    try {
      const res = await apiRequest('/api/ai/customer/chat', {
        method: 'POST',
        body: { message },
      });
      const data = res.data;
      appendMessage(`PlayNexa AI (${data.mode === 'gemini_ai' ? 'Gemini' : 'Verified Search'})`, data.reply, data.recommendations || []);
    } catch (error) {
      appendMessage('PlayNexa AI', error.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  document.querySelectorAll('.ai-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.dataset.prompt;
      form.dispatchEvent(new Event('submit'));
    });
  });

  try {
    const recRes = await apiRequest('/api/ai/recommendations');
    const items = recRes.data?.recommendations || [];
    recsGrid.innerHTML = items.length
      ? items
          .map(
            (item) => `
            <a href="/pages/facility-detail.html?slug=${encodeURIComponent(item.facilitySlug)}" class="editorial-card">
              <div>
                <p class="eyebrow">${escapeHtml(item.categoryName)} · ${escapeHtml(item.city)}</p>
                <h3 style="margin-top:var(--space-2);">${escapeHtml(item.facilityName)}</h3>
                <p class="text-muted" style="font-size:var(--text-xs);margin-top:6px;">${escapeHtml(item.reasons.join(' · '))}</p>
              </div>
              <div class="card-meta-row">
                <span style="color:var(--accent-bronze);">₹${item.basePriceInr}</span>
                <span>Explore →</span>
              </div>
            </a>
          `
          )
          .join('')
      : `<p class="text-muted">Update your preferred city or book an activity to personalize recommendations.</p>`;
  } catch {
    recsGrid.innerHTML = '';
  }
};

initAiPage();
