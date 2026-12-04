import { apiRequest } from './api.js';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export function listAllEvidenceRequest() {
  return apiRequest('/evidence');
}

export function listCaseEvidenceRequest(caseId) {
  return apiRequest(`/cases/${caseId}/evidence`);
}

export function uploadCaseEvidenceRequest(caseId, file, documentType = '') {
  const formData = new FormData();
  formData.append('file', file);
  if (documentType) {
    formData.append('document_type', documentType);
  }
  return apiRequest(`/cases/${caseId}/evidence`, {
    method: 'POST',
    body: formData,
    timeoutMs: 30000
  });
}

export function getEvidenceDownloadUrl(evidenceId) {
  return `${API_BASE_URL}/evidence/${evidenceId}/download`;
}

export function archiveEvidenceRequest(evidenceId) {
  return apiRequest(`/evidence/${evidenceId}`, {
    method: 'DELETE'
  });
}
