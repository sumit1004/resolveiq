import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';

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
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = 'gemini-2.5-flash';

const { createApp } = await import('../src/app.js');
const { createApiRoutes } = await import('../src/routes/index.js');
const { createAuthRoutes } = await import('../src/routes/authRoutes.js');
const { createAgentRoutes } = await import('../src/routes/agentRoutes.js');
const { createAuthController } = await import('../src/controllers/authController.js');
const { createAgentController } = await import('../src/controllers/agentController.js');
const { createAuthMiddleware } = await import('../src/middleware/auth.js');
const { createAuthService } = await import('../src/services/authService.js');
const { createSessionService } = await import('../src/services/sessionService.js');
const { createActivityService } = await import('../src/services/activityService.js');
const { createCaseService } = await import('../src/services/caseService.js');
const { createEvidenceService } = await import('../src/services/evidenceService.js');
const { createGeminiProvider, categorizeProviderError } = await import(
  '../src/agents/providers/geminiProvider.js'
);
const {
  validateStructuredOutput,
  baseAgentResultSchema,
  executeWithStructuredRetry
} = await import('../src/agents/schemas/commonSchemas.js');
const { createToolRegistry } = await import('../src/agents/tools/toolRegistry.js');
const { createToolExecutor } = await import('../src/agents/tools/toolExecutor.js');
const { createAgentRunner } = await import('../src/agents/agentRunner.js');
const { createOrchestrator } = await import('../src/agents/orchestrator.js');
const { createAgentContextLoader } = await import('../src/agents/agentContext.js');
const { hashPassword } = await import('../src/utils/password.js');
const { estimateModelCost } = await import('../src/config/pricing.js');

function createAgentInMemoryDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const agentRuns = new Map();
  const agentLogs = [];

  return {
    users,
    cases,
    agentRuns,
    agentLogs,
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

      if (normalized.includes('FROM cases c LEFT JOIN users assignee') && normalized.includes('WHERE c.id = ?')) {
        const c = cases.get(params[0]);
        return [c ? [c] : []];
      }
      if (normalized.includes('FROM evidence_files e') && normalized.includes('WHERE e.case_id = ?')) {
        return [[]];
      }

      if (normalized.includes('FROM agent_runs WHERE case_id = ? AND agent_name = ? AND status IN')) {
        const [caseId, agentName, s1, s2, s3] = params;
        const active = [...agentRuns.values()].find(
          (r) => r.case_id === caseId && r.agent_name === agentName && [s1, s2, s3].includes(r.status)
        );
        return [active ? [active] : []];
      }

      if (normalized.startsWith('INSERT INTO agent_runs')) {
        const [id, case_id, agent_name, run_type, status, input_snapshot, prompt_version, model_name, started_at, created_by] = params;
        agentRuns.set(id, {
          id, case_id, agent_name, run_type, status, input_snapshot, output_json: null,
          prompt_version, model_name, input_tokens: null, output_tokens: null, estimated_cost: null,
          started_at, completed_at: null, duration_ms: null, steps_executed: 0, tool_calls_count: 0,
          error_message: null, error_code: null, created_at: new Date(), created_by
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE agent_runs SET status = ?, output_json = ?')) {
        const [status, output_json, model_name, input_tokens, output_tokens, estimated_cost, completed_at, duration_ms, steps_executed, tool_calls_count, id] = params;
        const r = agentRuns.get(id);
        if (r) Object.assign(r, { status, output_json, model_name, input_tokens, output_tokens, estimated_cost, completed_at, duration_ms, steps_executed, tool_calls_count });
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE agent_runs SET status = ?, error_code = ?')) {
        const [status, error_code, error_message, completed_at, duration_ms, steps_executed, tool_calls_count, id] = params;
        const r = agentRuns.get(id);
        if (r) Object.assign(r, { status, error_code, error_message, completed_at, duration_ms, steps_executed, tool_calls_count });
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE agent_runs SET status = ?, completed_at = CURRENT_TIMESTAMP')) {
        const [status, id] = params;
        const r = agentRuns.get(id);
        if (r) Object.assign(r, { status, completed_at: new Date() });
        return [{ affectedRows: 1 }];
      }

      if (normalized.includes('FROM agent_runs r INNER JOIN cases c') && normalized.includes('WHERE r.id = ?')) {
        const r = agentRuns.get(params[0]);
        if (!r) return [[]];
        const c = cases.get(r.case_id);
        return [[{ ...r, case_number: c?.case_number || 'RIQ-2026-000001' }]];
      }

      if (normalized.includes('FROM agent_runs r INNER JOIN cases c')) {
        return [[...agentRuns.values()].map((r) => ({ ...r, case_number: cases.get(r.case_id)?.case_number }))];
      }

      if (normalized.startsWith('INSERT INTO agent_logs')) {
        const [id, agent_run_id, case_id, event_type, tool_name, message, input_json, output_json, status] = params;
        agentLogs.push({ id, agent_run_id, case_id, event_type, tool_name, message, input_json, output_json, status, created_at: new Date() });
        return [{ affectedRows: 1 }];
      }

      if (normalized.includes('FROM agent_logs WHERE agent_run_id = ?')) {
        return [agentLogs.filter((l) => l.agent_run_id === params[0])];
      }

      throw new Error(`Unhandled mock SQL: ${normalized}`);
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

describe('Phase 2A AI Foundation & Agent Infrastructure', () => {
  let db;
  let server;
  let baseUrl;
  let caseId;
  let qmUser;
  let pmUser;
  let mockProviderMode = 'success';

  before(async () => {
    db = createAgentInMemoryDb();
    const pw = await hashPassword('Password@123');
    const qmId = crypto.randomUUID();
    const pmId = crypto.randomUUID();
    caseId = crypto.randomUUID();

    qmUser = { id: qmId, full_name: 'QM', email: 'quality@resolveiq.demo', password_hash: pw, role: 'quality_manager', status: 'active' };
    pmUser = { id: pmId, full_name: 'PM', email: 'production@resolveiq.demo', password_hash: pw, role: 'production_manager', status: 'active' };
    db.users.set(qmId, qmUser);
    db.users.set(pmId, pmUser);

    db.cases.set(caseId, {
      id: caseId, case_number: 'RIQ-2026-000001', customer_name: 'Northstar', supplier_name: 'Apex',
      part_number: 'MB-204', batch_number: 'B-204', defect_category: 'Dimensional',
      defect_description: 'Hole diameter 10.24mm > 10.10mm', rejected_quantity: 120, inspected_quantity: 500,
      measurement_value: 10.24, measurement_unit: 'mm', tolerance_min: 9.9, tolerance_max: 10.1,
      severity: 'high', status: 'new', assigned_to: null, created_by: qmId
    });

    const sessionService = createSessionService(db);
    const authService = createAuthService(db, sessionService);
    const activityService = createActivityService(db);
    const caseService = createCaseService(db, activityService);
    const evidenceService = createEvidenceService(db, caseService, activityService);
    const agentRunner = createAgentRunner(db, caseService);
    const contextLoader = createAgentContextLoader({ caseService, evidenceService });
    const toolRegistry = createToolRegistry({ caseService, evidenceService });

    const mockProvider = {
      getDefaultModel: () => 'gemini-2.5-flash',
      async generateStructuredContent() {
        if (mockProviderMode === 'invalid_json') {
          return { text: 'Not valid JSON at all', modelName: 'gemini-2.5-flash', usage: { inputTokens: 50, outputTokens: 10 } };
        }
        if (mockProviderMode === 'provider_error') {
          const err = new Error('Quota exceeded');
          err.status = 429;
          throw categorizeProviderError(err);
        }
        return {
          text: JSON.stringify({
            summary: 'Complaint reports bore diameter 10.24 mm exceeding 10.10 mm upper limit.',
            facts: ['Part MB-204, Batch B-204', 'Observed 10.24 mm vs max 10.10 mm'],
            assumptions: ['Tool wear may be involved pending inspection records'],
            missingInformation: ['Calibration certificate'],
            confidence: 'medium'
          }),
          modelName: 'gemini-2.5-flash',
          usage: { inputTokens: 320, outputTokens: 85 }
        };
      }
    };

    const orchestrator = createOrchestrator({
      agentRunner,
      contextLoader,
      provider: mockProvider,
      toolRegistry
    });

    const authMw = createAuthMiddleware(sessionService);
    const app = createApp({
      customApiRoutes: createApiRoutes({
        authRoutes: createAuthRoutes({ authController: createAuthController(authService), requireAuth: authMw.requireAuth, loginLimiter: (_r, _s, n) => n() }),
        agentRoutes: createAgentRoutes({ agentController: createAgentController({ orchestrator, agentRunner }), requireAuth: authMw.requireAuth, requirePermission: authMw.requirePermission })
      })
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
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

  it('rejects missing Gemini API key and categorizes provider errors', async () => {
    const provider = createGeminiProvider({ apiKey: '' });
    assert.equal(provider.isConfigured(), false);
    await assert.rejects(
      () => provider.generateStructuredContent({ prompt: 'hi', systemInstruction: 'sys' }),
      (err) => err.code === 'PROVIDER_NOT_CONFIGURED'
    );

    assert.equal(categorizeProviderError({ status: 429, message: 'rate limit' }).code, 'PROVIDER_RATE_LIMITED');
    assert.equal(categorizeProviderError({ status: 404, message: 'model not found' }).code, 'PROVIDER_MODEL_UNAVAILABLE');
    assert.equal(categorizeProviderError({ name: 'AbortError', message: 'timeout' }).code, 'PROVIDER_TIMEOUT');
  });

  it('logs sanitized provider diagnostics without exposing secrets or changing AgentError', async () => {
    const fakeApiKey = 'AIzaSyFakeSecretKey1234567890ABCDEF';
    const loggedEntries = [];
    const originalConsoleError = console.error;
    console.error = (...args) => {
      loggedEntries.push(args.join(' '));
    };

    try {
      const provider = createGeminiProvider({
        apiKey: fakeApiKey,
        defaultModel: 'gemini-2.5-flash',
        maxRetries: 0,
        clientFactory: () => ({
          models: {
            generateContent: async () => {
              const err = new Error(
                `models/gemini-2.5-flash is not found for key=${fakeApiKey} https://example.test?key=${fakeApiKey}`
              );
              err.status = 404;
              err.code = 'NOT_FOUND';
              err.headers = { 'x-goog-api-key': fakeApiKey, authorization: 'Bearer secret-token' };
              err.request = { contents: 'TOP_SECRET_PROMPT_CONTENT' };
              throw err;
            }
          }
        })
      });

      await assert.rejects(
        () =>
          provider.generateStructuredContent({
            prompt: 'TOP_SECRET_PROMPT_CONTENT',
            systemInstruction: 'SENSITIVE_SYSTEM_INSTRUCTION'
          }),
        (err) =>
          err.code === 'PROVIDER_MODEL_UNAVAILABLE' &&
          err.message === 'Configured AI model is unavailable' &&
          err.statusCode === 502
      );

      assert.equal(loggedEntries.length, 1);
      const parsedLog = JSON.parse(loggedEntries[0]);
      assert.deepEqual(Object.keys(parsedLog).sort(), [
        'httpStatus',
        'model',
        'sdkErrorCode',
        'sdkErrorMessage'
      ]);
      assert.equal(parsedLog.httpStatus, 404);
      assert.equal(parsedLog.sdkErrorCode, 'NOT_FOUND');
      assert.equal(parsedLog.model, 'gemini-2.5-flash');
      assert.ok(parsedLog.sdkErrorMessage.includes('[REDACTED]'));
      assert.ok(!loggedEntries[0].includes(fakeApiKey));
      assert.ok(!loggedEntries[0].includes('x-goog-api-key'));
      assert.ok(!loggedEntries[0].includes('Bearer secret-token'));
      assert.ok(!loggedEntries[0].includes('TOP_SECRET_PROMPT_CONTENT'));
      assert.ok(!loggedEntries[0].includes('SENSITIVE_SYSTEM_INSTRUCTION'));
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('estimates model cost for gemini-3.5-flash-lite and preserves pricing fallback', () => {
    const estimate = estimateModelCost({
      modelName: 'gemini-3.5-flash-lite',
      inputTokens: 1_000_000,
      outputTokens: 500_000
    });
    assert.deepEqual(estimate, {
      estimatedCostUsd: 1.55,
      isEstimate: true,
      pricingAvailable: true
    });

    const smallEstimate = estimateModelCost({
      modelName: 'gemini-3.5-flash-lite',
      inputTokens: 10_000,
      outputTokens: 2_000
    });
    assert.deepEqual(smallEstimate, {
      estimatedCostUsd: 0.008,
      isEstimate: true,
      pricingAvailable: true
    });

    const unknownEstimate = estimateModelCost({
      modelName: 'unknown-model',
      inputTokens: 1000,
      outputTokens: 1000
    });
    assert.deepEqual(unknownEstimate, {
      estimatedCostUsd: null,
      isEstimate: true,
      pricingAvailable: false
    });
  });

  it('validates structured AI responses, extracts fenced JSON, and retries invalid output', async () => {
    const fenced = '```json\n{"summary":"Valid","confidence":"high"}\n```';
    const parsed = validateStructuredOutput({ rawText: fenced, schema: baseAgentResultSchema });
    assert.equal(parsed.summary, 'Valid');
    assert.equal(parsed.confidence, 'high');

    assert.throws(
      () => validateStructuredOutput({ rawText: '{"summary":"Missing confidence"}', schema: baseAgentResultSchema }),
      (err) => err.code === 'AI_SCHEMA_VALIDATION_ERROR'
    );

    assert.throws(
      () => validateStructuredOutput({ rawText: 'x'.repeat(200), schema: baseAgentResultSchema, maxChars: 100 }),
      (err) => err.code === 'AI_OUTPUT_TOO_LARGE'
    );

    let attempts = 0;
    const retried = await executeWithStructuredRetry({
      schema: baseAgentResultSchema,
      maxRetries: 1,
      providerCall: async () => {
        attempts += 1;
        return attempts === 1
          ? { text: 'bad json', modelName: 'gemini-2.5-flash', usage: { inputTokens: 10, outputTokens: 5 } }
          : { text: '{"summary":"Recovered","confidence":"medium"}', modelName: 'gemini-2.5-flash', usage: { inputTokens: 10, outputTokens: 10 } };
      }
    });
    assert.equal(attempts, 2);
    assert.equal(retried.data.summary, 'Recovered');
  });

  it('enforces tool registry allowlist, input validation, and permissions', async () => {
    const executor = createToolExecutor({
      toolRegistry: createToolRegistry({
        caseService: { getCaseById: async () => db.cases.get(caseId) },
        evidenceService: { listCaseEvidence: async () => [] }
      })
    });

    await assert.rejects(
      () => executor.executeTool({ toolName: 'drop_database', input: {}, context: { runId: 'r1', caseId, actorUser: qmUser } }),
      (err) => err.code === 'UNKNOWN_TOOL'
    );

    await assert.rejects(
      () => executor.executeTool({ toolName: 'get_case_snapshot', input: { caseId: 'bad-uuid' }, context: { runId: 'r1', caseId, actorUser: qmUser } }),
      (err) => err.code === 'TOOL_INPUT_INVALID'
    );

    await assert.rejects(
      () => executor.executeTool({ toolName: 'get_case_snapshot', input: { caseId }, context: { runId: 'r1', caseId, actorUser: { role: 'unknown_role' } } }),
      (err) => err.code === 'TOOL_PERMISSION_DENIED'
    );
  });

  it('executes agent run lifecycle, persists tokens/cost/logs, and enforces API RBAC', async () => {
    const qm = await loginAs('quality@resolveiq.demo');
    const pm = await loginAs('production@resolveiq.demo');

    // PM lacks investigation.run -> 403
    const pmStart = await fetch(`${baseUrl}/agents/runs`, {
      method: 'POST',
      headers: { Cookie: pm.cookie, 'X-CSRF-Token': pm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ case_id: caseId, agent_name: 'intake_triage' })
    });
    assert.equal(pmStart.status, 403);

    // QM runs execution_compliance (Phase 2A foundation flow) successfully
    mockProviderMode = 'success';
    const startRes = await fetch(`${baseUrl}/agents/runs`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ case_id: caseId, agent_name: 'execution_compliance' })
    });
    assert.equal(startRes.status, 201);
    const run = (await startRes.json()).data.run;
    assert.equal(run.status, 'completed');
    assert.equal(run.input_tokens, 320);
    assert.equal(run.output_tokens, 85);
    assert.ok(Number(run.estimated_cost) > 0);

    // Logs persisted
    const logsRes = await fetch(`${baseUrl}/agents/runs/${run.id}/logs`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal(logsRes.status, 200);
    const logs = (await logsRes.json()).data.logs;
    assert.ok(logs.some((l) => l.event_type === 'specialist_started'));
    assert.ok(logs.some((l) => l.event_type === 'tool_call' && l.tool_name === 'get_case_snapshot'));
    assert.ok(logs.some((l) => l.event_type === 'model_result'));

    // PM cannot read run for unassigned case -> 403
    const pmGet = await fetch(`${baseUrl}/agents/runs/${run.id}`, {
      headers: { Cookie: pm.cookie }
    });
    assert.equal(pmGet.status, 403);
  });

  it('persists failed runs, prevents duplicate active runs, and supports cancellation', async () => {
    const qm = await loginAs('quality@resolveiq.demo');

    // Provider failure persists failed status
    mockProviderMode = 'provider_error';
    const failRes = await fetch(`${baseUrl}/agents/runs`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ case_id: caseId, agent_name: 'execution_compliance' })
    });
    assert.equal(failRes.status, 429);
    const failedRun = [...db.agentRuns.values()].find(
      (r) => r.agent_name === 'execution_compliance' && r.status === 'failed'
    );
    assert.equal(failedRun.status, 'failed');
    assert.equal(failedRun.error_code, 'PROVIDER_RATE_LIMITED');

    // Simulate active running run -> duplicate blocked (409) & cancel works
    const activeRunId = crypto.randomUUID();
    db.agentRuns.set(activeRunId, {
      id: activeRunId, case_id: caseId, agent_name: 'intake_triage', run_type: 'initial',
      status: 'running', created_at: new Date()
    });

    const dupRes = await fetch(`${baseUrl}/agents/runs`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ case_id: caseId, agent_name: 'intake_triage' })
    });
    assert.equal(dupRes.status, 409);

    const cancelRes = await fetch(`${baseUrl}/agents/runs/${activeRunId}/cancel`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf }
    });
    assert.equal(cancelRes.status, 200);
    assert.equal((await cancelRes.json()).data.run.status, 'cancelled');
  });
});
