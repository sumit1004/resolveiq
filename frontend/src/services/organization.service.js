import { apiRequest } from './api.js';

export function getMyOrganizationsRequest() {
  return apiRequest('/organizations/my');
}

export function getCurrentOrganizationRequest() {
  return apiRequest('/organizations/current');
}

export function createOrganizationRequest(payload) {
  return apiRequest('/organizations', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateOrganizationRequest(payload) {
  return apiRequest('/organizations/current', { method: 'PATCH', body: JSON.stringify(payload) });
}

export function getOrganizationMembersRequest() {
  return apiRequest('/organizations/current/members');
}

export function inviteOrganizationMemberRequest(payload) {
  return apiRequest('/organizations/current/invitations', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function revokeInvitationRequest(invitationId) {
  return apiRequest(`/organizations/current/invitations/${invitationId}`, { method: 'DELETE' });
}

export function updateMemberRoleRequest(userId, role) {
  return apiRequest(`/organizations/current/members/${userId}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role })
  });
}

export function removeMemberRequest(userId) {
  return apiRequest(`/organizations/current/members/${userId}`, { method: 'DELETE' });
}

export function getSubscriptionOverviewRequest() {
  return apiRequest('/billing/subscription');
}

export function initiatePlanChangeRequest(planTier) {
  return apiRequest('/billing/checkout', {
    method: 'POST',
    body: JSON.stringify({ planTier })
  });
}

export function cancelSubscriptionRequest() {
  return apiRequest('/billing/cancel', { method: 'POST' });
}
