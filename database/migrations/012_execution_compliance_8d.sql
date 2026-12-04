-- ResolveIQ Phase 3E Migration: Action Execution, Completion Evidence, Verification, Compliance & 8D Reports
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

ALTER TABLE cases
  MODIFY COLUMN status ENUM(
    'new',
    'under_review',
    'investigating',
    'waiting_for_information',
    'waiting_for_evidence',
    'pending_approval',
    'action_in_progress',
    'verification',
    'ready_for_closure',
    'report_review',
    'closed'
  ) NOT NULL DEFAULT 'new';

ALTER TABLE corrective_actions
  ADD COLUMN assignment_instructions TEXT NULL AFTER target_date,
  ADD COLUMN assigned_by CHAR(36) NULL AFTER assignment_instructions,
  ADD COLUMN assigned_at DATETIME(3) NULL AFTER assigned_by,
  ADD COLUMN started_at DATETIME(3) NULL AFTER assigned_at,
  ADD COLUMN submitted_for_verification_at DATETIME(3) NULL AFTER started_at,
  ADD COLUMN verified_at DATETIME(3) NULL AFTER submitted_for_verification_at,
  ADD COLUMN verified_by CHAR(36) NULL AFTER verified_at,
  ADD COLUMN latest_progress_note TEXT NULL AFTER verified_by,
  ADD COLUMN latest_progress_category VARCHAR(50) NULL AFTER latest_progress_note,
  ADD COLUMN self_reported_progress_pct TINYINT UNSIGNED NULL AFTER latest_progress_category,
  ADD CONSTRAINT fk_ca_assigned_by FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT fk_ca_verified_by FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS action_assignment_history (
  id CHAR(36) NOT NULL PRIMARY KEY,
  action_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  previous_user_id CHAR(36) NULL,
  new_user_id CHAR(36) NOT NULL,
  target_date DATE NULL,
  instructions TEXT NULL,
  assigned_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_aah_action (action_id, created_at),
  CONSTRAINT fk_aah_action FOREIGN KEY (action_id) REFERENCES corrective_actions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_aah_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_aah_prev_user FOREIGN KEY (previous_user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_aah_new_user FOREIGN KEY (new_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_aah_assigned_by FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS action_progress_updates (
  id CHAR(36) NOT NULL PRIMARY KEY,
  action_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  category ENUM('started', 'progress', 'blocked', 'ready_for_verification', 'clarification_required') NOT NULL,
  update_text TEXT NOT NULL,
  self_reported_pct TINYINT UNSIGNED NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_apu_action (action_id, created_at),
  CONSTRAINT fk_apu_action FOREIGN KEY (action_id) REFERENCES corrective_actions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_apu_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_apu_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS action_completion_evidence (
  id CHAR(36) NOT NULL PRIMARY KEY,
  action_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  evidence_id CHAR(36) NOT NULL,
  description TEXT NOT NULL,
  uploaded_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_ace_action (action_id, created_at),
  CONSTRAINT fk_ace_action FOREIGN KEY (action_id) REFERENCES corrective_actions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_ace_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_ace_evidence FOREIGN KEY (evidence_id) REFERENCES evidence_files(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_ace_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS action_verification_records (
  id CHAR(36) NOT NULL PRIMARY KEY,
  action_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  verification_result ENUM('pending', 'passed', 'failed', 'inconclusive') NOT NULL DEFAULT 'pending',
  verification_notes TEXT NOT NULL,
  missing_information_json JSON NOT NULL,
  verified_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_avr_action (action_id, created_at),
  CONSTRAINT fk_avr_action FOREIGN KEY (action_id) REFERENCES corrective_actions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_avr_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_avr_verified_by FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eight_d_reports (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  report_status ENUM('draft', 'ready_for_review', 'approved') NOT NULL DEFAULT 'draft',
  sections_json JSON NOT NULL,
  incomplete_sections_json JSON NOT NULL,
  prepared_by CHAR(36) NULL,
  approved_by CHAR(36) NULL,
  approved_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_8d_case_version (case_id, version_number),
  INDEX idx_8d_case_created (case_id, created_at),
  CONSTRAINT fk_8d_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_8d_prepared_by FOREIGN KEY (prepared_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_8d_approved_by FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
