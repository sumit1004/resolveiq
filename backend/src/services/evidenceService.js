import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import defaultPool from '../config/database.js';
import env from '../config/env.js';
import { ROLES } from '../config/permissions.js';
import { AppError } from '../utils/apiResponse.js';
import defaultActivityService from './activityService.js';
import defaultCaseService from './caseService.js';

const ALLOWED_EXTENSIONS = new Set(['pdf', 'csv']);
const PDF_MIME_TYPES = new Set(['application/pdf']);
const CSV_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain'
]);

export function validateUploadedFile(file) {
  if (!file || !file.buffer) {
    throw new AppError('No file uploaded', { statusCode: 400, code: 'MISSING_FILE' });
  }

  if (file.size === 0 || file.buffer.length === 0) {
    throw new AppError('Uploaded file is empty', { statusCode: 400, code: 'EMPTY_FILE' });
  }

  const ext = path.extname(file.originalname || '').replace(/^\./, '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new AppError('Unsupported file extension. Only PDF and CSV files are allowed.', {
      statusCode: 400,
      code: 'UNSUPPORTED_EXTENSION'
    });
  }

  const mime = String(file.mimetype || '').toLowerCase();
  if (ext === 'pdf') {
    if (!PDF_MIME_TYPES.has(mime)) {
      throw new AppError('Invalid MIME type for PDF file', {
        statusCode: 400,
        code: 'INVALID_MIME_TYPE'
      });
    }
    // Verify PDF magic signature: %PDF-
    const header = file.buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new AppError('Invalid PDF file signature', {
        statusCode: 400,
        code: 'INVALID_FILE_SIGNATURE'
      });
    }
  } else if (ext === 'csv') {
    if (!CSV_MIME_TYPES.has(mime)) {
      throw new AppError('Invalid MIME type for CSV file', {
        statusCode: 400,
        code: 'INVALID_MIME_TYPE'
      });
    }
    // Reject binary files masquerading as CSV (null bytes or PDF/ZIP/EXE signatures)
    if (file.buffer.includes(0x00)) {
      throw new AppError('Invalid CSV file signature: binary content detected', {
        statusCode: 400,
        code: 'INVALID_FILE_SIGNATURE'
      });
    }
    const headAscii = file.buffer.subarray(0, 5).toString('ascii');
    if (headAscii === '%PDF-' || headAscii.startsWith('PK') || headAscii.startsWith('MZ')) {
      throw new AppError('Invalid CSV file signature', {
        statusCode: 400,
        code: 'INVALID_FILE_SIGNATURE'
      });
    }
  }

  return { ext, mime };
}

export function resolveSafeStoragePath(storageRoot, relativePath) {
  const root = path.resolve(storageRoot);
  const resolved = path.resolve(root, relativePath);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new AppError('Invalid storage path', { statusCode: 400, code: 'INVALID_STORAGE_PATH' });
  }
  return resolved;
}

