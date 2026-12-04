-- ResolveIQ Phase 2B Migration: Document Parsing & Evidence Extraction
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

ALTER TABLE evidence_files
  MODIFY COLUMN processing_status ENUM(
    'uploaded',
    'pending',
    'processing',
    'processed',
    'failed',
    'unsupported',
    'requires_manual_review'
  ) NOT NULL DEFAULT 'uploaded',
  ADD COLUMN parser_version VARCHAR(40) NULL AFTER document_type,
  ADD COLUMN page_or_row_count INT UNSIGNED NULL AFTER parser_version,
  ADD COLUMN extraction_error TEXT NULL AFTER page_or_row_count,
  ADD COLUMN processed_at DATETIME(3) NULL AFTER extraction_error;

CREATE TABLE IF NOT EXISTS evidence_extractions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  evidence_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  document_format ENUM('pdf', 'csv') NOT NULL,
  parser_version VARCHAR(40) NOT NULL,
  extraction_status ENUM('processed', 'requires_manual_review', 'failed', 'unsupported') NOT NULL,
  total_pages INT UNSIGNED NULL,
  total_rows INT UNSIGNED NULL,
  columns_json JSON NULL,
  normalized_metadata_json JSON NULL,
  error_message TEXT NULL,
  extracted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_evidence_extractions_evidence_id (evidence_id),
  INDEX idx_evidence_extractions_case_id (case_id),
  CONSTRAINT fk_extractions_evidence_id FOREIGN KEY (evidence_id) REFERENCES evidence_files(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_extractions_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evidence_extraction_chunks (
  id CHAR(36) NOT NULL PRIMARY KEY,
  extraction_id CHAR(36) NOT NULL,
  evidence_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  chunk_type ENUM('page', 'row') NOT NULL,
  reference_number INT UNSIGNED NOT NULL,
  content_text TEXT NOT NULL,
  structured_json JSON NULL,
  INDEX idx_chunks_case_evidence (case_id, evidence_id),
  INDEX idx_chunks_extraction_ref (extraction_id, reference_number),
  CONSTRAINT fk_chunks_extraction_id FOREIGN KEY (extraction_id) REFERENCES evidence_extractions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_chunks_evidence_id FOREIGN KEY (evidence_id) REFERENCES evidence_files(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_chunks_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
