export const mountFooter = (targetId = 'site-footer') => {
  const host = document.getElementById(targetId);
  if (!host) return;

  host.innerHTML = `
    <footer class="site-footer">
      <div class="container" style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:24px;align-items:center;">
        <div>
          <span class="brand-name" style="font-size:1.35rem;">PLAYNEXA<span class="brand-dot">.</span></span>
          <p style="margin-top:6px;">One Platform. Every Sport. Every Experience.</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:24px;">
          <a href="/pages/sports.html">Sports</a>
          <a href="/pages/facilities.html">Facilities</a>
          <a href="/pages/ai-assistant.html">PlayNexa AI</a>
          <a href="/pages/login.html">Member Login</a>
          <a href="/pages/admin-login.html">Admin Console</a>
        </div>
      </div>
    </footer>
  `;
};
