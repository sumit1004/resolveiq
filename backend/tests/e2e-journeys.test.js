import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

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
process.env.MAX_UPLOAD_MB = '1';

const { createApp } = await import('../src/app.js');
const { createApiRoutes } = await import('../src/routes/index.js');
const { createAuthRoutes } = await import('../src/routes/authRoutes.js');
const { createUserRoutes } = await import('../src/routes/userRoutes.js');
const { createCaseRoutes } = await import('../src/routes/caseRoutes.js');
const { createEvidenceRoutes } = await import('../src/routes/evidenceRoutes.js');
const { createDashboardRoutes } = await import('../src/routes/dashboardRoutes.js');
const { createAuthController } = await import('../src/controllers/authController.js');
const { createUserController } = await import('../src/controllers/userController.js');
const { createCaseController } = await import('../src/controllers/caseController.js');
const { createEvidenceController } = await import('../src/controllers/evidenceController.js');
const { createDashboardController } = await import('../src/controllers/dashboardController.js');
const { createAuthMiddleware } = await import('../src/middleware/auth.js');
const { createAuthService } = await import('../src/services/authService.js');
const { createUserService } = await import('../src/services/userService.js');
const { createSessionService } = await import('../src/services/sessionService.js');
const { createActivityService } = await import('../src/services/activityService.js');
const { createCaseService } = await import('../src/services/caseService.js');
const { createEvidenceService } = await import('../src/services/evidenceService.js');
const { createDashboardService } = await import('../src/services/dashboardService.js');
const { handleEvidenceUpload } = await import('../src/middleware/upload.js');
const { hashPassword } = await import('../src/utils/password.js');

