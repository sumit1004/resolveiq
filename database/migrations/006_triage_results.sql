-- ResolveIQ Phase 2C Migration: Intake & Triage Specialist Results
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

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
