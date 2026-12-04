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
const { createDashboardRoutes } = await import('../src/routes/dashboardRoutes.js');
const { createAuthController } = await import('../src/controllers/authController.js');
const { createCaseController } = await import('../src/controllers/caseController.js');
const { createEvidenceController } = await import('../src/controllers/evidenceController.js');
const { createDashboardController } = await import('../src/controllers/dashboardController.js');
const { createAuthMiddleware } = await import('../src/middleware/auth.js');
const { createAuthService } = await import('../src/services/authService.js');
const { createSessionService } = await import('../src/services/sessionService.js');
const { createActivityService } = await import('../src/services/activityService.js');
const { createCaseService } = await import('../src/services/caseService.js');
const { createEvidenceService } = await import('../src/services/evidenceService.js');
const { createExtractionService } = await import('../src/services/extractionService.js');
const { createTriageService } = await import('../src/services/triageService.js');
const { createInvestigationService } = await import('../src/services/investigationService.js');
const { createDashboardService } = await import('../src/services/dashboardService.js');
const { createToolRegistry } = await import('../src/agents/tools/toolRegistry.js');
const { createAgentRunner } = await import('../src/agents/agentRunner.js');
const { createOrchestrator } = await import('../src/agents/orchestrator.js');
const { createAgentContextLoader } = await import('../src/agents/agentContext.js');
const { handleEvidenceUpload } = await import('../src/middleware/upload.js');
const { hashPassword } = await import('../src/utils/password.js');

