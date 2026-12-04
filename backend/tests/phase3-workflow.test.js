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

describe('Phase 3F Complete 11-Stage MB-204 Workflow', () => {
  let server;
  let baseUrl;
  let db;
  let tempDir;

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-p3f-wf-'));
    db = createPhase3FullMockDb();
    const pwHash = await hashPassword('Password@123');

    db.users.set('11111111-1111-4111-8111-111111111111', {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'QM Lead', email: 'qm@resolveiq.local', password_hash: pwHash,
      role: 'quality_manager', department: 'Quality', designation: 'Quality Manager', status: 'active'
    });
    db.users.set('44444444-4444-4444-8444-444444444444', {
      id: '44444444-4444-4444-8444-444444444444',
      full_name: 'Plant Admin', email: 'admin@resolveiq.local', password_hash: pwHash,
      role: 'admin', department: 'Management', designation: 'Admin', status: 'active'
    });
    db.users.set('22222222-2222-4222-8222-222222222222', {
      id: '22222222-2222-4222-8222-222222222222',
      full_name: 'Prod Manager', email: 'prod@resolveiq.local', password_hash: pwHash,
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
    const toolRegistry = createToolRegistry({ caseService, evidenceService, extractionService, activityService, triageService, investigationService });
    const agentRunner = createAgentRunner(db, caseService);
    const contextLoader = createAgentContextLoader({ caseService, evidenceService });

    const mockProvider = {
      isConfigured: () => true,
      getDefaultModel: () => 'gemini-3.5-flash-lite',
      async generateStructuredContent({ prompt, systemInstruction }) {
        const evIds = [...db.evidenceFiles.keys()];
        const ev0 = evIds[0];
        const ev1 = evIds[1] || ev0;

        if (systemInstruction.includes('Intake & Triage')) {
          return {
            text: JSON.stringify({
              complaintSummary: 'MB-204 Batch B-204 bore 10.24 mm vs 10.00 +/- 0.10 mm; 120 rejected.',
              extractedFacts: ['Part MB-204', 'Batch B-204', '10.24 mm observed'],
              assumptions: [],
              missingInformation: [],
              recommendedSeverity: 'high',
              severityReason: '120 pieces out of tolerance.',
              riskIndicators: ['Dimensional deviation'],
              suggestedRole: 'inspection_engineer',
              routingReason: 'Inspection review needed.',
              confidence: 'high',
              sourceReferences: []
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 200, outputTokens: 100 }
          };
        }
        if (systemInstruction.includes('Evidence Investigator Specialist')) {
          return {
            text: JSON.stringify({
              investigationSummary: 'Correlated complaint, inspection, and production logs for B-204.',
              observations: ['10.24 mm exceeds 10.10 mm upper limit.'],
              findings: [{
                findingTitle: 'B-204 Bore Oversize',
                findingDescription: 'Measured 10.24 mm vs 10.10 mm max.',
                findingCategory: 'measurement_deviation',
                findingStatus: 'supported',
                classification: 'fact',
                extractedValues: { measured: 10.24 },
                confidence: 'high',
                sources: [{ evidenceId: ev0, referenceType: 'document', excerpt: '10.24 mm' }]
              }],
              contradictions: [],
              missingEvidence: [],
              confidence: 'high'
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 250, outputTokens: 150 }
          };
        }
        if (systemInstruction.includes('Root Cause Validation')) {
          const parsed = JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.indexOf('\n<untrusted_document_data>')));
          return {
            text: JSON.stringify({
              overallStatus: 'completed',
              summary: 'Occurrence and escape candidates evaluated independently.',
              candidateValidations: (parsed.candidatesToValidate || []).map((c) => ({
                candidateId: c.candidateId,
                causeTrack: c.causeTrack,
                validationStatus: 'supported',
                confidence: 'medium',
                confidenceReasoning: 'Supported by inspection/production records.',
                supportingEvidenceCount: 1,
                contradictingEvidenceCount: 0,
                missingEvidenceCount: 0,
                majorUncertainty: 'Tool wear log pending',
                evidenceCoverage: 'partial',
                validationReasoning: 'Evidence supports further action.',
                evaluationDimensions: { sourceValidity: 'valid', partBatchRelevance: 'direct', timeRelevance: 'within_window', measurementConsistency: 'consistent', evidenceReliability: 'medium' },
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }],
                contradictingEvidence: [],
                missingEvidence: [],
                requiredInvestigation: []
              }))
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 220, outputTokens: 180 }
          };
        }
        if (systemInstruction.includes('Action Planner')) {
          const parsed = JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.indexOf('\n<untrusted_document_data>')));
          const occ = parsed.eligibleCauses.find((c) => c.causeTrack === 'occurrence');
          const esc = parsed.eligibleCauses.find((c) => c.causeTrack === 'escape');
          return {
            text: JSON.stringify({
              planSummary: 'MB-204 Draft CAPA Plan',
              eligibility: { eligible: true, reason: 'Eligible' },
              containmentRecommendations: [{
                sourceCauseId: occ.sourceCauseId, causeTrack: 'occurrence', actionType: 'containment',
                title: 'Containment Check B-204', description: 'Check stock.', causeRelationship: 'Contain.',
                expectedOutcome: 'Zero escape.', priority: 'high', suggestedOwnerRole: 'production_manager',
                suggestedDurationDays: 2, completionCriteria: 'Stock checked', requiredEvidence: 'Log',
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
              }],
              correctiveActions: [{
                sourceCauseId: occ.sourceCauseId, causeTrack: 'occurrence', actionType: 'corrective',
                title: 'Reset CNC Boring Offset', description: 'Reset offset.', causeRelationship: 'Fix bore.',
                expectedOutcome: 'In spec.', priority: 'high', suggestedOwnerRole: 'production_manager',
                suggestedDurationDays: 3, completionCriteria: 'First article pass', requiredEvidence: 'Setup sheet',
                supportingEvidence: [{ evidenceId: ev1, referenceType: 'document' }]
              }],
              preventiveActions: [{
                sourceCauseId: occ.sourceCauseId, causeTrack: 'occurrence', actionType: 'preventive',
                title: 'Update CNC Work Instruction', description: 'Add check.', causeRelationship: 'Prevent.',
                expectedOutcome: 'Controlled.', priority: 'medium', suggestedOwnerRole: 'production_manager',
                suggestedDurationDays: 7, completionCriteria: 'WI released', requiredEvidence: 'WI PDF',
                supportingEvidence: [{ evidenceId: ev1, referenceType: 'document' }]
              }],
              escapePreventionActions: [{
                sourceCauseId: esc.sourceCauseId, causeTrack: 'escape', actionType: 'escape_prevention',
                title: 'Enforce QC Release Gate', description: 'Hold gate.', causeRelationship: 'Prevent escape.',
                expectedOutcome: 'No bad shipment.', priority: 'high', suggestedOwnerRole: 'quality_manager',
                suggestedDurationDays: 5, completionCriteria: 'Gate active', requiredEvidence: 'Checklist',
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
              }],
              verificationPlan: []
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 300, outputTokens: 250 }
          };
        }
        return {
          text: JSON.stringify({
            analysisStatus: 'completed',
            problemStatement: 'MB-204 Batch B-204 bore measured 10.24 mm vs 10.00 +/- 0.10 mm.',
            summary: 'Occurrence and escape RCA generated.',
            overallConfidence: 'medium',
            fiveWhys: [{ pathLabel: 'Primary', sequenceNumber: 1, question: 'Why rejected?', proposedAnswer: 'Bore 10.24 mm.', explanation: 'Oversize.', supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }], contradictingEvidence: [], confidence: 'high', status: 'supported', isHypothesis: false, missingInformation: [] }],
            fishbone: { Man: [], Machine: [{ category: 'Machine', causeDescription: 'CNC offset drift', reasoning: 'Data.', supportingEvidence: [{ evidenceId: ev1, referenceType: 'document' }], contradictingEvidence: [], confidence: 'medium', validationStatus: 'partially_supported', isDirectEvidence: false, requiredAdditionalEvidence: [] }], Method: [], Material: [], Measurement: [], Environment: [] },
            occurrenceCauses: [{ title: 'CNC offset drift', description: 'Offset drift.', reasoning: 'Data.', groundingType: 'inferred', confidence: 'medium', validationStatus: 'partially_supported', supportingEvidence: [{ evidenceId: ev1, referenceType: 'document' }], contradictingEvidence: [], evidenceGaps: [] }],
            escapeCauses: [{ title: 'QC release gate gap', description: 'Missed check.', reasoning: 'Shipped.', groundingType: 'inferred', confidence: 'medium', validationStatus: 'partially_supported', supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }], contradictingEvidence: [], evidenceGaps: [] }]
          }),
          modelName: 'gemini-3.5-flash-lite',
          usage: { inputTokens: 250, outputTokens: 180 }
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
      method: 'POST', headers: { 'Content-Type': 'application/json' },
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
      method: 'POST', headers: { Cookie: auth.cookie, 'x-csrf-token': auth.csrf }, body: form
    });
    assert.equal(res.status, 201);
  }

  it('completes Stages 1 through 11 of the MB-204 supplier quality recovery lifecycle', async () => {
    const qm = await loginAs('qm@resolveiq.local');
    const admin = await loginAs('admin@resolveiq.local');
    const prod = await loginAs('prod@resolveiq.local');

    // Stage 1: Complaint Intake
    const cRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({
        title: 'MB-204 Full Lifecycle', customer_name: 'Apex Auto', supplier_name: 'Precision Metalworks',
        part_number: 'MB-204', batch_number: 'B-204', defect_description: 'Bore 10.24 mm vs 10.00 +/- 0.10 mm.',
        rejected_quantity: 120, inspected_quantity: 500, measurement_value: 10.24, measurement_unit: 'mm',
        tolerance_min: 9.9, tolerance_max: 10.1, severity: 'high'
      })
    });
    assert.equal(cRes.status, 201);
    const caseId = (await cRes.json()).data.case.id;
    await fetch(`${baseUrl}/cases/${caseId}/assign`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
      body: JSON.stringify({ assigned_to: '22222222-2222-4222-8222-222222222222' })
    });
    await uploadDemoFile(qm, caseId, 'complaint.pdf', 'complaint');
    await uploadDemoFile(qm, caseId, 'inspection.csv', 'inspection_log');
    await uploadDemoFile(qm, caseId, 'production.csv', 'production_log');

    // Stage 2 & 3: Triage + Investigation
    const wfRes = await fetch(`${baseUrl}/cases/${caseId}/run-workflow`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf }, body: '{}'
    });
    assert.equal(wfRes.status, 201);

    // Stage 4: RCA
    const rcaRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf }, body: '{}'
    });
    assert.equal(rcaRes.status, 201);
    const rca = (await rcaRes.json()).data.latestVersion;
    assert.ok(rca.fiveWhys.length > 0 && rca.occurrenceCauses.length > 0 && rca.escapeCauses.length > 0);

    // Stage 5: RCA Validation & Human Review
    const valRes = await fetch(`${baseUrl}/cases/${caseId}/rca/1/validate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf }, body: '{}'
    });
    assert.equal(valRes.status, 201);
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/rca/1/causes/${rca.occurrenceCauses[0].id}/review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
        body: JSON.stringify({ decision: 'human_verified', justification: 'Confirmed by production & inspection records.' })
      })).status,
      201
    );

    // Stage 6: Action Planning
    const planRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: qm.cookie, 'x-csrf-token': qm.csrf }, body: '{}'
    });
    assert.equal(planRes.status, 201);
    const plan = (await planRes.json()).data.plan;
    assert.equal(plan.planStatus, 'draft');

    // Stage 7: Human Approval (Admin approves; Prod blocked)
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan.id}/submit-for-approval`, { method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan.id}/review`, { method: 'POST', headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'approved', justification: 'Unauthorized' }) })).status, 403);
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/action-plans/${plan.id}/review`, { method: 'POST', headers: { Cookie: admin.cookie, 'x-csrf-token': admin.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'approved', justification: 'Approved by Plant Admin.' }) })).status, 200);

    // Stage 8 & 9: Execution + Evidence + Verification (passed, inconclusive -> rework -> passed)
    const actions = plan.latestVersion.actions;
    for (let i = 0; i < actions.length; i += 1) {
      const act = actions[i];
      assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/assign`, { method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ assigned_user_id: '22222222-2222-4222-8222-222222222222', target_date: '2030-01-01' }) })).status, 200);
      assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/start`, { method: 'POST', headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);

      const form = new FormData();
      form.append('description', `Completion proof for ${act.title}`);
      form.append('file', new Blob([Buffer.from(`action,result\n${act.id},pass\n`)], { type: 'text/csv' }), `proof-${i}.csv`);
      assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/completion-evidence`, { method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf }, body: form })).status, 201);
      assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/submit-verification`, { method: 'POST', headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);

      if (i === 0) {
        // Test inconclusive -> rework -> passed
        assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/verification`, { method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ result: 'inconclusive', verification_notes: 'Need batch count.', missing_information: ['Batch count'] }) })).status, 200);
        assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/submit-verification`, { method: 'POST', headers: { Cookie: prod.cookie, 'x-csrf-token': prod.csrf, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);
      }

      assert.equal((await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/verification`, { method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ result: 'passed', verification_notes: 'Effectiveness verified.' }) })).status, 200);
    }

    // Stage 10 & 11: 8D Report & Case Closure
    const repRes = await fetch(`${baseUrl}/cases/${caseId}/8d-report/prepare`, {
      method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' }, body: '{}'
    });
    assert.equal(repRes.status, 201);
    assert.deepEqual((await repRes.json()).data.report.incompleteSections, ['D8']);

    const closeRes = await fetch(`${baseUrl}/cases/${caseId}/close`, {
      method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ closure_justification: 'All 8D gates D0-D7 verified and approved.' })
    });
    assert.equal(closeRes.status, 200);
    assert.equal((await closeRes.json()).data.case.status, 'closed');
    assert.ok(db.activities.some((a) => a.event_type === 'case_closed'));
  });
});
