import { apiRequest } from '../../core/api.js';
import { formatCurrencyINR } from '../../core/formatters.js';
import { showToast } from '../../core/toast.js';
import { mountAdminShell } from '../../components/admin-layout.js';

const escapeHtml = (str) =>
  String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const initAdminFacilities = async () => {
  const admin = await mountAdminShell();
  if (!admin) return;

  const loadAll = async () => {
    const [catRes, facRes, actRes, resRes] = await Promise.all([
      apiRequest('/api/admin/categories'),
      apiRequest('/api/admin/facilities'),
      apiRequest('/api/admin/activities'),
      apiRequest('/api/admin/resources'),
    ]);

    const categories = catRes.data.categories || [];
    const facilities = facRes.data.facilities || [];
    const activities = actRes.data.activities || [];
    const resources = resRes.data.resources || [];

    const facSel = document.getElementById('act-facility-select');
    const catSel = document.getElementById('act-category-select');
    const actSel = document.getElementById('res-activity-select');

    facSel.innerHTML = facilities.map((f) => `<option value="${f._id}">${escapeHtml(f.name)}</option>`).join('');
    catSel.innerHTML = categories.map((c) => `<option value="${c._id}">${escapeHtml(c.name)}</option>`).join('');
    actSel.innerHTML = activities
      .map((a) => `<option value="${a._id}">${escapeHtml(a.name)} (${escapeHtml(a.facilityId?.name || '')})</option>`)
      .join('');

    document.getElementById('admin-facilities-table').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Facility</th><th>City</th><th>Status</th><th>Active</th></tr></thead>
        <tbody>
          ${facilities
            .map(
              (f) => `
              <tr>
                <td>${escapeHtml(f.name)}</td>
                <td>${escapeHtml(f.address?.city || '')}</td>
                <td><span class="badge">${escapeHtml(f.approvalStatus)}</span></td>
                <td><button type="button" class="btn btn-outline toggle-fac-btn" data-id="${f._id}" data-active="${f.isActive}" style="padding:0.35rem 0.7rem;">${f.isActive ? 'Active' : 'Disabled'}</button></td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `;

    document.querySelectorAll('.toggle-fac-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextActive = btn.dataset.active !== 'true';
        await apiRequest(`/api/admin/facilities/${btn.dataset.id}`, {
          method: 'PATCH',
          body: { isActive: nextActive },
        });
        showToast('Facility status updated', 'success');
        loadAll();
      });
    });

    document.getElementById('admin-resources-table').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Resource</th><th>Facility</th><th>Activity</th><th>Capacity</th><th>Base Price</th><th>State</th></tr></thead>
        <tbody>
          ${resources
            .map(
              (r) => `
              <tr>
                <td>${escapeHtml(r.name)}</td>
                <td>${escapeHtml(r.facilityId?.name || '')}</td>
                <td>${escapeHtml(r.activityId?.name || '')}</td>
                <td>${r.capacity}</td>
                <td>${formatCurrencyINR(r.pricing?.basePricePaise)}</td>
                <td><span class="badge">${escapeHtml(r.maintenanceStatus)}</span></td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `;
  };

  document.getElementById('create-category-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: { name: fd.get('name'), description: fd.get('description') },
      });
      e.target.reset();
      showToast('Sports category created', 'success');
      loadAll();
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  document.getElementById('create-facility-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiRequest('/api/admin/facilities', {
        method: 'POST',
        body: {
          name: fd.get('name'),
          address: { line1: fd.get('line1'), city: fd.get('city'), state: fd.get('state') },
          approvalStatus: 'approved',
          isActive: true,
        },
      });
      e.target.reset();
      showToast('Facility created', 'success');
      loadAll();
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  document.getElementById('create-activity-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiRequest('/api/admin/activities', {
        method: 'POST',
        body: {
          facilityId: fd.get('facilityId'),
          categoryId: fd.get('categoryId'),
          name: fd.get('name'),
          bookingModel: fd.get('bookingModel'),
        },
      });
      e.target.reset();
      showToast('Activity created', 'success');
      loadAll();
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  document.getElementById('create-resource-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiRequest('/api/admin/resources', {
        method: 'POST',
        body: {
          activityId: fd.get('activityId'),
          name: fd.get('name'),
          capacity: Number(fd.get('capacity')),
          pricing: {
            unitType: Number(fd.get('capacity')) > 1 ? 'per_person' : 'per_slot',
            basePricePaise: Math.round(Number(fd.get('basePriceRupees')) * 100),
          },
        },
      });
      e.target.reset();
      showToast('Resource created', 'success');
      loadAll();
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  await loadAll();
};

initAdminFacilities();
