-- ResolveIQ Phase 3B Migration: Root Cause Validation, Confidence Calibration & Human Review Audit History
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

CREATE TABLE IF NOT EXISTS rca_validation_versions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  rca_version_id CHAR(36) NOT NULL,
  rca_version_number INT UNSIGNED NOT NULL,
  validation_version_number INT UNSIGNED NOT NULL,
  agent_run_id CHAR(36) NULL,
  overall_status ENUM('completed', 'insufficient_evidence') NOT NULL DEFAULT 'completed',
  summary TEXT NOT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_rca_val_version (rca_version_id, validation_version_number),
  INDEX idx_rca_val_case_rca (case_id, rca_version_number, validation_version_number),
  CONSTRAINT fk_rca_val_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rca_val_rca_version FOREIGN KEY (rca_version_id) REFERENCES rca_versions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rca_val_agent_run FOREIGN KEY (agent_run_id) REFERENCES agent_runs(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_rca_val_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rca_candidate_validations (
  id CHAR(36) NOT NULL PRIMARY KEY,
  validation_version_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  rca_version_id CHAR(36) NOT NULL,
  candidate_id CHAR(36) NOT NULL,
  cause_track ENUM('occurrence', 'escape') NOT NULL,
  validation_status ENUM(
    'unverified',
    'supported',
    'weakened',
    'inconclusive',
    'contradicted',
    'human_verified',
    'human_rejected'
  ) NOT NULL DEFAULT 'unverified',
  confidence ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'low',
  confidence_reasoning TEXT NOT NULL,
  supporting_evidence_count INT UNSIGNED NOT NULL DEFAULT 0,
  contradicting_evidence_count INT UNSIGNED NOT NULL DEFAULT 0,
  missing_evidence_count INT UNSIGNED NOT NULL DEFAULT 0,
  major_uncertainty TEXT NOT NULL,
  evidence_coverage ENUM('none', 'partial', 'adequate', 'strong') NOT NULL DEFAULT 'none',
  validation_reasoning TEXT NOT NULL,
  evaluation_dimensions_json JSON NOT NULL,
  supporting_evidence_json JSON NOT NULL,
  contradicting_evidence_json JSON NOT NULL,
  missing_evidence_json JSON NOT NULL,
  required_investigation_json JSON NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_rca_cand_val_ver (validation_version_id, cause_track),
  INDEX idx_rca_cand_val_cand (candidate_id, created_at),
  CONSTRAINT fk_rca_cand_val_ver FOREIGN KEY (validation_version_id) REFERENCES rca_validation_versions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rca_cand_val_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rca_cand_val_rca FOREIGN KEY (rca_version_id) REFERENCES rca_versions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rca_cand_val_cand FOREIGN KEY (candidate_id) REFERENCES rca_cause_candidates(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rca_human_reviews (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  rca_version_id CHAR(36) NOT NULL,
  candidate_id CHAR(36) NOT NULL,
  validation_version_id CHAR(36) NULL,
  decision ENUM('human_verified', 'human_rejected') NOT NULL,
  justification TEXT NOT NULL,
  reviewed_by CHAR(36) NOT NULL,
  reviewed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_rca_human_rev_cand (candidate_id, reviewed_at),
  INDEX idx_rca_human_rev_case (case_id, rca_version_id),
  CONSTRAINT fk_rca_human_rev_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rca_human_rev_rca FOREIGN KEY (rca_version_id) REFERENCES rca_versions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rca_human_rev_cand FOREIGN KEY (candidate_id) REFERENCES rca_cause_candidates(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rca_human_rev_val FOREIGN KEY (validation_version_id) REFERENCES rca_validation_versions(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_rca_human_rev_user FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
