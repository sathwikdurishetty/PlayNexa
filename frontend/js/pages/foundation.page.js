import { apiRequest } from '../core/api.js';

const statusBadge = document.getElementById('api-status-badge');
const statusMeta = document.getElementById('api-status-meta');

const verifyFoundationHealth = async () => {
  try {
    const result = await apiRequest('/api/health');
    const health = result.data;

    statusBadge.textContent = `System Online · ${health.environment.toUpperCase()}`;
    statusBadge.classList.remove('badge-warning');
    statusBadge.classList.add('badge-success');

    statusMeta.textContent = `Database: ${health.database.state} · Uptime: ${health.uptimeSeconds}s`;
  } catch (error) {
    statusBadge.textContent = 'API Unreachable';
    statusBadge.classList.remove('badge-success');
    statusBadge.classList.add('badge-warning');
    statusMeta.textContent = error.message;
  }
};

verifyFoundationHealth();