function createE2EDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const caseSequences = new Map();
  const evidenceFiles = new Map();
  const caseActivities = [];

  const executor = {
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('INSERT INTO sessions')) {
        const [id, user_id, session_token_hash, csrf_token_hash, expires_at] = params;
        sessions.set(id, {
          id, user_id, session_token_hash, csrf_token_hash, expires_at,
          revoked_at: null, created_at: new Date(), last_activity_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.includes('FROM sessions s INNER JOIN users u')) {
        const session = [...sessions.values()].find((s) => s.session_token_hash === params[0]);
        if (!session) return [[]];
        const user = users.get(session.user_id);
        if (!user) return [[]];
        return [[{
          session_id: session.id, user_id: session.user_id, csrf_token_hash: session.csrf_token_hash,
          expires_at: session.expires_at, revoked_at: session.revoked_at, last_activity_at: session.last_activity_at,
          u_id: user.id, full_name: user.full_name, email: user.email, role: user.role,
          department: user.department, designation: user.designation, status: user.status,
          last_login_at: user.last_login_at, created_at: user.created_at, updated_at: user.updated_at
        }]];
      }

      if (normalized.startsWith('UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE id = ?')) {
        const s = sessions.get(params[0]);
        if (s) s.revoked_at = new Date();
        return [{ affectedRows: s ? 1 : 0 }];
      }
      if (normalized.startsWith('UPDATE sessions')) return [{ affectedRows: 1 }];
      if (normalized.startsWith('DELETE FROM sessions')) return [{ affectedRows: 0 }];

      if (normalized.includes('FROM users WHERE email = ?')) {
        const user = [...users.values()].find((u) => u.email === params[0]);
        return [user ? [user] : []];
      }
      if (normalized.includes('FROM users WHERE id = ?')) {
        const user = users.get(params[0]);
        return [user ? [user] : []];
      }
      if (normalized.includes("FROM users WHERE status = 'active'")) {
        return [[...users.values()].filter((u) => u.status === 'active')];
      }
      if (normalized.includes('FROM users') && normalized.includes('ORDER BY created_at DESC')) {
        return [[...users.values()]];
      }
      if (normalized.startsWith('INSERT INTO users')) {
        const [id, full_name, email, password_hash, role, department, designation] = params;
        users.set(id, {
          id, full_name, email, password_hash, role, department, designation,
          status: 'active', last_login_at: null, created_at: new Date(), updated_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('UPDATE users SET last_login_at')) return [{ affectedRows: 1 }];

      if (normalized.startsWith('INSERT INTO case_sequences')) {
        const [year] = params;
        caseSequences.set(year, (caseSequences.get(year) || 0) + 1);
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
        if (!c) return [[]];
        return [[{
          ...c,
          assigned_to_name: c.assigned_to ? users.get(c.assigned_to)?.full_name : null,
          assigned_to_email: c.assigned_to ? users.get(c.assigned_to)?.email : null,
          created_by_name: c.created_by ? users.get(c.created_by)?.full_name : null
        }]];
      }

      if (normalized.startsWith('SELECT COUNT(*) AS total FROM cases c')) {
        return [[{ total: cases.size }]];
      }

      if (normalized.includes('FROM cases c LEFT JOIN users assignee') && normalized.includes('ORDER BY')) {
        let rows = [...cases.values()];
        let pIdx = 0;
        if (normalized.includes('(c.assigned_to = ? OR c.created_by = ?)')) {
          const uid = params[pIdx];
          pIdx += 2;
          rows = rows.filter((r) => r.assigned_to === uid || r.created_by === uid);
        }
        if (normalized.includes('c.case_number LIKE ?')) {
          const q = params[pIdx].replace(/%/g, '').toLowerCase();
          pIdx += 6;
          rows = rows.filter((r) => r.part_number.toLowerCase().includes(q) || r.case_number.toLowerCase().includes(q));
        }
        if (normalized.includes('c.status = ?')) {
          const st = params[pIdx++];
          rows = rows.filter((r) => r.status === st);
        }
        if (normalized.includes('c.severity = ?')) {
          const sev = params[pIdx++];
          rows = rows.filter((r) => r.severity === sev);
        }
        return [rows];
      }

      if (normalized.startsWith('UPDATE cases SET assigned_to = ?')) {
        const c = cases.get(params[1]);
        if (c) c.assigned_to = params[0];
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('UPDATE cases SET status = ?')) {
        const c = cases.get(params[1]);
        if (c) c.status = params[0];
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('UPDATE cases SET')) {
        const id = params[params.length - 1];
        const c = cases.get(id);
        if (c) {
          const setClause = normalized.slice('UPDATE cases SET '.length, normalized.indexOf(' WHERE id = ?'));
          setClause.split(',').map((s) => s.trim().split(' = ')[0]).forEach((col, i) => {
            c[col] = params[i];
          });
        }
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('INSERT INTO case_activities')) {
        const [id, case_id, actor_user_id, event_type, description, metadata_json] = params;
        caseActivities.unshift({ id, case_id, actor_user_id, event_type, description, metadata_json, created_at: new Date() });
        return [{ affectedRows: 1 }];
      }
      if (normalized.includes('FROM case_activities a')) {
        if (normalized.includes('WHERE a.case_id = ?')) {
          return [caseActivities.filter((a) => a.case_id === params[0])];
        }
        return [caseActivities.slice(0, 8)];
      }

      if (normalized.includes('FROM evidence_files WHERE case_id = ? AND file_hash = ?')) {
        return [[]];
      }
      if (normalized.startsWith('INSERT INTO evidence_files')) {
        const [id, case_id, original_filename, stored_filename, storage_path, mime_type, file_extension, file_size, file_hash, document_type, uploaded_by] = params;
        evidenceFiles.set(id, {
          id, case_id, original_filename, stored_filename, storage_path, mime_type,
          file_extension, file_size, file_hash, document_type, processing_status: 'uploaded',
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

      if (normalized.includes('SELECT c.status, COUNT(*) AS count FROM cases c')) {
        return [[{ status: 'new', count: cases.size }]];
      }
      if (normalized.includes('SELECT c.severity, COUNT(*) AS count FROM cases c')) {
        return [[{ severity: 'high', count: cases.size }]];
      }
      if (normalized.includes('FROM cases c') && normalized.includes('LIMIT 5')) {
        return [[...cases.values()].slice(0, 5)];
      }
      if (normalized.includes("ef.processing_status = 'failed'") || normalized.includes('FROM agent_runs r') || normalized.includes('FROM evidence_findings f')) {
        return [[{ count: 0 }]];
      }

      throw new Error(`Unhandled mock SQL: ${normalized}`);
    }
  };

  return {
    users,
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

describe('Phase 1E End-to-End Role Journeys & Reliability', () => {
  let db;
  let tempDir;
  let server;
  let baseUrl;
  let pmId;
  let ieId;

  before(async () => {
    db = createE2EDb();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-e2e-'));
    const pw = await hashPassword('Password@123');

    const adminId = crypto.randomUUID();
    const qmId = crypto.randomUUID();
    pmId = crypto.randomUUID();
    ieId = crypto.randomUUID();

    db.users.set(adminId, { id: adminId, full_name: 'Admin', email: 'admin@resolveiq.demo', password_hash: pw, role: 'admin', department: 'Ops', designation: 'Admin', status: 'active', created_at: new Date(), updated_at: new Date() });
    db.users.set(qmId, { id: qmId, full_name: 'Quality Mgr', email: 'quality@resolveiq.demo', password_hash: pw, role: 'quality_manager', department: 'Quality', designation: 'QM', status: 'active', created_at: new Date(), updated_at: new Date() });
    db.users.set(pmId, { id: pmId, full_name: 'Prod Mgr', email: 'production@resolveiq.demo', password_hash: pw, role: 'production_manager', department: 'Prod', designation: 'PM', status: 'active', created_at: new Date(), updated_at: new Date() });
    db.users.set(ieId, { id: ieId, full_name: 'Inspector', email: 'inspection@resolveiq.demo', password_hash: pw, role: 'inspection_engineer', department: 'Lab', designation: 'IE', status: 'active', created_at: new Date(), updated_at: new Date() });

    const sessionService = createSessionService(db);
    const authService = createAuthService(db, sessionService);
    const userService = createUserService(db, sessionService);
    const activityService = createActivityService(db);
    const caseService = createCaseService(db, activityService);
    const evidenceService = createEvidenceService(db, caseService, activityService, tempDir);
    const dashboardService = createDashboardService(db, activityService);
    const authMw = createAuthMiddleware(sessionService);

    const app = createApp({
      customApiRoutes: createApiRoutes({
        authRoutes: createAuthRoutes({ authController: createAuthController(authService), requireAuth: authMw.requireAuth, loginLimiter: (_r, _s, n) => n() }),
        userRoutes: createUserRoutes({ userController: createUserController(userService), requireAuth: authMw.requireAuth, requirePermission: authMw.requirePermission, requireAnyPermission: authMw.requireAnyPermission }),
        caseRoutes: createCaseRoutes({ caseController: createCaseController(caseService, activityService), evidenceController: createEvidenceController(evidenceService), requireAuth: authMw.requireAuth, requirePermission: authMw.requirePermission, uploadMiddleware: handleEvidenceUpload }),
        evidenceRoutes: createEvidenceRoutes({ evidenceController: createEvidenceController(evidenceService), requireAuth: authMw.requireAuth, requirePermission: authMw.requirePermission }),
        dashboardRoutes: createDashboardRoutes({ dashboardController: createDashboardController(dashboardService), requireAuth: authMw.requireAuth, requirePermission: authMw.requirePermission })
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

  it('executes Scenarios A, B, C, and D end-to-end', async () => {
    // Scenario A: Admin
    const admin = await loginAs('admin@resolveiq.demo');
    assert.equal((await fetch(`${baseUrl}/dashboard`, { headers: { Cookie: admin.cookie } })).status, 200);
    const newUserRes = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: 'New QA', email: 'qa2@resolveiq.demo', password: 'Password@123', role: 'quality_manager' })
    });
    assert.equal(newUserRes.status, 201);

    const adminCaseRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ part_number: 'MB-204', batch_number: 'B-204', defect_description: 'Admin logged defect' })
    });
    assert.equal(adminCaseRes.status, 201);
    const adminCaseId = (await adminCaseRes.json()).data.case.id;

    const pdfForm = new FormData();
    pdfForm.append('file', new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), 'admin.pdf');
    assert.equal((await fetch(`${baseUrl}/cases/${adminCaseId}/evidence`, { method: 'POST', headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf }, body: pdfForm })).status, 201);
    assert.equal((await fetch(`${baseUrl}/cases/${adminCaseId}`, { method: 'PATCH', headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ severity: 'high' }) })).status, 200);
    assert.equal((await fetch(`${baseUrl}/cases/${adminCaseId}/logs`, { headers: { Cookie: admin.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/auth/logout`, { method: 'POST', headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf } })).status, 200);

    // Scenario B: Quality Manager
    const qm = await loginAs('quality@resolveiq.demo');
    const assignableRes = await fetch(`${baseUrl}/users/assignable`, { headers: { Cookie: qm.cookie } });
    assert.equal(assignableRes.status, 200);
    const qmCaseRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ part_number: 'QM-100', batch_number: 'B-100', defect_description: 'QM defect', severity: 'critical' })
    });
    const qmCaseId = (await qmCaseRes.json()).data.case.id;
    const csvForm = new FormData();
    csvForm.append('file', new Blob(['a,b\n1,2\n'], { type: 'text/csv' }), 'qm.csv');
    assert.equal((await fetch(`${baseUrl}/cases/${qmCaseId}/evidence`, { method: 'POST', headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf }, body: csvForm })).status, 201);
    assert.equal((await fetch(`${baseUrl}/cases/${qmCaseId}/assign`, { method: 'PATCH', headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ assigned_to: pmId }) })).status, 200);
    assert.equal((await fetch(`${baseUrl}/cases/${qmCaseId}/status`, { method: 'PATCH', headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'under_review' }) })).status, 200);
    assert.equal((await fetch(`${baseUrl}/auth/logout`, { method: 'POST', headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf } })).status, 200);

    // Scenario C: Production Manager (assigned to qmCaseId)
    const pm = await loginAs('production@resolveiq.demo');
    assert.equal((await fetch(`${baseUrl}/cases/${qmCaseId}`, { headers: { Cookie: pm.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/cases`, { method: 'POST', headers: { Cookie: pm.cookie, 'X-CSRF-Token': pm.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ part_number: 'X', batch_number: 'Y', defect_description: 'Z' }) })).status, 403);
    assert.equal((await fetch(`${baseUrl}/users`, { headers: { Cookie: pm.cookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/auth/logout`, { method: 'POST', headers: { Cookie: pm.cookie, 'X-CSRF-Token': pm.csrf } })).status, 200);

    // Scenario D: Inspection Engineer (assign adminCaseId to IE)
    const admin2 = await loginAs('admin@resolveiq.demo');
    await fetch(`${baseUrl}/cases/${adminCaseId}/assign`, { method: 'PATCH', headers: { Cookie: admin2.cookie, 'X-CSRF-Token': admin2.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ assigned_to: ieId }) });

    const ie = await loginAs('inspection@resolveiq.demo');
    const ieCsv = new FormData();
    ieCsv.append('file', new Blob(['col\n10.24\n'], { type: 'text/csv' }), 'ie_inspection.csv');
    const ieUp = await fetch(`${baseUrl}/cases/${adminCaseId}/evidence`, { method: 'POST', headers: { Cookie: ie.cookie, 'X-CSRF-Token': ie.csrf }, body: ieCsv });
    assert.equal(ieUp.status, 201);
    const ieEvId = (await ieUp.json()).data.evidence.id;
    assert.equal((await fetch(`${baseUrl}/evidence/${ieEvId}/download`, { headers: { Cookie: ie.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/users/${pmId}`, { method: 'DELETE', headers: { Cookie: ie.cookie, 'X-CSRF-Token': ie.csrf } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/auth/logout`, { method: 'POST', headers: { Cookie: ie.cookie, 'X-CSRF-Token': ie.csrf } })).status, 200);
  });

  it('handles malformed JSON and invalid UUID parameters cleanly without stack traces', async () => {
    const admin = await loginAs('admin@resolveiq.demo');
    const badJson = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf, 'Content-Type': 'application/json' },
      body: '{"part_number": '
    });
    assert.equal(badJson.status, 400);
    const badJsonBody = await badJson.json();
    assert.equal(badJsonBody.error.code, 'INVALID_JSON');

    const badUuid = await fetch(`${baseUrl}/cases/not-a-uuid`, {
      headers: { Cookie: admin.cookie }
    });
    assert.equal(badUuid.status, 400);
    const badUuidBody = await badUuid.json();
    assert.equal(badUuidBody.error.code, 'VALIDATION_ERROR');
  });
});
