import { apiRequest } from './api.js';

export function listCasesRequest(params = {}) {
  const query = new URLSearchParams();
  if (params.search) query.set('search', params.search);
  if (params.status) query.set('status', params.status);
  if (params.severity) query.set('severity', params.severity);
  if (params.customer) query.set('customer', params.customer);
  if (params.supplier) query.set('supplier', params.supplier);
  if (params.fromDate) query.set('fromDate', params.fromDate);
  if (params.toDate) query.set('toDate', params.toDate);
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  return apiRequest(`/cases${qs ? `?${qs}` : ''}`);
}

export function getCaseByIdRequest(id) {
  return apiRequest(`/cases/${id}`);
}

export function createCaseRequest(payload) {
  return apiRequest('/cases', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateCaseRequest(id, payload) {
  return apiRequest(`/cases/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function assignCaseRequest(id, assignedTo) {
  return apiRequest(`/cases/${id}/assign`, {
    method: 'PATCH',
    body: JSON.stringify({ assigned_to: assignedTo })
  });
}

export function updateCaseStatusRequest(id, { status, reason = null }) {
  return apiRequest(`/cases/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason })
  });
}

export function listCaseLogsRequest(id) {
  return apiRequest(`/cases/${id}/logs`);
}
