const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getHealth: () => request('/health'),
  getMeta: () => request('/meta'),
  resetDemo: () => request('/demo/reset', { method: 'POST' }),

  // Public Portal
  getPublicUpdates: () => request('/public-updates'),
  trackIncident: (referenceCode) => request(`/incidents/track/${encodeURIComponent(referenceCode)}`),
  createIncident: (payload) =>
    request('/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Authority Dashboard
  getOverview: () => request('/dashboard/overview'),
  getIncidents: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/incidents${suffix}`);
  },
  updateIncident: (id, patch) =>
    request(`/incidents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getClusters: () => request('/clusters'),
  getRootCauses: () => request('/root-causes'),
  getRootCauseEvidence: (id) => request(`/root-causes/${encodeURIComponent(id)}/evidence`),
  analyzeRootCauses: () => request('/root-causes/analyze', { method: 'POST' }),
  updateRootCause: (id, patch) =>
    request(`/root-causes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getActions: () => request('/actions'),
  createAction: (payload) =>
    request('/actions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAction: (id, patch) =>
    request(`/actions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getResources: () => request('/resources'),
  updateResource: (id, patch) =>
    request(`/resources/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
};
