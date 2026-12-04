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
const { createRcaValidationService, calibrateCandidateAssessment } = await import(
  '../src/services/rcaValidationService.js'
);
const { createToolRegistry } = await import('../src/agents/tools/toolRegistry.js');
const { createAgentRunner } = await import('../src/agents/agentRunner.js');
const { createOrchestrator } = await import('../src/agents/orchestrator.js');
const { createAgentContextLoader } = await import('../src/agents/agentContext.js');
const { categorizeProviderError } = await import('../src/agents/providers/geminiProvider.js');
const { rcaValidationOutputSchema } = await import('../src/agents/schemas/rcaValidationSchemas.js');
const { executeWithStructuredRetry } = await import('../src/agents/schemas/commonSchemas.js');
const { handleEvidenceUpload } = await import('../src/middleware/upload.js');
const { hashPassword } = await import('../src/utils/password.js');

function createValidationTestDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const caseSequences = new Map();
  const evidenceFiles = new Map();
  const extractions = new Map();
  const chunks = [];
  const triageResults = [];
  const investigationVersions = [];
  const findings = [];
  const findingSources = [];
  const evidenceRequests = [];
  const rcaVersions = [];
  const rcaFiveWhys = [];
  const rcaFishboneCauses = [];
  const rcaCauseCandidates = [];
  const rcaEvidenceRefs = [];
  const validationVersions = [];
  const candidateValidations = [];
  const humanReviews = [];
  const agentRuns = new Map();
  const agentLogs = [];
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
    if (q.includes('FROM cases WHERE id <> ?')) return [[]];
    if (q.startsWith('UPDATE cases SET status = ?')) {
      const c = cases.get(params[1]);
      if (c) c.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE cases SET assigned_to = ?')) {
      const c = cases.get(params[1]);
      if (c) c.assigned_to = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO case_activities')) {
      activities.push({ id: params[0], case_id: params[1], event_type: params[3] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT') && q.includes('FROM case_activities')) {
      return [activities.filter((a) => a.case_id === params[0])];
    }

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
    if (q.startsWith('DELETE FROM evidence_extraction_chunks WHERE evidence_id = ?')) return [{ affectedRows: 0 }];
    if (q.startsWith('INSERT INTO evidence_extraction_chunks')) {
      const [id, extraction_id, evidence_id, case_id, reference_number, content_text, structured_json] = params;
      chunks.push({ id, extraction_id, evidence_id, case_id, chunk_type: q.includes("'page'") ? 'page' : 'row', reference_number, content_text, structured_json });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM evidence_extractions WHERE evidence_id = ?')) {
      const ext = extractions.get(params[0]);
      return [ext ? [ext] : []];
    }
    if (q.includes('FROM evidence_extraction_chunks WHERE evidence_id = ?')) {
      return [chunks.filter((c) => c.evidence_id === params[0])];
    }

    // Triage & Investigation
    if (q.includes('SELECT COALESCE(MAX(version), 0) AS max_ver FROM case_triage_results')) {
      return [[{ max_ver: triageResults.reduce((m, r) => Math.max(m, r.version), 0) }]];
    }
    if (q.startsWith('INSERT INTO case_triage_results')) {
      triageResults.push({ id: params[0], case_id: params[1], version: params[3] });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM case_triage_results')) return [triageResults.slice().reverse()];
    if (q.includes('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM investigation_versions')) {
      return [[{ max_ver: investigationVersions.reduce((m, r) => Math.max(m, r.version_number), 0) }]];
    }
    if (q.startsWith('INSERT INTO investigation_versions')) {
      investigationVersions.push({ id: params[0], case_id: params[1], version_number: params[3], trigger_type: params[4], summary: params[5], evidence_inventory_json: params[6], contradictions_json: params[7], observations_json: params[8], created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM investigation_versions WHERE case_id = ?')) {
      return [investigationVersions.filter((v) => v.case_id === params[0]).sort((a, b) => b.version_number - a.version_number)];
    }
    if (q.startsWith('INSERT INTO evidence_findings')) {
      findings.push({ id: params[0], case_id: params[1], finding_title: params[4], finding_status: params[7] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO finding_sources')) {
      findingSources.push({ id: params[0], finding_id: params[1], evidence_id: params[2] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM evidence_findings WHERE case_id = ?')) return [findings.filter((f) => f.case_id === params[0])];
    if (q.includes('FROM finding_sources fs')) return [[]];
    if (q.startsWith('SELECT * FROM evidence_requests WHERE case_id = ?')) return [evidenceRequests];
    if (q.startsWith('INSERT INTO evidence_requests')) return [{ affectedRows: 1 }];

    // Phase 3A RCA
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
    if (q.startsWith('INSERT INTO rca_five_whys')) {
      rcaFiveWhys.push({
        id: params[0], rca_version_id: params[1], case_id: params[2], path_label: params[3],
        sequence_number: params[4], question: params[5], proposed_answer: params[6], explanation: params[7],
        confidence: params[8], validation_status: params[9], is_hypothesis: params[10],
        missing_information_json: params[11], supporting_evidence_json: params[12], contradicting_evidence_json: params[13]
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_fishbone_causes')) {
      rcaFishboneCauses.push({
        id: params[0], rca_version_id: params[1], case_id: params[2], category: params[3],
        cause_description: params[4], reasoning: params[5], confidence: params[6], validation_status: params[7],
        is_direct_evidence: params[8], supporting_evidence_json: params[9], contradicting_evidence_json: params[10],
        required_additional_evidence_json: params[11]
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
    if (q.startsWith('INSERT INTO rca_evidence_references')) {
      rcaEvidenceRefs.push({ id: params[0], rca_version_id: params[1], evidence_id: params[6] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT id, case_id, investigation_version_id, agent_run_id, version_number') && q.includes('FROM rca_versions')) {
      return [rcaVersions.filter((v) => v.case_id === params[0]).sort((a, b) => b.version_number - a.version_number)];
    }
    if (q.startsWith('SELECT * FROM rca_versions WHERE case_id = ? AND version_number = ?')) {
      const v = rcaVersions.find((item) => item.case_id === params[0] && item.version_number === params[1]);
      return [v ? [v] : []];
    }
    if (q.includes('FROM rca_five_whys WHERE rca_version_id = ?')) return [rcaFiveWhys.filter((w) => w.rca_version_id === params[0])];
    if (q.includes('FROM rca_fishbone_causes WHERE rca_version_id = ?')) return [rcaFishboneCauses.filter((c) => c.rca_version_id === params[0])];
    if (q.includes('FROM rca_cause_candidates WHERE rca_version_id = ?')) return [rcaCauseCandidates.filter((c) => c.rca_version_id === params[0])];

    // Phase 3B Validation & Human Reviews
    if (q.startsWith('SELECT COALESCE(MAX(validation_version_number), 0) AS max_ver FROM rca_validation_versions')) {
      return [[{ max_ver: validationVersions.filter((v) => v.rca_version_id === params[0]).reduce((m, v) => Math.max(m, v.validation_version_number), 0) }]];
    }
    if (q.startsWith('INSERT INTO rca_validation_versions')) {
      validationVersions.push({
        id: params[0], case_id: params[1], rca_version_id: params[2], rca_version_number: params[3],
        validation_version_number: params[4], agent_run_id: params[5], overall_status: params[6],
        summary: params[7], created_by: params[8], created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_candidate_validations')) {
      candidateValidations.push({
        id: params[0], validation_version_id: params[1], case_id: params[2], rca_version_id: params[3],
        candidate_id: params[4], cause_track: params[5], validation_status: params[6], confidence: params[7],
        confidence_reasoning: params[8], supporting_evidence_count: params[9],
        contradicting_evidence_count: params[10], missing_evidence_count: params[11],
        major_uncertainty: params[12], evidence_coverage: params[13], validation_reasoning: params[14],
        evaluation_dimensions_json: params[15], supporting_evidence_json: params[16],
        contradicting_evidence_json: params[17], missing_evidence_json: params[18],
        required_investigation_json: params[19], created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM rca_validation_versions WHERE id = ?')) {
      const v = validationVersions.find((item) => item.id === params[0]);
      return [v ? [v] : []];
    }
    if (q.startsWith('SELECT * FROM rca_validation_versions WHERE rca_version_id = ?')) {
      return [validationVersions.filter((v) => v.rca_version_id === params[0]).sort((a, b) => b.validation_version_number - a.validation_version_number)];
    }
    if (q.startsWith('SELECT id FROM rca_validation_versions WHERE id = ? AND rca_version_id = ?')) {
      const v = validationVersions.find((item) => item.id === params[0] && item.rca_version_id === params[1]);
      return [v ? [{ id: v.id }] : []];
    }
    if (q.startsWith('SELECT * FROM rca_candidate_validations WHERE validation_version_id = ?')) {
      return [candidateValidations.filter((c) => c.validation_version_id === params[0])];
    }
    if (q.startsWith('INSERT INTO rca_human_reviews')) {
      humanReviews.push({
        id: params[0], case_id: params[1], rca_version_id: params[2], candidate_id: params[3],
        validation_version_id: params[4], decision: params[5], justification: params[6],
        reviewed_by: params[7], reviewed_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM rca_human_reviews r')) {
      return [
        humanReviews
          .filter((r) => r.rca_version_id === params[0])
          .slice()
          .reverse()
          .map((r) => {
            const u = users.get(r.reviewed_by);
            return { ...r, reviewer_name: u?.full_name || null, reviewer_role: u?.role || null };
          })
      ];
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
      if (r) r.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE agent_runs SET status = ?, error_code')) {
      const r = agentRuns.get(params[params.length - 1]);
      if (r) r.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO agent_logs')) {
      agentLogs.push({ id: params[0], run_id: params[1] });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM agent_runs r') && q.includes('WHERE r.id = ?')) {
      const r = agentRuns.get(params[0]);
      return [r ? [{ ...r, case_number: cases.get(r.case_id)?.case_number, triggered_by_name: 'QM' }] : []];
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  return {
    users, cases, evidenceFiles, validationVersions, humanReviews,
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

describe('Phase 3B Root Cause Validation & Confidence Calibration', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;
  let validationMode = 'contradiction_calibration';

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-rca-val-'));
    db = createValidationTestDb();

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
        const evComplaint = evidenceIds[0];
        const evInspection = evidenceIds[1] || evComplaint;
        const evProduction = evidenceIds[2] || evComplaint;
        const evCalibration = evidenceIds[3] || evComplaint;

        if (systemInstruction.includes('Root Cause Validation')) {
          if (validationMode === 'rate_limit') {
            throw categorizeProviderError({ status: 429, message: 'rate limit' });
          }
          if (validationMode === 'invalid_json') {
            return { text: 'not-json', modelName: 'gemini-3.5-flash-lite', usage: { inputTokens: 50, outputTokens: 10 } };
          }

          const payloadStart = prompt.indexOf('{');
          const parsedPrompt = JSON.parse(prompt.slice(payloadStart, prompt.indexOf('\n<untrusted_document_data>')));
          const candidates = parsedPrompt.candidatesToValidate || [];
          const occCand = candidates.find((c) => c.causeTrack === 'occurrence');
          const escCand = candidates.find((c) => c.causeTrack === 'escape');

          if (validationMode === 'invalid_source_ref') {
            return {
              text: JSON.stringify({
                overallStatus: 'completed',
                summary: 'Invalid ref test',
                candidateValidations: [
                  {
                    candidateId: occCand.candidateId,
                    causeTrack: 'occurrence',
                    validationStatus: 'supported',
                    confidence: 'medium',
                    confidenceReasoning: 'Bad ref',
                    supportingEvidenceCount: 1,
                    contradictingEvidenceCount: 0,
                    missingEvidenceCount: 0,
                    majorUncertainty: 'None',
                    evidenceCoverage: 'partial',
                    validationReasoning: 'Cites fake file',
                    evaluationDimensions: {
                      sourceValidity: 'invalid', partBatchRelevance: 'unknown', timeRelevance: 'unknown',
                      measurementConsistency: 'unknown', evidenceReliability: 'low'
                    },
                    supportingEvidence: [{ evidenceId: '99999999-9999-4999-8999-999999999999', referenceType: 'document' }],
                    contradictingEvidence: [],
                    missingEvidence: [],
                    requiredInvestigation: []
                  }
                ]
              }),
              modelName: 'gemini-3.5-flash-lite',
              usage: { inputTokens: 100, outputTokens: 50 }
            };
          }

          if (validationMode === 'insufficient_evidence') {
            return {
              text: JSON.stringify({
                overallStatus: 'insufficient_evidence',
                summary: 'Evidence is insufficient to validate causes; returning inconclusive.',
                candidateValidations: candidates.map((c) => ({
                  candidateId: c.candidateId,
                  causeTrack: c.causeTrack,
                  validationStatus: 'inconclusive',
                  confidence: 'low',
                  confidenceReasoning: 'No reliable production or inspection proof.',
                  supportingEvidenceCount: 0,
                  contradictingEvidenceCount: 0,
                  missingEvidenceCount: 2,
                  majorUncertainty: 'Missing machine setup and inspection disposition records.',
                  evidenceCoverage: 'none',
                  validationReasoning: 'Cannot confirm or refute without primary logs.',
                  evaluationDimensions: {
                    sourceValidity: 'missing', partBatchRelevance: 'unknown', timeRelevance: 'unknown',
                    measurementConsistency: 'unknown', evidenceReliability: 'low'
                  },
                  supportingEvidence: [],
                  contradictingEvidence: [],
                  missingEvidence: ['Machine setup log', 'Final inspection disposition log'],
                  requiredInvestigation: ['Retrieve primary batch records']
                }))
              }),
              modelName: 'gemini-3.5-flash-lite',
              usage: { inputTokens: 120, outputTokens: 80 }
            };
          }

          return {
            text: JSON.stringify({
              overallStatus: 'completed',
              summary: 'Calibration certificate weakens machine calibration drift occurrence hypothesis; inspection records require escape reassessment.',
              candidateValidations: [
                {
                  candidateId: occCand.candidateId,
                  causeTrack: 'occurrence',
                  validationStatus: 'weakened',
                  confidence: 'low',
                  confidenceReasoning: 'Valid calibration certificate contradicts calibration drift; alternative tooling/setup gaps remain.',
                  supportingEvidenceCount: 1,
                  contradictingEvidenceCount: 1,
                  missingEvidenceCount: 1,
                  majorUncertainty: 'Whether tool wear or fixture shift occurred despite valid machine calibration.',
                  evidenceCoverage: 'partial',
                  validationReasoning: 'Calibration certificate shows valid period, weakening calibration drift.',
                  evaluationDimensions: {
                    sourceValidity: 'valid', partBatchRelevance: 'direct', timeRelevance: 'within_window',
                    measurementConsistency: 'inconsistent', evidenceReliability: 'high'
                  },
                  supportingEvidence: [{ evidenceId: evProduction, referenceType: 'document', excerpt: 'B-204' }],
                  contradictingEvidence: [{ evidenceId: evCalibration, referenceType: 'document', excerpt: 'Valid calibration' }],
                  missingEvidence: ['CNC tooling offset log'],
                  requiredInvestigation: ['Inspect boring bar wear and fixture clamping']
                },
                {
                  candidateId: escCand.candidateId,
                  causeTrack: 'escape',
                  validationStatus: 'weakened',
                  confidence: 'medium',
                  confidenceReasoning: 'Inspection log recorded out-of-tolerance values before dispatch; disposition gap needs review.',
                  supportingEvidenceCount: 1,
                  contradictingEvidenceCount: 1,
                  missingEvidenceCount: 1,
                  majorUncertainty: 'Why recorded out-of-tolerance parts were not quarantined before shipment.',
                  evidenceCoverage: 'partial',
                  validationReasoning: 'Evaluated independently from production records.',
                  evaluationDimensions: {
                    sourceValidity: 'valid', partBatchRelevance: 'direct', timeRelevance: 'within_window',
                    measurementConsistency: 'consistent', evidenceReliability: 'high'
                  },
                  supportingEvidence: [{ evidenceId: evComplaint, referenceType: 'document', excerpt: '120 rejected' }],
                  contradictingEvidence: [{ evidenceId: evInspection, referenceType: 'document', excerpt: '10.24 mm recorded' }],
                  missingEvidence: ['Quarantine/disposition release sign-off'],
                  requiredInvestigation: ['Audit shipment release gate for Batch B-204']
                }
              ]
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 400, outputTokens: 280 }
          };
        }

        // Phase 3A RCA generation
        return {
          text: JSON.stringify({
            analysisStatus: 'completed',
            problemStatement: 'MB-204 Batch B-204 bore 10.24 mm vs 10.00 +/- 0.10 mm.',
            summary: 'Initial hypotheses: calibration drift (occurrence) and inspection escape.',
            overallConfidence: 'medium',
            fiveWhys: [],
            fishbone: { Man: [], Machine: [], Method: [], Material: [], Measurement: [], Environment: [] },
            occurrenceCauses: [
              {
                title: 'Machine calibration drift',
                description: 'Machine calibration drift caused oversized 10.24 mm bore.',
                reasoning: 'Initial hypothesis from complaint measurement.',
                groundingType: 'hypothesis',
                confidence: 'medium',
                validationStatus: 'unverified',
                supportingEvidence: [{ evidenceId: evProduction, referenceType: 'document' }],
                contradictingEvidence: [],
                evidenceGaps: ['Calibration certificate check']
              }
            ],
            escapeCauses: [
              {
                title: 'Inspection failed to detect oversized bore',
                description: 'QC inspection missed 10.24 mm bore before dispatch.',
                reasoning: 'Customer received 120 defective parts.',
                groundingType: 'hypothesis',
                confidence: 'medium',
                validationStatus: 'unverified',
                supportingEvidence: [{ evidenceId: evComplaint, referenceType: 'document' }],
                contradictingEvidence: [],
                evidenceGaps: ['Inspection log check']
              }
            ]
          }),
          modelName: 'gemini-3.5-flash-lite',
          usage: { inputTokens: 300, outputTokens: 200 }
        };
      }
    };

    const orchestrator = createOrchestrator({
      agentRunner, contextLoader, provider: mockProvider, toolRegistry,
      caseService, evidenceService, extractionService, investigationService, rcaService, rcaValidationService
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
            investigationService, rcaService, rcaValidationService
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

  it('enforces AI status restrictions, Zod validation, and deterministic confidence calibration rules', async () => {
    // AI cannot assign human_verified or human_rejected
    assert.throws(() =>
      rcaValidationOutputSchema.parse({
        overallStatus: 'completed',
        summary: 'Bad status',
        candidateValidations: [
          {
            candidateId: '11111111-1111-4111-8111-111111111111',
            causeTrack: 'occurrence',
            validationStatus: 'human_verified',
            confidence: 'high',
            confidenceReasoning: 'Test',
            supportingEvidenceCount: 0,
            contradictingEvidenceCount: 0,
            missingEvidenceCount: 0,
            majorUncertainty: 'None',
            evidenceCoverage: 'none',
            validationReasoning: 'Test',
            evaluationDimensions: {
              sourceValidity: 'missing', partBatchRelevance: 'unknown', timeRelevance: 'unknown',
              measurementConsistency: 'unknown', evidenceReliability: 'low'
            }
          }
        ]
      })
    );

    // No evidence -> forced inconclusive + low confidence
    const noEvCalibrated = calibrateCandidateAssessment({
      candidateId: '11111111-1111-4111-8111-111111111111',
      causeTrack: 'occurrence',
      validationStatus: 'supported',
      confidence: 'high',
      supportingEvidence: [],
      contradictingEvidence: [],
      missingEvidence: ['Log A']
    });
    assert.equal(noEvCalibrated.validationStatus, 'inconclusive');
    assert.equal(noEvCalibrated.confidence, 'low');

    // Contradiction reduces high -> medium
    const contraCalibrated = calibrateCandidateAssessment({
      candidateId: '11111111-1111-4111-8111-111111111111',
      causeTrack: 'occurrence',
      validationStatus: 'weakened',
      confidence: 'high',
      supportingEvidence: [{ evidenceId: '22222222-2222-4222-8222-222222222222', referenceType: 'document' }],
      contradictingEvidence: [{ evidenceId: '33333333-3333-4333-8333-333333333333', referenceType: 'document' }],
      missingEvidence: []
    });
    assert.equal(contraCalibrated.confidence, 'medium');

    await assert.rejects(
      () =>
        executeWithStructuredRetry({
          schema: rcaValidationOutputSchema,
          maxRetries: 0,
          providerCall: async () => ({ text: '{"bad": true}', modelName: 'gemini-3.5-flash-lite', usage: { inputTokens: 1, outputTokens: 1 } })
        }),
      (err) => err.code === 'AI_SCHEMA_VALIDATION_ERROR'
    );
  });

  it('runs MB-204 validation, contradiction reassessment, immutable history, RBAC, case isolation, and human review', async () => {
    const qm = await loginAs('qm@resolveiq.local');
    const prod = await loginAs('prod@resolveiq.local');
    const insp = await loginAs('inspector@resolveiq.local');

    const createRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({
        title: 'MB-204 Bore Validation Case',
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
    await uploadDemoFile(qm, caseId, 'production.csv', 'production_log');
    await uploadDemoFile(qm, caseId, 'calibration.pdf', 'calibration_certificate');

    // Generate RCA v1
    const rcaRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(rcaRes.status, 201);
    const rcaData = (await rcaRes.json()).data.latestVersion;
    const occCauseId = rcaData.occurrenceCauses[0].id;
    const escCauseId = rcaData.escapeCauses[0].id;

    // 1. Case isolation: unassigned inspector gets 403 on GET /validation
    const unassignedRes = await fetch(`${baseUrl}/cases/${caseId}/rca/1/validation`, {
      headers: { Cookie: insp.cookie }
    });
    assert.equal(unassignedRes.status, 403);

    // 2. Run validation v1 (contradiction reassessment on calibration drift + independent escape assessment)
    validationMode = 'contradiction_calibration';
    const val1Res = await fetch(`${baseUrl}/cases/${caseId}/rca/1/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(val1Res.status, 201);
    const val1 = (await val1Res.json()).data.latestValidation;
    assert.equal(val1.validationVersionNumber, 1);
    assert.equal(val1.candidateValidations.length, 2);
    const occVal = val1.candidateValidations.find((c) => c.causeTrack === 'occurrence');
    const escVal = val1.candidateValidations.find((c) => c.causeTrack === 'escape');
    assert.equal(occVal.validationStatus, 'weakened');
    assert.equal(occVal.contradictingEvidenceCount, 1);
    assert.equal(escVal.causeTrack, 'escape');

    // 3. Invalid source reference rejected
    validationMode = 'invalid_source_ref';
    const badRefRes = await fetch(`${baseUrl}/cases/${caseId}/rca/1/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(badRefRes.status, 400);
    assert.equal((await badRefRes.json()).error.code, 'INVALID_SOURCE_REFERENCE');

    // 4. Insufficient evidence run creates validation v2 while preserving v1
    validationMode = 'insufficient_evidence';
    const val2Res = await fetch(`${baseUrl}/cases/${caseId}/rca/1/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(val2Res.status, 201);
    assert.equal((await val2Res.json()).data.latestValidation.overallStatus, 'insufficient_evidence');

    const histRes = await fetch(`${baseUrl}/cases/${caseId}/rca/1/validation/history`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal(histRes.status, 200);
    assert.equal((await histRes.json()).data.versions.length, 2);

    // 5. Human review RBAC & mandatory justification
    const prodRevRes = await fetch(`${baseUrl}/cases/${caseId}/rca/1/causes/${occCauseId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: prod.cookie, 'x-csrf-token': prod.csrf },
      body: JSON.stringify({ decision: 'human_verified', justification: 'Attempt by unauthorized role' })
    });
    assert.equal(prodRevRes.status, 403);

    const shortJustRes = await fetch(`${baseUrl}/cases/${caseId}/rca/1/causes/${occCauseId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({ decision: 'human_rejected', justification: 'too short' })
    });
    assert.equal(shortJustRes.status, 400);

    // Authorized QM records rejection of calibration drift, then verification of escape cause -> immutable log
    const rev1Res = await fetch(`${baseUrl}/cases/${caseId}/rca/1/causes/${occCauseId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({
        decision: 'human_rejected',
        justification: 'Calibration certificate confirms machine was within valid calibration period.',
        validation_version_id: val1.id
      })
    });
    assert.equal(rev1Res.status, 201);

    const rev2Res = await fetch(`${baseUrl}/cases/${caseId}/rca/1/causes/${escCauseId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({
        decision: 'human_verified',
        justification: 'Verified out-of-tolerance disposition gap in inspection records.'
      })
    });
    assert.equal(rev2Res.status, 201);
    assert.equal((await rev2Res.json()).data.humanReviews.length, 2);

    // 6. Agent failure propagation
    validationMode = 'rate_limit';
    const failRes = await fetch(`${baseUrl}/cases/${caseId}/rca/1/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(failRes.status, 429);
  });
});
