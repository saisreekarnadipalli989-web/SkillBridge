const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getStoredToken() {
  return localStorage.getItem('skillbridge_token');
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('skillbridge_token', token);
  } else {
    localStorage.removeItem('skillbridge_token');
  }
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const authToken = token !== undefined ? token : getStoredToken();
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = await res.json().catch(() => null);

  if (!res.ok) {
    const err = new Error(payload?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = payload?.error?.code;
    err.details = payload?.error?.details;
    throw err;
  }

  return payload?.data;
}

export const api = {
  // Auth
  register: (data) => apiRequest('/auth/register', { method: 'POST', body: data, token: null }),
  login: (data) => apiRequest('/auth/login', { method: 'POST', body: data, token: null }),

  // Profile & Dashboard
  getMe: () => apiRequest('/users/me'),
  updateMe: (data) => apiRequest('/users/me', { method: 'PATCH', body: data }),
  getDashboard: () => apiRequest('/dashboard'),

  // Skills
  getSkills: () => apiRequest('/skills'),
  setTeachingSkills: (skills) => apiRequest('/users/me/teaching-skills', { method: 'PUT', body: { skills } }),
  setLearningSkills: (skills) => apiRequest('/users/me/learning-skills', { method: 'PUT', body: { skills } }),

  // Availability
  getAvailability: () => apiRequest('/availability/me'),
  createAvailability: (data) => apiRequest('/availability', { method: 'POST', body: data }),
  updateAvailability: (id, data) => apiRequest(`/availability/${id}`, { method: 'PATCH', body: data }),
  deleteAvailability: (id) => apiRequest(`/availability/${id}`, { method: 'DELETE' }),

  // Matches
  getMatches: () => apiRequest('/matches'),
  getMatch: (id) => apiRequest(`/matches/${id}`),

  // Sessions
  createSession: (data) => apiRequest('/sessions', { method: 'POST', body: data }),
  getSessions: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return apiRequest(`/sessions${qs ? `?${qs}` : ''}`);
  },
  getSession: (id) => apiRequest(`/sessions/${id}`),
  acceptSession: (id) => apiRequest(`/sessions/${id}/accept`, { method: 'PATCH' }),
  rejectSession: (id) => apiRequest(`/sessions/${id}/reject`, { method: 'PATCH' }),
  cancelSession: (id, reason) => apiRequest(`/sessions/${id}/cancel`, { method: 'PATCH', body: { reason } }),
  completeSession: (id) => apiRequest(`/sessions/${id}/complete`, { method: 'POST' }),

  // Wallet
  getWallet: () => apiRequest('/wallet'),
  getWalletTransactions: () => apiRequest('/wallet/transactions'),

  // Reviews
  createReview: (sessionId, data) => apiRequest(`/sessions/${sessionId}/reviews`, { method: 'POST', body: data }),
  getUserReviews: (userId) => apiRequest(`/users/${userId}/reviews`),

  // Chat
  getConversations: () => apiRequest('/conversations'),
  openConversation: (otherUserId) => apiRequest('/conversations', { method: 'POST', body: { otherUserId } }),
  getMessages: (convId) => apiRequest(`/conversations/${convId}/messages`),
  sendMessage: (convId, body) => apiRequest(`/conversations/${convId}/messages`, { method: 'POST', body: { body } }),
};
