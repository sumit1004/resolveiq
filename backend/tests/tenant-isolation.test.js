import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import createApp from '../src/app.js';
import { createApiRoutes } from '../src/routes/index.js';
import { createCaseRoutes } from '../src/routes/caseRoutes.js';
import { createEvidenceRoutes } from '../src/routes/evidenceRoutes.js';
import { createOrganizationRoutes } from '../src/routes/organizationRoutes.js';
import { createBillingRoutes } from '../src/routes/billingRoutes.js';
import { createCaseController } from '../src/controllers/caseController.js';
import { createEvidenceController } from '../src/controllers/evidenceController.js';
import { createCaseService } from '../src/services/caseService.js';
import { createEvidenceService } from '../src/services/evidenceService.js';
import { createActivityService } from '../src/services/activityService.js';
import { createRcaService } from '../src/services/rcaService.js';
import { createActionPlanService } from '../src/services/actionPlanService.js';
import { createActionApprovalService } from '../src/services/actionApprovalService.js';
import { createActionExecutionService } from '../src/services/actionExecutionService.js';
import { createCompliance8dService } from '../src/services/compliance8dService.js';
import { createOrganizationService } from '../src/services/organizationService.js';
import { createEntitlementService } from '../src/services/entitlementService.js';
import { createBillingService } from '../src/services/billingService.js';
import { createTenantContextMiddleware } from '../src/middleware/tenantContext.js';
import { createPhase3FullMockDb } from './helpers/phase3TestDb.js';
import { hashToken } from '../src/utils/cookies.js';

