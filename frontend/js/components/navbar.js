import { getCurrentUser, logoutAndRedirect } from '../core/auth.js';

export const mountNavbar = async (targetId = 'site-navbar') => {
  const host = document.getElementById(targetId);
  if (!host) return null;

  const user = await getCurrentUser();
  const isAdmin = user?.role === 'super_admin';

  host.innerHTML = `
    <header class="site-header">
      <div class="container nav-bar">
        <a href="/" class="brand-mark" aria-label="PlayNexa Home">
          <span class="brand-name">PLAYNEXA<span class="brand-dot">.</span></span>
        </a>

        <nav class="nav-links" aria-label="Primary Navigation">
          <a href="/pages/sports.html">Sports</a>
          <a href="/pages/facilities.html">Facilities</a>
          <a href="/pages/ai-assistant.html">PlayNexa AI</a>
          ${
            user
              ? `<a href="${isAdmin ? '/pages/admin/overview.html' : '/pages/dashboard.html'}">${
                  isAdmin ? 'Admin Console' : 'Dashboard'
                }</a>
                 <button type="button" id="nav-logout-btn" class="btn btn-outline" style="padding:0.45rem 1rem;">Sign Out</button>`
              : `<a href="/pages/login.html">Sign In</a>
                 <a href="/pages/register.html" class="btn btn-primary" style="padding:0.5rem 1.15rem;">Join</a>`
          }
        </nav>

        <button type="button" id="mobile-menu-toggle" class="mobile-menu-btn" aria-expanded="false">Menu</button>
      </div>
      <div id="mobile-drawer" class="mobile-drawer">
        <a href="/pages/sports.html">Explore Sports</a>
        <a href="/pages/facilities.html">Explore Facilities</a>
        <a href="/pages/ai-assistant.html">PlayNexa AI</a>
        ${
          user
            ? `<a href="${isAdmin ? '/pages/admin/overview.html' : '/pages/dashboard.html'}">${
                isAdmin ? 'Admin Console' : 'Customer Dashboard'
              }</a>
               <button type="button" id="mobile-logout-btn" class="btn btn-outline">Sign Out</button>`
            : `<a href="/pages/login.html">Sign In</a>
               <a href="/pages/register.html" class="btn btn-primary">Create Account</a>`
        }
      </div>
    </header>
  `;

  const toggle = document.getElementById('mobile-menu-toggle');
  const drawer = document.getElementById('mobile-drawer');
  toggle?.addEventListener('click', () => {
    const isOpen = drawer.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });

  document.getElementById('nav-logout-btn')?.addEventListener('click', () => logoutAndRedirect('/pages/login.html'));
  document.getElementById('mobile-logout-btn')?.addEventListener('click', () => logoutAndRedirect('/pages/login.html'));

  return user;
};
