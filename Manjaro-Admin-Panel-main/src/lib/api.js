/**
 * Manjaro Admin Panel — Central API Client
 * All requests go through here so token management is in one place.
 */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

// ─── Token helpers ────────────────────────────────────────────────────────────

export const getAccessToken = () =>
  typeof window !== 'undefined' ? localStorage.getItem('manjaro_access_token') : null;

export const getRefreshToken = () =>
  typeof window !== 'undefined' ? localStorage.getItem('manjaro_refresh_token') : null;

export const setTokens = (access, refresh) => {
  localStorage.setItem('manjaro_access_token', access);
  if (refresh) localStorage.setItem('manjaro_refresh_token', refresh);
};

export const clearTokens = () => {
  localStorage.removeItem('manjaro_access_token');
  localStorage.removeItem('manjaro_refresh_token');
  localStorage.removeItem('manjaro_user');
};

export const getStoredUser = () => {
  try {
    const raw = localStorage.getItem('manjaro_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredUser = (user) => {
  localStorage.setItem('manjaro_user', JSON.stringify(user));
};

// ─── Core fetch wrapper ───────────────────────────────────────────────────────

let isRefreshing = false;
let refreshQueue = [];

const processQueue = (error, token = null) => {
  refreshQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)));
  refreshQueue = [];
};

async function apiFetch(path, options = {}, retry = true) {
  const token = getAccessToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  // Auto-refresh on 401
  if (res.status === 401 && retry) {
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      clearTokens();
      window.location.reload();
      return;
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        refreshQueue.push({ resolve, reject });
      }).then((newToken) => {
        return apiFetch(path, options, false);
      });
    }

    isRefreshing = true;
    try {
      const refreshRes = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        credentials: 'include',
      });

      if (!refreshRes.ok) throw new Error('Refresh failed');

      const data = await refreshRes.json();
      setTokens(data.data.accessToken, data.data.refreshToken);
      processQueue(null, data.data.accessToken);
      return apiFetch(path, options, false);
    } catch (err) {
      processQueue(err);
      clearTokens();
      window.location.reload();
    } finally {
      isRefreshing = false;
    }
  }

  if (!res.ok) {
    let errMsg = `API error ${res.status}`;
    try {
      const errBody = await res.json();
      errMsg = errBody.message || errMsg;
    } catch {}
    throw new Error(errMsg);
  }

  // 204 No Content
  if (res.status === 204) return null;

  return res.json();
}

// ─── Convenience methods ──────────────────────────────────────────────────────

export const api = {
  get: (path, params) => {
    const url = params
      ? `${path}?${new URLSearchParams(params).toString()}`
      : path;
    return apiFetch(url, { method: 'GET' });
  },

  post: (path, body) =>
    apiFetch(path, { method: 'POST', body: JSON.stringify(body) }),

  patch: (path, body) =>
    apiFetch(path, { method: 'PATCH', body: JSON.stringify(body) }),

  put: (path, body) =>
    apiFetch(path, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (path, body) =>
    apiFetch(path, {
      method: 'DELETE',
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
};

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const authApi = {
  login: (email, password) =>
    api.post('/auth/login', { email, password }),

  verifyOtp: (userId, code) =>
    api.post('/admin/auth/verify-otp', { userId, code }),

  logout: () => api.post('/auth/logout', {}),

  me: () => api.get('/auth/me'),
};

// ─── Admin ────────────────────────────────────────────────────────────────────

export const adminApi = {
  getDashboard: () => api.get('/admin/dashboard'),

  // Staff
  listStaff: () => api.get('/admin/users', { role: 'ADMIN' }),
  addStaff: (data) => api.post('/admin/staff', data),
  editStaff: (id, data) => api.patch(`/admin/staff/${id}`, data),
  deleteStaff: (id) => api.delete(`/admin/staff/${id}`),

  // Users
  listUsers: (params) => api.get('/admin/users', params),
  exportUsers: () => api.get('/admin/users/export'),
  actOnUser: (id, action, reason, fingerprint) =>
    api.post(`/admin/users/${id}/act`, { action, reason, fingerprint }),

  // KYC
  approveKyc: (entity, id, step, status, rejectionReason) =>
    api.post(`/admin/verify/${entity}/${id}`, { step, status, rejectionReason }),

  // Listings
  toggleListing: (id, visibility) =>
    api.patch(`/admin/listings/${id}`, { visibility }),

  // Disputes
  getDisputeEvidence: (id) => api.get(`/admin/disputes/${id}/evidence`),
  resolveDispute: (id, resolution, notes) =>
    api.patch(`/admin/disputes/${id}/resolve`, { resolution, notes }),

  // Payments
  updatePayoutStatus: (id, status) =>
    api.patch(`/admin/payments/method/${id}`, { status }),

  // Fee settings
  updateFeeSettings: (data) => api.patch('/admin/settings/fees', data),

  // Broadcast
  broadcast: (channel, target, message, subject) =>
    api.post('/admin/notify/broadcast', { channel, target, message, subject }),

  // Tickets
  listTickets: (params) => api.get('/admin/tickets', params),
  resolveTicket: (id) => api.patch(`/admin/tickets/${id}`, {}),
};

// ─── Bookings ─────────────────────────────────────────────────────────────────

export const bookingsApi = {
  list: (params) => api.get('/bookings', params),
  get: (id) => api.get(`/bookings/${id}`),
  cancel: (id, reason) => api.delete(`/bookings/${id}/cancel`, { reason }),
  releaseEscrow: (id) => api.post(`/bookings/${id}/release`, {}),
};

// ─── Safety / SOS ─────────────────────────────────────────────────────────────

export const safetyApi = {
  getSosLocation: (id) => api.get(`/safety/sos/${id}/location`),
  resolvePanic: (id) => api.patch(`/safety/panic/${id}/resolve`, {}),
};
