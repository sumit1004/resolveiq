import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import defaultPool from '../config/database.js';
import { parseCsvBuffer } from '../parsers/csvParser.js';
import { parsePdfBuffer } from '../parsers/pdfParser.js';
import { AppError } from '../utils/apiResponse.js';
import defaultActivityService from './activityService.js';
import defaultCaseService from './caseService.js';
import defaultEvidenceService from './evidenceService.js';

function buildSnippet(text, query, maxLen = 220) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!query) return clean.slice(0, maxLen);
  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return clean.slice(0, maxLen);
  const start = Math.max(0, idx - 60);
  const end = Math.min(clean.length, idx + query.length + 140);
  return `${start > 0 ? '...' : ''}${clean.slice(start, end)}${end < clean.length ? '...' : ''}`;
}

export function createExtractionService(
  db = defaultPool,
  evidenceService = defaultEvidenceService,
  caseService = defaultCaseService,
  activityService = defaultActivityService
) {
  return {
    async processEvidence(evidenceId, actorUser, { forceRetry = false } = {}) {
      const metadata = await evidenceService.getEvidenceById(evidenceId, actorUser);
      const ext = String(metadata.file_extension || '').toLowerCase();

      if (!['pdf', 'csv'].includes(ext)) {
        await db.query(
          `UPDATE evidence_files
           SET processing_status = 'unsupported', extraction_error = 'Unsupported file format', processed_at = CURRENT_TIMESTAMP(3)
           WHERE id = ?`,
          [evidenceId]
        );
        throw new AppError('Unsupported file format for extraction', {
          statusCode: 400,
          code: 'UNSUPPORTED_FORMAT'
        });
      }

      if (
        !forceRetry &&
        (metadata.processing_status === 'processed' ||
          metadata.processing_status === 'requires_manual_review')
      ) {
        throw new AppError('This evidence file has already been processed', {
          statusCode: 409,
          code: 'ALREADY_PROCESSED'
        });
      }

      await db.query(
        `UPDATE evidence_files SET processing_status = 'processing', extraction_error = NULL WHERE id = ?`,
        [evidenceId]
      );

      let parsed;
      try {
        const fileInfo = await evidenceService.getDownloadableFile(evidenceId, actorUser);
        const buffer = await fs.readFile(fileInfo.absolutePath);
        parsed = ext === 'pdf' ? await parsePdfBuffer(buffer) : parseCsvBuffer(buffer);
      } catch (parseError) {
        const errMsg = String(parseError?.message || 'Document parsing failed').slice(0, 1000);
        await db.query(
          `UPDATE evidence_files
           SET processing_status = 'failed', extraction_error = ?, processed_at = CURRENT_TIMESTAMP(3)
           WHERE id = ?`,
          [errMsg, evidenceId]
        );
        throw parseError;
      }

      const extractionId = crypto.randomUUID();
      const pageOrRowCount = ext === 'pdf' ? parsed.totalPages : parsed.totalRows;

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        // Remove any prior extraction record for this evidence on retry
        await connection.query('DELETE FROM evidence_extractions WHERE evidence_id = ?', [
          evidenceId
        ]);

        await connection.query(
          `INSERT INTO evidence_extractions (
            id, evidence_id, case_id, document_format, parser_version, extraction_status,
            total_pages, total_rows, columns_json, normalized_metadata_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            extractionId,
            evidenceId,
            metadata.case_id,
            ext,
            parsed.parserVersion,
            parsed.extractionStatus,
            ext === 'pdf' ? parsed.totalPages : null,
            ext === 'csv' ? parsed.totalRows : null,
            ext === 'csv'
              ? JSON.stringify({
                  original: parsed.columns,
                  normalized: parsed.normalizedColumns
                })
              : null,
            JSON.stringify({
              originalFilename: metadata.original_filename,
              documentType: metadata.document_type
            })
          ]
        );

        if (ext === 'pdf') {
          for (const page of parsed.pages) {
            await connection.query(
              `INSERT INTO evidence_extraction_chunks (
                id, extraction_id, evidence_id, case_id, chunk_type, reference_number, content_text, structured_json
              ) VALUES (?, ?, ?, ?, 'page', ?, ?, ?)`,
              [
                crypto.randomUUID(),
                extractionId,
                evidenceId,
                metadata.case_id,
                page.pageNumber,
                page.text,
                JSON.stringify({ pageNumber: page.pageNumber })
              ]
            );
          }
        } else {
          for (const row of parsed.rows) {
            const rowText = Object.entries(row.values)
              .filter(([, v]) => v !== null && v !== '')
              .map(([k, v]) => `${k}: ${v}`)
              .join(' | ');
            await connection.query(
              `INSERT INTO evidence_extraction_chunks (
                id, extraction_id, evidence_id, case_id, chunk_type, reference_number, content_text, structured_json
              ) VALUES (?, ?, ?, ?, 'row', ?, ?, ?)`,
              [
                crypto.randomUUID(),
                extractionId,
                evidenceId,
                metadata.case_id,
                row.rowNumber,
                rowText,
                JSON.stringify({
                  rowNumber: row.rowNumber,
                  values: row.values,
                  normalizedValues: row.normalizedValues
                })
              ]
            );
          }
        }

        await connection.query(
          `UPDATE evidence_files
           SET processing_status = ?, parser_version = ?, page_or_row_count = ?,
               extraction_error = NULL, processed_at = CURRENT_TIMESTAMP(3)
           WHERE id = ?`,
          [parsed.extractionStatus, parsed.parserVersion, pageOrRowCount, evidenceId]
        );

        await activityService.recordActivity(
          {
            caseId: metadata.case_id,
            actorUserId: actorUser.id,
            eventType: 'evidence_processed',
            description: `Processed "${metadata.original_filename}" (${parsed.extractionStatus}, ${pageOrRowCount} ${
              ext === 'pdf' ? 'pages' : 'rows'
            }).`,
            metadata: {
              evidence_id: evidenceId,
              extraction_status: parsed.extractionStatus,
              parser_version: parsed.parserVersion
            }
          },
          connection
        );

        await connection.commit();
        return this.getExtractionByEvidenceId(evidenceId, actorUser);
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async getExtractionByEvidenceId(evidenceId, actorUser) {
      const metadata = await evidenceService.getEvidenceById(evidenceId, actorUser);

      const [extRows] = await db.query(
        `SELECT id, evidence_id, case_id, document_format, parser_version, extraction_status,
                total_pages, total_rows, columns_json, normalized_metadata_json, error_message, extracted_at
         FROM evidence_extractions
         WHERE evidence_id = ?
         LIMIT 1`,
        [evidenceId]
      );

      const extraction = extRows[0];
      if (!extraction) {
        throw new AppError('Extraction results not found for this evidence file', {
          statusCode: 404,
          code: 'EXTRACTION_NOT_FOUND'
        });
      }

      const [chunks] = await db.query(
        `SELECT id, chunk_type, reference_number, content_text, structured_json
         FROM evidence_extraction_chunks
         WHERE extraction_id = ?
         ORDER BY reference_number ASC`,
        [extraction.id]
      );

      return {
        evidenceId: metadata.id,
        caseId: metadata.case_id,
        originalFilename: metadata.original_filename,
        documentType: metadata.document_type,
        documentFormat: extraction.document_format,
        parserVersion: extraction.parser_version,
        extractionStatus: extraction.extraction_status,
        totalPages: extraction.total_pages,
        totalRows: extraction.total_rows,
        columns: extraction.columns_json,
        extractedAt: extraction.extracted_at,
        chunks: chunks.map((c) => ({
          id: c.id,
          type: c.chunk_type,
          referenceNumber: c.reference_number,
          text: c.content_text,
          structuredData: c.structured_json
        }))
      };
    },

    async listCaseExtractedContent(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);

      const [rows] = await db.query(
        `SELECT ex.id, ex.evidence_id, ex.document_format, ex.parser_version, ex.extraction_status,
                ex.total_pages, ex.total_rows, ex.columns_json, ex.extracted_at,
                ef.original_filename, ef.document_type, ef.processing_status
         FROM evidence_extractions ex
         INNER JOIN evidence_files ef ON ef.id = ex.evidence_id
         WHERE ex.case_id = ? AND ef.archived_at IS NULL
         ORDER BY ex.extracted_at DESC`,
        [caseId]
      );

      return rows;
    },

    async searchCaseEvidence(caseId, { q = '', limit = 25 } = {}, actorUser) {
      await caseService.getCaseById(caseId, actorUser);

      const trimmed = String(q || '').trim();
      if (!trimmed) {
        throw new AppError('Search query parameter "q" is required', {
          statusCode: 400,
          code: 'VALIDATION_ERROR'
        });
      }

      const safeLimit = Math.min(Math.max(1, Number(limit) || 25), 100);
      const likeTerm = `%${trimmed}%`;

      const [rows] = await db.query(
        `SELECT ch.id AS chunk_id, ch.evidence_id, ch.chunk_type, ch.reference_number,
                ch.content_text, ch.structured_json,
                ef.original_filename, ex.document_format
         FROM evidence_extraction_chunks ch
         INNER JOIN evidence_files ef ON ef.id = ch.evidence_id
         INNER JOIN evidence_extractions ex ON ex.id = ch.extraction_id
         WHERE ch.case_id = ? AND ef.archived_at IS NULL AND ch.content_text LIKE ?
         ORDER BY ef.created_at DESC, ch.reference_number ASC
         LIMIT ?`,
        [caseId, likeTerm, safeLimit]
      );

      return rows.map((r) => ({
        chunkId: r.chunk_id,
        evidenceId: r.evidence_id,
        originalFilename: r.original_filename,
        documentFormat: r.document_format,
        referenceType: r.chunk_type,
        referenceNumber: r.reference_number,
        snippet: buildSnippet(r.content_text, trimmed),
        structuredData: r.structured_json
      }));
    }
  };
}

export default createExtractionService();
