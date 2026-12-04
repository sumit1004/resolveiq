import { apiRequest } from './api.js';

export function listUsersRequest(params = {}) {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.role) query.set('role', params.role);
  if (params.search) query.set('search', params.search);
  const qs = query.toString();
  return apiRequest(`/users${qs ? `?${qs}` : ''}`);
}

export function listAssignableUsersRequest() {
  return apiRequest('/users/assignable');
}

export function createUserRequest(payload) {
  return apiRequest('/users', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateUserRequest(id, payload) {
  return apiRequest(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function updateUserStatusRequest(id, status) {
  return apiRequest(`/users/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  });
}

export function deactivateUserRequest(id) {
  return apiRequest(`/users/${id}`, { method: 'DELETE' });
}
