import { apiRequest } from './api.js';

export function loginRequest({ email, password }) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

export function logoutRequest() {
  return apiRequest('/auth/logout', { method: 'POST' });
}

export function fetchSessionRequest() {
  return apiRequest('/auth/session');
}

export function fetchCurrentUserRequest() {
  return apiRequest('/auth/me');
}

export function changePasswordRequest({ currentPassword, newPassword }) {
  return apiRequest('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword })
  });
}
