const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function getCaptureBaseUrl() {
  if (API_BASE) return API_BASE;
  return window.location.origin;
}

export function buildCaptureUrl(slug) {
  return `${getCaptureBaseUrl()}/api/hooks/${slug}`;
}

export class ApiClientError extends Error {
  constructor(message, status = 0, errors = null) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.errors = errors;
  }
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const headers = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiClientError(
      'Unable to reach the HookTrace API server. Make sure the backend is running.',
      0
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || (payload && payload.success === false)) {
    const message = payload?.message || `Request failed with status ${response.status}.`;
    throw new ApiClientError(message, response.status, payload?.errors || null);
  }

  return payload;
}

export const api = {
  getHealth: () => request('/api/health'),

  listBuckets: () => request('/api/buckets'),
  getBucket: (id) => request(`/api/buckets/${id}`),
  createBucket: (body) => request('/api/buckets', { method: 'POST', body }),
  updateBucket: (id, body) => request(`/api/buckets/${id}`, { method: 'PATCH', body }),
  deleteBucket: (id) => request(`/api/buckets/${id}`, { method: 'DELETE' }),

  listEvents: (bucketId, params = {}) => {
    const query = new URLSearchParams();
    if (params.method && params.method !== 'ALL') query.set('method', params.method);
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request(`/api/buckets/${bucketId}/events${qs ? `?${qs}` : ''}`);
  },
  getEvent: (eventId) => request(`/api/events/${eventId}`),
  deleteEvent: (eventId) => request(`/api/events/${eventId}`, { method: 'DELETE' }),
  sendSample: (bucketId, preset) =>
    request(`/api/buckets/${bucketId}/sample`, {
      method: 'POST',
      body: { preset },
    }),
  replayEvent: (eventId, targetUrl) =>
    request(`/api/events/${eventId}/replay`, {
      method: 'POST',
      body: targetUrl ? { targetUrl } : {},
    }),

  listReplays: (params = {}) => {
    const query = new URLSearchParams();
    if (params.status && params.status !== 'all') query.set('status', params.status);
    if (params.bucketId) query.set('bucketId', params.bucketId);
    const qs = query.toString();
    return request(`/api/replays${qs ? `?${qs}` : ''}`);
  },
};
