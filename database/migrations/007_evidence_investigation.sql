-- ResolveIQ Phase 2D Migration: Evidence Investigator Findings, Sources, Requests & Versions
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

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
  finding_category ENUM(
    'measurement_deviation',
    'batch_pattern',
    'inspection_gap',
    'production_pattern',
    'data_inconsistency',
    'missing_record',
    'historical_similarity',
    'other'
  ) NOT NULL,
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
