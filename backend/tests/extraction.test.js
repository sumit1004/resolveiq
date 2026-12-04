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
process.env.MAX_UPLOAD_MB = '2';

const { parsePdfBuffer } = await import('../src/parsers/pdfParser.js');
const { parseCsvBuffer } = await import('../src/parsers/csvParser.js');
const { createApp } = await import('../src/app.js');
const { createApiRoutes } = await import('../src/routes/index.js');
const { createAuthRoutes } = await import('../src/routes/authRoutes.js');
const { createCaseRoutes } = await import('../src/routes/caseRoutes.js');
const { createEvidenceRoutes } = await import('../src/routes/evidenceRoutes.js');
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
const { handleEvidenceUpload } = await import('../src/middleware/upload.js');
const { hashPassword } = await import('../src/utils/password.js');

/**
 * Minimal valid PDF builder for deterministic unit tests (text or blank-page scanned).
 */
function buildMinimalPdf(pageTexts = ['Hello ResolveIQ']) {
  const objects = [];
  const pageObjIds = [];

  // 1: Catalog, 2: Pages
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  let nextId = 3;
  const fontId = nextId++;

  for (const text of pageTexts) {
    const contentId = nextId++;
    const pageId = nextId++;
    pageObjIds.push(pageId);

    const streamContent = text
      ? `BT /F1 12 Tf 72 720 Td (${text.replace(/[()\\]/g, '')}) Tj ET`
      : '';
    objects.push(
      `${contentId} 0 obj\n<< /Length ${Buffer.byteLength(streamContent)} >>\nstream\n${streamContent}\nendstream\nendobj\n`
    );
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
  }

  objects.splice(
    1,
    0,
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`
  );
  objects.splice(
    2,
    0,
    `${fontId} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`
  );

  // Sort by object number
  objects.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function createExtractionInMemoryDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const evidenceFiles = new Map();
  const extractions = new Map();
  const chunks = [];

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

      if (normalized.includes('FROM cases c LEFT JOIN users assignee') && normalized.includes('WHERE c.id = ?')) {
        const c = cases.get(params[0]);
        return [c ? [c] : []];
      }

      if (normalized.includes('FROM evidence_files WHERE case_id = ? AND file_hash = ?')) {
        return [[]];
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
      if (normalized.startsWith('UPDATE evidence_files SET processing_status = \'processing\'')) {
        const e = evidenceFiles.get(params[0]);
        if (e) e.processing_status = 'processing';
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('UPDATE evidence_files SET processing_status = \'failed\'')) {
        const [err, id] = params;
        const e = evidenceFiles.get(id);
        if (e) {
          e.processing_status = 'failed';
          e.extraction_error = err;
        }
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith('UPDATE evidence_files SET processing_status = ?, parser_version = ?')) {
        const [status, parserVersion, count, id] = params;
        const e = evidenceFiles.get(id);
        if (e) {
          e.processing_status = status;
          e.parser_version = parserVersion;
          e.page_or_row_count = count;
          e.extraction_error = null;
          e.processed_at = new Date();
        }
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('DELETE FROM evidence_extractions WHERE evidence_id = ?')) {
        const [evId] = params;
        for (const [k, v] of extractions.entries()) {
          if (v.evidence_id === evId) {
            extractions.delete(k);
          }
        }
        for (let i = chunks.length - 1; i >= 0; i -= 1) {
          if (chunks[i].evidence_id === evId) chunks.splice(i, 1);
        }
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('INSERT INTO evidence_extractions')) {
        const [id, evidence_id, case_id, document_format, parser_version, extraction_status, total_pages, total_rows, columns_json, normalized_metadata_json] = params;
        extractions.set(evidence_id, {
          id, evidence_id, case_id, document_format, parser_version, extraction_status,
          total_pages, total_rows,
          columns_json: columns_json ? JSON.parse(columns_json) : null,
          normalized_metadata_json: normalized_metadata_json ? JSON.parse(normalized_metadata_json) : null,
          error_message: null, extracted_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('INSERT INTO evidence_extraction_chunks')) {
        const [id, extraction_id, evidence_id, case_id, reference_number, content_text, structured_json] = params;
        const chunk_type = normalized.includes("'page'") ? 'page' : 'row';
        chunks.push({
          id, extraction_id, evidence_id, case_id, chunk_type, reference_number, content_text,
          structured_json: structured_json ? JSON.parse(structured_json) : null
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.includes('FROM evidence_extractions WHERE evidence_id = ?')) {
        const ex = extractions.get(params[0]);
        return [ex ? [ex] : []];
      }

      if (normalized.includes('FROM evidence_extraction_chunks WHERE extraction_id = ?')) {
        return [chunks.filter((c) => c.extraction_id === params[0]).sort((a, b) => a.reference_number - b.reference_number)];
      }

      if (normalized.includes('FROM evidence_extractions ex INNER JOIN evidence_files ef')) {
        return [[...extractions.values()].filter((x) => x.case_id === params[0])];
      }

      if (normalized.includes('FROM evidence_extraction_chunks ch INNER JOIN evidence_files ef')) {
        const [caseId, likeTerm, limit] = params;
        const needle = likeTerm.replace(/%/g, '').toLowerCase();
        const matched = chunks
          .filter((c) => c.case_id === caseId && c.content_text.toLowerCase().includes(needle))
          .slice(0, limit)
          .map((c) => {
            const ef = evidenceFiles.get(c.evidence_id);
            const ex = extractions.get(c.evidence_id);
            return {
              chunk_id: c.id,
              evidence_id: c.evidence_id,
              chunk_type: c.chunk_type,
              reference_number: c.reference_number,
              content_text: c.content_text,
              structured_json: c.structured_json,
              original_filename: ef?.original_filename,
              document_format: ex?.document_format
            };
          });
        return [matched];
      }

      if (normalized.startsWith('INSERT INTO case_activities')) return [{ affectedRows: 1 }];

      throw new Error(`Unhandled mock SQL: ${normalized}`);
    }
  };

  return {
    users,
    cases,
    evidenceFiles,
    extractions,
    chunks,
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

describe('Phase 2B Document Parsing & Evidence Extraction', () => {
  let db;
  let tempDir;
  let server;
  let baseUrl;
  let case1Id;
  let case2Id;

  before(async () => {
    db = createExtractionInMemoryDb();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolveiq-p2b-'));
    const pw = await hashPassword('Password@123');
    const qmId = crypto.randomUUID();
    const pmId = crypto.randomUUID();
    case1Id = crypto.randomUUID();
    case2Id = crypto.randomUUID();

    db.users.set(qmId, { id: qmId, full_name: 'QM', email: 'quality@resolveiq.demo', password_hash: pw, role: 'quality_manager', status: 'active' });
    db.users.set(pmId, { id: pmId, full_name: 'PM', email: 'production@resolveiq.demo', password_hash: pw, role: 'production_manager', status: 'active' });
    db.cases.set(case1Id, { id: case1Id, case_number: 'RIQ-2026-000001', part_number: 'MB-204', batch_number: 'B-204', created_by: qmId, assigned_to: null });
    db.cases.set(case2Id, { id: case2Id, case_number: 'RIQ-2026-000002', part_number: 'MB-999', batch_number: 'B-999', created_by: qmId, assigned_to: null });

    const sessionService = createSessionService(db);
    const authService = createAuthService(db, sessionService);
    const activityService = createActivityService(db);
    const caseService = createCaseService(db, activityService);
    const evidenceService = createEvidenceService(db, caseService, activityService, tempDir);
    const extractionService = createExtractionService(db, evidenceService, caseService, activityService);
    const authMw = createAuthMiddleware(sessionService);

    const evidenceController = createEvidenceController(evidenceService, extractionService);
    const app = createApp({
      customApiRoutes: createApiRoutes({
        authRoutes: createAuthRoutes({ authController: createAuthController(authService), requireAuth: authMw.requireAuth, loginLimiter: (_r, _s, n) => n() }),
        caseRoutes: createCaseRoutes({ caseController: createCaseController(caseService, activityService), evidenceController, requireAuth: authMw.requireAuth, requirePermission: authMw.requirePermission, uploadMiddleware: handleEvidenceUpload }),
        evidenceRoutes: createEvidenceRoutes({ evidenceController, requireAuth: authMw.requireAuth, requirePermission: authMw.requirePermission })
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

  it('parses single-page, multi-page, scanned, empty, and corrupted PDFs', async () => {
    const single = await parsePdfBuffer(buildMinimalPdf(['Part MB-204 bore 10.24 mm']));
    assert.equal(single.extractionStatus, 'processed');
    assert.equal(single.totalPages, 1);
    assert.match(single.pages[0].text, /MB-204/);

    const multi = await parsePdfBuffer(buildMinimalPdf(['Page one batch B-204', 'Page two tolerance 10.10']));
    assert.equal(multi.totalPages, 2);
    assert.equal(multi.pages[1].pageNumber, 2);

    const scanned = await parsePdfBuffer(buildMinimalPdf(['']));
    assert.equal(scanned.extractionStatus, 'requires_manual_review');

    await assert.rejects(() => parsePdfBuffer(Buffer.alloc(0)), (e) => e.code === 'EMPTY_FILE');
    await assert.rejects(() => parsePdfBuffer(Buffer.from('corrupt-bytes')), (e) => e.code === 'PDF_PARSE_FAILED');
  });

  it('parses valid CSV, quoted commas, unknown columns, and rejects malformed/empty/large CSVs', () => {
    const csvBuf = Buffer.from('Part No,Batch,"Notes, Detail",Custom Col\nMB-204,B-204,"Bore, oversized",X1\n');
    const parsed = parseCsvBuffer(csvBuf);
    assert.equal(parsed.extractionStatus, 'processed');
    assert.equal(parsed.totalRows, 1);
    assert.equal(parsed.rows[0].rowNumber, 2);
    assert.equal(parsed.rows[0].values['Notes, Detail'], 'Bore, oversized');
    assert.equal(parsed.rows[0].normalizedValues.part_number, 'MB-204');
    assert.equal(parsed.rows[0].normalizedValues.custom_col, 'X1');

    assert.throws(() => parseCsvBuffer(Buffer.from('')), (e) => e.code === 'EMPTY_FILE');
    assert.throws(() => parseCsvBuffer(Buffer.from('a,b\n1,2,3\n')), (e) => e.code === 'CSV_PARSE_FAILED');
    assert.throws(
      () => parseCsvBuffer(Buffer.from('a\n1\n2\n3\n'), { maxRows: 2 }),
      (e) => e.code === 'CSV_ROW_LIMIT_EXCEEDED'
    );
  });

  it('uploads, extracts, searches within case isolation, prevents duplicates, and handles retry & auth', async () => {
    const qm = await loginAs('quality@resolveiq.demo');
    const pm = await loginAs('production@resolveiq.demo');

    // Upload CSV to case1 -> auto-extracted
    const csvForm = new FormData();
    csvForm.append(
      'file',
      new Blob(['part_number,batch_number,measurement\nMB-204,B-204,10.24\n'], { type: 'text/csv' }),
      'inspection.csv'
    );
    const upRes = await fetch(`${baseUrl}/cases/${case1Id}/evidence`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf },
      body: csvForm
    });
    assert.equal(upRes.status, 201);
    const ev = (await upRes.json()).data.evidence;
    assert.equal(ev.processing_status, 'processed');
    assert.equal(ev.page_or_row_count, 1);

    // Duplicate processing without retry=true rejected (409)
    const dupProc = await fetch(`${baseUrl}/evidence/${ev.id}/process`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(dupProc.status, 409);

    // Retry processing succeeds (200)
    const retryProc = await fetch(`${baseUrl}/evidence/${ev.id}/process`, {
      method: 'POST',
      headers: { Cookie: qm.cookie, 'X-CSRF-Token': qm.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ retry: true })
    });
    assert.equal(retryProc.status, 200);

    // Get extraction & search
    const extRes = await fetch(`${baseUrl}/evidence/${ev.id}/extraction`, { headers: { Cookie: qm.cookie } });
    assert.equal(extRes.status, 200);
    assert.equal((await extRes.json()).data.extraction.totalRows, 1);

    const searchRes = await fetch(`${baseUrl}/cases/${case1Id}/evidence/search?q=10.24`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal(searchRes.status, 200);
    const matches = (await searchRes.json()).data.matches;
    assert.equal(matches.length, 1);
    assert.equal(matches[0].referenceNumber, 2);

    // Case isolation: searching case2 returns 0 matches for case1's data
    const case2Search = await fetch(`${baseUrl}/cases/${case2Id}/evidence/search?q=10.24`, {
      headers: { Cookie: qm.cookie }
    });
    assert.equal((await case2Search.json()).data.matches.length, 0);

    // Unauthorized access by PM (not assigned to case1) -> 403
    const pmExt = await fetch(`${baseUrl}/evidence/${ev.id}/extraction`, { headers: { Cookie: pm.cookie } });
    assert.equal(pmExt.status, 403);
  });
});
