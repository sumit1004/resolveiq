-- ResolveIQ Phase 1A Canonical Schema Reference
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci | UUID (CHAR(36)) primary keys
-- Note: Use `database/migrate.js` to apply migrations safely.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  filename VARCHAR(255) NOT NULL,
  checksum VARCHAR(64) NOT NULL,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_schema_migrations_filename (filename)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'quality_manager', 'production_manager', 'inspection_engineer', 'reviewer') NOT NULL,
  department VARCHAR(100) NULL,
  designation VARCHAR(120) NULL,
  status ENUM('active', 'inactive', 'suspended') NOT NULL DEFAULT 'active',
  last_login_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cases (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_number VARCHAR(40) NOT NULL,
  customer_name VARCHAR(190) NULL,
  supplier_name VARCHAR(190) NULL,
  part_number VARCHAR(100) NOT NULL,
  part_description VARCHAR(255) NULL,
  batch_number VARCHAR(100) NOT NULL,
  defect_category VARCHAR(100) NULL,
  defect_description TEXT NOT NULL,
  rejected_quantity INT UNSIGNED NOT NULL DEFAULT 0,
  inspected_quantity INT UNSIGNED NULL,
  measurement_value DECIMAL(14, 5) NULL,
  measurement_unit VARCHAR(30) NULL,
  tolerance_min DECIMAL(14, 5) NULL,
  tolerance_max DECIMAL(14, 5) NULL,
  complaint_reference VARCHAR(100) NULL,
  complaint_date DATE NULL,
  response_deadline DATETIME(3) NULL,
  severity ENUM('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'medium',
  status ENUM(
    'new',
    'intake_processing',
    'needs_information',
    'case_created',
    'evidence_collection',
    'waiting_for_evidence',
    'root_cause_analysis',
    'action_plan_review',
    'action_execution',
    'action_verification',
    'report_draft',
    'final_approval',
    'ready_for_closure',
    'closed',
    'on_hold',
    'failed'
  ) NOT NULL DEFAULT 'new',
  assigned_to CHAR(36) NULL,
  created_by CHAR(36) NULL,
  additional_notes TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_cases_case_number (case_number),
  INDEX idx_cases_case_number (case_number),
  INDEX idx_cases_status (status),
  INDEX idx_cases_severity (severity),
  INDEX idx_cases_batch_number (batch_number),
  INDEX idx_cases_part_number (part_number),
  INDEX idx_cases_assigned_to (assigned_to),
  INDEX idx_cases_created_at (created_at),
  CONSTRAINT fk_cases_assigned_to FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_cases_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evidence_files (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  stored_filename VARCHAR(255) NOT NULL,
  storage_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_extension VARCHAR(20) NOT NULL,
  file_size BIGINT UNSIGNED NOT NULL,
  document_type VARCHAR(80) NULL,
  processing_status ENUM('uploaded', 'parsing', 'parsed', 'needs_ocr', 'unsupported', 'failed') NOT NULL DEFAULT 'uploaded',
  uploaded_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_evidence_stored_filename (stored_filename),
  INDEX idx_evidence_files_case_id (case_id),
  CONSTRAINT fk_evidence_files_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_evidence_files_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS agent_runs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  agent_name VARCHAR(80) NOT NULL,
  run_type ENUM('initial', 'reinvestigation', 'report', 'verification') NOT NULL,
  status ENUM('queued', 'running', 'waiting', 'completed', 'failed', 'cancelled') NOT NULL DEFAULT 'queued',
  input_snapshot JSON NULL,
  output_json JSON NULL,
  prompt_version VARCHAR(40) NULL,
  model_name VARCHAR(80) NULL,
  started_at DATETIME(3) NULL,
  completed_at DATETIME(3) NULL,
  error_message TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_agent_runs_case_id (case_id),
  CONSTRAINT fk_agent_runs_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS agent_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  agent_run_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  event_type ENUM('specialist_started', 'tool_call', 'tool_result', 'model_result', 'state_transition', 'warning', 'error') NOT NULL,
  tool_name VARCHAR(100) NULL,
  message TEXT NULL,
  input_json JSON NULL,
  output_json JSON NULL,
  status ENUM('success', 'failed', 'info', 'warning') NOT NULL DEFAULT 'info',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_agent_logs_agent_run_id (agent_run_id),
  INDEX idx_agent_logs_case_id (case_id),
  CONSTRAINT fk_agent_logs_agent_run_id FOREIGN KEY (agent_run_id) REFERENCES agent_runs(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_agent_logs_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
