import { apiRequest } from './api.js';

export function getCaseTriageRequest(caseId) {
  return apiRequest(`/cases/${caseId}/triage`);
}

export function runCaseTriageRequest(caseId, runType = 'initial') {
  return apiRequest(`/cases/${caseId}/triage`, {
    method: 'POST',
    body: JSON.stringify({ run_type: runType })
  });
}

export function getCaseInvestigationRequest(caseId) {
  return apiRequest(`/cases/${caseId}/investigation`);
}

export function runCaseInvestigationRequest(caseId, runType = 'initial') {
  return apiRequest(`/cases/${caseId}/investigate`, {
    method: 'POST',
    body: JSON.stringify({ run_type: runType })
  });
}

export function runFullWorkflowRequest(caseId, runType = 'initial') {
  return apiRequest(`/cases/${caseId}/run-workflow`, {
    method: 'POST',
    body: JSON.stringify({ run_type: runType })
  });
}

export function startAgentRunRequest({ case_id, agent_name, run_type = 'initial' }) {
  return apiRequest('/agents/runs', {
    method: 'POST',
    body: JSON.stringify({ case_id, agent_name, run_type })
  });
}

export function listAgentRunsRequest(params = {}) {
  const query = new URLSearchParams();
  if (params.case_id) query.set('case_id', params.case_id);
  if (params.agent_name) query.set('agent_name', params.agent_name);
  if (params.status) query.set('status', params.status);
  const qs = query.toString();
  return apiRequest(`/agents/runs${qs ? `?${qs}` : ''}`);
}

export function getAgentRunLogsRequest(runId) {
  return apiRequest(`/agents/runs/${runId}/logs`);
}

export function getCaseRcaRequest(caseId) {
  return apiRequest(`/cases/${caseId}/rca`);
}

export function runCaseRcaRequest(caseId, runType = 'initial') {
  return apiRequest(`/cases/${caseId}/rca`, {
    method: 'POST',
    body: JSON.stringify({ run_type: runType })
  });
}

export function listCaseRcaVersionsRequest(caseId) {
  return apiRequest(`/cases/${caseId}/rca/versions`);
}

export function getCaseRcaVersionRequest(caseId, version) {
  return apiRequest(`/cases/${caseId}/rca/versions/${version}`);
}

export function validateCaseRcaVersionRequest(caseId, version, runType = 'initial') {
  return apiRequest(`/cases/${caseId}/rca/${version}/validate`, {
    method: 'POST',
    body: JSON.stringify({ run_type: runType })
  });
}

export function getCaseRcaValidationRequest(caseId, version) {
  return apiRequest(`/cases/${caseId}/rca/${version}/validation`);
}

export function getCaseRcaValidationHistoryRequest(caseId, version) {
  return apiRequest(`/cases/${caseId}/rca/${version}/validation/history`);
}

export function reviewCaseRcaCauseRequest(
  caseId,
  version,
  causeId,
  { decision, justification, validation_version_id = null }
) {
  return apiRequest(`/cases/${caseId}/rca/${version}/causes/${causeId}/review`, {
    method: 'POST',
    body: JSON.stringify({ decision, justification, validation_version_id })
  });
}

export function generateActionPlanRequest(caseId, { rca_version, run_type = 'initial' } = {}) {
  return apiRequest(`/cases/${caseId}/action-plans/generate`, {
    method: 'POST',
    body: JSON.stringify({ rca_version, run_type })
  });
}

export function listCaseActionPlansRequest(caseId) {
  return apiRequest(`/cases/${caseId}/action-plans`);
}

export function getCaseActionPlanRequest(caseId, planId) {
  return apiRequest(`/cases/${caseId}/action-plans/${planId}`);
}

export function getCaseActionPlanVersionRequest(caseId, planId, version) {
  return apiRequest(`/cases/${caseId}/action-plans/${planId}/versions/${version}`);
}

export function submitActionPlanForApprovalRequest(caseId, planId) {
  return apiRequest(`/cases/${caseId}/action-plans/${planId}/submit-for-approval`, {
    method: 'POST',
    body: JSON.stringify({})
  });
}

export function reviewActionPlanRequest(caseId, planId, { decision, justification, plan_version }) {
  return apiRequest(`/cases/${caseId}/action-plans/${planId}/review`, {
    method: 'POST',
    body: JSON.stringify({ decision, justification, plan_version })
  });
}

export function reviewCorrectiveActionRequest(
  caseId,
  actionId,
  { decision, justification, plan_version }
) {
  return apiRequest(`/cases/${caseId}/actions/${actionId}/review`, {
    method: 'POST',
    body: JSON.stringify({ decision, justification, plan_version })
  });
}

export function getActionPlanApprovalHistoryRequest(caseId, planId) {
  return apiRequest(`/cases/${caseId}/action-plans/${planId}/approval-history`);
}

export function listCasePendingApprovalsRequest(caseId) {
  return apiRequest(`/cases/${caseId}/pending-approvals`);
}

export function assignActionRequest(caseId, actionId, { assigned_user_id, target_date, instructions }) {
  return apiRequest(`/cases/${caseId}/actions/${actionId}/assign`, {
    method: 'POST',
    body: JSON.stringify({ assigned_user_id, target_date, instructions })
  });
}

export function startActionRequest(caseId, actionId) {
  return apiRequest(`/cases/${caseId}/actions/${actionId}/start`, {
    method: 'POST',
    body: JSON.stringify({})
  });
}

export function addActionProgressRequest(caseId, actionId, { category, update_text, self_reported_pct }) {
  return apiRequest(`/cases/${caseId}/actions/${actionId}/progress`, {
    method: 'POST',
    body: JSON.stringify({ category, update_text, self_reported_pct })
  });
}

export function uploadActionCompletionEvidenceRequest(caseId, actionId, { file, description }) {
  const form = new FormData();
  form.append('file', file);
  form.append('description', description);
  return apiRequest(`/cases/${caseId}/actions/${actionId}/completion-evidence`, {
    method: 'POST',
    body: form
  });
}

export function submitActionForVerificationRequest(caseId, actionId, { notes } = {}) {
  return apiRequest(`/cases/${caseId}/actions/${actionId}/submit-verification`, {
    method: 'POST',
    body: JSON.stringify({ notes })
  });
}

export function verifyActionRequest(caseId, actionId, { result, verification_notes, missing_information = [] }) {
  return apiRequest(`/cases/${caseId}/actions/${actionId}/verification`, {
    method: 'POST',
    body: JSON.stringify({ result, verification_notes, missing_information })
  });
}

export function getActionExecutionDetailsRequest(caseId, actionId) {
  return apiRequest(`/cases/${caseId}/actions/${actionId}/execution`);
}

export function getCaseComplianceRequest(caseId) {
  return apiRequest(`/cases/${caseId}/compliance`);
}

export function getCaseEightDReportRequest(caseId) {
  return apiRequest(`/cases/${caseId}/8d-report`);
}

export function prepareCaseEightDReportRequest(caseId) {
  return apiRequest(`/cases/${caseId}/8d-report/prepare`, {
    method: 'POST',
    body: JSON.stringify({})
  });
}

export function closeCaseRequest(caseId, { closure_justification }) {
  return apiRequest(`/cases/${caseId}/close`, {
    method: 'POST',
    body: JSON.stringify({ closure_justification })
  });
}
