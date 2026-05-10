/**
 * Manjaro User Frontend — Central API Client
 * Mirrors the admin panel's api.js pattern with auto token refresh.
 */

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

// ─── Token helpers ────────────────────────────────────────────────────────────

export const getAccessToken = () =>
  typeof window !== 'undefined'
    ? localStorage.getItem('manjaro_access_token')
    : null;

export const getRefreshToken = () =>
  typeof window !== 'undefined'
    ? localStorage.getItem('manjaro_refresh_token')
    : null;

export const setTokens = (access, refresh) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem('manjaro_access_token', access);
  if (refresh) localStorage.setItem('manjaro_refresh_token', refresh);
};

export const clearTokens = () => {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('manjaro_access_token');
  localStorage.removeItem('manjaro_refresh_token');
  localStorage.removeItem('manjaro_user');
};

export const getStoredUser = () => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('manjaro_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredUser = (user) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem('manjaro_user', JSON.stringify(user));
};

// ─── Core fetch wrapper with auto-refresh ────────────────────────────────────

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
      if (typeof window !== 'undefined') window.location.href = '/';
      return;
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        refreshQueue.push({ resolve, reject });
      }).then(() => apiFetch(path, options, false));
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
      if (typeof window !== 'undefined') window.location.href = '/';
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
    const err = new Error(errMsg);
    err.status = res.status;
    throw err;
  }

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
    api.post('/auth/login', { provider: 'email', email, password }),

  loginSocial: (provider, token) =>
    api.post('/auth/login', { provider, token }),

  register: (type, profileData) =>
    api.post('/auth/register', { type, profileData }),

  logout: () => api.post('/auth/logout', {}),

  me: () => api.get('/auth/me'),

  resetPassword: (email) => api.post('/auth/reset-password', { email }),

  setPassword: (token, newPassword) =>
    api.put('/auth/set-password', { token, newPassword }),

  refresh: (refreshToken) => api.post('/auth/refresh', { refreshToken }),
};

// ─── Users ────────────────────────────────────────────────────────────────────

export const usersApi = {
  getProfile: () => api.get('/users/me'),
  updateProfile: (data) => api.patch('/users/me', data),
  getWallet: () => api.get('/users/me/wallet'),
  getTransactions: () => api.get('/users/me/transactions'),
  getNotifications: (params) => api.get('/users/me/notifications', params),
  markNotificationsRead: () => api.patch('/users/me/notifications/read', {}),
  getKycStatus: () => api.get('/users/me/kyc'),
  // Support tickets
  createTicket: (subject, description, priority = 'MEDIUM') =>
    api.post('/users/me/tickets', { subject, description, priority }),
  listMyTickets: () => api.get('/users/me/tickets'),
};

// ─── Search / Experiences ─────────────────────────────────────────────────────

export const searchApi = {
  searchExperiences: (params) => api.get('/experiences/experiences', params),
  searchStays: (params) => api.get('/experiences/stays', params),
  searchDrivers: (params) => api.get('/experiences/drivers', params),
};

// ─── Bookings ─────────────────────────────────────────────────────────────────

export const bookingsApi = {
  list: (params) => api.get('/bookings', params),
  get: (id) => api.get(`/bookings/${id}`),
  previewPrice: (data) => api.post('/bookings/bundle/preview', data),
  createBundle: (data) => api.post('/bookings/bundle', data),
  createPrivate: (data) => api.post('/bookings/private', data),
  cancel: (id, reason) => api.delete(`/bookings/${id}/cancel`, { reason }),
  markComplete: (id, serviceType) =>
    api.put(`/bookings/${id}/complete`, { serviceType }),
  releaseEscrow: (id, serviceType) =>
    api.post(`/bookings/${id}/release`, serviceType ? { serviceType } : {}),
  raiseDispute: (id, reason, evidence) =>
    api.post(`/bookings/${id}/dispute`, { reason, evidence }),
  requestPayout: (amount, channel, accountDetails) =>
    api.post('/bookings/payouts/request', { amount, channel, accountDetails }),
};

// ─── Reviews ─────────────────────────────────────────────────────────────────

export const reviewsApi = {
  getReviews: (targetId, targetType, page, limit) =>
    api.get('/reviews', { targetId, targetType, ...(page && { page }), ...(limit && { limit }) }),
  submitReview: (targetId, targetType, rating, comment, bookingId) =>
    api.post('/reviews', { targetId, targetType, rating, comment, ...(bookingId && { bookingId }) }),
  replyToReview: (reviewId, text) => api.post(`/reviews/${reviewId}/reply`, { text }),
};

// ─── Chat ─────────────────────────────────────────────────────────────────────

export const chatApi = {
  getRooms: (params) => api.get('/chat/rooms', params),
  getMessages: (roomId, params) =>
    api.get(`/chat/rooms/${roomId}/messages`, params),
  sendMessage: (recipientId, text) =>
    api.post('/chat/messages', { recipientId, text }),
};

// ─── Safety ───────────────────────────────────────────────────────────────────

export const safetyApi = {
  triggerPanic: (bookingId, location, type = 'OTHER') =>
    api.post('/safety/panic', { bookingId, location, type }),
};

// ─── Guide (partner) ─────────────────────────────────────────────────────────

export const guideApi = {
  getMyExperiences: () => api.get('/guide/experience'),
  createExperience: (data) => api.post('/guide/experience', data),
  updateExperience: (id, data) => api.patch(`/guide/experience/${id}`, data),
  deleteExperience: (id) => api.delete(`/guide/experience/${id}`),
  respondToPrivateRequest: (requestId, price, details) =>
    api.post('/guide/booking/offer', { requestId, price, details }),
  getParticipants: (bookingId) =>
    api.get('/guide/participants', { bookingId }),
  requestLogistics: (bookingId, type, amount, reason) =>
    api.post('/guide/logistics/request', { bookingId, type, amount, reason }),
  broadcast: (bookingId, message) =>
    api.post('/guide/broadcast', { bookingId, message }),
};

// ─── Driver (partner) ────────────────────────────────────────────────────────

export const driverApi = {
  setVisibility: (isOnline, currentLocation) =>
    api.patch('/driver/visibility', { isOnline, ...(currentLocation && { currentLocation }) }),
  acceptRide: (id) => api.put(`/driver/rides/${id}/accept`, {}),
  transferRide: (id, targetDriverId) =>
    api.post(`/driver/rides/${id}/transfer`, { targetDriverId }),
  updateRideStatus: (rideId, status, gpsCoords) =>
    api.put('/driver/status', { rideId, status, ...(gpsCoords && { gpsCoords }) }),
  getMyRides: () => api.get('/driver/rides'),
};

// ─── Stay Provider (partner) ─────────────────────────────────────────────────

export const stayApi = {
  getMyRooms: () => api.get('/stay/rooms'),
  createRoom: (data) => api.post('/stay/rooms', data),
  updateRoom: (id, data) => api.patch(`/stay/rooms/${id}`, data),
  getMyReservations: () => api.get('/stay/reservations'),
  completeReservation: (id) => api.patch(`/stay/reservations/${id}/complete`, {}),
};
