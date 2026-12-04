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

describe('4-Role End-to-End MB-204 Simulation', () => {
  let db;
  let server;
  let baseUrl;
  let tempStorageDir;

  const adminId = '11111111-1111-4111-8111-111111111111';
  const qmId = '22222222-2222-4222-8222-222222222222';
  const pmId = '33333333-3333-4333-8333-333333333333';
  const inspId = '44444444-4444-4444-8444-444444444444';

  before(async () => {
    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-role-sim-'));
    db = createPhase3FullMockDb();
    const passHash = await hashPassword('ResolveIQ@2026!');

    db.users.set(adminId, {
      id: adminId,
      full_name: 'Workspace Admin',
      email: 'admin@resolveiq.demo',
      password_hash: passHash,
      role: 'admin',
      department: 'Operations',
      designation: 'Workspace Administrator',
      status: 'active'
    });
    db.users.set(qmId, {
      id: qmId,
      full_name: 'Quality Manager',
      email: 'quality@resolveiq.demo',
      password_hash: passHash,
      role: 'quality_manager',
      department: 'Supplier Quality',
      designation: 'Supplier Quality Manager',
      status: 'active'
    });
    db.users.set(pmId, {
      id: pmId,
      full_name: 'Production Manager',
      email: 'production@resolveiq.demo',
      password_hash: passHash,
      role: 'production_manager',
      department: 'Machining Operations',
      designation: 'Production Manager',
      status: 'active'
    });
    db.users.set(inspId, {
      id: inspId,
      full_name: 'Inspection Engineer',
      email: 'inspection@resolveiq.demo',
      password_hash: passHash,
      role: 'inspection_engineer',
      department: 'Metrology Lab',
      designation: 'Inspection Engineer',
      status: 'active'
    });

    const mockProvider = {
      isConfigured: () => true,
      getDefaultModel: () => 'gemini-3.5-flash-lite',
      async generateStructuredContent({ systemInstruction = '', prompt = '' }) {
        const evidenceIds = [...db.evidenceFiles.keys()];
        const ev0 = evidenceIds[0];
        const ev1 = evidenceIds[1] || ev0;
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
            usage: { inputTokens: 120, outputTokens: 90 }
          };
        }
        if (systemInstruction.includes('Evidence Investigator')) {
          return {
            text: JSON.stringify({
              investigationSummary: 'Correlated complaint and inspection logs for B-204.',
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
            usage: { inputTokens: 200, outputTokens: 150 }
          };
        }
        if (systemInstruction.includes('Root Cause Validation')) {
          const parsed = JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.indexOf('\n<untrusted_document_data>')));
          return {
            text: JSON.stringify({
              overallStatus: 'completed',
              summary: 'Occurrence and escape causes validated against evidence.',
              candidateValidations: (parsed.candidatesToValidate || []).map((c) => ({
                candidateId: c.candidateId,
                causeTrack: c.causeTrack,
                validationStatus: 'supported',
                confidence: 'medium',
                confidenceReasoning: 'Supported by inspection CSV.',
                supportingEvidenceCount: 1,
                contradictingEvidenceCount: 0,
                missingEvidenceCount: 0,
                majorUncertainty: 'None',
                evidenceCoverage: 'partial',
                validationReasoning: 'Evidence grounded.',
                evaluationDimensions: { sourceValidity: 'valid', partBatchRelevance: 'direct', timeRelevance: 'within_window', measurementConsistency: 'consistent', evidenceReliability: 'medium' },
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }],
                contradictingEvidence: [],
                missingEvidence: [],
                requiredInvestigation: []
              }))
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 180, outputTokens: 140 }
          };
        }
        if (systemInstruction.includes('Action Planner')) {
          const parsed = JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.indexOf('\n<untrusted_document_data>')));
          const occ = parsed.eligibleCauses.find((c) => c.causeTrack === 'occurrence');
          const esc = parsed.eligibleCauses.find((c) => c.causeTrack === 'escape');
          return {
            text: JSON.stringify({
              planSummary: 'MB-204 CAPA Plan',
              eligibility: { eligible: true, reason: 'Eligible' },
              containmentRecommendations: [{
                sourceCauseId: occ.sourceCauseId, causeTrack: 'occurrence', actionType: 'containment',
                title: 'Quarantine Batch B-204', description: 'Hold remaining B-204 inventory.',
                causeRelationship: 'Contains suspect parts.', expectedOutcome: 'Zero further shipment.',
                priority: 'high', suggestedOwnerRole: 'production_manager', suggestedDurationDays: 1,
                completionCriteria: '100% stock sorted', requiredEvidence: 'Quarantine log',
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
              }],
              correctiveActions: [{
                sourceCauseId: occ.sourceCauseId, causeTrack: 'occurrence', actionType: 'corrective',
                title: 'Recalibrate CNC Boring Offset', description: 'Reset tool offset on Line 2.',
                causeRelationship: 'Addresses CNC offset drift.', expectedOutcome: 'Bore within 9.90-10.10mm.',
                priority: 'high', suggestedOwnerRole: 'production_manager', suggestedDurationDays: 2,
                completionCriteria: '5 consecutive parts in spec', requiredEvidence: 'Setup verification log',
                supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }]
              }],
              preventiveActions: [{
                sourceCauseId: esc.sourceCauseId, causeTrack: 'escape', actionType: 'escape_prevention',
                title: 'Add In-Process Bore Check', description: 'Enforce 30-min SPC gauge check.',
                causeRelationship: 'Prevents escape.', expectedOutcome: 'Zero unverified shipment.',
                priority: 'high', suggestedOwnerRole: 'inspection_engineer', suggestedDurationDays: 3,
                completionCriteria: 'SPC checklist active', requiredEvidence: 'QC checklist',
                supportingEvidence: [{ evidenceId: ev1, referenceType: 'document' }]
              }],
              escapePreventionActions: [],
              verificationPlan: []
            }),
            modelName: 'gemini-3.5-flash-lite',
            usage: { inputTokens: 250, outputTokens: 200 }
          };
        }
        return {
          text: JSON.stringify({
            analysisStatus: 'completed',
            problemStatement: 'MB-204 Batch B-204 bore measured 10.24mm vs 10.00 +/- 0.10mm.',
            summary: 'Occurrence and escape RCA generated.',
            overallConfidence: 'medium',
            fiveWhys: [{ pathLabel: 'Primary', sequenceNumber: 1, question: 'Why out of spec?', proposedAnswer: 'CNC offset drift', explanation: 'Measured 10.24mm.', supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }], contradictingEvidence: [], confidence: 'high', status: 'supported', isHypothesis: false, missingInformation: [] }],
            fishbone: { Man: [], Machine: [{ category: 'Machine', causeDescription: 'CNC offset drift', reasoning: 'Inspection log.', supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }], contradictingEvidence: [], confidence: 'medium', validationStatus: 'partially_supported', isDirectEvidence: false, requiredAdditionalEvidence: [] }], Method: [], Material: [], Measurement: [], Environment: [] },
            occurrenceCauses: [{ title: 'CNC offset drift', description: 'Offset drifted.', reasoning: 'Inspection log.', groundingType: 'inferred', confidence: 'medium', validationStatus: 'partially_supported', supportingEvidence: [{ evidenceId: ev0, referenceType: 'document' }], contradictingEvidence: [], evidenceGaps: [] }],
            escapeCauses: [{ title: 'SPC check interval gap', description: 'Missed check.', reasoning: 'Shipped 120 pcs.', groundingType: 'inferred', confidence: 'medium', validationStatus: 'partially_supported', supportingEvidence: [{ evidenceId: ev1, referenceType: 'document' }], contradictingEvidence: [], evidenceGaps: [] }]
          }),
          modelName: 'gemini-3.5-flash-lite',
          usage: { inputTokens: 220, outputTokens: 190 }
        };
      }
    };

    const activityService = createActivityService(db);
    const sessionService = createSessionService(db);
    const authService = createAuthService(db, sessionService);
    const caseService = createCaseService(db, activityService);
    const evidenceService = createEvidenceService(db, caseService, activityService, tempStorageDir);
    const extractionService = createExtractionService(db, caseService, activityService);
    const triageService = createTriageService(db, caseService, activityService);
    const investigationService = createInvestigationService(db, caseService, activityService);
    const rcaService = createRcaService(db, caseService, activityService);
    const rcaValidationService = createRcaValidationService(db, caseService, rcaService, activityService);
    const actionPlanService = createActionPlanService(db, caseService, rcaService, rcaValidationService, activityService);
    const actionApprovalService = createActionApprovalService(db, caseService, actionPlanService, rcaService, activityService);
    const actionExecutionService = createActionExecutionService(db, caseService, evidenceService, activityService);
    const compliance8dService = createCompliance8dService(db, caseService, rcaService, actionPlanService, investigationService, activityService);
    const contextLoader = createAgentContextLoader({ caseService, evidenceService });
    const toolRegistry = createToolRegistry({ caseService, evidenceService, extractionService, activityService, triageService, investigationService });
    const agentRunner = createAgentRunner(db, caseService);
    const orchestrator = createOrchestrator({
      caseService,
      evidenceService,
      extractionService,
      triageService,
      investigationService,
      rcaService,
      rcaValidationService,
      actionPlanService,
      agentRunner,
      contextLoader,
      toolRegistry,
      provider: mockProvider
    });

    const { requireAuth, requirePermission } = createAuthMiddleware(sessionService);
    const app = createApp({
      customApiRoutes: createApiRoutes({
        authRoutes: createAuthRoutes({ authController: createAuthController(authService), requireAuth }),
        caseRoutes: createCaseRoutes({
          caseController: createCaseController(caseService, activityService, triageService, orchestrator, investigationService, rcaService, rcaValidationService, actionPlanService, actionApprovalService, actionExecutionService, compliance8dService),
          evidenceController: createEvidenceController(evidenceService, extractionService),
          requireAuth,
          requirePermission,
          uploadMiddleware: handleEvidenceUpload
        }),
        evidenceRoutes: (await import('../src/routes/evidenceRoutes.js')).createEvidenceRoutes({
          evidenceController: createEvidenceController(evidenceService, extractionService),
          requireAuth,
          requirePermission
        })
      }),
      enableRateLimiting: false
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tempStorageDir, { recursive: true, force: true });
  });

  async function loginAs(email) {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'ResolveIQ@2026!' })
    });
    assert.equal(res.status, 200);
    const jar = parseSetCookies(res);
    return {
      cookie: `resolveiq_session=${jar.resolveiq_session}; resolveiq_csrf=${jar.resolveiq_csrf}`,
      csrf: jar.resolveiq_csrf
    };
  }

  it('simulates full MB-204 lifecycle across Admin, Quality Manager, Production Manager, and Inspection Engineer with RBAC and self-approval enforcement', async () => {
    const admin = await loginAs('admin@resolveiq.demo');
    const qm = await loginAs('quality@resolveiq.demo');
    const pm = await loginAs('production@resolveiq.demo');
    const insp = await loginAs('inspection@resolveiq.demo');

    // 1. Quality Manager creates MB-204 case
    const createRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Apex Auto OEM',
        supplier_name: 'Precision Machining Ltd',
        part_number: 'MB-204',
        batch_number: 'B-204',
        defect_description: 'Bore measured 10.24mm vs 10.00 +/- 0.10mm (120 pcs rejected).',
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

    // 2. Unassigned PM and Inspection Engineer cannot view case
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}`, { headers: { Cookie: pm.cookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}`, { headers: { Cookie: insp.cookie } })).status, 403);

    // 3. QM assigns case to Inspection Engineer -> Inspection Engineer can now view
    const assignRes = await fetch(`${baseUrl}/cases/${caseId}/assign`, {
      method: 'PATCH',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ assigned_to: inspId })
    });
    assert.equal(assignRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}`, { headers: { Cookie: insp.cookie } })).status, 200);

    // 4. PM cannot upload evidence (403); Inspection Engineer & QM upload evidence
    const pmForm = new FormData();
    pmForm.append('file', new Blob([await fs.readFile(path.join(DEMO_DATA_DIR, 'inspection.csv'))], { type: 'text/csv' }), 'inspection.csv');
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/evidence`, { method: 'POST', headers: { Cookie: pm.cookie, 'x-csrf-token': pm.csrf }, body: pmForm })).status, 403);

    const inspForm = new FormData();
    inspForm.append('file', new Blob([await fs.readFile(path.join(DEMO_DATA_DIR, 'inspection.csv'))], { type: 'text/csv' }), 'inspection.csv');
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/evidence`, { method: 'POST', headers: { Cookie: insp.cookie, 'x-csrf-token': insp.csrf }, body: inspForm })).status, 201);

    const qmForm = new FormData();
    qmForm.append('file', new Blob([await fs.readFile(path.join(DEMO_DATA_DIR, 'complaint.pdf'))], { type: 'application/pdf' }), 'complaint.pdf');
    assert.equal((await fetch(`${baseUrl}/cases/${caseId}/evidence`, { method: 'POST', headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf }, body: qmForm })).status, 201);

    // 5. QM runs AI investigation workflow & verifies persisted findings
    const wfRes = await fetch(`${baseUrl}/cases/${caseId}/run-workflow`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(wfRes.status, 201);
    const invRes = await fetch(`${baseUrl}/cases/${caseId}/investigation`, { headers: { Cookie: qm.cookie } });
    assert.equal(invRes.status, 200);
    assert.ok((await invRes.json()).data.findings.length >= 1);

    // 6. QM generates RCA, validates, and performs Human Review (PM/Insp blocked 403)
    const rcaRes = await fetch(`${baseUrl}/cases/${caseId}/rca`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(rcaRes.status, 201);
    const rca = (await rcaRes.json()).data.latestVersion;

    const valRes = await fetch(`${baseUrl}/cases/${caseId}/rca/1/validate`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(valRes.status, 201);

    const firstCandidateId = rca.occurrenceCauses[0].id;
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/rca/1/causes/${firstCandidateId}/review`, {
        method: 'POST',
        headers: { Cookie: insp.cookie, 'x-csrf-token': insp.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'human_verified', justification: 'Attempt by engineer' })
      })).status,
      403
    );

    for (const c of [...rca.occurrenceCauses, ...rca.escapeCauses]) {
      const rev = await fetch(`${baseUrl}/cases/${caseId}/rca/1/causes/${c.id}/review`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'human_verified', justification: 'Verified against Batch B-204 inspection log.' })
      });
      assert.equal(rev.status, 201);
    }

    // 7. QM generates CAPA, submits, and self-approval is BLOCKED (403); Admin approves (200)
    const planRes = await fetch(`${baseUrl}/cases/${caseId}/action-plans/generate`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(planRes.status, 201);
    const plan = (await planRes.json()).data.plan;
    const planId = plan.id;

    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/action-plans/${planId}/submit-for-approval`, {
        method: 'POST',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      })).status,
      200
    );

    const selfApprove = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${planId}/review`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', justification: 'QM trying to self-approve own plan' })
    });
    assert.equal(selfApprove.status, 403);
    assert.equal((await selfApprove.json()).error.code, 'SELF_APPROVAL_PROHIBITED');

    const adminApprove = await fetch(`${baseUrl}/cases/${caseId}/action-plans/${planId}/review`, {
      method: 'POST',
      headers: { Cookie: admin.cookie, 'x-csrf-token': admin.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', justification: 'Approved by independent workspace admin.' })
    });
    assert.equal(adminApprove.status, 200);

    // 8. QM hands off case assignment to PM and assigns actions to PM; PM executes, uploads completion evidence, submits verification; QM verifies
    assert.equal(
      (await fetch(`${baseUrl}/cases/${caseId}/assign`, {
        method: 'PATCH',
        headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigned_to: pmId })
      })).status,
      200
    );
    const due = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
    for (let i = 0; i < plan.latestVersion.actions.length; i += 1) {
      const act = plan.latestVersion.actions[i];
      assert.equal(
        (await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/assign`, {
          method: 'POST',
          headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
          body: JSON.stringify({ assigned_user_id: pmId, target_date: due })
        })).status,
        200
      );
      assert.equal(
        (await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/start`, {
          method: 'POST',
          headers: { Cookie: pm.cookie, 'x-csrf-token': pm.csrf, 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        })).status,
        200
      );
      assert.equal(
        (await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/progress`, {
          method: 'POST',
          headers: { Cookie: pm.cookie, 'x-csrf-token': pm.csrf, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: 'progress',
            update_text: 'Completed CNC offset reset and gauge check.',
            self_reported_pct: 100
          })
        })).status,
        201
      );
      const proofForm = new FormData();
      proofForm.append('description', `Completion proof for ${act.title}`);
      proofForm.append('file', new Blob([Buffer.from(`action,result\n${act.id},pass\n`)], { type: 'text/csv' }), `proof-${i}.csv`);
      assert.equal(
        (await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/completion-evidence`, {
          method: 'POST',
          headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf },
          body: proofForm
        })).status,
        201
      );
      assert.equal(
        (await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/submit-verification`, {
          method: 'POST',
          headers: { Cookie: pm.cookie, 'x-csrf-token': pm.csrf, 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        })).status,
        200
      );
      assert.equal(
        (await fetch(`${baseUrl}/cases/${caseId}/actions/${act.id}/verification`, {
          method: 'POST',
          headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
          body: JSON.stringify({ result: 'passed', verification_notes: 'All samples within 10.00 +/- 0.10mm.' })
        })).status,
        200
      );
    }

    // 9. QM prepares D0-D8 report and closes the case
    const r8d = await fetch(`${baseUrl}/cases/${caseId}/8d-report/prepare`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(r8d.status, 201);
    const closeRes = await fetch(`${baseUrl}/cases/${caseId}/close`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ closure_justification: 'All MB-204 actions verified and D0-D7 complete.' })
    });
    assert.equal(closeRes.status, 200);
    assert.equal((await closeRes.json()).data.case.status, 'closed');
  });
});
