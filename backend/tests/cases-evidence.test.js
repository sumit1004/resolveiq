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
const { createCaseRoutes } = await import('../src/routes/caseRoutes.js');
const { createEvidenceRoutes } = await import('../src/routes/evidenceRoutes.js');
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
const { createDashboardService } = await import('../src/services/dashboardService.js');
const { handleEvidenceUpload } = await import('../src/middleware/upload.js');
const { hashPassword } = await import('../src/utils/password.js');

function createPhase1DInMemoryDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const caseSequences = new Map();
  const evidenceFiles = new Map();
  const caseActivities = [];
  let failNextActivityInsert = false;

  const executor = {
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('INSERT INTO sessions')) {
        const [id, user_id, session_token_hash, csrf_token_hash, expires_at] = params;
        sessions.set(id, {
          id,
          user_id,
          session_token_hash,
          csrf_token_hash,
          expires_at,
          revoked_at: null,
          created_at: new Date(),
          last_activity_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.includes('FROM sessions s INNER JOIN users u')) {
        const [tokenHash] = params;
        const session = [...sessions.values()].find((s) => s.session_token_hash === tokenHash);
        if (!session) return [[]];
        const user = users.get(session.user_id);
        if (!user) return [[]];
        return [
          [
            {
              session_id: session.id,
              user_id: session.user_id,
              csrf_token_hash: session.csrf_token_hash,
              expires_at: session.expires_at,
              revoked_at: session.revoked_at,
              last_activity_at: session.last_activity_at,
              u_id: user.id,
              full_name: user.full_name,
              email: user.email,
              role: user.role,
              department: user.department,
              designation: user.designation,
              status: user.status,
              last_login_at: user.last_login_at,
              created_at: user.created_at,
              updated_at: user.updated_at
            }
          ]
        ];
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
      if (normalized.startsWith('UPDATE users SET last_login_at')) return [{ affectedRows: 1 }];

      // Case sequences
      if (normalized.startsWith('INSERT INTO case_sequences')) {
        const [year] = params;
        caseSequences.set(year, (caseSequences.get(year) || 0) + 1);
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('SELECT current_value FROM case_sequences')) {
        const [year] = params;
        return [[{ current_value: caseSequences.get(year) || 1 }]];
      }

      // Cases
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
          assigned_to, created_by, additional_notes,
          created_at: new Date(),
          updated_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.includes('FROM cases c LEFT JOIN users assignee') && normalized.includes('WHERE c.id = ?')) {
        const c = cases.get(params[0]);
        if (!c) return [[]];
        const assignee = c.assigned_to ? users.get(c.assigned_to) : null;
        const creator = c.created_by ? users.get(c.created_by) : null;
        return [
          [
            {
              ...c,
              assigned_to_name: assignee?.full_name || null,
              assigned_to_email: assignee?.email || null,
              created_by_name: creator?.full_name || null
            }
          ]
        ];
      }

      if (normalized.startsWith('SELECT COUNT(*) AS total FROM cases c')) {
        let rows = [...cases.values()];
        if (normalized.includes('c.status = ?')) {
          const idx = normalized.includes('c.assigned_to = ? OR c.created_by = ?') ? 2 : 0;
          rows = rows.filter((r) => r.status === params[idx]);
        }
        return [[{ total: rows.length }]];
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
          rows = rows.filter(
            (r) =>
              r.case_number.toLowerCase().includes(q) ||
              r.part_number.toLowerCase().includes(q) ||
              r.batch_number.toLowerCase().includes(q)
          );
        }
        if (normalized.includes('c.status = ?')) {
          const st = params[pIdx++];
          rows = rows.filter((r) => r.status === st);
        }
        if (normalized.includes('c.severity = ?')) {
          const sev = params[pIdx++];
          rows = rows.filter((r) => r.severity === sev);
        }
        const limit = params[params.length - 2] ?? 10;
        const offset = params[params.length - 1] ?? 0;
        return [rows.slice(offset, offset + limit)];
      }

      if (normalized.startsWith('UPDATE cases SET assigned_to = ?')) {
        const [assignedTo, id] = params;
        const c = cases.get(id);
        if (c) {
          c.assigned_to = assignedTo;
          c.updated_at = new Date();
        }
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE cases SET status = ?')) {
        const [status, id] = params;
        const c = cases.get(id);
        if (c) {
          c.status = status;
          c.updated_at = new Date();
        }
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE cases SET')) {
        const id = params[params.length - 1];
        const c = cases.get(id);
        if (c) {
          const setClause = normalized.slice('UPDATE cases SET '.length, normalized.indexOf(' WHERE id = ?'));
          const cols = setClause.split(',').map((s) => s.trim().split(' = ')[0]);
          cols.forEach((col, i) => {
            c[col] = params[i];
          });
          c.updated_at = new Date();
        }
        return [{ affectedRows: 1 }];
      }

      // Case activities
      if (normalized.startsWith('INSERT INTO case_activities')) {
        if (failNextActivityInsert) {
          failNextActivityInsert = false;
          throw new Error('Simulated DB failure inside transaction');
        }
        const [id, case_id, actor_user_id, event_type, description, metadata_json] = params;
        caseActivities.unshift({
          id,
          case_id,
          actor_user_id,
          event_type,
          description,
          metadata_json,
          created_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.includes('FROM case_activities a')) {
        if (normalized.includes('WHERE a.case_id = ?')) {
          return [caseActivities.filter((a) => a.case_id === params[0])];
        }
        return [caseActivities.slice(0, params[params.length - 1] || 8)];
      }

      // Evidence files
      if (normalized.includes('FROM evidence_files WHERE case_id = ? AND file_hash = ?')) {
        const [caseId, hash] = params;
        const match = [...evidenceFiles.values()].find(
          (e) => e.case_id === caseId && e.file_hash === hash && e.archived_at === null
        );
        return [match ? [match] : []];
      }

      if (normalized.startsWith('INSERT INTO evidence_files')) {
        const [
          id, case_id, original_filename, stored_filename, storage_path,
          mime_type, file_extension, file_size, file_hash, document_type, uploaded_by
        ] = params;
        evidenceFiles.set(id, {
          id, case_id, original_filename, stored_filename, storage_path,
          mime_type, file_extension, file_size, file_hash, document_type,
          processing_status: 'uploaded',
          uploaded_by,
          archived_at: null,
          archived_by: null,
          created_at: new Date(),
          updated_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.includes('FROM evidence_files e') && normalized.includes('WHERE e.id = ?')) {
        const e = evidenceFiles.get(params[0]);
        if (!e || e.archived_at !== null) return [[]];
        return [[e]];
      }

      if (normalized.includes('FROM evidence_files WHERE id = ? AND archived_at IS NULL')) {
        const e = evidenceFiles.get(params[0]);
        if (!e || e.archived_at !== null) return [[]];
        return [[e]];
      }

      if (normalized.includes('FROM evidence_files e') && normalized.includes('WHERE e.case_id = ?')) {
        return [[...evidenceFiles.values()].filter((e) => e.case_id === params[0] && e.archived_at === null)];
      }

      if (normalized.includes('FROM evidence_files e INNER JOIN cases c')) {
        return [[...evidenceFiles.values()].filter((e) => e.archived_at === null)];
      }

      if (normalized.startsWith('UPDATE evidence_files SET archived_at')) {
        const [archivedBy, id] = params;
        const e = evidenceFiles.get(id);
        if (e) {
          e.archived_at = new Date();
          e.archived_by = archivedBy;
        }
        return [{ affectedRows: 1 }];
      }

      // Dashboard queries
      if (normalized.includes('SELECT c.status, COUNT(*) AS count FROM cases c')) {
        const counts = new Map();
        for (const c of cases.values()) {
          counts.set(c.status, (counts.get(c.status) || 0) + 1);
        }
        return [[...counts.entries()].map(([status, count]) => ({ status, count }))];
      }

      if (normalized.includes('SELECT c.severity, COUNT(*) AS count FROM cases c')) {
        const counts = new Map();
        for (const c of cases.values()) {
          counts.set(c.severity, (counts.get(c.severity) || 0) + 1);
        }
        return [[...counts.entries()].map(([severity, count]) => ({ severity, count }))];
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
    cases,
    evidenceFiles,
    caseActivities,
    triggerRollbackOnNextActivity() {
      failNextActivityInsert = true;
    },
    query: executor.query,
    async getConnection() {
      let snapshot = null;
      return {
        async beginTransaction() {
          snapshot = {
            cases: new Map([...cases.entries()].map(([k, v]) => [k, { ...v }])),
            caseSequences: new Map(caseSequences),
            evidenceFiles: new Map([...evidenceFiles.entries()].map(([k, v]) => [k, { ...v }])),
            activitiesLen: caseActivities.length
          };
        },
        query: executor.query,
        async commit() {
          snapshot = null;
        },
        async rollback() {
          if (snapshot) {
            cases.clear();
            for (const [k, v] of snapshot.cases) cases.set(k, v);
            caseSequences.clear();
            for (const [k, v] of snapshot.caseSequences) caseSequences.set(k, v);
            evidenceFiles.clear();
            for (const [k, v] of snapshot.evidenceFiles) evidenceFiles.set(k, v);
            caseActivities.length = snapshot.activitiesLen;
          }
        },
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

describe('Phase 1D Cases, Evidence Upload & Dashboard', () => {
  let db;
  let tempStorageDir;
  let server;
  let baseUrl;
  let qmId;
  let pmId;

  before(async () => {
    db = createPhase1DInMemoryDb();
    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-test-'));
    const pwHash = await hashPassword('Password@123');

    qmId = crypto.randomUUID();
    pmId = crypto.randomUUID();

    db.users.set(qmId, {
      id: qmId,
      full_name: 'Quality Manager',
      email: 'quality@resolveiq.demo',
      password_hash: pwHash,
      role: 'quality_manager',
      department: 'Quality',
      designation: 'QM',
      status: 'active',
      last_login_at: null,
      created_at: new Date(),
      updated_at: new Date()
    });

    db.users.set(pmId, {
      id: pmId,
      full_name: 'Production Manager',
      email: 'production@resolveiq.demo',
      password_hash: pwHash,
      role: 'production_manager',
      department: 'Production',
      designation: 'PM',
      status: 'active',
      last_login_at: null,
      created_at: new Date(),
      updated_at: new Date()
    });

    const sessionService = createSessionService(db);
    const authService = createAuthService(db, sessionService);
    const activityService = createActivityService(db);
    const caseService = createCaseService(db, activityService);
    const evidenceService = createEvidenceService(db, caseService, activityService, tempStorageDir);
    const dashboardService = createDashboardService(db, activityService);

    const authMw = createAuthMiddleware(sessionService);
    const app = createApp({
      customApiRoutes: createApiRoutes({
        authRoutes: createAuthRoutes({
          authController: createAuthController(authService),
          requireAuth: authMw.requireAuth,
          loginLimiter: (_req, _res, next) => next()
        }),
        caseRoutes: createCaseRoutes({
          caseController: createCaseController(caseService, activityService),
          evidenceController: createEvidenceController(evidenceService),
          requireAuth: authMw.requireAuth,
          requirePermission: authMw.requirePermission,
          uploadMiddleware: handleEvidenceUpload
        }),
        evidenceRoutes: createEvidenceRoutes({
          evidenceController: createEvidenceController(evidenceService),
          requireAuth: authMw.requireAuth,
          requirePermission: authMw.requirePermission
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
    if (tempStorageDir) await fs.rm(tempStorageDir, { recursive: true, force: true });
  });

  async function loginAs(email) {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Password@123' })
    });
    const jar = parseSetCookies(res);
    return {
      cookie: `resolveiq_session=${jar.resolveiq_session}`,
      csrf: jar.resolveiq_csrf
    };
  }

  it('creates, views, edits, assigns, transitions status, and searches cases', async () => {
    const qm = await loginAs('quality@resolveiq.demo');

    // Invalid quantity (rejected > inspected)
    const badQty = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        part_number: 'MB-204',
        batch_number: 'B-204',
        defect_description: 'Bore oversize',
        rejected_quantity: 50,
        inspected_quantity: 10
      })
    });
    assert.equal(badQty.status, 400);

    // Valid case creation
    const createRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Northstar Automotive',
        supplier_name: 'Apex Precision',
        part_number: 'MB-204',
        batch_number: 'B-204',
        defect_description: 'Hole diameter 10.24mm exceeds 10.10mm upper limit',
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
    const created = await createRes.json();
    const caseId = created.data.case.id;
    assert.match(created.data.case.case_number, /^RIQ-\d{4}-000001$/);
    assert.equal(created.data.case.status, 'new');

    // Search & filter
    const listRes = await fetch(`${baseUrl}/cases?search=MB-204&severity=high`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.data.cases.length, 1);

    // Edit case
    const editRes = await fetch(`${baseUrl}/cases/${caseId}`, {
      method: 'PATCH',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ additional_notes: 'Containment initiated' })
    });
    assert.equal(editRes.status, 200);

    // Invalid status transition (new -> closed is forbidden)
    const badStatus = await fetch(`${baseUrl}/cases/${caseId}/status`, {
      method: 'PATCH',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'closed' })
    });
    assert.equal(badStatus.status, 400);

    // Valid status transition (new -> under_review)
    const goodStatus = await fetch(`${baseUrl}/cases/${caseId}/status`, {
      method: 'PATCH',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'under_review' })
    });
    assert.equal(goodStatus.status, 200);

    // Assign case
    const assignRes = await fetch(`${baseUrl}/cases/${caseId}/assign`, {
      method: 'PATCH',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ assigned_to: pmId })
    });
    assert.equal(assignRes.status, 200);

    // Activity logs recorded
    const logsRes = await fetch(`${baseUrl}/cases/${caseId}/logs`, {
      headers: { Cookie: qm.cookie }
    });
    const logsBody = await logsRes.json();
    assert.equal(logsBody.data.logs.length, 4);
  });

  it('uploads PDF & CSV, rejects invalid/oversized/duplicate files, enforces download auth, and archives', async () => {
    const qm = await loginAs('quality@resolveiq.demo');
    const pm = await loginAs('production@resolveiq.demo');

    // Create an unassigned case so PM does NOT have access
    const caseRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        part_number: 'MB-205',
        batch_number: 'B-205',
        defect_description: 'Surface scratch'
      })
    });
    const caseId = (await caseRes.json()).data.case.id;

    // 1. Valid PDF upload
    const pdfForm = new FormData();
    pdfForm.append('file', new Blob(['%PDF-1.4\n1 0 obj\n%%EOF'], { type: 'application/pdf' }), 'complaint.pdf');
    const pdfUpload = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf },
      body: pdfForm
    });
    assert.equal(pdfUpload.status, 201);
    const pdfEvidence = (await pdfUpload.json()).data.evidence;

    // Verify physical file exists in tempStorageDir
    const storedRecord = db.evidenceFiles.get(pdfEvidence.id);
    const diskStat = await fs.stat(path.join(tempStorageDir, storedRecord.storage_path));
    assert.ok(diskStat.size > 0);

    // 2. Valid CSV upload
    const csvForm = new FormData();
    csvForm.append('file', new Blob(['part,value\nMB-205,10.02\n'], { type: 'text/csv' }), 'inspection.csv');
    const csvUpload = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf },
      body: csvForm
    });
    assert.equal(csvUpload.status, 201);

    // 3. Duplicate upload rejected (409)
    const dupForm = new FormData();
    dupForm.append('file', new Blob(['%PDF-1.4\n1 0 obj\n%%EOF'], { type: 'application/pdf' }), 'complaint.pdf');
    const dupUpload = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf },
      body: dupForm
    });
    assert.equal(dupUpload.status, 409);

    // 4. Unsupported extension rejected (400)
    const exeForm = new FormData();
    exeForm.append('file', new Blob(['MZ...'], { type: 'application/octet-stream' }), 'malware.exe');
    const exeUpload = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf },
      body: exeForm
    });
    assert.equal(exeUpload.status, 400);

    // 5. Invalid PDF signature rejected (400)
    const fakePdf = new FormData();
    fakePdf.append('file', new Blob(['NOT_A_PDF'], { type: 'application/pdf' }), 'fake.pdf');
    const fakePdfRes = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf },
      body: fakePdf
    });
    assert.equal(fakePdfRes.status, 400);

    // 6. Oversized file rejected (413, MAX_UPLOAD_MB=1)
    const bigForm = new FormData();
    bigForm.append('file', new Blob([Buffer.alloc(1.2 * 1024 * 1024, 0x41)], { type: 'text/csv' }), 'big.csv');
    const bigRes = await fetch(`${baseUrl}/cases/${caseId}/evidence`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf },
      body: bigForm
    });
    assert.equal(bigRes.status, 413);

    // 7. Unauthorized download (PM is not assigned to MB-205)
    const unauthDownload = await fetch(`${baseUrl}/evidence/${pdfEvidence.id}/download`, {
      headers: { Cookie: pm.cookie }
    });
    assert.equal(unauthDownload.status, 403);

    // 8. Authorized download
    const okDownload = await fetch(`${baseUrl}/evidence/${pdfEvidence.id}/download`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal(okDownload.status, 200);
    assert.equal(okDownload.headers.get('x-content-type-options'), 'nosniff');

    // 9. Archive file & verify it is hidden from active queries
    const delRes = await fetch(`${baseUrl}/evidence/${pdfEvidence.id}`, {
      method: 'DELETE',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf }
    });
    assert.equal(delRes.status, 200);

    const afterDel = await fetch(`${baseUrl}/evidence/${pdfEvidence.id}`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal(afterDel.status, 404);
  });

  it('returns live dashboard metrics and rolls back failed transactions', async () => {
    const qm = await loginAs('quality@resolveiq.demo');
    const beforeCount = db.cases.size;

    // Trigger simulated DB error on activity insert during case creation
    db.triggerRollbackOnNextActivity();
    const failRes = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        part_number: 'ROLLBACK-1',
        batch_number: 'RB-1',
        defect_description: 'Should roll back'
      })
    });
    assert.equal(failRes.status, 500);
    assert.equal(db.cases.size, beforeCount);

    // Dashboard metrics reflect real DB records
    const dashRes = await fetch(`${baseUrl}/dashboard`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal(dashRes.status, 200);
    const dashBody = await dashRes.json();
    assert.equal(dashBody.data.totals.totalComplaints, beforeCount);
    assert.ok(Array.isArray(dashBody.data.statusDistribution));
    assert.ok(Array.isArray(dashBody.data.severityDistribution));
  });
});
