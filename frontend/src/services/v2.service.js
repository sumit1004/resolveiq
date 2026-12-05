import { apiRequest } from './api.js';

export function getMyWorkRequest() {
  return apiRequest('/my-work');
}

export function listNotificationsRequest(unreadOnly = false) {
  return apiRequest(`/notifications${unreadOnly ? '?unreadOnly=true' : ''}`);
}

export function markNotificationReadRequest(id) {
  return apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
}

export function markAllNotificationsReadRequest() {
  return apiRequest('/notifications/mark-all-read', { method: 'POST' });
}

export function getPortalInfoRequest(orgSlug) {
  return apiRequest(`/portal/${encodeURIComponent(orgSlug)}/info`);
}

export function submitPortalComplaintRequest(orgSlug, formData) {
  return apiRequest(`/portal/${encodeURIComponent(orgSlug)}/complaints`, {
    method: 'POST',
    body: formData
  });
}

export function getPortalStatusRequest(token) {
  return apiRequest(`/portal/status/${encodeURIComponent(token)}`);
}
