import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.NODE_ENV = 'test';
process.env.PORT = '5000';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.DB_HOST = 'localhost';
process.env.DB_PORT = '3306';
process.env.DB_USER = 'test_user';
process.env.DB_PASSWORD = 'test_password_123';
process.env.DB_NAME = 'resolveiq_test';
process.env.SESSION_SECRET = 'test_session_secret_at_least_32_chars_long';
process.env.STORAGE_PATH = './storage';
process.env.MAX_UPLOAD_MB = '5';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEMO_DATA_DIR = path.resolve(__dirname, '../../demo-data');

const { createApp } = await import('../src/app.js');
const { createApiRoutes } = await import('../src/routes/index.js');
const { createAuthRoutes } = await import('../src/routes/authRoutes.js');
const { createCaseRoutes } = await import('../src/routes/caseRoutes.js');
const { createAuthController } = await import('../src/controllers/authController.js');
const { createCaseController } = await import('../src/controllers/caseController.js');
const { createEvidenceController } = await import('../src/controllers/evidenceController.js');
const { createAuthMiddleware } = await import('../src/middleware/auth.js');
const { createAuthService } = await import('../src/services/authService.js');
const { createSessionService } = await import('../src/services/sessionService.js');
const { createActivityService } = await import('../src/services/activityService.js');
const { createCaseService } = await import('../src/services/caseService.js');
const { createEvidenceService } = await import('../src/services/evidenceService.js');
const { createExtractionService } = await import('../src/services/extractionService.js');
const { createTriageService } = await import('../src/services/triageService.js');
const { createInvestigationService } = await import('../src/services/investigationService.js');
const { createRcaService } = await import('../src/services/rcaService.js');
const { createRcaValidationService } = await import('../src/services/rcaValidationService.js');
const { createActionPlanService } = await import('../src/services/actionPlanService.js');
const { createActionApprovalService } = await import('../src/services/actionApprovalService.js');
const { createActionExecutionService } = await import('../src/services/actionExecutionService.js');
const { createCompliance8dService } = await import('../src/services/compliance8dService.js');
const { createToolRegistry } = await import('../src/agents/tools/toolRegistry.js');
const { createAgentRunner } = await import('../src/agents/agentRunner.js');
const { createOrchestrator } = await import('../src/agents/orchestrator.js');
const { createAgentContextLoader } = await import('../src/agents/agentContext.js');
const { handleEvidenceUpload } = await import('../src/middleware/upload.js');
const { hashPassword } = await import('../src/utils/password.js');

function createExecutionTestDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const caseSequences = new Map();
  const evidenceFiles = new Map();
  const rcaVersions = [];
  const rcaCauseCandidates = [];
  const actionPlans = [];
  const actionPlanVersions = [];
  const correctiveActions = [];
  const actionEvidence = [];
  const actionVerifications = [];
  const approvalReviews = [];
  const assignmentHistory = [];
  const progressUpdates = [];
  const completionEvidence = [];
  const verificationRecords = [];
  const eightDReports = [];
  const agentRuns = new Map();
  const activities = [];
  let forceNextVerifyFail = false;

  async function execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.includes('FROM users WHERE email = ?')) {
      const u = Array.from(users.values()).find((item) => item.email === params[0]);
      return [u ? [u] : []];
    }
    if (q.includes('FROM users WHERE id = ?')) {
      const u = users.get(params[0]);
      return [u ? [u] : []];
    }
    if (q.startsWith('UPDATE users SET last_login_at')) return [{ affectedRows: 1 }];
    if (q.startsWith('INSERT INTO sessions')) {
      const [id, user_id, session_token_hash, csrf_token_hash, expires_at] = params;
      sessions.set(id, { id, user_id, session_token_hash, csrf_token_hash, expires_at, revoked_at: null });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM sessions s INNER JOIN users u')) {
      const s = Array.from(sessions.values()).find((item) => item.session_token_hash === params[0]);
      if (!s) return [[]];
      const u = users.get(s.user_id);
      return u
        ? [[{
            session_id: s.id, user_id: s.user_id, csrf_token_hash: s.csrf_token_hash,
            expires_at: s.expires_at, revoked_at: s.revoked_at, u_id: u.id,
            full_name: u.full_name, email: u.email, role: u.role, status: u.status
          }]]
        : [[]];
    }
    if (q.startsWith('UPDATE sessions') || q.startsWith('DELETE FROM sessions')) return [{ affectedRows: 1 }];

    if (q.startsWith('INSERT INTO case_sequences')) {
      const yr = params[0];
      caseSequences.set(yr, (caseSequences.get(yr) || 0) + 1);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT current_value FROM case_sequences')) return [[{ current_value: caseSequences.get(params[0]) || 1 }]];
    if (q.startsWith('INSERT INTO cases')) {
      const [
        id, case_number, customer_name, supplier_name, part_number, part_description,
        batch_number, defect_category, defect_description, rejected_quantity, inspected_quantity,
        measurement_value, measurement_unit, tolerance_min, tolerance_max,
        complaint_reference, complaint_date, response_deadline, severity, status,
        assigned_to, created_by, additional_notes
      ] = params;
      cases.set(id, {
        id, case_number, customer_name, supplier_name, part_number, part_description,
        batch_number, defect_category, defect_description, rejected_quantity, inspected_quantity,
        measurement_value, measurement_unit, tolerance_min, tolerance_max,
        complaint_reference, complaint_date, response_deadline, severity, status,
        assigned_to, created_by, additional_notes, created_at: new Date(), updated_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM cases c') && q.includes('WHERE c.id = ?')) {
      const c = cases.get(params[0]);
      return [c ? [{ ...c, owner_name: 'Owner', assignee_name: c.assigned_to ? 'Assignee' : null, creator_name: 'Creator' }] : []];
    }
    if (q.includes('FROM cases WHERE id = ?')) {
      const c = cases.get(params[0]);
      return [c ? [c] : []];
    }
    if (q.startsWith('UPDATE cases SET assigned_to = ?')) {
      const c = cases.get(params[1]);
      if (c) c.assigned_to = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE cases SET status = ?, updated_at')) {
      const c = cases.get(params[1]);
      if (c) c.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE cases SET status = ? WHERE id = ?')) {
      const c = cases.get(params[1]);
      if (c) c.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO case_activities')) {
      activities.push({ id: params[0], case_id: params[1], event_type: params[3] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT') && q.includes('FROM case_activities')) return [activities];

    // Evidence
    if (q.startsWith('SELECT id FROM evidence_files WHERE case_id = ? AND file_hash = ?')) {
      const e = Array.from(evidenceFiles.values()).find(
        (item) => item.case_id === params[0] && item.file_hash === params[1] && !item.archived_at
      );
      return [e ? [{ id: e.id }] : []];
    }
    if (q.startsWith('INSERT INTO evidence_files')) {
      const [id, case_id, original_filename, stored_filename, storage_path, mime_type, file_extension, file_size, file_hash, document_type, uploaded_by] = params;
      evidenceFiles.set(id, {
        id, case_id, original_filename, stored_filename, storage_path, mime_type, file_extension,
        file_size, file_hash, document_type, processing_status: 'uploaded', uploaded_by,
        archived_at: null, created_at: new Date(), updated_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT id, original_filename, document_type, processing_status FROM evidence_files')) {
      return [Array.from(evidenceFiles.values()).filter((f) => f.case_id === params[0] && !f.archived_at)];
    }
    if (q.includes('FROM evidence_files e') && q.includes('WHERE e.case_id = ?')) {
      return [Array.from(evidenceFiles.values()).filter((f) => f.case_id === params[0] && !f.archived_at)];
    }
    if (q.includes('FROM evidence_files e') && q.includes('WHERE e.id = ?')) {
      const f = evidenceFiles.get(params[0]);
      return [f && !f.archived_at ? [f] : []];
    }
    if (q.includes('FROM evidence_files WHERE id = ? AND archived_at IS NULL')) {
      const f = evidenceFiles.get(params[0]);
      return [f && !f.archived_at ? [f] : []];
    }
    if (q.startsWith('SELECT id FROM evidence_files WHERE id = ? AND case_id = ? AND archived_at IS NULL')) {
      const f = evidenceFiles.get(params[0]);
      return [f && f.case_id === params[1] && !f.archived_at ? [{ id: f.id }] : []];
    }
    if (q.startsWith('SELECT * FROM evidence_extractions WHERE evidence_id = ?')) return [[]];
    if (q.startsWith('SELECT * FROM investigation_versions WHERE case_id = ?')) return [[]];
    if (q.startsWith('SELECT * FROM evidence_findings WHERE case_id = ?')) return [[]];
    if (q.includes('FROM finding_sources fs')) return [[]];
    if (q.startsWith('SELECT * FROM evidence_requests WHERE case_id = ?')) return [[]];

    // RCA
    if (q.startsWith('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM rca_versions')) {
      return [[{ max_ver: rcaVersions.filter((v) => v.case_id === params[0]).reduce((m, v) => Math.max(m, v.version_number), 0) }]];
    }
    if (q.startsWith('INSERT INTO rca_versions')) {
      rcaVersions.push({
        id: params[0], case_id: params[1], investigation_version_id: params[2], agent_run_id: params[3],
        version_number: params[4], trigger_type: params[5], analysis_status: params[6],
        problem_statement: params[7], summary: params[8], overall_confidence: params[9],
        observed_facts_json: params[10], assumptions_json: params[11], missing_information_json: params[12],
        causal_paths_json: params[13], created_by: params[14], created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_cause_candidates')) {
      rcaCauseCandidates.push({
        id: params[0], rca_version_id: params[1], case_id: params[2], cause_track: params[3],
        title: params[4], description: params[5], reasoning: params[6], grounding_type: params[7],
        confidence: params[8], validation_status: params[9], supporting_evidence_json: params[10],
        contradicting_evidence_json: params[11], evidence_gaps_json: params[12]
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_evidence_references')) return [{ affectedRows: 1 }];
    if (q.startsWith('SELECT id, case_id, investigation_version_id, agent_run_id, version_number') && q.includes('FROM rca_versions')) {
      return [rcaVersions.filter((v) => v.case_id === params[0]).sort((a, b) => b.version_number - a.version_number)];
    }
    if (q.startsWith('SELECT * FROM rca_versions WHERE case_id = ? AND version_number = ?')) {
      const v = rcaVersions.find((item) => item.case_id === params[0] && item.version_number === params[1]);
      return [v ? [v] : []];
    }
    if (q.includes('FROM rca_five_whys WHERE rca_version_id = ?')) return [[]];
    if (q.includes('FROM rca_fishbone_causes WHERE rca_version_id = ?')) return [[]];
    if (q.includes('FROM rca_cause_candidates WHERE rca_version_id = ?')) return [rcaCauseCandidates.filter((c) => c.rca_version_id === params[0])];
    if (q.startsWith('SELECT * FROM rca_validation_versions WHERE rca_version_id = ?')) return [[]];
    if (q.includes('FROM rca_human_reviews r')) return [[]];

    // Action Plans & Approvals
    if (q.startsWith('SELECT * FROM action_plans WHERE case_id = ? AND rca_version_id = ?')) return [actionPlans.filter((p) => p.case_id === params[0] && p.rca_version_id === params[1])];
    if (q.startsWith('INSERT INTO action_plans')) {
      actionPlans.push({
        id: params[0], case_id: params[1], rca_version_id: params[2], rca_version_number: params[3],
        validation_version_id: params[4], current_version_number: params[5], plan_status: params[6],
        is_draft_only: params[7], eligibility_json: params[8], generation_summary: params[9],
        generated_by_agent: params[10], created_by: params[11], created_at: new Date(), updated_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET plan_status = \'pending_approval\'')) {
      const p = actionPlans.find((item) => item.id === params[1]);
      if (p) p.plan_status = 'pending_approval';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET plan_status = \'approved\'')) {
      const p = actionPlans.find((item) => item.id === params[0]);
      if (p) { p.plan_status = 'approved'; p.is_draft_only = false; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_plan_versions')) {
      actionPlanVersions.push({
        id: params[0], action_plan_id: params[1], case_id: params[2], rca_version_id: params[3],
        version_number: params[4], agent_run_id: params[5], plan_status: params[6], is_draft_only: params[7],
        eligibility_json: params[8], plan_summary: params[9], missing_information_json: params[10],
        assumptions_json: params[11], limitations_json: params[12], created_by: params[13], created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = \'pending_approval\'')) {
      const v = actionPlanVersions.find((item) => item.id === params[0]);
      if (v) v.plan_status = 'pending_approval';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = \'approved\'')) {
      const v = actionPlanVersions.find((item) => item.id === params[0]);
      if (v) { v.plan_status = 'approved'; v.is_draft_only = false; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO corrective_actions')) {
      correctiveActions.push({
        id: params[0], action_plan_id: params[1], plan_version_id: params[2], case_id: params[3],
        source_cause_id: params[4], cause_track: params[5], action_type: params[6], title: params[7],
        description: params[8], cause_relationship: params[9], expected_outcome: params[10],
        priority: params[11], suggested_owner_role: params[12], assigned_user_id: null,
        suggested_duration_days: params[13], target_date: null, completion_criteria: params[14],
        required_evidence: params[15], status: 'draft', evidence_backed_flag: params[16],
        missing_evidence_json: params[17], limitations_json: params[18],
        latest_progress_note: null, latest_progress_category: null, self_reported_progress_pct: null,
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = \'pending_approval\'')) {
      for (const a of correctiveActions) if (a.plan_version_id === params[0] && a.status === 'draft') a.status = 'pending_approval';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = \'approved\'')) {
      for (const a of correctiveActions) if (a.plan_version_id === params[0] && ['pending_approval', 'draft'].includes(a.status)) a.status = 'approved';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_evidence')) {
      actionEvidence.push({ id: params[0], action_id: params[1], evidence_id: params[3] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_verifications')) {
      actionVerifications.push({
        id: params[0], action_id: params[1], plan_version_id: params[2], case_id: params[3],
        verification_method: params[4], required_record: params[5], acceptance_criteria: params[6],
        observation_period_or_sample: params[7], verification_owner_role: params[8],
        failure_condition: params[9], escalation_recommendation: params[10]
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_approval_reviews')) {
      approvalReviews.push({ id: params[0], action_plan_id: params[3] });
      return [{ affectedRows: 1 }];
    }

    // Phase 3E Execution, Completion Evidence, Verification & 8D
    if (q.startsWith('UPDATE corrective_actions SET assigned_user_id = ?')) {
      const a = correctiveActions.find((item) => item.id === params[4]);
      if (a) {
        a.assigned_user_id = params[0];
        a.target_date = params[1];
        a.assignment_instructions = params[2];
        a.assigned_by = params[3];
        a.status = 'assigned';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_assignment_history')) {
      assignmentHistory.push({ id: params[0], action_id: params[1], new_user_id: params[4], target_date: params[5], created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = \'in_progress\', started_at')) {
      const a = correctiveActions.find((item) => item.id === params[0]);
      if (a) { a.status = 'in_progress'; a.latest_progress_note = 'Work started'; a.latest_progress_category = 'started'; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_progress_updates')) {
      const isStart = q.includes("'started'");
      progressUpdates.push({
        id: params[0], action_id: params[1], case_id: params[2],
        category: isStart ? 'started' : params[3],
        update_text: isStart ? 'Execution started by owner.' : params[4],
        self_reported_pct: isStart ? 0 : params[5],
        created_by: isStart ? params[3] : params[6],
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = ?, latest_progress_note = ?')) {
      const a = correctiveActions.find((item) => item.id === params[4]);
      if (a) {
        a.status = params[0];
        a.latest_progress_note = params[1];
        a.latest_progress_category = params[2];
        a.self_reported_progress_pct = params[3];
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_completion_evidence')) {
      completionEvidence.push({
        id: params[0], action_id: params[1], case_id: params[2],
        evidence_id: params[3], description: params[4], uploaded_by: params[5], created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT id FROM action_completion_evidence WHERE action_id = ?')) {
      return [completionEvidence.filter((e) => e.action_id === params[0]).map((e) => ({ id: e.id }))];
    }
    if (q.startsWith('SELECT action_id, evidence_id, description FROM action_completion_evidence WHERE case_id = ?')) {
      return [completionEvidence.filter((e) => e.case_id === params[0])];
    }
    if (q.startsWith('SELECT action_id FROM action_completion_evidence WHERE case_id = ?')) {
      return [completionEvidence.filter((e) => e.case_id === params[0])];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = \'submitted_for_verification\'')) {
      const a = correctiveActions.find((item) => item.id === params[1]);
      if (a) { a.status = 'submitted_for_verification'; a.latest_progress_category = 'ready_for_verification'; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_verification_records')) {
      if (forceNextVerifyFail) {
        forceNextVerifyFail = false;
        throw new Error('Simulated verification DB error');
      }
      verificationRecords.push({
        id: params[0], action_id: params[1], case_id: params[2], verification_result: params[3],
        verification_notes: params[4], missing_information_json: params[5], verified_by: params[6], created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = ?, verified_by =')) {
      const a = correctiveActions.find((item) => item.id === params[4]);
      if (a) a.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM action_assignment_history h')) return [assignmentHistory.filter((h) => h.action_id === params[0])];
    if (q.includes('FROM action_progress_updates p')) return [progressUpdates.filter((p) => p.action_id === params[0])];
    if (q.includes('FROM action_completion_evidence ace')) {
      return [
        completionEvidence
          .filter((e) => e.action_id === params[0])
          .map((e) => {
            const ef = evidenceFiles.get(e.evidence_id);
            return { ...e, original_filename: ef?.original_filename || 'file', file_extension: ef?.file_extension || 'pdf', file_size: ef?.file_size || 100 };
          })
      ];
    }
    if (q.includes('FROM action_verification_records vr')) return [verificationRecords.filter((v) => v.action_id === params[0])];
    if (q.startsWith('SELECT * FROM action_verifications WHERE action_id = ?')) return [actionVerifications.filter((v) => v.action_id === params[0])];

    if (q.startsWith('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM eight_d_reports')) {
      return [[{ max_ver: eightDReports.filter((r) => r.case_id === params[0]).reduce((m, r) => Math.max(m, r.version_number), 0) }]];
    }
    if (q.startsWith('INSERT INTO eight_d_reports')) {
      eightDReports.push({
        id: params[0], case_id: params[1], version_number: params[2], report_status: params[3],
        sections_json: params[4], incomplete_sections_json: params[5], prepared_by: params[6],
        approved_by: null, approved_at: null, created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE eight_d_reports SET report_status = \'approved\'')) {
      for (const r of eightDReports) if (r.case_id === params[1]) { r.report_status = 'approved'; r.approved_by = params[0]; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM eight_d_reports WHERE case_id = ?')) {
      return [eightDReports.filter((r) => r.case_id === params[0]).sort((a, b) => b.version_number - a.version_number)];
    }

    // Plan/Action reads
    if (q.startsWith('SELECT * FROM action_plans WHERE case_id = ? ORDER BY created_at DESC')) return [actionPlans.filter((p) => p.case_id === params[0])];
    if (q.startsWith('SELECT * FROM action_plans WHERE id = ? AND case_id = ?')) return [actionPlans.filter((p) => p.id === params[0] && p.case_id === params[1])];
    if (q.startsWith('SELECT id, action_plan_id, case_id, rca_version_id, version_number') && q.includes('FROM action_plan_versions')) {
      return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.case_id === params[1]).sort((a, b) => b.version_number - a.version_number)];
    }
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND case_id = ? AND version_number = ?')) {
      return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.case_id === params[1] && v.version_number === params[2])];
    }
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND version_number = ?')) {
      return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.version_number === params[1])];
    }
    if (q.startsWith('SELECT * FROM corrective_actions WHERE id = ? AND case_id = ?')) return [correctiveActions.filter((a) => a.id === params[0] && a.case_id === params[1])];
    if (q.startsWith('SELECT id FROM corrective_actions WHERE plan_version_id = ?')) return [correctiveActions.filter((a) => a.plan_version_id === params[0]).map((a) => ({ id: a.id }))];
    if (q.startsWith('SELECT * FROM corrective_actions WHERE plan_version_id = ?')) return [correctiveActions.filter((a) => a.plan_version_id === params[0])];
    if (q.startsWith('SELECT * FROM action_evidence WHERE action_id IN')) return [actionEvidence.filter((e) => params.includes(e.action_id))];
    if (q.startsWith('SELECT * FROM action_verifications WHERE plan_version_id = ?')) return [actionVerifications.filter((v) => v.plan_version_id === params[0])];

    // Agent runs
    if (q.includes('FROM agent_runs WHERE case_id = ? AND agent_name = ? AND status IN')) return [[]];
    if (q.startsWith('INSERT INTO agent_runs')) {
      agentRuns.set(params[0], { id: params[0], case_id: params[1], agent_name: params[2], run_type: params[3], status: 'running', created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE agent_runs SET status = ?, output_json')) {
      const r = agentRuns.get(params[params.length - 1]);
      if (r) { r.status = params[0]; r.output_json = params[1]; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO agent_logs')) return [{ affectedRows: 1 }];
    if (q.includes('FROM agent_runs r') && q.includes('WHERE r.id = ?')) {
      const r = agentRuns.get(params[0]);
      return [[{ ...r, output_json: typeof r.output_json === 'string' ? JSON.parse(r.output_json) : r.output_json, case_number: cases.get(r.case_id)?.case_number, triggered_by_name: 'QM' }]];
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  return {
    users, cases, evidenceFiles, correctiveActions, verificationRecords,
    setForceNextVerifyFail(val) { forceNextVerifyFail = val; },
    query: execute,
    async getConnection() {
      let snapshot = null;
      return {
        query: execute,
        async beginTransaction() {
          snapshot = {
            actions: structuredClone(correctiveActions),
            verifications: structuredClone(verificationRecords)
          };
        },
        async commit() { snapshot = null; },
        async rollback() {
          if (snapshot) {
            correctiveActions.splice(0, correctiveActions.length, ...snapshot.actions);
            verificationRecords.splice(0, verificationRecords.length, ...snapshot.verifications);
          }
        },
        release() {}
      };
    }
  };
}

function parseSetCookies(res) {
  const raw = res.headers.getSetCookie?.() || [];
  const jar = {};
  for (const cookieStr of raw) {
    const [pair] = cookieStr.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) jar[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return jar;
}

describe('Phase 3E Execution & Compliance Integration', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-exec-'));
    db = createExecutionTestDb();

    const pwHash = await hashPassword('Password@123');
    db.users.set('11111111-1111-4111-8111-111111111111', {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'QM Creator', email: 'qm1@resolveiq.local', password_hash: pwHash,
      role: 'quality_manager', department: 'Quality', designation: 'Quality Manager', status: 'active'
    });
    db.users.set('44444444-4444-4444-8444-444444444444', {
      id: '44444444-4444-4444-8444-444444444444',
      full_name: 'Admin Approver', email: 'admin@resolveiq.local', password_hash: pwHash,
      role: 'admin', department: 'Management', designation: 'Plant Admin', status: 'active'
    });
    db.users.set('22222222-2222-4222-8222-222222222222', {
      id: '22222222-2222-4222-8222-222222222222',
      full_name: 'Production Owner', email: 'prod@resolveiq.local', password_hash: pwHash,
      role: 'production_manager', department: 'Production', designation: 'Production Manager', status: 'active'
    });

    const sessionService = createSessionService(db);
    const authService = createAuthService(db, sessionService);
    const activityService = createActivityService(db);
    const caseService = createCaseService(db, activityService);
    const evidenceService = createEvidenceService(db, caseService, activityService, tempDir);
    const extractionService = createExtractionService(db, caseService, activityService);
    const triageService = createTriageService(db, caseService, activityService);
    const investigationService = createInvestigationService(db, caseService, activityService);
    const rcaService = createRcaService(db, caseService, activityService);
    const rcaValidationService = createRcaValidationService(db, caseService, rcaService, activityService);
    const actionPlanService = createActionPlanService(db, caseService, rcaService, rcaValidationService, activityService);
    const actionApprovalService = createActionApprovalService(db, caseService, actionPlanService, rcaService, activityService);
    const actionExecutionService = createActionExecutionService(db, caseService, evidenceService, activityService);
    const compliance8dService = createCompliance8dService(db, caseService, rcaService, actionPlanService, investigationService, activityService);
    const toolRegistry = createToolRegistry({
      caseService, evidenceService, extractionService, activityService, triageService, investigationService
    });
    const agentRunner = createAgentRunner(db, caseService);
    const contextLoader = createAgentContextLoader({ caseService, evidenceService });

    const mockProvider = {
      isConfigured: () => true,
      getDefaultModel: () => 'gemini-3.5-flash-lite',
      async generateStructuredContent({ prompt, systemInstruction }) {
        const ev0 = [...db.evidenceFiles.keys()][0];
        if (systemInstruction.includes('Action Planner')) {
          const payloadStart = prompt.indexOf('{');
          const parsedPrompt = JSON.parse(prompt.slice(payloadStart, prompt.indexOf('\n<untrusted_document_data>')));
          const occ = parsedPrompt.eligibleCauses.find((c) => c.causeTrack === 'occurrence');
          return {
            text: JSON.stringify({
              planSummary: 'MB-204 Execution CAPA Plan',
              eligibility: { eligible: true, reason: 'Eligible' },
              containmentRecommendations: [
                {
                  sourceCauseId: occ.sourceCauseId, causeTrack: 'occurrence', actionType: 'containment',
                  title: '100% Containment Inspection', description: 'Inspect stock.',
                  causeRelationship: 'Contain defect.', expectedOutcome: 'Zero escape.',
                  priority: 'high', suggestedOwnerRole: 'production_manager', suggestedDurationDays: 2,
                  completionCriteria: 'All stock inspected', requiredEvidence: 'Inspection log',
                  supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
                }
              ],
              correctiveActions: [
                {
                  sourceCauseId: occ.sourceCauseId, causeTrack: 'occurrence', actionType: 'corrective',
                  title: 'Correct CNC Offset', description: 'Reset offset.',
                  causeRelationship: 'Remove cause.', expectedOutcome: 'Within spec.',
                  priority: 'high', suggestedOwnerRole: 'production_manager', suggestedDurationDays: 3,
                  completionCriteria: 'First article pass', requiredEvidence: 'Setup sheet',
                  supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
                }
              ],
              preventiveActions: [
                {
                  sourceCauseId: occ.sourceCauseId, causeTrack: 'occurrence', actionType: 'preventive',
                  title: 'Update CNC Work Instruction', description: 'Add mid-batch check.',
                  causeRelationship: 'Prevent recurrence.', expectedOutcome: 'Sustained control.',
                  priority: 'medium', suggestedOwnerRole: 'production_manager', suggestedDurationDays: 7,
                  completionCriteria: 'WI released', requiredEvidence: 'WI PDF',
                  supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
                }
              ],
              escapePreventionActions: [],
              verificationPlan: []
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 200, outputTokens: 150 }
          };
        }
        return {
          text: JSON.stringify({
            analysisStatus: 'completed', problemStatement: 'MB-204 bore.', summary: 'RCA.', overallConfidence: 'medium',
            fiveWhys: [], fishbone: { Man: [], Machine: [], Method: [], Material: [], Measurement: [], Environment: [] },
            occurrenceCauses: [{ title: 'Offset drift', description: 'Drift.', reasoning: 'Data.', groundingType: 'inferred', confidence: 'medium', validationStatus: 'supported', supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }], contradictingEvidence: [], evidenceGaps: [] }],
            escapeCauses: []
          }),
          modelName: 'gemini-3.5-flash-lite',
          usage: { inputTokens: 150, outputTokens: 100 }
        };
      }
    };

    const orchestrator = createOrchestrator({
      agentRunner, contextLoader, provider: mockProvider, toolRegistry,
      caseService, evidenceService, extractionService, investigationService,
      rcaService, rcaValidationService, actionPlanService
    });

    const authMw = createAuthMiddleware(sessionService);
    const app = createApp({
      customApiRoutes: createApiRoutes({
        authRoutes: createAuthRoutes({ authController: createAuthController(authService), requireAuth: authMw.requireAuth, loginLimiter: (_r, _s, n) => n() }),
        caseRoutes: createCaseRoutes({
          caseController: createCaseController(
            caseService, activityService, triageService, orchestrator,
            investigationService, rcaService, rcaValidationService, actionPlanService,
            actionApprovalService, actionExecutionService, compliance8dService
          ),
          evidenceController: createEvidenceController(evidenceService, extractionService),
          requireAuth: authMw.requireAuth,
          requirePermission: authMw.requirePermission,
          uploadMiddleware: handleEvidenceUpload
        })
      })
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
  });

  async function loginAs(email) {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Password@123' })
    });
    const jar = parseSetCookies(res);
    return { cookie: `resolveiq_session=${jar.resolveiq_session}`, csrf: jar.resolveiq_csrf };
  }

  async function uploadDemoFile(auth, caseId, filename, docType) {
    const buffer = await fs.readFile(path.join(DEMO_DATA_DIR, filename));
    const form = new FormData();
    form.append('document_type', docType);
    form.append('file', new Blob([buffer], { type: filename.endsWith('.pdf') ? 'application/pdf' : 'text/csv' }), filename);
    const res = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
      method: 'POST',
      headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf },
      body: form
    });
    assert.equal(res.status, 201);
  }

  it('executes full CAPA lifecycle, evidence, verification, overdue detection, 8D report, and closure gates', async () => {
    const qm = await loginAs('qm1@resolveiq.local');
    const admin = await loginAs('admin@resolveiq.local');
    const prod = await loginAs('prod@resolveiq.local');

    const createRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({
        title: 'MB-204 Execution Case', customer_name: 'Apex Auto', supplier_name: 'Precision Metalworks',
        part_number: 'MB-204', batch_number: 'B-204', defect_description: 'Bore 10.24 mm.',
        rejected_quantity: 120, severity: 'high'
      })
    });
    const caseId = (await createRes.json()).data.case.id;
    await fetch(`${baseUrl}/cases/${caseId}/assign`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({ assigned_to: '22222222-2222-4222-8222-222222222222' })
    });
    await uploadDemoFile(qm, caseId, 'complaint.pdf', 'complaint');

    // Generate RCA + Draft Plan
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/rca`, { method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 201);
    const plan = (await (await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, { method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' }, body: '{}' })).json()).data.plan;
    const draftActions = plan.latestVersion.actions;

    // 1. Draft action CANNOT be assigned (only approved actions can be assigned)
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/assign`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigned_user_id: '22222222-2222-4222-8222-222222222222' })
      })).status,
      409
    );

    // Submit & Admin approves plan
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan.id}/submit-for-approval`, { method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan.id}/review`, { method: 'POST', headers: { Cookie: admin.cookie, 'x-csrf-token': admin.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'approved', justification: 'Approved by plant admin for execution.' }) })).status, 200);

    // 2. Unauthorized assignment fails (production_manager -> 403), nonexistent user fails (400)
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/assign`, {
        method: 'POST',
        headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigned_user_id: '22222222-2222-4222-8222-222222222222' })
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/assign`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigned_user_id: '99999999-9999-4999-8999-999999999999' })
      })).status,
      400
    );

    // Assign all 3 actions to Production Owner (first one with past target_date to test overdue detection!)
    for (let i = 0; i < draftActions.length; i += 1) {
      const targetDate = i === 0 ? '2020-01-01' : '2030-01-01';
      const aRes = await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[i].id}/assign`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigned_user_id: '22222222-2222-4222-8222-222222222222', target_date: targetDate })
      });
      assert.equal(aRes.status, 200);
    }

    // Overdue detected in compliance summary
    const comp1 = (await (await fetch(`${baseUrl}/cases/${caseId}/compliance`, { headers: { Cookie: qm.cookie } })).json()).data.compliance;
    assert.equal(comp1.overdueCount, 1);

    // Invalid state transition: verify before start/submit -> 409
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/verification`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ result: 'passed', verification_notes: 'Premature verify' })
      })).status,
      409
    );

    // Start, post progress, upload completion evidence (does NOT mark complete!), submit for verification
    for (const act of draftActions) {
      assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/start`, { method: 'POST', headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);
      assert.equal(
        (await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/progress`, {
          method: 'POST',
          headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' },
          body: JSON.stringify({ category: 'progress', update_text: 'Executing on CNC line 2', self_reported_pct: 80 })
        })).status,
        201
      );

      // Attach completion evidence (unique file content per action to avoid duplicate-file hash rejection)
      const buf = Buffer.from(`batch,action_id,bore_mm\nB-204,${act.id},10.02\n`);
      const form = new FormData();
      form.append('description', 'Completed inspection verification sheet');
      form.append('file', new Blob([buf], { type: 'text/csv' }), `inspection-${act.id}.csv`);
      const evRes = await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/completion-evidence`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
        body: form
      });
      assert.equal(evRes.status, 201, JSON.stringify(await evRes.clone().json()));
      // Uploading evidence does NOT mark action complete
      assert.equal((await evRes.json()).data.action.status, 'in_progress');

      assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/submit-verification`, { method: 'POST', headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);
    }

    // Unauthorized role (admin lacks actions.verify) -> 403
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/verification`, {
        method: 'POST',
        headers: { Cookie: admin.cookie, 'x-csrf-token': admin.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ result: 'passed', verification_notes: 'Admin lacks verify permission' })
      })).status,
      403
    );

    // Failed verification requires justification (400 if short)
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/verification`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ result: 'failed', verification_notes: 'short' })
      })).status,
      400
    );

    // Inconclusive requires missing_information (400 if empty)
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/verification`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ result: 'inconclusive', verification_notes: 'Need calibration sheet', missing_information: [] })
      })).status,
      400
    );

    // Transaction rollback test on verification
    db.setForceNextVerifyFail(true);
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/verification`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ result: 'passed', verification_notes: 'Rollback test verification' })
      })).status,
      500
    );
    const execCheck = (await (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/execution`, { headers: { Cookie: qm.cookie } })).json()).data;
    assert.equal(execCheck.action.status, 'submitted_for_verification');

    // Verify first action as failed -> case CANNOT close
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/verification`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ result: 'failed', verification_notes: 'Containment log missing batch B-204 count.' })
      })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/close`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ closure_justification: 'Attempt closure with failed verification' })
      })).status,
      409
    );

    // Rework first action -> resubmit -> verify all 3 actions as passed
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/progress`, {
        method: 'POST',
        headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: 'progress', update_text: 'Recounted B-204 stock.' })
      })).status,
      201
    );
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${draftActions[0].id}/submit-verification`, { method: 'POST', headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);

    for (const act of draftActions) {
      assert.equal(
        (await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/verification`, {
          method: 'POST',
          headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
          body: JSON.stringify({ result: 'passed', verification_notes: 'Effectiveness verified against submitted records.' })
        })).status,
        200
      );
    }

    // Prepare 8D draft -> D0-D7 complete, D8 incomplete until human closure
    const repRes = await fetch(`${baseUrl}/cases/${caseId}/8d-report/prepare`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: '{}'
    });
    assert.equal(repRes.status, 201);
    const report = (await repRes.json()).data.report;
    assert.deepEqual(report.incompleteSections, ['D8']);

    // Unauthorized role (prod) cannot close case (403); QM closes case (200)
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/close`, {
        method: 'POST',
        headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ closure_justification: 'Unauthorized closure attempt' })
      })).status,
      403
    );

    const closeRes = await fetch(`${baseUrl}/cases/${caseId}/close`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ closure_justification: 'All CAPA actions verified and 8D report approved.' })
    });
    assert.equal(closeRes.status, 200);
    assert.equal((await closeRes.json()).data.case.status, 'closed');
  });
});
