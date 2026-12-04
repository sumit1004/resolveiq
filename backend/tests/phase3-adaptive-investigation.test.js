import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPhase3FullMockDb } from './helpers/phase3TestDb.js';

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

describe('Phase 3F Adaptive Investigation & Calibration Contradiction Scenario', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-p3f-adapt-'));
    db = createPhase3FullMockDb();
    const pwHash = await hashPassword('Password@123');
    db.users.set('11111111-1111-4111-8111-111111111111', {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'QM Lead', email: 'qm@resolveiq.local', password_hash: pwHash,
      role: 'quality_manager', department: 'Quality', designation: 'Quality Manager', status: 'active'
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
    const toolRegistry = createToolRegistry({ caseService, evidenceService, extractionService, activityService, triageService, investigationService });
    const agentRunner = createAgentRunner(db, caseService);
    const contextLoader = createAgentContextLoader({ caseService, evidenceService });

    const mockProvider = {
      isConfigured: () => true,
      getDefaultModel: () => 'gemini-3.5-flash-lite',
      async generateStructuredContent({ prompt, systemInstruction }) {
        const files = [...db.evidenceFiles.values()];
        const calFile = files.find((f) => f.original_filename === 'calibration.pdf');
        const ev0 = files[0]?.id;

        if (systemInstruction.includes('Intake & Triage')) {
          return {
            text: JSON.stringify({
              complaintSummary: 'MB-204 bore oversize.', extractedFacts: ['B-204'], assumptions: [], missingInformation: [],
              recommendedSeverity: 'high', severityReason: 'Out of spec.', riskIndicators: [], suggestedRole: 'inspection_engineer',
              routingReason: 'Check.', confidence: 'high', sourceReferences: []
            }),
            modelName: 'gemini-3.5-flash-lite', usage: { inputTokens: 100, outputTokens: 50 }
          };
        }
        if (systemInstruction.includes('Evidence Investigator Specialist')) {
          return {
            text: JSON.stringify({
              investigationSummary: calFile ? 'Calibration certificate contradicts calibration drift.' : 'Initial investigation.',
              observations: ['B-204 10.24 mm'],
              findings: [{ findingTitle: 'B-204 Bore', findingDescription: '10.24 mm', findingCategory: 'measurement_deviation', findingStatus: 'supported', classification: 'fact', confidence: 'high', sources: [{ evidenceId: ev0, referenceType: 'document' }] }],
              contradictions: calFile ? [{ description: 'Valid calibration contradicts drift', sourceA: 'production.csv', sourceB: 'calibration.pdf', conflictingValues: 'Valid cal vs drift', whyItMatters: 'Eliminates cal drift', recommendedVerificationStep: 'Check tooling' }] : [],
              missingEvidence: [], confidence: 'high'
            }),
            modelName: 'gemini-3.5-flash-lite', usage: { inputTokens: 150, outputTokens: 100 }
          };
        }
        if (systemInstruction.includes('Root Cause Validation')) {
          const parsed = JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.indexOf('\n<untrusted_document_data>')));
          return {
            text: JSON.stringify({
              overallStatus: 'completed',
              summary: calFile ? 'Calibration certificate weakens calibration drift.' : 'Initial validation.',
              candidateValidations: (parsed.candidatesToValidate || []).map((c) => ({
                candidateId: c.candidateId, causeTrack: c.causeTrack,
                validationStatus: calFile ? 'weakened' : 'supported',
                confidence: calFile ? 'low' : 'medium',
                confidenceReasoning: calFile ? 'Valid calibration weakens drift.' : 'Initial.',
                supportingEvidenceCount: 1, contradictingEvidenceCount: calFile ? 1 : 0, missingEvidenceCount: 0,
                majorUncertainty: 'Tool wear', evidenceCoverage: 'partial', validationReasoning: 'Checked.',
                evaluationDimensions: { sourceValidity: 'valid', partBatchRelevance: 'direct', timeRelevance: 'within_window', measurementConsistency: 'inconsistent', evidenceReliability: 'high' },
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }],
                contradictingEvidence: calFile ? [{ evidenceId: calFile.id, referenceType: 'document' }] : [],
                missingEvidence: [], requiredInvestigation: []
              }))
            }),
            modelName: 'gemini-3.5-flash-lite', usage: { inputTokens: 150, outputTokens: 100 }
          };
        }
        if (systemInstruction.includes('Action Planner')) {
          const parsed = JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.indexOf('\n<untrusted_document_data>')));
          const occ = parsed.eligibleCauses[0];
          return {
            text: JSON.stringify({
              planSummary: 'Draft CAPA', eligibility: { eligible: true, reason: 'Eligible' },
              containmentRecommendations: [{ sourceCauseId: occ.sourceCauseId, causeTrack: occ.causeTrack, actionType: 'containment', title: 'Contain B-204', description: 'Check.', causeRelationship: 'Contain.', expectedOutcome: 'Safe.', priority: 'high', suggestedOwnerRole: 'quality_manager', completionCriteria: 'Done', requiredEvidence: 'Log', supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }] }],
              correctiveActions: [], preventiveActions: [], escapePreventionActions: [], verificationPlan: []
            }),
            modelName: 'gemini-3.5-flash-lite', usage: { inputTokens: 150, outputTokens: 100 }
          };
        }
        return {
          text: JSON.stringify({
            analysisStatus: 'completed', problemStatement: 'MB-204', summary: calFile ? 'Re-evaluated RCA v2' : 'Initial RCA v1', overallConfidence: 'medium',
            fiveWhys: [], fishbone: { Man: [], Machine: [], Method: [], Material: [], Measurement: [], Environment: [] },
            occurrenceCauses: [{ title: calFile ? 'Tooling wear (calibration valid)' : 'Machine calibration drift', description: 'Hypothesis.', reasoning: 'Data.', groundingType: 'hypothesis', confidence: calFile ? 'low' : 'medium', validationStatus: 'partially_supported', supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }], contradictingEvidence: calFile ? [{ evidenceId: calFile.id, referenceType: 'document' }] : [], evidenceGaps: [] }],
            escapeCauses: []
          }),
          modelName: 'gemini-3.5-flash-lite', usage: { inputTokens: 150, outputTokens: 100 }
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

  it('adapts conclusions when calibration.pdf contradicts calibration drift and flags outdated action plans', async () => {
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'qm@resolveiq.local', password: 'Password@123' })
    });
    const jar = parseSetCookies(loginRes);
    const auth = { cookie: `resolveiq_session=${jar.resolveiq_session}`, csrf: jar.resolveiq_csrf };

    const cRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: auth.cookie, 'x-csrf-token': auth.csrf },
      body: JSON.stringify({
        title: 'MB-204 Adaptive', customer_name: 'Apex', supplier_name: 'PM',
        part_number: 'MB-204', batch_number: 'B-204', defect_description: 'Bore 10.24 mm.', rejected_quantity: 120, severity: 'high'
      })
    });
    const caseId = (await cRes.json()).data.case.id;

    for (const [fn, dt] of [['complaint.pdf', 'complaint'], ['inspection.csv', 'inspection_log'], ['production.csv', 'production_log']]) {
      const form = new FormData();
      form.append('document_type', dt);
      form.append('file', new Blob([await fs.readFile(path.join(DEMO_DATA_DIR, fn))], { type: fn.endsWith('.pdf') ? 'application/pdf' : 'text/csv' }), fn);
      assert.equal((await fetch(`${baseUrl}/cases/${caseId}/evidence`, { method: 'POST', headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf }, body: form })).status, 201);
    }

    // Initial investigation + RCA v1 + Action Plan v1
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/run-workflow`, { method: 'POST', headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 201);
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/rca`, { method: 'POST', headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 201);
    const plan1 = (await (await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, { method: 'POST', headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf, 'Content-Type': 'application/json' }, body: '{}' })).json()).data.plan;

    // Upload contradicting calibration.pdf
    const calForm = new FormData();
    calForm.append('document_type', 'calibration_certificate');
    calForm.append('file', new Blob([await fs.readFile(path.join(DEMO_DATA_DIR, 'calibration.pdf'))], { type: 'application/pdf' }), 'calibration.pdf');
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/evidence`, { method: 'POST', headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf }, body: calForm })).status, 201);

    // Re-run investigation + RCA v2 + Validation
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/run-workflow`, { method: 'POST', headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ run_type: 'reinvestigation' }) })).status, 201);
    const rca2Res = await fetch(`${baseUrl}/cases/${caseId}/rca`, { method: 'POST', headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ run_type: 'reinvestigation' }) });
    assert.equal(rca2Res.status, 201);
    const rca2Data = (await rca2Res.json()).data;
    assert.equal(rca2Data.latestVersion.versionNumber, 2);
    assert.equal(rca2Data.versions.length, 2);

    const val2 = (await (await fetch(`${baseUrl}/cases/${caseId}/rca/2/validate`, { method: 'POST', headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf, 'Content-Type': 'application/json' }, body: '{}' })).json()).data.latestValidation;
    assert.equal(val2.candidateValidations[0].validationStatus, 'weakened');
    assert.equal(val2.candidateValidations[0].confidence, 'low');

    // Action plan referencing RCA v1 is now flagged isRcaOutdated: true
    const staleCheck = (await (await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan1.id}`, { headers: { Cookie: auth.cookie } })).json()).data.plan;
    assert.equal(staleCheck.isRcaOutdated, true);
  });
});
