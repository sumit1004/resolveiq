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
const { createInvestigationService } = await import('../src/services/investigationService.js');
const { createTriageService } = await import('../src/services/triageService.js');
const { createRcaService } = await import('../src/services/rcaService.js');
const { createToolRegistry } = await import('../src/agents/tools/toolRegistry.js');
const { createAgentRunner } = await import('../src/agents/agentRunner.js');
const { createOrchestrator } = await import('../src/agents/orchestrator.js');
const { createAgentContextLoader } = await import('../src/agents/agentContext.js');
const { categorizeProviderError } = await import('../src/agents/providers/geminiProvider.js');
const { rcaOutputSchema } = await import('../src/agents/schemas/rcaSchemas.js');
const { executeWithStructuredRetry } = await import('../src/agents/schemas/commonSchemas.js');
const { handleEvidenceUpload } = await import('../src/middleware/upload.js');
const { hashPassword } = await import('../src/utils/password.js');

function createRcaTestDb() {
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
    if (q.startsWith('UPDATE users SET last_login_at')) {
      return [{ affectedRows: 1 }];
    }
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
            session_id: s.id,
            user_id: s.user_id,
            csrf_token_hash: s.csrf_token_hash,
            expires_at: s.expires_at,
            revoked_at: s.revoked_at,
            u_id: u.id,
            full_name: u.full_name,
            email: u.email,
            role: u.role,
            status: u.status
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
        id,
        case_number,
        customer_name,
        supplier_name,
        part_number,
        part_description,
        batch_number,
        defect_category,
        defect_description,
        rejected_quantity,
        inspected_quantity,
        measurement_value,
        measurement_unit,
        tolerance_min,
        tolerance_max,
        complaint_reference,
        complaint_date,
        response_deadline,
        severity,
        status,
        assigned_to,
        created_by,
        additional_notes,
        created_at: new Date(),
        updated_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM cases c') && q.includes('WHERE c.id = ?')) {
      const c = cases.get(params[0]);
      if (!c) return [[]];
      return [[{ ...c, owner_name: 'Owner', assignee_name: 'Assignee', creator_name: 'Creator' }]];
    }
    if (q.includes('FROM cases WHERE id <> ?')) {
      return [[]];
    }
    if (q.startsWith('INSERT INTO case_activities') || q.startsWith('INSERT INTO case_activity_logs')) {
      activities.push({ id: params[0], case_id: params[1], event_type: params[3] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT') && q.includes('FROM case_activities')) {
      return [activities.filter((a) => a.case_id === params[0])];
    }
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
    if (q.includes('SELECT COALESCE(MAX(version), 0) AS max_ver FROM case_triage_results')) {
      return [[{ max_ver: triageResults.reduce((m, r) => Math.max(m, r.version), 0) }]];
    }
    if (q.startsWith('INSERT INTO case_triage_results')) {
      triageResults.push({
        id: params[0],
        case_id: params[1],
        version: params[3],
        recommended_severity: params[8],
        suggested_role: params[12]
      });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM case_triage_results')) {
      return [triageResults.slice().reverse()];
    }

    if (q.startsWith('SELECT id FROM evidence_files WHERE case_id = ? AND file_hash = ?')) {
      const e = Array.from(evidenceFiles.values()).find(
        (item) => item.case_id === params[0] && item.file_hash === params[1] && !item.archived_at
      );
      return [e ? [{ id: e.id }] : []];
    }
    if (q.startsWith('INSERT INTO evidence_files')) {
      const [id, case_id, original_filename, stored_filename, storage_path, mime_type, file_extension, file_size, file_hash, document_type, uploaded_by] = params;
      evidenceFiles.set(id, {
        id,
        case_id,
        original_filename,
        stored_filename,
        storage_path,
        mime_type,
        file_extension,
        file_size,
        file_hash,
        document_type,
        processing_status: 'uploaded',
        uploaded_by,
        archived_at: null,
        created_at: new Date(),
        updated_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM evidence_files e') && q.includes('WHERE e.case_id = ?')) {
      return [
        Array.from(evidenceFiles.values())
          .filter((f) => f.case_id === params[0] && !f.archived_at)
          .map((f) => ({ ...f, uploaded_by_name: 'QM' }))
      ];
    }
    if (q.includes('FROM evidence_files e') && q.includes('WHERE e.id = ?')) {
      const f = evidenceFiles.get(params[0]);
      return [f && !f.archived_at ? [{ ...f, uploaded_by_name: 'QM' }] : []];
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
    if (q.startsWith('UPDATE evidence_files SET processing_status = \'failed\'')) {
      const f = evidenceFiles.get(params[1]);
      if (f) f.processing_status = 'failed';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE evidence_files SET processing_status = ?, parser_version = ?')) {
      const [status, parser_version, page_or_row_count, id] = params;
      const f = evidenceFiles.get(id);
      if (f) Object.assign(f, { processing_status: status, parser_version, page_or_row_count });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('DELETE FROM evidence_extractions')) return [{ affectedRows: 0 }];
    if (q.startsWith('INSERT INTO evidence_extractions')) {
      const [id, evidence_id, case_id, document_format, parser_version, extraction_status, total_pages, total_rows] = params;
      extractions.set(evidence_id, {
        id,
        evidence_id,
        case_id,
        document_format,
        parser_version,
        extraction_status,
        total_pages,
        total_rows,
        extracted_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('DELETE FROM evidence_extraction_chunks WHERE evidence_id = ?')) {
      for (let i = chunks.length - 1; i >= 0; i -= 1) {
        if (chunks[i].evidence_id === params[0]) chunks.splice(i, 1);
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO evidence_extraction_chunks')) {
      const [id, extraction_id, evidence_id, case_id, reference_number, content_text, structured_json] = params;
      chunks.push({
        id,
        extraction_id,
        evidence_id,
        case_id,
        chunk_type: q.includes("'page'") ? 'page' : 'row',
        reference_number,
        content_text,
        structured_json: typeof structured_json === 'string' ? JSON.parse(structured_json) : structured_json
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM evidence_extractions WHERE evidence_id = ?')) {
      const ext = extractions.get(params[0]);
      return [ext ? [ext] : []];
    }
    if (q.includes('FROM evidence_extraction_chunks WHERE evidence_id = ?')) {
      return [chunks.filter((c) => c.evidence_id === params[0])];
    }

    // Phase 2D Investigation
    if (q.startsWith('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM investigation_versions WHERE case_id = ?')) {
      const maxVer = investigationVersions
        .filter((v) => v.case_id === params[0])
        .reduce((max, v) => Math.max(max, v.version_number), 0);
      return [[{ max_ver: maxVer }]];
    }
    if (q.startsWith('INSERT INTO investigation_versions')) {
      investigationVersions.push({
        id: params[0],
        case_id: params[1],
        agent_run_id: params[2],
        version_number: params[3],
        trigger_type: params[4],
        summary: params[5],
        evidence_inventory_json: params[6],
        contradictions_json: params[7],
        observations_json: params[8],
        created_by: params[9],
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM investigation_versions WHERE case_id = ? ORDER BY version_number DESC')) {
      return [investigationVersions.filter((v) => v.case_id === params[0]).sort((a, b) => b.version_number - a.version_number)];
    }
    if (q.startsWith('INSERT INTO evidence_findings')) {
      findings.push({
        id: params[0],
        case_id: params[1],
        investigation_version_id: params[2],
        agent_run_id: params[3],
        finding_title: params[4],
        finding_description: params[5],
        finding_category: params[6],
        finding_status: params[7],
        classification: params[8],
        extracted_values_json: params[9],
        confidence: params[10],
        supersedes_finding_id: params[11],
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO finding_sources')) {
      findingSources.push({
        id: params[0],
        finding_id: params[1],
        evidence_id: params[2],
        reference_type: params[3],
        reference_number: params[4],
        excerpt: params[5]
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM evidence_findings WHERE case_id = ?')) {
      return [findings.filter((f) => f.case_id === params[0])];
    }
    if (q.includes('FROM finding_sources fs')) {
      const caseFindingIds = new Set(findings.filter((f) => f.case_id === params[0]).map((f) => f.id));
      return [
        findingSources
          .filter((s) => caseFindingIds.has(s.finding_id))
          .map((s) => ({
            ...s,
            original_filename: evidenceFiles.get(s.evidence_id)?.original_filename || 'doc'
          }))
      ];
    }
    if (q.startsWith('SELECT * FROM evidence_requests WHERE case_id = ?')) {
      return [evidenceRequests.filter((r) => r.case_id === params[0])];
    }
    if (q.startsWith('INSERT INTO evidence_requests')) {
      evidenceRequests.push({
        id: params[0],
        case_id: params[1],
        investigation_version_id: params[2],
        requested_information: params[3],
        reason: params[4],
        relevant_part_batch: params[5],
        priority: params[6],
        reviewed_evidence_json: params[7],
        status: 'open'
      });
      return [{ affectedRows: 1 }];
    }

    // Phase 3A RCA queries
    if (q.startsWith('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM rca_versions WHERE case_id = ?')) {
      const maxVer = rcaVersions
        .filter((v) => v.case_id === params[0])
        .reduce((max, v) => Math.max(max, v.version_number), 0);
      return [[{ max_ver: maxVer }]];
    }
    if (q.startsWith('INSERT INTO rca_versions')) {
      rcaVersions.push({
        id: params[0],
        case_id: params[1],
        investigation_version_id: params[2],
        agent_run_id: params[3],
        version_number: params[4],
        trigger_type: params[5],
        analysis_status: params[6],
        problem_statement: params[7],
        summary: params[8],
        overall_confidence: params[9],
        observed_facts_json: params[10],
        assumptions_json: params[11],
        missing_information_json: params[12],
        causal_paths_json: params[13],
        created_by: params[14],
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_five_whys')) {
      rcaFiveWhys.push({
        id: params[0],
        rca_version_id: params[1],
        case_id: params[2],
        path_label: params[3],
        sequence_number: params[4],
        question: params[5],
        proposed_answer: params[6],
        explanation: params[7],
        confidence: params[8],
        validation_status: params[9],
        is_hypothesis: params[10],
        missing_information_json: params[11],
        supporting_evidence_json: params[12],
        contradicting_evidence_json: params[13],
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_fishbone_causes')) {
      rcaFishboneCauses.push({
        id: params[0],
        rca_version_id: params[1],
        case_id: params[2],
        category: params[3],
        cause_description: params[4],
        reasoning: params[5],
        confidence: params[6],
        validation_status: params[7],
        is_direct_evidence: params[8],
        supporting_evidence_json: params[9],
        contradicting_evidence_json: params[10],
        required_additional_evidence_json: params[11],
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_cause_candidates')) {
      rcaCauseCandidates.push({
        id: params[0],
        rca_version_id: params[1],
        case_id: params[2],
        cause_track: params[3],
        title: params[4],
        description: params[5],
        reasoning: params[6],
        grounding_type: params[7],
        confidence: params[8],
        validation_status: params[9],
        supporting_evidence_json: params[10],
        contradicting_evidence_json: params[11],
        evidence_gaps_json: params[12],
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_evidence_references')) {
      rcaEvidenceRefs.push({
        id: params[0],
        rca_version_id: params[1],
        case_id: params[2],
        entity_type: params[3],
        entity_id: params[4],
        stance: params[5],
        evidence_id: params[6],
        reference_type: params[7],
        reference_number: params[8],
        excerpt: params[9]
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT id, case_id, investigation_version_id, agent_run_id, version_number') && q.includes('FROM rca_versions')) {
      return [
        rcaVersions
          .filter((v) => v.case_id === params[0])
          .sort((a, b) => b.version_number - a.version_number)
      ];
    }
    if (q.startsWith('SELECT * FROM rca_versions WHERE case_id = ? AND version_number = ?')) {
      const v = rcaVersions.find((item) => item.case_id === params[0] && item.version_number === params[1]);
      return [v ? [v] : []];
    }
    if (q.includes('FROM rca_five_whys WHERE rca_version_id = ?')) {
      return [
        rcaFiveWhys
          .filter((w) => w.rca_version_id === params[0])
          .sort((a, b) => a.sequence_number - b.sequence_number)
      ];
    }
    if (q.includes('FROM rca_fishbone_causes WHERE rca_version_id = ?')) {
      return [rcaFishboneCauses.filter((c) => c.rca_version_id === params[0])];
    }
    if (q.includes('FROM rca_cause_candidates WHERE rca_version_id = ?')) {
      return [rcaCauseCandidates.filter((c) => c.rca_version_id === params[0])];
    }

    // Agent runs & logs
    if (q.includes('FROM agent_runs WHERE case_id = ? AND agent_name = ? AND status IN')) {
      const active = Array.from(agentRuns.values()).find(
        (r) => r.case_id === params[0] && r.agent_name === params[1] && ['queued', 'running'].includes(r.status)
      );
      return [active ? [{ id: active.id }] : []];
    }
    if (q.startsWith('INSERT INTO agent_runs')) {
      agentRuns.set(params[0], {
        id: params[0],
        case_id: params[1],
        agent_name: params[2],
        run_type: params[3],
        status: 'running',
        prompt_version: params[4],
        model_name: params[5],
        started_at: new Date(),
        created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE agent_runs SET status = ?, output_json')) {
      const r = agentRuns.get(params[params.length - 1]);
      if (r) {
        r.status = params[0];
        r.output_json = params[1];
        r.model_name = params[2];
        r.input_tokens = params[3];
        r.output_tokens = params[4];
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE agent_runs SET status = ?, error_code')) {
      const r = agentRuns.get(params[params.length - 1]);
      if (r) {
        r.status = params[0];
        r.error_code = params[1];
        r.error_message = params[2];
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO agent_logs')) {
      agentLogs.push({ id: params[0], run_id: params[1], tool_name: params[3] });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM agent_runs r') && q.includes('WHERE r.id = ?')) {
      const r = agentRuns.get(params[0]);
      return [r ? [{ ...r, case_number: cases.get(r.case_id)?.case_number, triggered_by_name: 'QM' }] : []];
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  return {
    users,
    cases,
    evidenceFiles,
    rcaVersions,
    rcaEvidenceRefs,
    query: execute,
    async getConnection() {
      return {
        query: execute,
        async beginTransaction() {},
        async commit() {},
        async rollback() {},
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

describe('Phase 3A Root Cause Analysis Engine', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;
  let providerBehavior = 'normal';
  let rcaCallCount = 0;

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-rca-'));
    db = createRcaTestDb();

    const pwHash = await hashPassword('Password@123');
    db.users.set('11111111-1111-4111-8111-111111111111', {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'Quality Manager',
      email: 'qm@resolveiq.local',
      password_hash: pwHash,
      role: 'quality_manager',
      department: 'Quality',
      designation: 'Quality Manager',
      status: 'active'
    });
    db.users.set('22222222-2222-4222-8222-222222222222', {
      id: '22222222-2222-4222-8222-222222222222',
      full_name: 'Production Manager',
      email: 'prod@resolveiq.local',
      password_hash: pwHash,
      role: 'production_manager',
      department: 'Production',
      designation: 'Production Manager',
      status: 'active'
    });
    db.users.set('33333333-3333-4333-8333-333333333333', {
      id: '33333333-3333-4333-8333-333333333333',
      full_name: 'Assigned Inspector',
      email: 'inspector@resolveiq.local',
      password_hash: pwHash,
      role: 'inspection_engineer',
      department: 'Inspection',
      designation: 'Inspection Engineer',
      status: 'active'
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
    const toolRegistry = createToolRegistry({
      caseService,
      evidenceService,
      extractionService,
      activityService,
      triageService,
      investigationService
    });
    const agentRunner = createAgentRunner(db, caseService);
    const contextLoader = createAgentContextLoader({ caseService, evidenceService });

    const mockProvider = {
      isConfigured: () => true,
      getDefaultModel: () => 'gemini-3.5-flash-lite',
      async generateStructuredContent({ prompt, systemInstruction }) {
        if (providerBehavior === 'rate_limit') {
          throw categorizeProviderError({ status: 429, message: 'rate limit exceeded' });
        }
        if (providerBehavior === 'invalid_json') {
          return {
            text: '{invalid json',
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 100, outputTokens: 20 }
          };
        }

        if (systemInstruction.includes('Intake & Triage')) {
          return {
            text: JSON.stringify({
              complaintSummary: 'MB-204 bore measured 10.24 mm vs 10.10 mm max; 120 rejected.',
              extractedFacts: ['Part MB-204, Batch B-204'],
              assumptions: [],
              missingInformation: [],
              recommendedSeverity: 'high',
              severityReason: 'Out-of-tolerance bore and 120 rejected parts.',
              riskIndicators: ['Dimensional deviation'],
              suggestedRole: 'inspection_engineer',
              routingReason: 'Inspection verification required.',
              confidence: 'high',
              sourceReferences: []
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 250, outputTokens: 100 }
          };
        }

        if (systemInstruction.includes('Evidence Investigator Specialist')) {
          const idMatches = [...prompt.matchAll(/"evidenceId":"([0-9a-f-]{36})"/g)].map((m) => m[1]);
          const firstEv = idMatches[0];
          return {
            text: JSON.stringify({
              investigationSummary: 'B-204 bore measured 10.24 mm vs 10.00 +/- 0.10 mm spec.',
              observations: ['120 rejected brackets on Batch B-204.'],
              findings: firstEv
                ? [
                    {
                      findingTitle: 'B-204 Bore Oversize Deviation',
                      findingDescription: 'Measured 10.24 mm exceeds 10.10 mm upper tolerance.',
                      findingCategory: 'measurement_deviation',
                      findingStatus: 'supported',
                      classification: 'fact',
                      extractedValues: { measured: 10.24, upperLimit: 10.1 },
                      confidence: 'high',
                      sources: [{ evidenceId: firstEv, referenceType: 'document', referenceNumber: null, excerpt: '10.24 mm' }]
                    }
                  ]
                : [],
              contradictions: [],
              missingEvidence: [],
              confidence: 'high'
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 300, outputTokens: 180 }
          };
        }

        // Root Cause Analysis Specialist
        const uniqueIds = [...db.evidenceFiles.keys()];
        const ev0 = uniqueIds[0];
        const ev1 = uniqueIds[1] || ev0;

        if (providerBehavior === 'invalid_evidence_ref') {
          return {
            text: JSON.stringify({
              analysisStatus: 'completed',
              problemStatement: 'MB-204 bore oversize',
              summary: 'Invalid ref test',
              overallConfidence: 'low',
              fiveWhys: [
                {
                  pathLabel: 'Primary Path',
                  sequenceNumber: 1,
                  question: 'Why was bore oversize?',
                  proposedAnswer: 'Tooling drift',
                  explanation: 'Citing fake ID',
                  supportingEvidence: [
                    { evidenceId: '99999999-9999-4999-8999-999999999999', referenceType: 'document', referenceNumber: null }
                  ],
                  contradictingEvidence: [],
                  confidence: 'low',
                  status: 'supported',
                  isHypothesis: true,
                  missingInformation: []
                }
              ],
              fishbone: { Man: [], Machine: [], Method: [], Material: [], Measurement: [], Environment: [] },
              occurrenceCauses: [],
              escapeCauses: []
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 200, outputTokens: 100 }
          };
        }

        if (providerBehavior === 'insufficient_evidence') {
          return {
            text: JSON.stringify({
              analysisStatus: 'insufficient_evidence',
              problemStatement: 'Case lacks processed inspection or production evidence.',
              summary: 'Insufficient evidence to establish root causes without fabrication.',
              overallConfidence: 'low',
              observedFacts: ['Complaint submitted without supporting inspection logs.'],
              assumptions: [],
              missingInformation: ['Incoming inspection CSV', 'Machine tooling wear log', 'Gauge calibration record'],
              causalPaths: [],
              fiveWhys: [],
              fishbone: { Man: [], Machine: [], Method: [], Material: [], Measurement: [], Environment: [] },
              occurrenceCauses: [],
              escapeCauses: []
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 150, outputTokens: 90 }
          };
        }

        rcaCallCount += 1;
        if (providerBehavior === 'contradiction_rerun') {
          return {
            text: JSON.stringify({
              analysisStatus: 'completed',
              problemStatement: 'MB-204 Batch B-204 bore diameter 10.24 mm (spec 10.00 ± 0.10 mm), 120 pcs rejected.',
              summary: 'Re-analysis after new evidence contradicts initial spindle tooling hypothesis.',
              overallConfidence: 'medium',
              observedFacts: ['120 pieces rejected on Batch B-204', 'Bore measured 10.24 mm'],
              assumptions: ['Fixture clamping pressure stability requires direct verification'],
              missingInformation: ['Fixture clamping pressure log'],
              causalPaths: [
                { pathLabel: 'Fixture Misalignment Path', description: 'Workholding fixture wear rather than spindle tool wear', plausibility: 'medium' }
              ],
              fiveWhys: [
                {
                  pathLabel: 'Fixture Misalignment Path',
                  sequenceNumber: 1,
                  question: 'Why did the bore measure 10.24 mm on Batch B-204?',
                  proposedAnswer: 'Oversize boring cut occurred during machining.',
                  explanation: 'Inspection records confirm 10.24 mm bore.',
                  supportingEvidence: ev0 ? [{ evidenceId: ev0, referenceType: 'document', referenceNumber: null, excerpt: '10.24 mm' }] : [],
                  contradictingEvidence: [],
                  confidence: 'high',
                  status: ev0 ? 'supported' : 'unverified',
                  isHypothesis: false,
                  missingInformation: []
                },
                {
                  pathLabel: 'Fixture Misalignment Path',
                  sequenceNumber: 2,
                  question: 'Why did the earlier tooling-wear hypothesis fail?',
                  proposedAnswer: null,
                  explanation: 'New tooling replacement record contradicts worn-bit hypothesis; chain stopped pending fixture log.',
                  supportingEvidence: [],
                  contradictingEvidence: ev1 ? [{ evidenceId: ev1, referenceType: 'document', referenceNumber: null, excerpt: 'New carbide tool installed' }] : [],
                  confidence: 'low',
                  status: 'contradicted',
                  isHypothesis: true,
                  missingInformation: ['Fixture alignment check sheet']
                }
              ],
              fishbone: {
                Man: [],
                Machine: [
                  {
                    category: 'Machine',
                    causeDescription: 'Fixture clamping wear (replaces contradicted tooling-wear hypothesis)',
                    reasoning: 'Tooling was newly replaced, contradicting tool wear.',
                    supportingEvidence: ev0 ? [{ evidenceId: ev0, referenceType: 'document', referenceNumber: null }] : [],
                    contradictingEvidence: ev1 ? [{ evidenceId: ev1, referenceType: 'document', referenceNumber: null }] : [],
                    confidence: 'medium',
                    validationStatus: 'partially_supported',
                    isDirectEvidence: false,
                    requiredAdditionalEvidence: ['Fixture alignment check sheet']
                  }
                ],
                Method: [],
                Material: [],
                Measurement: [],
                Environment: []
              },
              occurrenceCauses: [
                {
                  title: 'Workholding fixture misalignment hypothesis',
                  description: 'Potential fixture wear after tooling wear was contradicted.',
                  reasoning: 'Tooling replacement log contradicts bit wear.',
                  groundingType: 'hypothesis',
                  confidence: 'medium',
                  validationStatus: 'partially_supported',
                  supportingEvidence: ev0 ? [{ evidenceId: ev0, referenceType: 'document', referenceNumber: null }] : [],
                  contradictingEvidence: ev1 ? [{ evidenceId: ev1, referenceType: 'document', referenceNumber: null }] : [],
                  evidenceGaps: ['Fixture alignment check sheet']
                }
              ],
              escapeCauses: [
                {
                  title: 'Overdue bore gauge calibration / sampling interval',
                  description: 'Inspection failed to catch 10.24 mm before shipment.',
                  reasoning: 'Calibration and inspection sampling gap.',
                  groundingType: 'inferred',
                  confidence: 'medium',
                  validationStatus: 'partially_supported',
                  supportingEvidence: ev1 ? [{ evidenceId: ev1, referenceType: 'document', referenceNumber: null }] : [],
                  contradictingEvidence: [],
                  evidenceGaps: ['In-process SPC sampling log']
                }
              ]
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 450, outputTokens: 320 }
          };
        }

        // Standard MB-204 RCA output (incomplete 3-level Five Whys + non-empty Machine/Measurement + empty Man/Material/Environment)
        return {
          text: JSON.stringify({
            analysisStatus: 'completed',
            problemStatement: 'Part MB-204 automotive metal bracket Batch B-204 bore measured 10.24 mm vs 10.00 ± 0.10 mm spec (120 pcs rejected).',
            summary: 'Bore oversize occurrence linked to machining setup/tooling hypothesis; QC escape linked to inspection/calibration gap.',
            overallConfidence: 'medium',
            observedFacts: [
              '120 pieces rejected in Batch B-204',
              'Observed bore measurement 10.24 mm exceeds 10.10 mm upper tolerance'
            ],
            assumptions: ['Tool wear rate on CNC station 2 is inferred without direct tool-wear log'],
            missingInformation: ['CNC offset adjustment log for Batch B-204'],
            causalPaths: [
              { pathLabel: 'Tooling Drift Path', description: 'Boring tool wear or offset drift during B-204 run', plausibility: 'medium' }
            ],
            fiveWhys: [
              {
                pathLabel: 'Tooling Drift Path',
                sequenceNumber: 1,
                question: 'Why were 120 MB-204 brackets rejected?',
                proposedAnswer: 'Bore diameter measured 10.24 mm, exceeding 10.00 ± 0.10 mm specification.',
                explanation: 'Confirmed in complaint and inspection evidence.',
                supportingEvidence: ev0 ? [{ evidenceId: ev0, referenceType: 'document', referenceNumber: null, excerpt: '10.24 mm' }] : [],
                contradictingEvidence: [],
                confidence: 'high',
                status: ev0 ? 'supported' : 'unverified',
                isHypothesis: false,
                missingInformation: []
              },
              {
                pathLabel: 'Tooling Drift Path',
                sequenceNumber: 2,
                question: 'Why did the boring operation produce a 10.24 mm diameter?',
                proposedAnswer: 'Possible tool offset drift or boring bar wear during Batch B-204.',
                explanation: 'Inferred from production batch data; requires offset log confirmation.',
                supportingEvidence: ev1 ? [{ evidenceId: ev1, referenceType: 'document', referenceNumber: null, excerpt: 'Batch B-204' }] : [],
                contradictingEvidence: [],
                confidence: 'medium',
                status: 'partially_supported',
                isHypothesis: true,
                missingInformation: ['CNC offset adjustment log']
              },
              {
                pathLabel: 'Tooling Drift Path',
                sequenceNumber: 3,
                question: 'Why was offset drift not corrected mid-batch?',
                proposedAnswer: null,
                explanation: 'Insufficient evidence to determine why mid-batch offset correction did not occur.',
                supportingEvidence: [],
                contradictingEvidence: [],
                confidence: 'low',
                status: 'unverified',
                isHypothesis: true,
                missingInformation: ['Operator in-process check sheet']
              }
            ],
            fishbone: {
              Man: [],
              Machine: [
                {
                  category: 'Machine',
                  causeDescription: 'Boring tool offset drift / wear during Batch B-204',
                  reasoning: 'Consistent with 10.24 mm oversize bore across batch.',
                  supportingEvidence: ev1 ? [{ evidenceId: ev1, referenceType: 'document', referenceNumber: null }] : [],
                  contradictingEvidence: [],
                  confidence: 'medium',
                  validationStatus: 'partially_supported',
                  isDirectEvidence: false,
                  requiredAdditionalEvidence: ['CNC offset adjustment log']
                }
              ],
              Method: [],
              Material: [],
              Measurement: [
                {
                  category: 'Measurement',
                  causeDescription: 'Final inspection / calibration gap allowed B-204 release',
                  reasoning: 'Defective parts escaped to customer despite 0.14 mm oversize.',
                  supportingEvidence: ev0 ? [{ evidenceId: ev0, referenceType: 'document', referenceNumber: null }] : [],
                  contradictingEvidence: [],
                  confidence: 'medium',
                  validationStatus: 'partially_supported',
                  isDirectEvidence: false,
                  requiredAdditionalEvidence: ['Gauge R&R / calibration verification']
                }
              ],
              Environment: []
            },
            occurrenceCauses: [
              {
                title: 'Machining bore offset drift / tool wear',
                description: 'Production process cut bore at 10.24 mm instead of 10.00 ± 0.10 mm.',
                reasoning: 'Supported by inspection and production records as a candidate hypothesis.',
                groundingType: 'inferred',
                confidence: 'medium',
                validationStatus: 'partially_supported',
                supportingEvidence: ev1 ? [{ evidenceId: ev1, referenceType: 'document', referenceNumber: null }] : [],
                contradictingEvidence: [],
                evidenceGaps: ['CNC offset adjustment log']
              }
            ],
            escapeCauses: [
              {
                title: 'Outgoing inspection sampling / calibration gap',
                description: 'Quality control failed to detect 10.24 mm bore prior to delivery.',
                reasoning: '120 defective units reached customer without containment.',
                groundingType: 'inferred',
                confidence: 'medium',
                validationStatus: 'partially_supported',
                supportingEvidence: ev0 ? [{ evidenceId: ev0, referenceType: 'document', referenceNumber: null }] : [],
                contradictingEvidence: [],
                evidenceGaps: ['Final inspection sampling plan']
              }
            ]
          }),
          modelName: 'gemini-3.5-flash-lite',
          usage: { inputTokens: 420, outputTokens: 290 }
        };
      }
    };

    const orchestrator = createOrchestrator({
      agentRunner,
      contextLoader,
      provider: mockProvider,
      toolRegistry,
      caseService,
      evidenceService,
      extractionService,
      investigationService,
      rcaService
    });

    const authMiddleware = createAuthMiddleware(sessionService);
    const authController = createAuthController(authService);
    const caseController = createCaseController(
      caseService,
      activityService,
      triageService,
      orchestrator,
      investigationService,
      rcaService
    );
    const evidenceController = createEvidenceController(evidenceService, extractionService);

    const app = createApp({
      customApiRoutes: createApiRoutes({
        authRoutes: createAuthRoutes({
          authController,
          requireAuth: authMiddleware.requireAuth,
          loginLimiter: (_r, _s, n) => n()
        }),
        caseRoutes: createCaseRoutes({
          caseController,
          evidenceController,
          requireAuth: authMiddleware.requireAuth,
          requirePermission: authMiddleware.requirePermission,
          uploadMiddleware: handleEvidenceUpload
        })
      })
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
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
    form.append(
      'file',
      new Blob([buffer], { type: filename.endsWith('.pdf') ? 'application/pdf' : 'text/csv' }),
      filename
    );
    const res = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
      method: 'POST',
      headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf },
      body: form
    });
    assert.equal(res.status, 201);
    return (await res.json()).data.file;
  }

  it('validates structured RCA output schema including incomplete Five Whys and empty Fishbone categories', async () => {
    const parsed = rcaOutputSchema.parse({
      analysisStatus: 'completed',
      problemStatement: 'Bore oversize',
      summary: 'Partial chain',
      overallConfidence: 'low',
      fiveWhys: [
        {
          pathLabel: 'Primary Path',
          sequenceNumber: 1,
          question: 'Why oversize?',
          proposedAnswer: null,
          explanation: 'Missing log',
          confidence: 'low',
          status: 'unverified',
          isHypothesis: true,
          missingInformation: ['CNC log']
        }
      ],
      fishbone: { Man: [], Machine: [], Method: [], Material: [], Measurement: [], Environment: [] },
      occurrenceCauses: [],
      escapeCauses: []
    });
    assert.equal(parsed.fiveWhys.length, 1);
    assert.equal(parsed.fiveWhys[0].proposedAnswer, null);
    assert.deepEqual(parsed.fishbone.Man, []);

    await assert.rejects(
      () =>
        executeWithStructuredRetry({
          schema: rcaOutputSchema,
          maxRetries: 0,
          providerCall: async () => ({
            text: '{"invalid": true}',
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 10, outputTokens: 5 }
          })
        }),
      (err) => err.code === 'AI_SCHEMA_VALIDATION_ERROR'
    );
  });

  it('executes MB-204 end-to-end RCA, rejects invalid refs, handles contradiction re-runs, and enforces RBAC', async () => {
    const qm = await loginAs('qm@resolveiq.local');
    const prod = await loginAs('prod@resolveiq.local');
    const insp = await loginAs('inspector@resolveiq.local');

    // Create MB-204 case assigned to QM + inspector (assigned_to = inspector)
    const createRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({
        title: 'MB-204 Bracket Bore Oversize',
        customer_name: 'Apex Auto',
        supplier_name: 'Precision Metalworks',
        part_number: 'MB-204',
        part_name: 'Automotive Metal Bracket',
        batch_number: 'B-204',
        defect_description: 'Bore diameter measured 10.24 mm against 10.00 +/- 0.10 mm tolerance.',
        rejected_quantity: 120,
        inspected_quantity: 500,
        measurement_value: 10.24,
        measurement_unit: 'mm',
        tolerance_min: 9.9,
        tolerance_max: 10.1,
        severity: 'high',
        assigned_to: '33333333-3333-4333-8333-333333333333'
      })
    });
    assert.equal(createRes.status, 201);
    const caseId = (await createRes.json()).data.case.id;

    // Upload real MB-204 fixtures
    await uploadDemoFile(qm, caseId, 'complaint.pdf', 'complaint');
    await uploadDemoFile(qm, caseId, 'inspection.csv', 'inspection_log');
    await uploadDemoFile(qm, caseId, 'production.csv', 'production_log');
    await uploadDemoFile(qm, caseId, 'calibration.pdf', 'calibration_certificate');

    // Run Phase 2 workflow first
    const wfRes = await fetch(`${baseUrl}/cases/${caseId}/run-workflow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({ run_type: 'initial' })
    });
    assert.equal(wfRes.status, 201, JSON.stringify(await wfRes.clone().json()));

    // RBAC: production_manager and inspection_engineer cannot POST /rca (403)
    const prodRunRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: prod.cookie, 'x-csrf-token': prod.csrf },
      body: JSON.stringify({})
    });
    assert.equal(prodRunRes.status, 403);

    const inspRunRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: insp.cookie, 'x-csrf-token': insp.csrf },
      body: JSON.stringify({})
    });
    assert.equal(inspRunRes.status, 403);

    // 1. Run MB-204 RCA v1
    providerBehavior = 'normal';
    const rca1Res = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({ run_type: 'initial' })
    });
    assert.equal(rca1Res.status, 201);
    const rca1Body = (await rca1Res.json()).data;
    assert.equal(rca1Body.latestVersion.versionNumber, 1);
    assert.equal(rca1Body.latestVersion.fiveWhys.length, 3);
    assert.equal(rca1Body.latestVersion.fiveWhys[2].proposedAnswer, null);
    assert.equal(rca1Body.latestVersion.fishbone.Man.length, 0);
    assert.equal(rca1Body.latestVersion.fishbone.Machine.length, 1);
    assert.equal(rca1Body.latestVersion.occurrenceCauses.length, 1);
    assert.equal(rca1Body.latestVersion.escapeCauses.length, 1);

    // Case isolation: unassigned inspector gets 403 on GET /rca
    const unassignedGetRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      headers: { Cookie: insp.cookie }
    });
    assert.equal(unassignedGetRes.status, 403);

    // Assign inspector, then inspector CAN view GET /rca (rca.view)
    const assignRes = await fetch(`${baseUrl}/cases/${caseId}/assign`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({ assigned_to: '33333333-3333-4333-8333-333333333333' })
    });
    assert.equal(assignRes.status, 200);

    const inspGetRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      headers: { Cookie: insp.cookie }
    });
    assert.equal(inspGetRes.status, 200);

    // 2. Reject invalid evidence references
    providerBehavior = 'invalid_evidence_ref';
    const badRefRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(badRefRes.status, 400);
    assert.equal((await badRefRes.json()).error.code, 'INVALID_SOURCE_REFERENCE');

    // 3. Re-investigation after contradictory evidence -> creates v2 and preserves v1
    providerBehavior = 'contradiction_rerun';
    const rca2Res = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({ run_type: 'reinvestigation' })
    });
    assert.equal(rca2Res.status, 201);
    const rca2Body = (await rca2Res.json()).data;
    assert.equal(rca2Body.latestVersion.versionNumber, 2);
    assert.equal(rca2Body.latestVersion.fiveWhys[1].status, 'contradicted');
    assert.ok(rca2Body.latestVersion.fiveWhys[1].contradictingEvidence.length > 0);
    assert.equal(rca2Body.versions.length, 2);

    // Verify v1 preserved via GET /rca/versions/1
    const v1Res = await fetch(`${baseUrl}/cases/${caseId}/rca/versions/1`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal(v1Res.status, 200);
    assert.equal((await v1Res.json()).data.version.versionNumber, 1);

    // 4. Insufficient evidence state
    providerBehavior = 'insufficient_evidence';
    const rca3Res = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({ run_type: 'manual_rerun' })
    });
    assert.equal(rca3Res.status, 201);
    assert.equal((await rca3Res.json()).data.latestVersion.analysisStatus, 'insufficient_evidence');

    // 5. Provider failure propagation
    providerBehavior = 'rate_limit';
    const failRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(failRes.status, 429);

    // 6. Closed case eligibility check (409)
    db.cases.get(caseId).status = 'closed';
    providerBehavior = 'normal';
    const closedRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({})
    });
    assert.equal(closedRes.status, 409);
    assert.equal((await closedRes.json()).error.code, 'CASE_NOT_ELIGIBLE_FOR_RCA');
    assert.ok(rcaCallCount >= 2);
  });
});
