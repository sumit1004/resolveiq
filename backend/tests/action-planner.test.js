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
const { createToolRegistry } = await import('../src/agents/tools/toolRegistry.js');
const { createAgentRunner } = await import('../src/agents/agentRunner.js');
const { createOrchestrator } = await import('../src/agents/orchestrator.js');
const { createAgentContextLoader } = await import('../src/agents/agentContext.js');
const { categorizeProviderError } = await import('../src/agents/providers/geminiProvider.js');
const { handleEvidenceUpload } = await import('../src/middleware/upload.js');
const { hashPassword } = await import('../src/utils/password.js');

function createActionPlannerTestDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const caseSequences = new Map();
  const evidenceFiles = new Map();
  const extractions = new Map();
  const chunks = [];
  const rcaVersions = [];
  const rcaFiveWhys = [];
  const rcaFishboneCauses = [];
  const rcaCauseCandidates = [];
  const validationVersions = [];
  const candidateValidations = [];
  const humanReviews = [];
  const actionPlans = [];
  const actionPlanVersions = [];
  const correctiveActions = [];
  const actionEvidence = [];
  const actionVerifications = [];
  const agentRuns = new Map();
  const activities = [];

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

    // Investigation (empty for isolated planner tests)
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
    if (q.includes('FROM rca_five_whys WHERE rca_version_id = ?')) return [rcaFiveWhys];
    if (q.includes('FROM rca_fishbone_causes WHERE rca_version_id = ?')) return [rcaFishboneCauses];
    if (q.includes('FROM rca_cause_candidates WHERE rca_version_id = ?')) return [rcaCauseCandidates.filter((c) => c.rca_version_id === params[0])];
    if (q.startsWith('SELECT * FROM rca_validation_versions WHERE rca_version_id = ?')) {
      return [validationVersions.filter((v) => v.rca_version_id === params[0]).sort((a, b) => b.validation_version_number - a.validation_version_number)];
    }
    if (q.startsWith('SELECT * FROM rca_candidate_validations WHERE validation_version_id = ?')) {
      return [candidateValidations.filter((c) => c.validation_version_id === params[0])];
    }
    if (q.includes('FROM rca_human_reviews r')) {
      return [humanReviews.filter((r) => r.rca_version_id === params[0])];
    }

    // Action Plans (Phase 3C)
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
    if (q.startsWith('UPDATE action_plans SET validation_version_id = ?')) {
      const p = actionPlans.find((item) => item.id === params[6]);
      if (p) {
        p.validation_version_id = params[0];
        p.current_version_number = params[1];
        p.plan_status = params[2];
        p.is_draft_only = params[3];
        p.eligibility_json = params[4];
        p.generation_summary = params[5];
      }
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
    if (q.startsWith('INSERT INTO action_evidence')) {
      actionEvidence.push({
        id: params[0], action_id: params[1], case_id: params[2],
        stance: q.includes("'contradicting'") ? 'contradicting' : 'supporting',
        evidence_id: params[3], reference_type: params[4], reference_number: params[5], excerpt: params[6]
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
    if (q.startsWith('SELECT * FROM action_plans WHERE case_id = ? ORDER BY created_at DESC')) {
      return [actionPlans.filter((p) => p.case_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM action_plans WHERE id = ? AND case_id = ?')) {
      return [actionPlans.filter((p) => p.id === params[0] && p.case_id === params[1])];
    }
    if (q.startsWith('SELECT id, action_plan_id, case_id, rca_version_id, version_number') && q.includes('FROM action_plan_versions')) {
      return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.case_id === params[1]).sort((a, b) => b.version_number - a.version_number)];
    }
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND case_id = ? AND version_number = ?')) {
      return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.case_id === params[1] && v.version_number === params[2])];
    }
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND version_number = ?')) {
      return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.version_number === params[1])];
    }
    if (q.startsWith('SELECT * FROM corrective_actions WHERE plan_version_id = ?')) {
      return [correctiveActions.filter((a) => a.plan_version_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM action_evidence WHERE action_id IN')) {
      return [actionEvidence.filter((e) => params.includes(e.action_id))];
    }
    if (q.startsWith('SELECT * FROM action_verifications WHERE plan_version_id = ?')) {
      return [actionVerifications.filter((v) => v.plan_version_id === params[0])];
    }

    // Agent runs
    if (q.includes('FROM agent_runs WHERE case_id = ? AND agent_name = ? AND status IN')) {
      const active = Array.from(agentRuns.values()).find(
        (r) => r.case_id === params[0] && r.agent_name === params[1] && ['queued', 'running'].includes(r.status)
      );
      return [active ? [{ id: active.id }] : []];
    }
    if (q.startsWith('INSERT INTO agent_runs')) {
      agentRuns.set(params[0], { id: params[0], case_id: params[1], agent_name: params[2], run_type: params[3], status: 'running', created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE agent_runs SET status = ?, output_json')) {
      const r = agentRuns.get(params[params.length - 1]);
      if (r) { r.status = params[0]; r.output_json = params[1]; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE agent_runs SET status = ?, error_code')) {
      const r = agentRuns.get(params[params.length - 1]);
      if (r) r.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO agent_logs')) return [{ affectedRows: 1 }];
    if (q.includes('FROM agent_runs r') && q.includes('WHERE r.id = ?')) {
      const r = agentRuns.get(params[0]);
      if (!r) return [[]];
      return [[{ ...r, output_json: typeof r.output_json === 'string' ? JSON.parse(r.output_json) : r.output_json, case_number: cases.get(r.case_id)?.case_number, triggered_by_name: 'QM' }]];
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  return {
    users, cases, evidenceFiles, rcaVersions, validationVersions, candidateValidations, humanReviews, actionPlanVersions,
    query: execute,
    async getConnection() {
      return { query: execute, async beginTransaction() {}, async commit() {}, async rollback() {}, release() {} };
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

describe('Phase 3C Corrective & Preventive Action Planner', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;
  let plannerMode = 'valid_draft';

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-action-plan-'));
    db = createActionPlannerTestDb();

    const pwHash = await hashPassword('Password@123');
    db.users.set('11111111-1111-4111-8111-111111111111', {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'Quality Manager', email: 'qm@resolveiq.local', password_hash: pwHash,
      role: 'quality_manager', department: 'Quality', designation: 'Quality Manager', status: 'active'
    });
    db.users.set('22222222-2222-4222-8222-222222222222', {
      id: '22222222-2222-4222-8222-222222222222',
      full_name: 'Production Manager', email: 'prod@resolveiq.local', password_hash: pwHash,
      role: 'production_manager', department: 'Production', designation: 'Production Manager', status: 'active'
    });
    db.users.set('33333333-3333-4333-8333-333333333333', {
      id: '33333333-3333-4333-8333-333333333333',
      full_name: 'Inspection Engineer', email: 'inspector@resolveiq.local', password_hash: pwHash,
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
    const actionPlanService = createActionPlanService(
      db, caseService, rcaService, rcaValidationService, activityService
    );
    const toolRegistry = createToolRegistry({
      caseService, evidenceService, extractionService, activityService, triageService, investigationService
    });
    const agentRunner = createAgentRunner(db, caseService);
    const contextLoader = createAgentContextLoader({ caseService, evidenceService });

    const mockProvider = {
      isConfigured: () => true,
      getDefaultModel: () => 'gemini-3.5-flash-lite',
      async generateStructuredContent({ prompt, systemInstruction }) {
        const evidenceIds = [...db.evidenceFiles.keys()];
        const ev0 = evidenceIds[0];
        const ev1 = evidenceIds[1] || ev0;

        if (systemInstruction.includes('Action Planner')) {
          if (plannerMode === 'rate_limit') {
            throw categorizeProviderError({ status: 429, message: 'rate limit' });
          }

          const payloadStart = prompt.indexOf('{');
          const parsedPrompt = JSON.parse(prompt.slice(payloadStart, prompt.indexOf('\n<untrusted_document_data>')));
          const eligibleCauses = parsedPrompt.eligibleCauses || [];
          const occ = eligibleCauses.find((c) => c.causeTrack === 'occurrence');
          const esc = eligibleCauses.find((c) => c.causeTrack === 'escape');

          if (plannerMode === 'invalid_evidence_ref') {
            return {
              text: JSON.stringify({
                planSummary: 'Invalid evidence ref test',
                eligibility: { eligible: true, reason: 'Eligible' },
                containmentRecommendations: [
                  {
                    sourceCauseId: occ.sourceCauseId,
                    causeTrack: 'occurrence',
                    actionType: 'containment',
                    title: 'Quarantine Batch B-204',
                    description: 'Recommend holding B-204 stock.',
                    causeRelationship: 'Linked to occurrence',
                    expectedOutcome: 'Prevent further dispatch',
                    priority: 'high',
                    suggestedOwnerRole: 'quality_manager',
                    suggestedDurationDays: 2,
                    completionCriteria: '100% inventory segregated',
                    requiredEvidence: 'Quarantine tag log',
                    supportingEvidence: [{ evidenceId: '99999999-9999-4999-8999-999999999999', referenceType: 'document' }]
                  }
                ],
                correctiveActions: [],
                preventiveActions: [],
                escapePreventionActions: [],
                verificationPlan: []
              }),
              modelName: 'gemini-3.5-flash-lite',
              usage: { inputTokens: 100, outputTokens: 50 }
            };
          }

          if (plannerMode === 'invalid_cause_ref') {
            return {
              text: JSON.stringify({
                planSummary: 'Invalid cause ref test',
                eligibility: { eligible: true, reason: 'Eligible' },
                containmentRecommendations: [
                  {
                    sourceCauseId: '88888888-8888-4888-8888-888888888888',
                    causeTrack: 'occurrence',
                    actionType: 'containment',
                    title: 'Fake cause action',
                    description: 'Should fail backend check.',
                    causeRelationship: 'Fake',
                    expectedOutcome: 'None',
                    priority: 'medium',
                    suggestedOwnerRole: 'quality_manager',
                    completionCriteria: 'None',
                    requiredEvidence: 'None',
                    supportingEvidence: []
                  }
                ],
                correctiveActions: [],
                preventiveActions: [],
                escapePreventionActions: [],
                verificationPlan: []
              }),
              modelName: 'gemini-3.5-flash-lite',
              usage: { inputTokens: 100, outputTokens: 50 }
            };
          }

          if (plannerMode === 'track_mismatch') {
            return {
              text: JSON.stringify({
                planSummary: 'Track mismatch test',
                eligibility: { eligible: true, reason: 'Eligible' },
                containmentRecommendations: [],
                correctiveActions: [],
                preventiveActions: [],
                escapePreventionActions: [
                  {
                    sourceCauseId: occ.sourceCauseId,
                    causeTrack: 'escape',
                    actionType: 'escape_prevention',
                    title: 'Mismatch track',
                    description: 'Uses occurrence causeId on escape track.',
                    causeRelationship: 'Mismatch',
                    expectedOutcome: 'Rejected',
                    priority: 'medium',
                    suggestedOwnerRole: 'inspection_engineer',
                    completionCriteria: 'N/A',
                    requiredEvidence: 'N/A',
                    supportingEvidence: []
                  }
                ],
                verificationPlan: []
              }),
              modelName: 'gemini-3.5-flash-lite',
              usage: { inputTokens: 100, outputTokens: 50 }
            };
          }

          return {
            text: JSON.stringify({
              planSummary: 'Draft CAPA plan for MB-204 Batch B-204 bore deviation (occurrence & escape separated).',
              eligibility: { eligible: true, reason: 'Supported causes eligible for draft planning.' },
              containmentRecommendations: [
                {
                  sourceCauseId: occ.sourceCauseId,
                  causeTrack: 'occurrence',
                  actionType: 'containment',
                  title: 'Recommend 100% containment inspection of Batch B-204 stock',
                  description: 'Segregate remaining Batch B-204 brackets and verify bore diameter.',
                  causeRelationship: 'Addresses immediate risk from B-204 oversize bore.',
                  expectedOutcome: 'Zero unverified B-204 parts shipped.',
                  priority: 'critical',
                  suggestedOwnerRole: 'inspection_engineer',
                  suggestedDurationDays: 2,
                  completionCriteria: 'All B-204 inventory inspected against 10.00 +/- 0.10 mm.',
                  requiredEvidence: 'Containment inspection log',
                  supportingEvidence: [{ evidenceId: ev0, referenceType: 'document', excerpt: '10.24 mm' }]
                }
              ],
              correctiveActions: [
                {
                  sourceCauseId: occ.sourceCauseId,
                  causeTrack: 'occurrence',
                  actionType: 'corrective',
                  title: 'Verify and adjust CNC boring bar offset and tooling wear',
                  description: 'Inspect boring bar and reset CNC station offset.',
                  causeRelationship: 'Eliminates production occurrence cause.',
                  expectedOutcome: 'Bore diameter returns within 10.00 +/- 0.10 mm.',
                  priority: 'high',
                  suggestedOwnerRole: 'production_manager',
                  suggestedDurationDays: 5,
                  completionCriteria: 'First-article measurement within specification.',
                  requiredEvidence: 'Tooling inspection and setup sheet',
                  supportingEvidence: [{ evidenceId: ev1, referenceType: 'document' }]
                }
              ],
              preventiveActions: [
                {
                  sourceCauseId: occ.sourceCauseId,
                  causeTrack: 'occurrence',
                  actionType: 'preventive',
                  title: 'Add mid-batch tool-wear check to CNC work instruction',
                  description: 'Update work instruction for similar bracket lines.',
                  causeRelationship: 'Prevents recurrence on related CNC boring operations.',
                  expectedOutcome: 'Early detection of tool offset drift.',
                  priority: 'medium',
                  suggestedOwnerRole: 'production_manager',
                  suggestedDurationDays: 14,
                  completionCriteria: 'Updated work instruction released and operators briefed.',
                  requiredEvidence: 'Controlled work instruction revision',
                  supportingEvidence: [{ evidenceId: ev1, referenceType: 'document' }]
                }
              ],
              escapePreventionActions: [
                {
                  sourceCauseId: esc.sourceCauseId,
                  causeTrack: 'escape',
                  actionType: 'escape_prevention',
                  title: 'Enforce final inspection hold gate before dispatch',
                  description: 'Require documented tolerance pass before shipping release.',
                  causeRelationship: 'Addresses QC escape cause independently.',
                  expectedOutcome: 'Out-of-tolerance lots cannot pass final release.',
                  priority: 'high',
                  suggestedOwnerRole: 'quality_manager',
                  suggestedDurationDays: 7,
                  completionCriteria: 'Release checklist updated and audited.',
                  requiredEvidence: 'Updated outgoing QC release checklist',
                  supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
                }
              ],
              verificationPlan: [
                {
                  actionTitle: 'Verify and adjust CNC boring bar offset and tooling wear',
                  verificationMethod: 'Dimensional audit on next production lot',
                  requiredRecord: 'SPC bore measurement log',
                  acceptanceCriteria: 'All sampled bores within 10.00 +/- 0.10 mm spec',
                  observationPeriodOrSample: 'Next 30 consecutive parts',
                  verificationOwnerRole: 'quality_manager',
                  failureCondition: 'Any bore outside 9.90–10.10 mm',
                  escalationRecommendation: 'Halt line and escalate to Quality Manager'
                }
              ],
              missingInformation: ['CNC offset log for B-204'],
              assumptions: ['Remaining stock quantity requires warehouse count'],
              limitations: ['Draft plan pending human approval in Phase 3D']
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 450, outputTokens: 350 }
          };
        }

        // Phase 3A RCA generation
        return {
          text: JSON.stringify({
            analysisStatus: 'completed',
            problemStatement: 'MB-204 Batch B-204 bore 10.24 mm vs 10.00 +/- 0.10 mm.',
            summary: 'Candidate occurrence and escape causes.',
            overallConfidence: 'medium',
            fiveWhys: [],
            fishbone: { Man: [], Machine: [], Method: [], Material: [], Measurement: [], Environment: [] },
            occurrenceCauses: [
              {
                title: 'CNC boring tool offset drift',
                description: 'Production boring drift.',
                reasoning: 'Supported by production/inspection logs.',
                groundingType: 'inferred',
                confidence: 'medium',
                validationStatus: 'supported',
                supportingEvidence: [{ evidenceId: ev1, referenceType: 'document' }],
                contradictingEvidence: [],
                evidenceGaps: []
              }
            ],
            escapeCauses: [
              {
                title: 'Outgoing QC release gate gap',
                description: 'Inspection failed to block shipment.',
                reasoning: '120 defective parts reached customer.',
                groundingType: 'inferred',
                confidence: 'medium',
                validationStatus: 'supported',
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }],
                contradictingEvidence: [],
                evidenceGaps: []
              }
            ]
          }),
          modelName: 'gemini-3.5-flash-lite',
          usage: { inputTokens: 250, outputTokens: 150 }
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
            investigationService, rcaService, rcaValidationService, actionPlanService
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

  it('generates draft CAPA plans, enforces eligibility/references/RBAC, preserves versions, and blocks insufficient evidence', async () => {
    const qm = await loginAs('qm@resolveiq.local');
    const prod = await loginAs('prod@resolveiq.local');
    const insp = await loginAs('inspector@resolveiq.local');

    const createRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({
        title: 'MB-204 Action Plan Case',
        customer_name: 'Apex Auto',
        supplier_name: 'Precision Metalworks',
        part_number: 'MB-204',
        part_name: 'Automotive Metal Bracket',
        batch_number: 'B-204',
        defect_description: 'Bore measured 10.24 mm vs 10.00 +/- 0.10 mm.',
        rejected_quantity: 120,
        inspected_quantity: 500,
        measurement_value: 10.24,
        measurement_unit: 'mm',
        tolerance_min: 9.9,
        tolerance_max: 10.1,
        severity: 'high'
      })
    });
    assert.equal(createRes.status, 201);
    const caseId = (await createRes.json()).data.case.id;

    await uploadDemoFile(qm, caseId, 'complaint.pdf', 'complaint');
    await uploadDemoFile(qm, caseId, 'inspection.csv', 'inspection_log');

    // Generate RCA v1 (supported, not human-verified)
    const rcaRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(rcaRes.status, 201);

    // RBAC: production_manager cannot generate action plans (403)
    const prodGenRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: prod.cookie, 'x-csrf-token': prod.csrf },
      body: JSON.stringify({})
    });
    assert.equal(prodGenRes.status, 403);

    // Case isolation: unassigned inspector cannot GET action plans (403)
    const inspGetRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans`, {
      headers: { Cookie: insp.cookie }
    });
    assert.equal(inspGetRes.status, 403);

    // 1. Valid draft plan generation (supported but unverified -> draft only, no action approved/completed)
    plannerMode = 'valid_draft';
    const gen1Res = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(gen1Res.status, 201);
    const plan1 = (await gen1Res.json()).data.plan;
    assert.equal(plan1.planStatus, 'draft');
    assert.equal(plan1.isDraftOnly, true);
    assert.equal(plan1.currentVersionNumber, 1);
    assert.equal(plan1.latestVersion.actions.length, 4);
    for (const a of plan1.latestVersion.actions) {
      assert.equal(a.status, 'draft');
    }
    const corrAction = plan1.latestVersion.actions.find((a) => a.actionType === 'corrective');
    assert.ok(corrAction.verification);

    // 2. Reject invalid evidence ID
    plannerMode = 'invalid_evidence_ref';
    const badEvRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(badEvRes.status, 400);
    assert.equal((await badEvRes.json()).error.code, 'INVALID_SOURCE_REFERENCE');

    // 3. Reject invalid cause ID
    plannerMode = 'invalid_cause_ref';
    const badCauseRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(badCauseRes.status, 400);
    assert.equal((await badCauseRes.json()).error.code, 'INVALID_CAUSE_REFERENCE');

    // 4. Reject occurrence/escape track mismatch
    plannerMode = 'track_mismatch';
    const mismatchRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(mismatchRes.status, 400);
    assert.equal((await mismatchRes.json()).error.code, 'INVALID_CAUSE_REFERENCE');

    // 5. Regenerate creates v2 while preserving v1 immutably
    plannerMode = 'valid_draft';
    const gen2Res = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({ run_type: 'manual_rerun' })
    });
    assert.equal(gen2Res.status, 201);
    const plan2 = (await gen2Res.json()).data.plan;
    assert.equal(plan2.currentVersionNumber, 2);
    assert.equal(plan2.versions.length, 2);

    const v1Res = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}/versions/1`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal(v1Res.status, 200);
    assert.equal((await v1Res.json()).data.version.versionNumber, 1);

    // 6. Contradicted / rejected causes block final planning -> insufficient_evidence
    const rcaObj = db.rcaVersions.find((v) => v.case_id === caseId);
    const valId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    db.validationVersions.push({
      id: valId, case_id: caseId, rca_version_id: rcaObj.id, rca_version_number: 1,
      validation_version_number: 1, overall_status: 'completed', summary: 'All contradicted',
      created_at: new Date()
    });
    for (const c of rcaObj ? [] : []) { /* noop */ }
    // Mark both candidates contradicted via humanReviews
    for (const cand of plan1.latestVersion.actions.map((a) => a.sourceCauseId)) {
      db.humanReviews.push({
        id: crypto.randomUUID(), case_id: caseId, rca_version_id: rcaObj.id,
        candidate_id: cand, decision: 'human_rejected', justification: 'Contradicted by new proof',
        reviewed_by: '11111111-1111-4111-8111-111111111111', reviewed_at: new Date()
      });
    }

    const blockedRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(blockedRes.status, 201);
    const blockedPlan = (await blockedRes.json()).data.plan;
    assert.equal(blockedPlan.planStatus, 'insufficient_evidence');
    assert.equal(blockedPlan.latestVersion.actions.length, 0);

    // 7. Gemini failure handled safely
    db.humanReviews.length = 0;
    plannerMode = 'rate_limit';
    const failRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(failRes.status, 429);
  });
});
