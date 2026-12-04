-- ResolveIQ Phase 1 Canonical Schema Reference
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
  role ENUM('admin', 'quality_manager', 'production_manager', 'inspection_engineer') NOT NULL,
  department VARCHAR(100) NULL,
  designation VARCHAR(120) NULL,
  status ENUM('active', 'inactive', 'suspended') NOT NULL DEFAULT 'active',
  last_login_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  session_token_hash CHAR(64) NOT NULL,
  csrf_token_hash CHAR(64) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_activity_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_sessions_token_hash (session_token_hash),
  INDEX idx_sessions_user_id (user_id),
  INDEX idx_sessions_expires_at (expires_at),
  CONSTRAINT fk_sessions_user_id FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS case_sequences (
  seq_year INT UNSIGNED NOT NULL PRIMARY KEY,
  current_value BIGINT UNSIGNED NOT NULL DEFAULT 0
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
    'under_review',
    'investigating',
    'waiting_for_information',
    'waiting_for_evidence',
    'pending_approval',
    'action_in_progress',
    'report_review',
    'closed'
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
  file_hash CHAR(64) NULL,
  document_type VARCHAR(80) NULL,
  parser_version VARCHAR(40) NULL,
  page_or_row_count INT UNSIGNED NULL,
  extraction_error TEXT NULL,
  processed_at DATETIME(3) NULL,
  processing_status ENUM('uploaded', 'pending', 'processing', 'processed', 'failed', 'unsupported', 'requires_manual_review') NOT NULL DEFAULT 'uploaded',
  uploaded_by CHAR(36) NULL,
  archived_at DATETIME(3) NULL,
  archived_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_evidence_stored_filename (stored_filename),
  INDEX idx_evidence_files_case_id (case_id),
  INDEX idx_evidence_files_case_hash (case_id, file_hash),
  CONSTRAINT fk_evidence_files_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_evidence_files_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_evidence_files_archived_by FOREIGN KEY (archived_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS case_triage_results (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  agent_run_id CHAR(36) NULL,
  version INT UNSIGNED NOT NULL,
  original_fields_json JSON NOT NULL,
  normalized_fields_json JSON NOT NULL,
  missing_fields_json JSON NOT NULL,
  contradictions_json JSON NOT NULL,
  recommended_severity ENUM('low', 'medium', 'high', 'critical') NOT NULL,
  severity_reason TEXT NOT NULL,
  risk_indicators_json JSON NOT NULL,
  rule_indicators_json JSON NOT NULL,
  suggested_role ENUM('quality_manager', 'production_manager', 'inspection_engineer', 'pending_review') NOT NULL,
  routing_reason TEXT NOT NULL,
  ai_confidence ENUM('low', 'medium', 'high') NOT NULL,
  prompt_version VARCHAR(40) NOT NULL,
  source_references_json JSON NOT NULL,
  review_status ENUM('pending_review', 'approved', 'overridden') NOT NULL DEFAULT 'pending_review',
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_triage_case_version (case_id, version),
  INDEX idx_triage_case_created (case_id, created_at),
  CONSTRAINT fk_triage_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_triage_agent_run_id FOREIGN KEY (agent_run_id) REFERENCES agent_runs(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_triage_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS investigation_versions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  agent_run_id CHAR(36) NULL,
  version_number INT UNSIGNED NOT NULL,
  trigger_type ENUM('initial', 'new_evidence', 'manual_rerun') NOT NULL DEFAULT 'initial',
  summary TEXT NOT NULL,
  evidence_inventory_json JSON NOT NULL,
  contradictions_json JSON NOT NULL,
  observations_json JSON NOT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_investigation_case_version (case_id, version_number),
  INDEX idx_investigation_case_created (case_id, created_at),
  CONSTRAINT fk_investigation_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_investigation_run_id FOREIGN KEY (agent_run_id) REFERENCES agent_runs(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_investigation_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evidence_findings (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  investigation_version_id CHAR(36) NULL,
  agent_run_id CHAR(36) NULL,
  finding_title VARCHAR(255) NOT NULL,
  finding_description TEXT NOT NULL,
  finding_category ENUM('measurement_deviation', 'batch_pattern', 'inspection_gap', 'production_pattern', 'data_inconsistency', 'missing_record', 'historical_similarity', 'other') NOT NULL,
  finding_status ENUM('supported', 'partially_supported', 'conflicting', 'unverified') NOT NULL,
  classification ENUM('fact', 'observation', 'inference') NOT NULL DEFAULT 'observation',
  extracted_values_json JSON NULL,
  confidence ENUM('low', 'medium', 'high') NOT NULL,
  supersedes_finding_id CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_findings_case_created (case_id, created_at),
  CONSTRAINT fk_findings_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_findings_version_id FOREIGN KEY (investigation_version_id) REFERENCES investigation_versions(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_findings_run_id FOREIGN KEY (agent_run_id) REFERENCES agent_runs(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_findings_supersedes FOREIGN KEY (supersedes_finding_id) REFERENCES evidence_findings(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finding_sources (
  id CHAR(36) NOT NULL PRIMARY KEY,
  finding_id CHAR(36) NOT NULL,
  evidence_id CHAR(36) NOT NULL,
  reference_type ENUM('page', 'row', 'document') NOT NULL,
  reference_number INT UNSIGNED NULL,
  excerpt VARCHAR(500) NULL,
  INDEX idx_finding_sources_finding (finding_id),
  CONSTRAINT fk_finding_sources_finding FOREIGN KEY (finding_id) REFERENCES evidence_findings(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_finding_sources_evidence FOREIGN KEY (evidence_id) REFERENCES evidence_files(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evidence_requests (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  investigation_version_id CHAR(36) NULL,
  requested_information VARCHAR(255) NOT NULL,
  reason TEXT NOT NULL,
  relevant_part_batch VARCHAR(150) NULL,
  priority ENUM('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'medium',
  reviewed_evidence_json JSON NULL,
  status ENUM('open', 'fulfilled', 'cancelled') NOT NULL DEFAULT 'open',
  resolved_by_file_id CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  resolved_at DATETIME(3) NULL,
  INDEX idx_evidence_requests_case_status (case_id, status),
  CONSTRAINT fk_evidence_requests_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_evidence_requests_version FOREIGN KEY (investigation_version_id) REFERENCES investigation_versions(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_evidence_requests_file FOREIGN KEY (resolved_by_file_id) REFERENCES evidence_files(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS agent_runs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  agent_name VARCHAR(80) NOT NULL,
  run_type ENUM('initial', 'reinvestigation', 'report', 'verification') NOT NULL,
  status ENUM('queued', 'running', 'waiting_for_input', 'completed', 'failed', 'cancelled') NOT NULL DEFAULT 'queued',
  input_snapshot JSON NULL,
  output_json JSON NULL,
  prompt_version VARCHAR(40) NULL,
  model_name VARCHAR(80) NULL,
  input_tokens INT UNSIGNED NULL,
  output_tokens INT UNSIGNED NULL,
  estimated_cost DECIMAL(12, 6) NULL,
  started_at DATETIME(3) NULL,
  completed_at DATETIME(3) NULL,
  duration_ms INT UNSIGNED NULL,
  steps_executed INT UNSIGNED NOT NULL DEFAULT 0,
  tool_calls_count INT UNSIGNED NOT NULL DEFAULT 0,
  error_message TEXT NULL,
  error_code VARCHAR(80) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by CHAR(36) NULL,
  INDEX idx_agent_runs_case_id (case_id),
  INDEX idx_agent_runs_case_agent_status (case_id, agent_name, status),
  CONSTRAINT fk_agent_runs_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_agent_runs_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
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
