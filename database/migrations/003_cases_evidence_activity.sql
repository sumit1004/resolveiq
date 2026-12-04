-- ResolveIQ Phase 1D Migration: Case Sequences, Controlled Statuses, Evidence Archival & Activity Logs
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

CREATE TABLE IF NOT EXISTS case_sequences (
  seq_year INT UNSIGNED NOT NULL PRIMARY KEY,
  current_value BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Normalize any legacy case statuses before updating ENUM
UPDATE cases SET status = 'new' WHERE status NOT IN (
  'new',
  'under_review',
  'investigating',
  'waiting_for_information',
  'waiting_for_evidence',
  'pending_approval',
  'action_in_progress',
  'report_review',
  'closed'
);

ALTER TABLE cases
  MODIFY COLUMN status ENUM(
    'new',
    'under_review',
    'investigating',
    'waiting_for_information',
    'waiting_for_evidence',
    'pending_approval',
    'action_in_progress',
    'report_review',
    'closed'
  ) NOT NULL DEFAULT 'new';

-- Normalize any legacy evidence processing statuses
UPDATE evidence_files SET processing_status = 'uploaded' WHERE processing_status NOT IN (
  'uploaded',
  'pending',
  'processing',
  'processed',
  'failed',
  'unsupported'
);

ALTER TABLE evidence_files
  MODIFY COLUMN processing_status ENUM(
    'uploaded',
    'pending',
    'processing',
    'processed',
    'failed',
    'unsupported'
  ) NOT NULL DEFAULT 'uploaded',
  ADD COLUMN file_hash CHAR(64) NULL AFTER file_size,
  ADD COLUMN archived_at DATETIME(3) NULL AFTER uploaded_by,
  ADD COLUMN archived_by CHAR(36) NULL AFTER archived_at,
  ADD INDEX idx_evidence_files_case_hash (case_id, file_hash),
  ADD CONSTRAINT fk_evidence_files_archived_by FOREIGN KEY (archived_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS case_activities (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  actor_user_id CHAR(36) NULL,
  event_type VARCHAR(60) NOT NULL,
  description VARCHAR(500) NOT NULL,
  metadata_json JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_case_activities_case_created (case_id, created_at),
  CONSTRAINT fk_case_activities_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_case_activities_actor FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