function createPhase2E2EDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const caseSequences = new Map();
  const evidenceFiles = new Map();
  const extractions = new Map();
  const chunks = [];
  const triageResults = [];
  const versions = [];
  const findings = [];
  const findingSources = [];
  const evidenceRequests = [];
  const agentRuns = new Map();
  const activities = [];

  const executor = {
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('INSERT INTO sessions')) {
        const [id, user_id, session_token_hash, csrf_token_hash, expires_at] = params;
        sessions.set(id, { id, user_id, session_token_hash, csrf_token_hash, expires_at, revoked_at: null });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM sessions s INNER JOIN users u')) {
        const s = [...sessions.values()].find((x) => x.session_token_hash === params[0]);
        if (!s) return [[]];
        const u = users.get(s.user_id);
        return u ? [[{ session_id: s.id, user_id: s.user_id, csrf_token_hash: s.csrf_token_hash, expires_at: s.expires_at, revoked_at: s.revoked_at, u_id: u.id, full_name: u.full_name, email: u.email, role: u.role, status: u.status }]] : [[]];
      }
      if (normalized.startsWith('UPDATE sessions') || normalized.startsWith('DELETE FROM sessions')) return [{ affectedRows: 1 }];
      if (normalized.includes('FROM users WHERE email = ?')) {
        const u = [...users.values()].find((x) => x.email === params[0]);
        return [u ? [u] : []];
      }
      if (normalized.startsWith('UPDATE users SET last_login_at')) return [{ affectedRows: 1 }];

      if (normalized.startsWith('INSERT INTO case_sequences')) {
        caseSequences.set(params[0], (caseSequences.get(params[0]) || 0) + 1);
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('SELECT current_value FROM case_sequences')) {
        return [[{ current_value: caseSequences.get(params[0]) || 1 }]];
      }
      if (normalized.startsWith('INSERT INTO cases')) {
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
      if (normalized.includes('FROM cases c LEFT JOIN users assignee') && normalized.includes('WHERE c.id = ?')) {
        const c = cases.get(params[0]);
        return [c ? [c] : []];
      }
      if (normalized.startsWith('UPDATE cases SET status = ?')) {
        const c = cases.get(params[1]);
        if (c) c.status = params[0];
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM cases WHERE id <> ? AND part_number = ?')) return [[]];

      if (normalized.includes('FROM evidence_files WHERE case_id = ? AND file_hash = ?')) return [[]];
      if (normalized.includes('FROM evidence_files WHERE id = ? AND case_id = ?')) {
        const e = evidenceFiles.get(params[0]);
        return [e && e.case_id === params[1] && !e.archived_at ? [e] : []];
      }
      if (normalized.startsWith('INSERT INTO evidence_files')) {
        const [id, case_id, original_filename, stored_filename, storage_path, mime_type, file_extension, file_size, file_hash, document_type, uploaded_by] = params;
        evidenceFiles.set(id, {
          id, case_id, original_filename, stored_filename, storage_path, mime_type, file_extension,
          file_size, file_hash, document_type, parser_version: null, page_or_row_count: null,
          extraction_error: null, processed_at: null, processing_status: 'uploaded',
          uploaded_by, archived_at: null, created_at: new Date(), updated_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM evidence_files e') && normalized.includes('WHERE e.id = ?')) {
        const e = evidenceFiles.get(params[0]);
        return [e && !e.archived_at ? [e] : []];
      }
      if (normalized.includes('FROM evidence_files WHERE id = ? AND archived_at IS NULL')) {
        const e = evidenceFiles.get(params[0]);
        return [e && !e.archived_at ? [e] : []];
      }
      if (normalized.includes('FROM evidence_files e') && normalized.includes('WHERE e.case_id = ?')) {
        return [[...evidenceFiles.values()].filter((e) => e.case_id === params[0] && !e.archived_at)];
      }
      if (normalized.startsWith('UPDATE evidence_files SET processing_status = \'processing\'')) return [{ affectedRows: 1 }];
      if (normalized.startsWith('UPDATE evidence_files SET processing_status = \'failed\'')) {
        const e = evidenceFiles.get(params[1]);
        if (e) { e.processing_status = 'failed'; e.extraction_error = params[0]; }
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('UPDATE evidence_files SET processing_status = ?, parser_version = ?')) {
        const [status, parser_version, page_or_row_count, id] = params;
        const e = evidenceFiles.get(id);
        if (e) Object.assign(e, { processing_status: status, parser_version, page_or_row_count });
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('DELETE FROM evidence_extractions')) return [{ affectedRows: 0 }];
      if (normalized.startsWith('INSERT INTO evidence_extractions')) {
        const [id, evidence_id, case_id, document_format, parser_version, extraction_status, total_pages, total_rows] = params;
        extractions.set(evidence_id, { id, evidence_id, case_id, document_format, parser_version, extraction_status, total_pages, total_rows, extracted_at: new Date() });
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('INSERT INTO evidence_extraction_chunks')) {
        const [id, extraction_id, evidence_id, case_id, reference_number, content_text, structured_json] = params;
        chunks.push({ id, extraction_id, evidence_id, case_id, chunk_type: normalized.includes("'page'") ? 'page' : 'row', reference_number, content_text, structured_json: JSON.parse(structured_json) });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM evidence_extractions WHERE evidence_id = ?')) {
        const ex = extractions.get(params[0]);
        return [ex ? [ex] : []];
      }
      if (normalized.includes('FROM evidence_extraction_chunks WHERE extraction_id = ?')) {
        return [chunks.filter((c) => c.extraction_id === params[0])];
      }

      if (normalized.includes('FROM agent_runs WHERE case_id = ? AND agent_name = ? AND status IN')) return [[]];
      if (normalized.startsWith('INSERT INTO agent_runs')) {
        const [id, case_id, agent_name, run_type, status] = params;
        agentRuns.set(id, { id, case_id, agent_name, run_type, status, created_at: new Date() });
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('UPDATE agent_runs')) {
        const r = agentRuns.get(params[params.length - 1]);
        if (r) r.status = params[0];
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM agent_runs r INNER JOIN cases c') && normalized.includes('WHERE r.id = ?')) {
        const r = agentRuns.get(params[0]);
        return r ? [[{ ...r, case_number: cases.get(r.case_id)?.case_number }]] : [[]];
      }
      if (normalized.startsWith('INSERT INTO agent_logs')) return [{ affectedRows: 1 }];
      if (normalized.startsWith('INSERT INTO case_activities')) {
        activities.unshift({ id: params[0], case_id: params[1], event_type: params[3], description: params[4], created_at: new Date() });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM case_activities a')) return [activities.slice(0, 8)];

      if (normalized.includes('SELECT COALESCE(MAX(version), 0) AS max_ver FROM case_triage_results')) {
        return [[{ max_ver: triageResults.reduce((m, r) => Math.max(m, r.version), 0) }]];
      }
      if (normalized.startsWith('INSERT INTO case_triage_results')) {
        triageResults.push({ id: params[0], case_id: params[1], version: params[3], recommended_severity: params[8], suggested_role: params[12] });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM case_triage_results')) {
        return [triageResults.slice().reverse()];
      }

      if (normalized.includes('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM investigation_versions')) {
        return [[{ max_ver: versions.reduce((m, r) => Math.max(m, r.version_number), 0) }]];
      }
      if (normalized.startsWith('INSERT INTO investigation_versions')) {
        versions.push({ id: params[0], case_id: params[1], version_number: params[3], trigger_type: params[4], summary: params[5] });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM investigation_versions WHERE case_id = ?')) {
        return [versions.slice().reverse()];
      }
      if (normalized.startsWith('INSERT INTO evidence_findings')) {
        findings.push({ id: params[0], case_id: params[1], finding_title: params[4], finding_status: params[7] });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM evidence_findings WHERE case_id = ?')) return [findings];
      if (normalized.startsWith('INSERT INTO finding_sources')) {
        findingSources.push({ id: params[0], finding_id: params[1], evidence_id: params[2] });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM finding_sources fs')) return [findingSources];
      if (normalized.startsWith('INSERT INTO evidence_requests')) {
        evidenceRequests.push({ id: params[0], case_id: params[1], requested_information: params[3] });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM evidence_requests WHERE case_id = ?')) return [evidenceRequests];

      // Dashboard queries
      if (normalized.includes('SELECT c.status, COUNT(*) AS count FROM cases c')) {
        const counts = new Map();
        for (const c of cases.values()) counts.set(c.status, (counts.get(c.status) || 0) + 1);
        return [[...counts.entries()].map(([status, count]) => ({ status, count }))];
      }
      if (normalized.includes('SELECT c.severity, COUNT(*) AS count FROM cases c')) {
        return [[{ severity: 'high', count: cases.size }]];
      }
      if (normalized.includes('FROM cases c') && normalized.includes('LIMIT 5')) {
        return [[...cases.values()].slice(0, 5)];
      }
      if (normalized.includes("ef.processing_status = 'failed'")) {
        return [[{ count: [...evidenceFiles.values()].filter((e) => e.processing_status === 'failed').length }]];
      }
      if (normalized.includes('FROM agent_runs r')) {
        return [[{ status: 'completed', count: [...agentRuns.values()].filter((r) => r.status === 'completed').length }]];
      }
      if (normalized.includes('FROM evidence_findings f')) {
        return [[{ count: findings.length }]];
      }

      throw new Error(`Unhandled mock SQL: ${normalized}`);
    }
  };

  return {
    users, cases, evidenceFiles, triageResults, versions, findings,
    query: executor.query,
    async getConnection() {
      return {
        async beginTransaction() {},
        query: executor.query,
        async commit() {},
        async rollback() {},
        release() {}
      };
    }
  };
}

function parseSetCookies(res) {
  const jar = {};
  for (const h of res.headers.getSetCookie()) {
    const [pair] = h.split(';');
    const idx = pair.indexOf('=');
    jar[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
  }
  return jar;
}

describe('Phase 2E Full MB-204 End-to-End Integration', () => {
  let db;
  let tempDir;
  let server;
  let baseUrl;

  before(async () => {
    db = createPhase2E2EDb();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-p2e-'));
    const pw = await hashPassword('Password@123');
    const qmId = crypto.randomUUID();
    db.users.set(qmId, { id: qmId, full_name: 'QM', email: 'quality@resolveiq.demo', password_hash: pw, role: 'quality_manager', status: 'active' });

    const sessionService = createSessionService(db);
    const authService = createAuthService(db, sessionService);
    const activityService = createActivityService(db);
    const caseService = createCaseService(db, activityService);
    const evidenceService = createEvidenceService(db, caseService, activityService, tempDir);
    const extractionService = createExtractionService(db, evidenceService, caseService, activityService);
    const triageService = createTriageService(db, caseService, activityService);
    const investigationService = createInvestigationService(db, caseService, activityService);
    const dashboardService = createDashboardService(db, activityService);
    const toolRegistry = createToolRegistry({
      caseService, evidenceService, extractionService, activityService, triageService, investigationService
    });
    const agentRunner = createAgentRunner(db, caseService);
    const contextLoader = createAgentContextLoader({ caseService, evidenceService });

    const mockProvider = {
      getDefaultModel: () => 'gemini-2.5-flash',
      async generateStructuredContent({ systemInstruction }) {
        const firstEvidenceId = [...db.evidenceFiles.keys()][0];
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
            modelName: 'gemini-2.5-flash',
            usage: { inputTokens: 300, outputTokens: 100 }
          };
        }

        return {
          text: JSON.stringify({
            investigationSummary: 'Correlated MB-204 complaint with inspection.csv and production.csv.',
            observations: ['Batch B-204 records matched'],
            findings: [{
              findingTitle: 'MB-204 bore deviation confirmed in inspection records',
              findingDescription: 'Measured 10.24 mm above 10.10 mm tolerance.',
              findingCategory: 'measurement_deviation',
              findingStatus: 'supported',
              classification: 'fact',
              confidence: 'high',
              sources: [{ evidenceId: firstEvidenceId, referenceType: 'document', excerpt: 'MB-204' }]
            }],
            contradictions: [],
            missingEvidence: [],
            confidence: 'high'
          }),
          modelName: 'gemini-2.5-flash',
          usage: { inputTokens: 420, outputTokens: 130 }
        };
      }
    };

    const orchestrator = createOrchestrator({
      agentRunner, contextLoader, provider: mockProvider, toolRegistry,
      caseService, evidenceService, extractionService, investigationService
    });
    const authMw = createAuthMiddleware(sessionService);

    const app = createApp({
      customApiRoutes: createApiRoutes({
        authRoutes: createAuthRoutes({ authController: createAuthController(authService), requireAuth: authMw.requireAuth, loginLimiter: (_r, _s, n) => n() }),
        caseRoutes: createCaseRoutes({
          caseController: createCaseController(caseService, activityService, triageService, orchestrator, investigationService),
          evidenceController: createEvidenceController(evidenceService, extractionService),
          requireAuth: authMw.requireAuth,
          requirePermission: authMw.requirePermission,
          uploadMiddleware: handleEvidenceUpload
        }),
        dashboardRoutes: createDashboardRoutes({
          dashboardController: createDashboardController(dashboardService),
          requireAuth: authMw.requireAuth,
          requirePermission: authMw.requirePermission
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

  it('executes complete MB-204 workflow with real demo-data PDF/CSV fixtures and re-investigation', async () => {
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'quality@resolveiq.demo', password: 'Password@123' })
    });
    const jar = parseSetCookies(loginRes);
    const cookie = `resolveiq_session=${jar.resolveiq_session}`;
    const csrf = jar.resolveiq_csrf;

    // Step 1: Create MB-204 case
    const caseRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Northstar Automotive',
        part_number: 'MB-204',
        batch_number: 'B-204',
        defect_description: 'Hole diameter 10.24 mm exceeds 10.00 mm +/- 0.10 mm',
        rejected_quantity: 120,
        inspected_quantity: 500,
        measurement_value: 10.24,
        measurement_unit: 'mm',
        tolerance_min: 9.9,
        tolerance_max: 10.1,
        severity: 'high'
      })
    });
    assert.equal(caseRes.status, 201);
    const caseId = (await caseRes.json()).data.case.id;

    // Step 2 & 3: Upload real demo-data fixtures (complaint.pdf, inspection.csv, production.csv)
    for (const [filename, mime] of [
      ['complaint.pdf', 'application/pdf'],
      ['inspection.csv', 'text/csv'],
      ['production.csv', 'text/csv']
    ]) {
      const buf = await fs.readFile(path.join(DEMO_DATA_DIR, filename));
      const form = new FormData();
      form.append('file', new Blob([buf], { type: mime }), filename);
      const up = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
        method: 'POST',
        headers: { Cookie: cookie, 'X-CSRF-Token': csrf },
        body: form
      });
      assert.equal(up.status, 201);
      const ev = (await up.json()).data.evidence;
      assert.ok(['processed', 'requires_manual_review'].includes(ev.processing_status));
    }

    // Step 4-6: Run coordinated Phase 2 workflow
    const wf1 = await fetch(`${baseUrl}/cases/${caseId}/run-workflow`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ run_type: 'initial' })
    });
    assert.equal(wf1.status, 201);
    const wf1Body = await wf1.json();
    assert.equal(wf1Body.data.status, 'completed');
    assert.equal(db.cases.get(caseId).status, 'investigating');

    // Step 7: Upload calibration.pdf and trigger re-investigation
    const calBuf = await fs.readFile(path.join(DEMO_DATA_DIR, 'calibration.pdf'));
    const calForm = new FormData();
    calForm.append('file', new Blob([calBuf], { type: 'application/pdf' }), 'calibration.pdf');
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/evidence`, { method: 'POST', headers: { Cookie: cookie, 'X-CSRF-Token': csrf }, body: calForm })).status,
      201
    );

    const wf2 = await fetch(`${baseUrl}/cases/${caseId}/run-workflow`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ run_type: 'reinvestigation' })
    });
    assert.equal(wf2.status, 201);
    assert.equal(db.triageResults.length, 2);
    assert.equal(db.versions.length, 2);
    assert.equal(db.findings.length, 2);

    // Dashboard reflects real counts
    const dashRes = await fetch(`${baseUrl}/dashboard`, { headers: { Cookie: cookie } });
    assert.equal(dashRes.status, 200);
    const dashBody = await dashRes.json();
    assert.equal(dashBody.data.totals.activeInvestigations, 1);
    assert.equal(dashBody.data.totals.completedAgentRuns, 4);
    assert.equal(dashBody.data.totals.findingsCreated, 2);
  });
});