export function sanitizeDownloadFilename(name) {
  return String(name || 'evidence')
    .replace(/[\r\n"]/g, '_')
    .replace(/[/\\]/g, '_');
}

export function createEvidenceService(
  db = defaultPool,
  caseService = defaultCaseService,
  activityService = defaultActivityService,
  storageRoot = env.RESOLVED_STORAGE_PATH
) {
  return {
    async uploadEvidence({ caseId, file, documentType = null, actorUser }) {
      await caseService.getCaseById(caseId, actorUser);
      const { ext, mime } = validateUploadedFile(file);

      const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');

      const [dupRows] = await db.query(
        `SELECT id FROM evidence_files
         WHERE case_id = ? AND file_hash = ? AND archived_at IS NULL
         LIMIT 1`,
        [caseId, fileHash]
      );
      if (dupRows.length > 0) {
        throw new AppError('This file has already been uploaded to this case', {
          statusCode: 409,
          code: 'DUPLICATE_FILE'
        });
      }

      const id = crypto.randomUUID();
      const storedFilename = `${crypto.randomUUID()}.${ext}`;
      const relativeStoragePath = path.join('cases', caseId, storedFilename);
      const absolutePath = resolveSafeStoragePath(storageRoot, relativeStoragePath);

      await fs.mkdir(path.dirname(absolutePath), { recursive: true });
      await fs.writeFile(absolutePath, file.buffer);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        await connection.query(
          `INSERT INTO evidence_files (
            id, case_id, original_filename, stored_filename, storage_path,
            mime_type, file_extension, file_size, file_hash, document_type,
            processing_status, uploaded_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'uploaded', ?)`,
          [
            id,
            caseId,
            path.basename(file.originalname || storedFilename).slice(0, 255),
            storedFilename,
            relativeStoragePath.replace(/\\/g, '/'),
            mime,
            ext,
            file.size,
            fileHash,
            documentType || (ext === 'pdf' ? 'complaint_document' : 'inspection_data'),
            actorUser.id
          ]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'file_uploaded',
            description: `Uploaded evidence file "${path.basename(file.originalname || storedFilename)}" (${ext.toUpperCase()}).`,
            metadata: { evidence_id: id, file_extension: ext, file_size: file.size }
          },
          connection
        );

        await connection.commit();
        return this.getEvidenceById(id, actorUser);
      } catch (error) {
        await connection.rollback();
        await fs.unlink(absolutePath).catch(() => {});
        throw error;
      } finally {
        connection.release();
      }
    },

    async listCaseEvidence(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        `SELECT e.id, e.case_id, e.original_filename, e.mime_type, e.file_extension,
                e.file_size, e.document_type, e.parser_version, e.page_or_row_count,
                e.extraction_error, e.processed_at, e.processing_status, e.uploaded_by,
                e.created_at, e.updated_at, u.full_name AS uploaded_by_name
         FROM evidence_files e
         LEFT JOIN users u ON u.id = e.uploaded_by
         WHERE e.case_id = ? AND e.archived_at IS NULL
         ORDER BY e.created_at DESC`,
        [caseId]
      );
      return rows;
    },

    async listAllEvidence(actorUser) {
      const isPrivileged =
        actorUser.role === ROLES.ADMIN || actorUser.role === ROLES.QUALITY_MANAGER;
      const conditions = ['e.archived_at IS NULL'];
      const params = [];
      if (actorUser.organizationId) {
        conditions.push('c.organization_id = ?');
        params.push(actorUser.organizationId);
      }
      if (!isPrivileged) {
        conditions.push('(c.assigned_to = ? OR c.created_by = ?)');
        params.push(actorUser.id, actorUser.id);
      }
      const whereScope = `WHERE ${conditions.join(' AND ')}`;

      const [rows] = await db.query(
        `SELECT e.id, e.case_id, e.original_filename, e.mime_type, e.file_extension,
                e.file_size, e.document_type, e.parser_version, e.page_or_row_count,
                e.extraction_error, e.processed_at, e.processing_status, e.uploaded_by,
                e.created_at, c.case_number, u.full_name AS uploaded_by_name
         FROM evidence_files e
         INNER JOIN cases c ON c.id = e.case_id
         LEFT JOIN users u ON u.id = e.uploaded_by
         ${whereScope}
         ORDER BY e.created_at DESC
         LIMIT 100`,
        params
      );
      return rows;
    },

    async getEvidenceById(id, actorUser) {
      const [rows] = await db.query(
        `SELECT e.id, e.case_id, e.original_filename, e.stored_filename, e.storage_path,
                e.mime_type, e.file_extension, e.file_size, e.document_type,
                e.parser_version, e.page_or_row_count, e.extraction_error, e.processed_at,
                e.processing_status, e.uploaded_by, e.archived_at, e.created_at, e.updated_at,
                u.full_name AS uploaded_by_name
         FROM evidence_files e
         LEFT JOIN users u ON u.id = e.uploaded_by
         WHERE e.id = ? AND e.archived_at IS NULL
         LIMIT 1`,
        [id]
      );
      const record = rows[0];
      if (!record) {
        throw new AppError('Evidence file not found', {
          statusCode: 404,
          code: 'EVIDENCE_NOT_FOUND'
        });
      }

      await caseService.getCaseById(record.case_id, actorUser);

      // Never expose raw filesystem storage_path in API metadata responses
      return {
        id: record.id,
        case_id: record.case_id,
        original_filename: record.original_filename,
        mime_type: record.mime_type,
        file_extension: record.file_extension,
        file_size: record.file_size,
        document_type: record.document_type,
        parser_version: record.parser_version ?? null,
        page_or_row_count: record.page_or_row_count ?? null,
        extraction_error: record.extraction_error ?? null,
        processed_at: record.processed_at ?? null,
        processing_status: record.processing_status,
        uploaded_by: record.uploaded_by,
        uploaded_by_name: record.uploaded_by_name,
        created_at: record.created_at,
        updated_at: record.updated_at
      };
    },

    async getDownloadableFile(id, actorUser) {
      const [rows] = await db.query(
        `SELECT id, case_id, original_filename, storage_path, mime_type, archived_at
         FROM evidence_files
         WHERE id = ? AND archived_at IS NULL
         LIMIT 1`,
        [id]
      );
      const record = rows[0];
      if (!record) {
        throw new AppError('Evidence file not found', {
          statusCode: 404,
          code: 'EVIDENCE_NOT_FOUND'
        });
      }

      await caseService.getCaseById(record.case_id, actorUser);
      const absolutePath = resolveSafeStoragePath(storageRoot, record.storage_path);

      try {
        await fs.access(absolutePath);
      } catch {
        throw new AppError('Stored file is missing from storage', {
          statusCode: 404,
          code: 'STORED_FILE_MISSING'
        });
      }

      return {
        absolutePath,
        filename: sanitizeDownloadFilename(record.original_filename),
        mimeType: record.mime_type
      };
    },

    async archiveEvidence(id, actorUser) {
      const existing = await this.getEvidenceById(id, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        await connection.query(
          'UPDATE evidence_files SET archived_at = CURRENT_TIMESTAMP(3), archived_by = ? WHERE id = ?',
          [actorUser.id, id]
        );

        await activityService.recordActivity(
          {
            caseId: existing.case_id,
            actorUserId: actorUser.id,
            eventType: 'file_archived',
            description: `Archived evidence file "${existing.original_filename}".`,
            metadata: { evidence_id: id }
          },
          connection
        );

        await connection.commit();
        return { id, archived: true };
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    }
  };
}

export default createEvidenceService();