function buildMultiTenantHarness(storageRoot) {
  const db = createPhase3FullMockDb();
  const orgs = new Map([
    ['org-a', { id: 'org-a', name: 'Org Alpha', slug: 'org-alpha', status: 'active', plan_tier: 'starter' }],
    ['org-b', { id: 'org-b', name: 'Org Beta', slug: 'org-beta', status: 'active', plan_tier: 'starter' }],
    ['org-suspended', { id: 'org-suspended', name: 'Org Suspended', slug: 'org-suspended', status: 'suspended', plan_tier: 'starter' }]
  ]);
  const memberships = new Map([
    ['user-a:org-a', { organization_id: 'org-a', user_id: 'user-a', role: 'org_owner', status: 'active' }],
    ['user-b:org-b', { organization_id: 'org-b', user_id: 'user-b', role: 'org_owner', status: 'active' }],
    ['user-a:org-suspended', { organization_id: 'org-suspended', user_id: 'user-a', role: 'org_owner', status: 'active' }],
    ['user-removed:org-b', { organization_id: 'org-b', user_id: 'user-removed', role: 'quality_manager', status: 'removed' }]
  ]);
  const subscriptions = new Map([
    ['org-a', { id: 'sub-a', organization_id: 'org-a', plan_tier: 'starter', status: 'active', provider: 'manual' }],
    ['org-b', { id: 'sub-b', organization_id: 'org-b', plan_tier: 'growth', status: 'active', provider: 'manual' }]
  ]);
  const usageMeters = new Map();
  const usageEvents = new Set();
  const billingEvents = new Map();

  const usersById = new Map([
    ['user-a', { id: 'user-a', full_name: 'Alice Alpha', email: 'alice@alpha.test', role: 'quality_manager', organizationId: 'org-a' }],
    ['user-b', { id: 'user-b', full_name: 'Bob Beta', email: 'bob@beta.test', role: 'quality_manager', organizationId: 'org-b' }],
    ['user-removed', { id: 'user-removed', full_name: 'Rita Removed', email: 'rita@beta.test', role: 'quality_manager', organizationId: 'org-b' }]
  ]);

  const origQuery = db.query.bind(db);
  db.getConnection = async () => ({
    query: (s, p) => db.query(s, p),
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {}
  });
  db.query = async (sql, params = []) => {
    const q = String(sql).trim();
    if (q.includes('FROM organization_memberships m') && q.includes('WHERE m.user_id = ? AND m.organization_id = ?')) {
      const m = memberships.get(`${params[0]}:${params[1]}`);
      if (!m) return [[]];
      const o = orgs.get(m.organization_id);
      return [[{
        organization_id: m.organization_id,
        org_role: m.role,
        membership_status: m.status,
        org_name: o.name,
        org_slug: o.slug,
        org_status: o.status,
        plan_tier: o.plan_tier
      }]];
    }
    if (q.includes('FROM organization_memberships m') && q.includes("WHERE m.user_id = ? AND m.status = 'active'")) {
      const found = [...memberships.values()].find((m) => m.user_id === params[0] && m.status === 'active');
      if (!found) return [[]];
      const o = orgs.get(found.organization_id);
      return [[{
        organization_id: found.organization_id,
        org_role: found.role,
        membership_status: found.status,
        org_name: o.name,
        org_slug: o.slug,
        org_status: o.status,
        plan_tier: o.plan_tier
      }]];
    }
    if (q.startsWith('SELECT id, plan_tier, status FROM organizations WHERE id = ?')) {
      const o = orgs.get(params[0]);
      return [o ? [o] : []];
    }
    if (q.startsWith('SELECT * FROM organizations WHERE id = ?')) {
      const o = orgs.get(params[0]);
      return [o ? [o] : []];
    }
    if (q.startsWith('SELECT cases_created, ai_runs, ai_tokens, storage_bytes, report_exports')) {
      const m = usageMeters.get(`${params[0]}:${params[1]}`);
      return [m ? [m] : []];
    }
    if (q.startsWith('SELECT COUNT(*) AS active_users')) {
      const cnt = [...memberships.values()].filter((m) => m.organization_id === params[0] && m.status === 'active').length;
      return [[{ active_users: cnt }]];
    }
    if (q.startsWith('INSERT IGNORE INTO usage_events')) {
      if (usageEvents.has(params[4])) return [{ affectedRows: 0 }];
      usageEvents.add(params[4]);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO organization_usage_meters')) {
      const key = `${params[1]}:${params[2]}`;
      const existing = usageMeters.get(key) || { cases_created: 0, ai_runs: 0, ai_tokens: 0, storage_bytes: 0, report_exports: 0 };
      if (q.includes('cases_created')) existing.cases_created += Number(params[3]);
      if (q.includes('ai_runs')) existing.ai_runs += Number(params[3]);
      usageMeters.set(key, existing);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM organization_subscriptions WHERE organization_id = ?')) {
      const sub = subscriptions.get(params[0]);
      return [sub ? [sub] : []];
    }
    if (q.includes('FROM billing_events') && q.startsWith('SELECT')) {
      const rows = [...billingEvents.values()].filter((b) => b.organization_id === params[0]);
      return [rows];
    }
    if (q.startsWith('INSERT IGNORE INTO billing_events')) {
      if (billingEvents.has(params[2])) return [{ affectedRows: 0 }];
      billingEvents.set(params[2], {
        id: params[0],
        organization_id: params[1],
        provider_event_id: params[2],
        event_type: params[3],
        amount_inr: params[4],
        status: params[5]
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE organization_subscriptions')) {
      const sub = subscriptions.get(params[2]);
      if (sub) {
        sub.status = params[0];
        sub.plan_tier = params[1];
      }
      return [{ affectedRows: sub ? 1 : 0 }];
    }
    if (q.startsWith('UPDATE organizations SET plan_tier = ?')) {
      const o = orgs.get(params[1]);
      if (o) o.plan_tier = params[0];
      return [{ affectedRows: o ? 1 : 0 }];
    }
    if (q.startsWith('INSERT INTO cases')) {
      // params[23] is organization_id in updated caseService
      const id = params[0];
      const orgId = params[23];
      const record = {
        id,
        organization_id: orgId,
        case_number: params[1],
        customer_name: params[2],
        supplier_name: params[3],
        part_number: params[4],
        part_description: params[5],
        batch_number: params[6],
        defect_category: params[7],
        defect_description: params[8],
        rejected_quantity: params[9],
        inspected_quantity: params[10],
        measurement_value: params[11],
        measurement_unit: params[12],
        tolerance_min: params[13],
        tolerance_max: params[14],
        complaint_reference: params[15],
        complaint_date: params[16],
        response_deadline: params[17],
        severity: params[18],
        status: params[19],
        assigned_to: params[20],
        created_by: params[21],
        additional_notes: params[22],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      db.cases.set(id, record);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT COUNT(*) AS total FROM cases c')) {
      const orgId = params[0];
      const count = [...db.cases.values()].filter((c) => c.organization_id === orgId).length;
      return [[{ total: count }]];
    }
    if (q.includes('FROM cases c') && q.includes('WHERE c.id = ?')) {
      const c = db.cases.get(params[0]);
      return [c ? [c] : []];
    }
    if (q.includes('FROM cases c') && q.includes('ORDER BY') && q.includes('LIMIT ? OFFSET ?')) {
      const orgId = params[0];
      const rows = [...db.cases.values()].filter((c) => c.organization_id === orgId);
      return [rows];
    }
    return origQuery(sql, params);
  };

  const activityService = createActivityService(db);
  const caseService = createCaseService(db, activityService);
  const evidenceService = createEvidenceService(db, caseService, activityService, storageRoot);
  const rcaService = createRcaService(db, caseService, activityService, { generateStructuredContent: async () => ({ text: '{}', modelName: 'mock', usage: {}, latencyMs: 1 }) }, {});
  const actionPlanService = createActionPlanService(db, caseService, activityService, { generateStructuredContent: async () => ({ text: '{}', modelName: 'mock', usage: {}, latencyMs: 1 }) }, {});
  const actionApprovalService = createActionApprovalService(db, caseService, activityService);
  const actionExecutionService = createActionExecutionService(db, caseService, activityService);
  const compliance8dService = createCompliance8dService(db, caseService, activityService);
  const entitlementService = createEntitlementService(db);
  const orgService = createOrganizationService(db, entitlementService);
  const billingService = createBillingService(db);

  const requireAuth = (req, _res, next) => {
    const uid = req.headers['x-test-user'];
    const u = usersById.get(uid);
    if (!u) return next({ statusCode: 401, code: 'UNAUTHORIZED', message: 'Auth required' });
    req.user = { ...u, permissions: ['cases.view', 'cases.create', 'cases.update', 'cases.close', 'evidence.view', 'evidence.upload', 'rca.view', 'actions.view', 'actions.approve', 'actions.execute', 'actions.verify', 'reports.view'] };
    req.session = { csrfTokenHash: hashToken('csrf-ok') };
    return next();
  };

  const requireTenantContext = createTenantContextMiddleware(db);
  const caseController = createCaseController(
    caseService,
    activityService,
    {},
    {},
    {},
    rcaService,
    {},
    actionPlanService,
    actionApprovalService,
    actionExecutionService,
    compliance8dService
  );
  const evidenceController = createEvidenceController(evidenceService, {});

  const app = createApp({
    customApiRoutes: createApiRoutes({
      caseRoutes: createCaseRoutes({ caseController, evidenceController, requireAuth, requirePermission: () => (_r, _s, n) => n() }),
      evidenceRoutes: createEvidenceRoutes({ evidenceController, requireAuth, requirePermission: () => (_r, _s, n) => n() }),
      organizationRoutes: createOrganizationRoutes({ organizationService: orgService, entitlementService, requireAuth, requireTenantContext }),
      billingRoutes: createBillingRoutes({ billingService, entitlementService, requireAuth, requireTenantContext })
    }),
    enableRateLimiting: false
  });

  return { app, db, orgService, entitlementService, billingService, usageMeters };
}

describe('Phase 4D Multi-Tenant Isolation, Entitlements & Billing', () => {
  it('enforces strict cross-tenant isolation across cases, evidence, RCA, CAPA, approvals, execution, 8D, audit, subscriptions, and blocks suspended/removed access', async () => {
    const storageRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-tenant-'));
    const { app, db, entitlementService, billingService, usageMeters } = buildMultiTenantHarness(storageRoot);
    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    try {
      const hdrA = { 'x-test-user': 'user-a', 'x-csrf-token': 'csrf-ok', 'Content-Type': 'application/json' };
      const hdrB = { 'x-test-user': 'user-b', 'x-csrf-token': 'csrf-ok', 'Content-Type': 'application/json' };

      // Org B creates a case and uploads evidence
      const createB = await fetch(`${baseUrl}/cases`, {
        method: 'POST',
        headers: hdrB,
        body: JSON.stringify({ part_number: 'BETA-100', batch_number: 'B-99', defect_description: 'Beta confidential defect', severity: 'high' })
      });
      assert.equal(createB.status, 201);
      const caseB = (await createB.json()).data.case;
      assert.equal(caseB.organization_id, 'org-b');

      const form = new FormData();
      form.append('file', new Blob([Buffer.from('part,val\nBETA-100,9.5\n')], { type: 'text/csv' }), 'beta.csv');
      const upB = await fetch(`${baseUrl}/cases/${caseB.id}/evidence`, {
        method: 'POST',
        headers: { 'x-test-user': 'user-b', 'x-csrf-token': 'csrf-ok' },
        body: form
      });
      assert.equal(upB.status, 201);
      const upBJson = await upB.json();
      const evB = upBJson.data?.file || upBJson.data?.evidence;

      // 1. Org A cannot list Org B cases
      const listA = await fetch(`${baseUrl}/cases`, { headers: hdrA });
      assert.equal(listA.status, 200);
      assert.equal((await listA.json()).data.cases.length, 0);

      // 2-11. Org A cannot read/modify Org B case, evidence, RCA, CAPA, approval, execution, 8D, closure, or audit history
      assert.equal((await fetch(`${baseUrl}/cases/${caseB.id}`, { headers: hdrA })).status, 403);
      const formA = new FormData();
      formA.append('file', new Blob([Buffer.from('a,b\n1,2\n')], { type: 'text/csv' }), 'hack.csv');
      assert.equal((await fetch(`${baseUrl}/cases/${caseB.id}/evidence`, { method: 'POST', headers: { 'x-test-user': 'user-a', 'x-csrf-token': 'csrf-ok' }, body: formA })).status, 403);
      assert.equal((await fetch(`${baseUrl}/evidence/${evB.id}/download`, { headers: hdrA })).status, 403);
      assert.equal((await fetch(`${baseUrl}/cases/${caseB.id}/rca`, { headers: hdrA })).status, 403);
      assert.equal((await fetch(`${baseUrl}/cases/${caseB.id}/action-plans`, { headers: hdrA })).status, 403);
      assert.equal((await fetch(`${baseUrl}/cases/${caseB.id}/action-plans/00000000-0000-4000-8000-000000000099/review`, { method: 'POST', headers: hdrA, body: JSON.stringify({ decision: 'approved', justification: 'Cross-tenant hijack attempt' }) })).status, 403);
      assert.equal((await fetch(`${baseUrl}/cases/${caseB.id}/actions/00000000-0000-4000-8000-000000000098/start`, { method: 'POST', headers: hdrA, body: JSON.stringify({}) })).status, 403);
      assert.equal((await fetch(`${baseUrl}/cases/${caseB.id}/8d-report`, { headers: hdrA })).status, 403);
      assert.equal((await fetch(`${baseUrl}/cases/${caseB.id}/close`, { method: 'POST', headers: hdrA, body: JSON.stringify({ closure_justification: 'Cross-tenant closure hijack attempt' }) })).status, 403);
      const dashA = await fetch(`${baseUrl}/dashboard/summary`, { headers: hdrA });
      if (dashA.status === 200) {
        const dashBody = await dashA.json();
        assert.equal(dashBody.data?.totals?.totalComplaints || 0, 0);
        assert.equal((dashBody.data?.recentActivity || []).length, 0);
      }

      // 12. Manipulated x-organization-id header to access Org B subscription is rejected (403)
      const forgedTenant = await fetch(`${baseUrl}/billing/subscription`, {
        headers: { ...hdrA, 'x-organization-id': 'org-b' }
      });
      assert.equal(forgedTenant.status, 403);
      assert.equal((await forgedTenant.json()).error.code, 'TENANT_ACCESS_DENIED');

      // 13. Suspended organization access is blocked (403 TENANT_SUSPENDED)
      const suspendedRes = await fetch(`${baseUrl}/organizations/current`, {
        headers: { ...hdrA, 'x-organization-id': 'org-suspended' }
      });
      assert.equal(suspendedRes.status, 403);
      assert.equal((await suspendedRes.json()).error.code, 'TENANT_SUSPENDED');

      // 14. Removed membership is blocked (403)
      const removedRes = await fetch(`${baseUrl}/organizations/current`, {
        headers: { 'x-test-user': 'user-removed', 'x-organization-id': 'org-b' }
      });
      assert.equal(removedRes.status, 403);

      // 15. Idempotent usage metering & backend entitlement enforcement
      const firstRec = await entitlementService.recordUsageEvent({
        organizationId: 'org-a',
        metric: 'monthlyCases',
        delta: 15,
        idempotencyKey: 'case-batch-1'
      });
      assert.equal(firstRec.recorded, true);
      const dupRec = await entitlementService.recordUsageEvent({
        organizationId: 'org-a',
        metric: 'monthlyCases',
        delta: 15,
        idempotencyKey: 'case-batch-1'
      });
      assert.equal(dupRec.duplicate, true);
      const ym = new Date().toISOString().slice(0, 7);
      assert.equal(usageMeters.get(`org-a:${ym}`).cases_created, 15);
      await assert.rejects(
        () => entitlementService.assertEntitlement({ organizationId: 'org-a', metric: 'monthlyCases', delta: 1 }),
        (err) => err.code === 'PLAN_LIMIT_EXCEEDED'
      );

      // 16. Billing webhook rejects forged signature and processes valid HMAC idempotently
      const secret = 'rzp_test_webhook_secret_123';
      const webhookPayload = { eventId: 'evt_1001', organizationId: 'org-a', eventType: 'subscription.activated', planTier: 'growth', amountInr: 5999 };
      const rawBody = JSON.stringify(webhookPayload);
      const validSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

      await assert.rejects(
        () => billingService.processWebhookEvent({ rawBody, signature: 'bad_sig', payload: webhookPayload, webhookSecret: secret }),
        (err) => err.code === 'INVALID_WEBHOOK_SIGNATURE'
      );

      const okHook = await billingService.processWebhookEvent({ rawBody, signature: validSig, payload: webhookPayload, webhookSecret: secret });
      assert.equal(okHook.processed, true);
      assert.equal(okHook.duplicate, false);
      const dupHook = await billingService.processWebhookEvent({ rawBody, signature: validSig, payload: webhookPayload, webhookSecret: secret });
      assert.equal(dupHook.duplicate, true);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(storageRoot, { recursive: true, force: true });
    }
  });
});
