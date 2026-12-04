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
const { createToolRegistry } = await import('../src/agents/tools/toolRegistry.js');
const { createAgentRunner } = await import('../src/agents/agentRunner.js');
const { createOrchestrator } = await import('../src/agents/orchestrator.js');
const { createAgentContextLoader } = await import('../src/agents/agentContext.js');
const { handleEvidenceUpload } = await import('../src/middleware/upload.js');
const { hashPassword } = await import('../src/utils/password.js');

function createApprovalTestDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const caseSequences = new Map();
  const evidenceFiles = new Map();
  const extractions = new Map();
  const chunks = [];
  const rcaVersions = [];
  const rcaCauseCandidates = [];
  const actionPlans = [];
  const actionPlanVersions = [];
  const correctiveActions = [];
  const actionEvidence = [];
  const actionVerifications = [];
  const approvalReviews = [];
  const agentRuns = new Map();
  const activities = [];
  let forceNextInsertFail = false;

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
    if (q.startsWith('SELECT current_value FROM case_sequences')) {
      return [[{ current_value: caseSequences.get(params[0]) || 1 }]];
    }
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
      return [c ? [{ ...c, owner_name: 'Owner', assignee_name: 'Assignee', creator_name: 'Creator' }] : []];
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
    if (q.startsWith('UPDATE evidence_files SET processing_status = \'processing\'')) return [{ affectedRows: 1 }];
    if (q.startsWith('UPDATE evidence_files SET processing_status = ?, parser_version = ?')) {
      const [status, parser_version, page_or_row_count, id] = params;
      const f = evidenceFiles.get(id);
      if (f) Object.assign(f, { processing_status: status, parser_version, page_or_row_count });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('DELETE FROM evidence_extractions')) return [{ affectedRows: 0 }];
    if (q.startsWith('INSERT INTO evidence_extractions')) {
      const [id, evidence_id, case_id, document_format, parser_version, extraction_status, total_pages, total_rows] = params;
      extractions.set(evidence_id, { id, evidence_id, case_id, document_format, parser_version, extraction_status, total_pages, total_rows, extracted_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('DELETE FROM evidence_extraction_chunks')) return [{ affectedRows: 0 }];
    if (q.startsWith('INSERT INTO evidence_extraction_chunks')) {
      const [id, extraction_id, evidence_id, case_id, reference_number, content_text, structured_json] = params;
      chunks.push({ id, extraction_id, evidence_id, case_id, chunk_type: q.includes("'page'") ? 'page' : 'row', reference_number, content_text, structured_json });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM evidence_extractions WHERE evidence_id = ?')) {
      const ext = extractions.get(params[0]);
      return [ext ? [ext] : []];
    }
    if (q.includes('FROM evidence_extraction_chunks WHERE evidence_id = ?')) return [chunks.filter((c) => c.evidence_id === params[0])];

    if (q.startsWith('SELECT * FROM investigation_versions WHERE case_id = ?')) return [[]];
    if (q.startsWith('SELECT * FROM evidence_findings WHERE case_id = ?')) return [[]];
    if (q.includes('FROM finding_sources fs')) return [[]];
    if (q.startsWith('SELECT * FROM evidence_requests WHERE case_id = ?')) return [[]];

    // RCA & Validation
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
    if (q.startsWith('SELECT * FROM action_plans WHERE case_id = ? AND rca_version_id = ?')) {
      return [actionPlans.filter((p) => p.case_id === params[0] && p.rca_version_id === params[1])];
    }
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
      if (p) { p.plan_status = 'pending_approval'; p.submitted_by = params[0]; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET plan_status = \'approved\'')) {
      const p = actionPlans.find((item) => item.id === params[0]);
      if (p) { p.plan_status = 'approved'; p.is_draft_only = false; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET plan_status = \'rejected\'')) {
      const p = actionPlans.find((item) => item.id === params[0]);
      if (p) p.plan_status = 'rejected';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET current_version_number = ?')) {
      const p = actionPlans.find((item) => item.id === params[1]);
      if (p) { p.current_version_number = params[0]; p.plan_status = 'draft'; p.is_draft_only = true; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET plan_status = ?, is_draft_only = ?')) {
      const p = actionPlans.find((item) => item.id === params[2]);
      if (p) { p.plan_status = params[0]; p.is_draft_only = params[1]; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_plan_versions')) {
      const isClone = q.includes('change_summary');
      actionPlanVersions.push({
        id: params[0], action_plan_id: params[1], case_id: params[2], rca_version_id: params[3],
        version_number: params[4], agent_run_id: isClone ? null : params[5],
        plan_status: isClone ? 'draft' : params[6],
        is_draft_only: isClone ? true : params[7],
        eligibility_json: isClone ? params[5] : params[8],
        plan_summary: isClone ? params[6] : params[9],
        missing_information_json: isClone ? params[7] : params[10],
        assumptions_json: isClone ? params[8] : params[11],
        limitations_json: isClone ? params[9] : params[12],
        change_summary: isClone ? params[10] : null,
        created_by: isClone ? params[11] : params[13],
        created_at: new Date()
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
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = \'rejected\'')) {
      const v = actionPlanVersions.find((item) => item.id === params[0]);
      if (v) v.plan_status = 'rejected';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = \'changes_requested\'')) {
      const v = actionPlanVersions.find((item) => item.id === params[0]);
      if (v) v.plan_status = 'changes_requested';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = ?, is_draft_only = ?')) {
      const v = actionPlanVersions.find((item) => item.id === params[2]);
      if (v) { v.plan_status = params[0]; v.is_draft_only = params[1]; }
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
        missing_evidence_json: params[17], limitations_json: params[18], created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = \'pending_approval\'')) {
      for (const a of correctiveActions) {
        if (a.plan_version_id === params[0] && a.status === 'draft') a.status = 'pending_approval';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = \'approved\'')) {
      for (const a of correctiveActions) {
        if (a.plan_version_id === params[0] && ['pending_approval', 'draft'].includes(a.status)) a.status = 'approved';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = \'rejected\'')) {
      for (const a of correctiveActions) {
        if (a.plan_version_id === params[0] && ['pending_approval', 'draft'].includes(a.status)) a.status = 'rejected';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = \'changes_requested\'')) {
      for (const a of correctiveActions) {
        if (a.plan_version_id === params[0] && ['pending_approval', 'draft'].includes(a.status)) a.status = 'changes_requested';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = ? WHERE id = ?')) {
      const a = correctiveActions.find((item) => item.id === params[1]);
      if (a) a.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_evidence')) {
      actionEvidence.push({
        id: params[0], action_id: params[1], case_id: params[2],
        stance: q.includes("'contradicting'") ? 'contradicting' : (params.length === 8 ? params[3] : 'supporting'),
        evidence_id: params.length === 8 ? params[4] : params[3],
        reference_type: params.length === 8 ? params[5] : params[4],
        reference_number: params.length === 8 ? params[6] : params[5],
        excerpt: params.length === 8 ? params[7] : params[6]
      });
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
      if (forceNextInsertFail) {
        forceNextInsertFail = false;
        throw new Error('Simulated DB write failure for rollback test');
      }
      const isAction = q.includes("'corrective_action'");
      approvalReviews.push({
        id: params[0],
        entity_type: isAction ? 'corrective_action' : 'action_plan',
        entity_id: params[1], case_id: params[2], action_plan_id: params[3],
        plan_version_number: params[4], reviewer_user_id: params[5], decision: params[6],
        justification: params[7], previous_status: params[8], new_status: params[9],
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM action_approval_reviews r')) {
      return [
        approvalReviews
          .filter((r) => r.action_plan_id === params[0] && r.case_id === params[1])
          .slice()
          .reverse()
          .map((r) => {
            const u = users.get(r.reviewer_user_id);
            return { ...r, reviewer_name: u?.full_name || null, reviewer_role: u?.role || null };
          })
      ];
    }
    if (q.startsWith('SELECT * FROM action_plans WHERE case_id = ? ORDER BY created_at DESC')) return [actionPlans.filter((p) => p.case_id === params[0])];
    if (q.startsWith('SELECT * FROM action_plans WHERE id = ? AND case_id = ?')) return [actionPlans.filter((p) => p.id === params[0] && p.case_id === params[1])];
    if (q.startsWith('SELECT * FROM action_plans WHERE id = ? FOR UPDATE')) return [actionPlans.filter((p) => p.id === params[0])];
    if (q.startsWith('SELECT id, action_plan_id, case_id, rca_version_id, version_number') && q.includes('FROM action_plan_versions')) {
      return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.case_id === params[1]).sort((a, b) => b.version_number - a.version_number)];
    }
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND case_id = ? AND version_number = ?')) {
      return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.case_id === params[1] && v.version_number === params[2])];
    }
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND version_number = ?')) {
      return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.version_number === params[1])];
    }
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE id = ?')) return [actionPlanVersions.filter((v) => v.id === params[0])];
    if (q.startsWith('SELECT * FROM corrective_actions WHERE id = ? AND case_id = ?')) return [correctiveActions.filter((a) => a.id === params[0] && a.case_id === params[1])];
    if (q.startsWith('SELECT id FROM corrective_actions WHERE plan_version_id = ?')) return [correctiveActions.filter((a) => a.plan_version_id === params[0]).map((a) => ({ id: a.id }))];
    if (q.startsWith('SELECT id, status FROM corrective_actions WHERE plan_version_id = ?')) return [correctiveActions.filter((a) => a.plan_version_id === params[0]).map((a) => ({ id: a.id, status: a.status }))];
    if (q.startsWith('SELECT * FROM corrective_actions WHERE plan_version_id = ?')) return [correctiveActions.filter((a) => a.plan_version_id === params[0])];
    if (q.startsWith('SELECT * FROM action_evidence WHERE action_id = ?')) return [actionEvidence.filter((e) => e.action_id === params[0])];
    if (q.startsWith('SELECT * FROM action_evidence WHERE action_id IN')) return [actionEvidence.filter((e) => params.includes(e.action_id))];
    if (q.startsWith('SELECT * FROM action_verifications WHERE action_id = ?')) return [actionVerifications.filter((v) => v.action_id === params[0])];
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

  // Transactional snapshot rollback support for rollback test
  return {
    users, cases, evidenceFiles, correctiveActions, actionPlans, actionPlanVersions, approvalReviews,
    setForceNextInsertFail(val) { forceNextInsertFail = val; },
    query: execute,
    async getConnection() {
      let snapshot = null;
      return {
        query: execute,
        async beginTransaction() {
          snapshot = {
            plans: structuredClone(actionPlans),
            versions: structuredClone(actionPlanVersions),
            actions: structuredClone(correctiveActions),
            reviews: structuredClone(approvalReviews)
          };
        },
        async commit() { snapshot = null; },
        async rollback() {
          if (snapshot) {
            actionPlans.splice(0, actionPlans.length, ...snapshot.plans);
            actionPlanVersions.splice(0, actionPlanVersions.length, ...snapshot.versions);
            correctiveActions.splice(0, correctiveActions.length, ...snapshot.actions);
            approvalReviews.splice(0, approvalReviews.length, ...snapshot.reviews);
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

describe('Phase 3D Human Approval & Governance System', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-approval-'));
    db = createApprovalTestDb();

    const pwHash = await hashPassword('Password@123');
    db.users.set('11111111-1111-4111-8111-111111111111', {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'QM Creator', email: 'qm1@resolveiq.local', password_hash: pwHash,
      role: 'quality_manager', department: 'Quality', designation: 'Quality Manager', status: 'active'
    });
    db.users.set('44444444-4444-4444-8444-444444444444', {
      id: '44444444-4444-4444-8444-444444444444',
      full_name: 'QM Approver', email: 'qm2@resolveiq.local', password_hash: pwHash,
      role: 'quality_manager', department: 'Quality', designation: 'Senior Quality Manager', status: 'active'
    });
    db.users.set('22222222-2222-4222-8222-222222222222', {
      id: '22222222-2222-4222-8222-222222222222',
      full_name: 'Production Manager', email: 'prod@resolveiq.local', password_hash: pwHash,
      role: 'production_manager', department: 'Production', designation: 'Production Manager', status: 'active'
    });
    db.users.set('33333333-3333-4333-8333-333333333333', {
      id: '33333333-3333-4333-8333-333333333333',
      full_name: 'Unassigned Inspector', email: 'insp@resolveiq.local', password_hash: pwHash,
      role: 'inspection_engineer', department: 'Inspection', designation: 'Inspection Engineer', status: 'active'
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
          const esc = parsedPrompt.eligibleCauses.find((c) => c.causeTrack === 'escape');
          return {
            text: JSON.stringify({
              planSummary: 'Draft CAPA plan for MB-204 governance testing.',
              eligibility: { eligible: true, reason: 'Eligible' },
              containmentRecommendations: [],
              correctiveActions: [
                {
                  sourceCauseId: occ.sourceCauseId,
                  causeTrack: 'occurrence',
                  actionType: 'corrective',
                  title: 'Adjust CNC boring offset',
                  description: 'Correct boring offset.',
                  causeRelationship: 'Removes occurrence cause.',
                  expectedOutcome: 'Bore within spec.',
                  priority: 'high',
                  suggestedOwnerRole: 'production_manager',
                  suggestedDurationDays: 3,
                  completionCriteria: 'First article within spec',
                  requiredEvidence: 'Setup sheet',
                  supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
                }
              ],
              preventiveActions: [],
              escapePreventionActions: [
                {
                  sourceCauseId: esc.sourceCauseId,
                  causeTrack: 'escape',
                  actionType: 'escape_prevention',
                  title: 'Enforce outgoing QC hold gate',
                  description: 'Block unverified lots.',
                  causeRelationship: 'Prevents escape.',
                  expectedOutcome: 'Zero escapes.',
                  priority: 'high',
                  suggestedOwnerRole: 'quality_manager',
                  suggestedDurationDays: 5,
                  completionCriteria: 'Checklist updated',
                  requiredEvidence: 'QC checklist',
                  supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
                }
              ],
              verificationPlan: []
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 200, outputTokens: 150 }
          };
        }

        return {
          text: JSON.stringify({
            analysisStatus: 'completed',
            problemStatement: 'MB-204 bore 10.24 mm.',
            summary: 'RCA candidates.',
            overallConfidence: 'medium',
            fiveWhys: [],
            fishbone: { Man: [], Machine: [], Method: [], Material: [], Measurement: [], Environment: [] },
            occurrenceCauses: [
              {
                title: 'Tooling offset drift', description: 'Offset drift.', reasoning: 'Evidence.',
                groundingType: 'inferred', confidence: 'medium', validationStatus: 'supported',
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }], contradictingEvidence: [], evidenceGaps: []
              }
            ],
            escapeCauses: [
              {
                title: 'QC release gate gap', description: 'QC gap.', reasoning: 'Evidence.',
                groundingType: 'inferred', confidence: 'medium', validationStatus: 'supported',
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }], contradictingEvidence: [], evidenceGaps: []
              }
            ]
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
        authRoutes: createAuthRoutes({
          authController: createAuthController(authService),
          requireAuth: authMw.requireAuth,
          loginLimiter: (_r, _s, n) => n()
        }),
        caseRoutes: createCaseRoutes({
          caseController: createCaseController(
            caseService, activityService, triageService, orchestrator,
            investigationService, rcaService, rcaValidationService, actionPlanService, actionApprovalService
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
    form.append('file', new Blob([buffer], { type: 'application/pdf' }), filename);
    const res = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
      method: 'POST',
      headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf },
      body: form
    });
    assert.equal(res.status, 201);
  }

  it('enforces full human approval governance, partial approval, revisions, self-approval ban, stale RCA, and rollback', async () => {
    const qmCreator = await loginAs('qm1@resolveiq.local');
    const qmApprover = await loginAs('qm2@resolveiq.local');
    const prod = await loginAs('prod@resolveiq.local');
    const insp = await loginAs('insp@resolveiq.local');

    const createRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qmCreator.cookie, 'x-csrf-token': qmCreator.csrf },
      body: JSON.stringify({
        title: 'MB-204 Governance Case', customer_name: 'Apex Auto', supplier_name: 'Precision Metalworks',
        part_number: 'MB-204', batch_number: 'B-204', defect_description: 'Bore 10.24 mm.',
        rejected_quantity: 120, severity: 'high'
      })
    });
    assert.equal(createRes.status, 201);
    const caseId = (await createRes.json()).data.case.id;
    await uploadDemoFile(qmCreator, caseId, 'complaint.pdf', 'complaint');

    // Generate RCA v1 and Draft Action Plan v1
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/rca`, { method: 'POST', headers: { Cookie: qmCreator.cookie, 'x-csrf-token': qmCreator.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 201);
    const planRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, { method: 'POST', headers: { Cookie: qmCreator.cookie, 'x-csrf-token': qmCreator.csrf, 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(planRes.status, 201);
    const plan1 = (await planRes.json()).data.plan;
    assert.equal(plan1.planStatus, 'draft');

    // Cannot review a draft plan before submission
    const prematureRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/review`, {
      method: 'POST',
      headers: { Cookie: qmApprover.cookie, 'x-csrf-token': qmApprover.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', justification: 'Trying to approve draft directly' })
    });
    assert.equal(prematureRes.status, 409);

    // Submit plan v1 for approval
    const submitRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/submit-for-approval`, {
      method: 'POST',
      headers: { Cookie: qmCreator.cookie, 'x-csrf-token': qmCreator.csrf, 'Content-Type': 'application/json' },
      body: '{}'
    });
    assert.equal(submitRes.status, 200);
    assert.equal((await submitRes.json()).data.plan.planStatus, 'pending_approval');

    // Pending approvals endpoint returns it for QM, 403 for unassigned inspector
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/pending-approvals`, { headers: { Cookie: insp.cookie } })).status, 403);
    const pendRes = await fetch(`${baseUrl}/cases/${caseId}/pending-approvals`, { headers: { Cookie: qmApprover.cookie } });
    assert.equal(pendRes.status, 200);
    assert.equal((await pendRes.json()).data.pendingPlans.length, 1);

    // Unauthorized role (production_manager) cannot approve
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/review`, {
        method: 'POST',
        headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approved', justification: 'Unauthorized approval attempt' })
      })).status,
      403
    );

    // Missing / short justification rejected
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/review`, {
        method: 'POST',
        headers: { Cookie: qmApprover.cookie, 'x-csrf-token': qmApprover.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'rejected', justification: 'short' })
      })).status,
      400
    );

    // Self-approval prohibited: creator (qmCreator) cannot approve own plan
    const selfAppRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/review`, {
      method: 'POST',
      headers: { Cookie: qmCreator.cookie, 'x-csrf-token': qmCreator.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', justification: 'Creator trying to self-approve' })
    });
    assert.equal(selfAppRes.status, 403);
    assert.equal((await selfAppRes.json()).error.code, 'SELF_APPROVAL_PROHIBITED');

    // Transaction rollback test: simulated DB error leaves plan in pending_approval
    db.setForceNextInsertFail(true);
    const rollbackRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/review`, {
      method: 'POST',
      headers: { Cookie: qmApprover.cookie, 'x-csrf-token': qmApprover.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', justification: 'Testing transaction rollback behavior' })
    });
    assert.equal(rollbackRes.status, 500);
    const afterRollback = (await (await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}`, { headers: { Cookie: qmApprover.cookie } })).json()).data.plan;
    assert.equal(afterRollback.planStatus, 'pending_approval');

    // Changes requested creates v2 draft revision and preserves v1
    const changesRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/review`, {
      method: 'POST',
      headers: { Cookie: qmApprover.cookie, 'x-csrf-token': qmApprover.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'changes_requested', justification: 'Clarify torque and offset check frequency before approval.' })
    });
    assert.equal(changesRes.status, 200);
    const afterChanges = (await changesRes.json()).data.plan;
    assert.equal(afterChanges.currentVersionNumber, 2);
    assert.equal(afterChanges.planStatus, 'draft');
    assert.equal(afterChanges.versions.length, 2);

    // Outdated plan version (v1) cannot be reviewed
    const outdatedVerRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/review`, {
      method: 'POST',
      headers: { Cookie: qmApprover.cookie, 'x-csrf-token': qmApprover.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', justification: 'Trying to approve old v1', plan_version: 1 })
    });
    assert.equal(outdatedVerRes.status, 409);
    assert.equal((await outdatedVerRes.json()).error.code, 'OUTDATED_PLAN_VERSION');

    // Resubmit v2 for approval, then test partial approval -> full approval
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/submit-for-approval`, { method: 'POST', headers: { Cookie: qmCreator.cookie, 'x-csrf-token': qmCreator.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);
    const v2Actions = (await (await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}`, { headers: { Cookie: qmApprover.cookie } })).json()).data.plan.latestVersion.actions;

    // Approve first action -> plan becomes partially_approved
    const act1Res = await fetch(`${baseUrl}/cases/${caseId}/actions/${v2Actions[0].id}/review`, {
      method: 'POST',
      headers: { Cookie: qmApprover.cookie, 'x-csrf-token': qmApprover.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', justification: 'CNC offset check action is well-grounded.' })
    });
    assert.equal(act1Res.status, 200);
    assert.equal((await act1Res.json()).data.plan.planStatus, 'partially_approved');

    // Duplicate approval on already-approved action rejected (409)
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/actions/${v2Actions[0].id}/review`, {
        method: 'POST',
        headers: { Cookie: qmApprover.cookie, 'x-csrf-token': qmApprover.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approved', justification: 'Duplicate approval attempt' })
      })).status,
      409
    );

    // Approve second action -> plan becomes approved
    const act2Res = await fetch(`${baseUrl}/cases/${caseId}/actions/${v2Actions[1].id}/review`, {
      method: 'POST',
      headers: { Cookie: qmApprover.cookie, 'x-csrf-token': qmApprover.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', justification: 'QC release gate action approved.' })
    });
    assert.equal(act2Res.status, 200);
    assert.equal((await act2Res.json()).data.plan.planStatus, 'approved');

    // Approval history persisted (changes_requested + 2 action approvals = 3 records)
    const histRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/approval-history`, {
      headers: { Cookie: qmApprover.cookie }
    });
    assert.equal(histRes.status, 200);
    assert.equal((await histRes.json()).data.history.length, 3);

    // Generate RCA v2 -> plan referencing RCA v1 is now flagged isRcaOutdated: true
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/rca`, { method: 'POST', headers: { Cookie: qmCreator.cookie, 'x-csrf-token': qmCreator.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 201);
    const stalePlanRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}`, { headers: { Cookie: qmApprover.cookie } });
    assert.equal((await stalePlanRes.json()).data.plan.isRcaOutdated, true);
  });
});
