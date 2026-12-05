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
const { createPortalRoutes } = await import('../src/routes/portalRoutes.js');
const { createNotificationRoutes } = await import('../src/routes/notificationRoutes.js');
const { createMyWorkRoutes } = await import('../src/routes/myWorkRoutes.js');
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
const { createNotificationService } = await import('../src/services/notificationService.js');
const { createIntakeService } = await import('../src/services/intakeService.js');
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

describe('ResolveIQ V2 Autonomous Intake, Portal, Notifications & My Work E2E', () => {
  let db;
  let server;
  let baseUrl;
  let tempDir;
  let notificationService;
  let intakeService;

  const orgId = '00000000-0000-4000-8000-000000000001';
  const qmId = '22222222-2222-4222-8222-222222222222';
  const pmId = '33333333-3333-4333-8333-333333333333';

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-v2-'));
    db = createPhase3FullMockDb();
    const passHash = await hashPassword('ResolveIQ@2026!');

    db.users.set(qmId, {
      id: qmId,
      full_name: 'Quality Manager',
      email: 'quality@resolveiq.demo',
      password_hash: passHash,
      role: 'quality_manager',
      status: 'active'
    });
    db.users.set(pmId, {
      id: pmId,
      full_name: 'Production Manager',
      email: 'production@resolveiq.demo',
      password_hash: passHash,
      role: 'production_manager',
      status: 'active'
    });

    const portalTokens = new Map();
    const notifications = new Map();
    const notifIdem = new Set();

    const origQuery = db.query.bind(db);
    db.query = async (sql, params = []) => {
      const q = String(sql).trim();
      if (q.includes('FROM organizations') && q.includes('WHERE slug = ?')) {
        if (params[0] === 'precision-auto') {
          return [[{ id: orgId, name: 'Precision Auto Ltd', slug: 'precision-auto', industry: 'Automotive', status: 'active' }]];
        }
        return [[]];
      }
      if (q.includes('FROM organization_memberships m') && q.includes('WHERE m.organization_id = ?')) {
        return [[{ id: qmId, full_name: 'Quality Manager', role: 'quality_manager' }]];
      }
      if (q.includes('WHERE organization_id = ?') && q.includes("status != 'closed'")) {
        const matches = [...db.cases.values()].filter(
          (c) => c.part_number === params[1] && c.batch_number === params[2]
        );
        return [matches];
      }
      if (q.startsWith('UPDATE cases') && q.includes('SET intake_source')) {
        const c = db.cases.get(params[5]);
        if (c) {
          c.intake_source = params[0];
          c.customer_contact_email = params[2];
        }
        return [{ affectedRows: c ? 1 : 0 }];
      }
      if (q.startsWith('INSERT INTO customer_portal_tokens')) {
        portalTokens.set(params[3], {
          token_id: params[0],
          organization_id: params[1],
          case_id: params[2],
          token_hash: params[3],
          customer_email: params[4],
          token_status: 'active',
          expires_at: params[5]
        });
        return [{ affectedRows: 1 }];
      }
      if (q.includes('FROM customer_portal_tokens t') && q.includes('WHERE t.token_hash = ?')) {
        const tok = portalTokens.get(params[0]);
        if (!tok) return [[]];
        const c = db.cases.get(tok.case_id);
        return [[{
          token_id: tok.token_id,
          token_status: tok.token_status,
          expires_at: tok.expires_at,
          case_number: c.case_number,
          part_number: c.part_number,
          batch_number: c.batch_number,
          case_status: c.status,
          severity: c.severity,
          created_at: c.created_at,
          updated_at: c.updated_at,
          supplier_organization_name: 'Precision Auto Ltd'
        }]];
      }
      if (q.startsWith('UPDATE customer_portal_tokens SET last_accessed_at')) {
        return [{ affectedRows: 1 }];
      }
      if (q.startsWith('INSERT IGNORE INTO notifications')) {
        if (params[8] && notifIdem.has(params[8])) return [{ affectedRows: 0 }];
        if (params[8]) notifIdem.add(params[8]);
        notifications.set(params[0], {
          id: params[0],
          organization_id: params[1],
          user_id: params[2],
          case_id: params[3],
          notification_type: params[4],
          title: params[5],
          body: params[6],
          action_url: params[7],
          read_at: null,
          created_at: new Date().toISOString()
        });
        return [{ affectedRows: 1 }];
      }
      if (q.includes('FROM users u') && q.includes("u.role = 'quality_manager'")) {
        return [[{ id: qmId }]];
      }
      if (q.includes('FROM notifications n')) {
        const list = [...notifications.values()].filter((n) => n.user_id === params[0]);
        return [list];
      }
      if (q.startsWith('UPDATE notifications SET read_at')) {
        if (params.length === 2) {
          const n = notifications.get(params[0]);
          if (n && n.user_id === params[1]) n.read_at = new Date().toISOString();
        } else {
          for (const n of notifications.values()) {
            if (n.user_id === params[0]) n.read_at = new Date().toISOString();
          }
        }
        return [{ affectedRows: 1 }];
      }
      return origQuery(sql, params);
    };

    const activityService = createActivityService(db);
    const sessionService = createSessionService(db);
    const authService = createAuthService(db, sessionService);
    const caseService = createCaseService(db, activityService);
    const evidenceService = createEvidenceService(db, caseService, activityService, tempDir);
    const extractionService = createExtractionService(db, caseService, activityService);
    notificationService = createNotificationService(db);
    intakeService = createIntakeService({
      db,
      caseService,
      evidenceService,
      notificationService
    });

    const { requireAuth, requirePermission } = createAuthMiddleware(sessionService);
    const caseController = createCaseController(caseService, activityService);
    caseController.createUnifiedIntake = async (req, res, next) => {
      try {
        const result = await intakeService.submitUnifiedComplaint({
          organizationId: req.user.organizationId || orgId,
          payload: req.body || {},
          intakeSource: req.body?.intake_source || 'internal_email',
          actorUser: req.user,
          createPortalToken: false,
          triggerAutonomousTriage: false
        });
        res.status(201).json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    };

    const app = createApp({
      customApiRoutes: createApiRoutes({
        authRoutes: createAuthRoutes({ authController: createAuthController(authService), requireAuth }),
        caseRoutes: createCaseRoutes({
          caseController,
          evidenceController: createEvidenceController(evidenceService, extractionService),
          requireAuth,
          requirePermission,
          uploadMiddleware: handleEvidenceUpload
        }),
        portalRoutes: createPortalRoutes({ intakeService, uploadMiddleware: handleEvidenceUpload }),
        notificationRoutes: createNotificationRoutes({ notificationService, requireAuth }),
        myWorkRoutes: createMyWorkRoutes({ db, requireAuth })
      }),
      enableRateLimiting: false
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tempDir, { recursive: true, force: true });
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

  it('supports public Customer Portal, internal unified intake with duplicate detection, sanitized external status, idempotent notifications, and My Work queue', async () => {
    // 1. Public portal info resolves org slug without exposing internal IDs
    const infoRes = await fetch(`${baseUrl}/portal/precision-auto/info`);
    assert.equal(infoRes.status, 200);
    const infoBody = await infoRes.json();
    assert.equal(infoBody.data.organization.name, 'Precision Auto Ltd');
    assert.equal(infoBody.data.organization.id, undefined);

    // 2. Customer submits Northstar Automotive / MB-204 complaint via public portal
    const form = new FormData();
    form.append('customer_name', 'Northstar Automotive');
    form.append('customer_contact_name', 'Nikhil Rao');
    form.append('customer_contact_email', 'nikhil@northstar.example');
    form.append('part_number', 'MB-204');
    form.append('batch_number', 'B-204');
    form.append('defect_description', 'Bore measured 10.24 mm vs 10.00 +/- 0.10 mm, 120 pcs rejected.');
    form.append('rejected_quantity', '120');
    form.append('measurement_value', '10.24');
    form.append('measurement_unit', 'mm');
    form.append('tolerance_min', '9.9');
    form.append('tolerance_max', '10.1');
    form.append('file', new Blob([await fs.readFile(path.join(DEMO_DATA_DIR, 'complaint.pdf'))], { type: 'application/pdf' }), 'complaint.pdf');

    const subRes = await fetch(`${baseUrl}/portal/precision-auto/complaints`, {
      method: 'POST',
      body: form
    });
    assert.equal(subRes.status, 201);
    const subData = (await subRes.json()).data;
    assert.ok(subData.complaintReference.startsWith('RIQ-'));
    assert.ok(subData.portalStatusToken.length >= 32);
    assert.equal(subData.attachmentsReceived, 1);

    // 3. Customer checks external status link -> sanitized only, invalid token returns 404
    const statusRes = await fetch(`${baseUrl}/portal/status/${subData.portalStatusToken}`);
    assert.equal(statusRes.status, 200);
    const statusBody = (await statusRes.json()).data.complaint;
    assert.equal(statusBody.caseNumber, subData.complaintReference);
    assert.equal(statusBody.statusLabel, 'Received');
    assert.equal(statusBody.assigned_to, undefined);
    assert.equal((await fetch(`${baseUrl}/portal/status/invalid_token_value_12345`)).status, 404);

    // 4. Internal Quality Manager logs in, sees Inbox notification, and submits internal intake detecting duplicate
    const qm = await loginAs('quality@resolveiq.demo');
    const inboxRes = await fetch(`${baseUrl}/notifications`, { headers: { Cookie: qm.cookie } });
    assert.equal(inboxRes.status, 200);
    const notifs = (await inboxRes.json()).data.notifications;
    assert.equal(notifs.length, 1);

    // Idempotent notification retry does not duplicate
    const dupNotif = await notificationService.notifyUser({
      organizationId: orgId,
      userId: qmId,
      notificationType: 'new_complaint',
      title: 'Duplicate retry test',
      body: 'Should not duplicate',
      idempotencyKey: 'retry-idem-key-1'
    });
    const dupNotif2 = await notificationService.notifyUser({
      organizationId: orgId,
      userId: qmId,
      notificationType: 'new_complaint',
      title: 'Duplicate retry test',
      body: 'Should not duplicate',
      idempotencyKey: 'retry-idem-key-1'
    });
    assert.equal(dupNotif.created, true);
    assert.equal(dupNotif2.created, false);

    // Internal unified intake detects MB-204 / B-204 duplicate safely without merging
    const intRes = await fetch(`${baseUrl}/cases/intake`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'x-csrf-token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Northstar Automotive',
        part_number: 'MB-204',
        batch_number: 'B-204',
        defect_description: 'Phone follow-up on MB-204 bore oversize.',
        rejected_quantity: 120,
        intake_source: 'internal_phone'
      })
    });
    assert.equal(intRes.status, 201);
    const intData = (await intRes.json()).data;
    assert.equal(intData.potentialDuplicates.length, 1);
    assert.equal(intData.intakeSource, 'internal_phone');

    // 5. My Work returns role-specific tasks for QM
    const myWorkRes = await fetch(`${baseUrl}/my-work`, { headers: { Cookie: qm.cookie } });
    assert.equal(myWorkRes.status, 200);
    assert.equal((await myWorkRes.json()).data.role, 'quality_manager');
  });
});
