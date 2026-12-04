-- ResolveIQ Phase 3A Migration: Root Cause Analysis Engine (Five Whys, 6M Fishbone, Occurrence vs Escape Causes, Version History)
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

CREATE TABLE IF NOT EXISTS rca_versions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  investigation_version_id CHAR(36) NULL,
  agent_run_id CHAR(36) NULL,
  version_number INT UNSIGNED NOT NULL,
  trigger_type ENUM('initial', 'new_evidence', 'contradiction_rerun', 'manual_rerun') NOT NULL DEFAULT 'initial',
  analysis_status ENUM('completed', 'insufficient_evidence') NOT NULL DEFAULT 'completed',
  problem_statement TEXT NOT NULL,
  summary TEXT NOT NULL,
  overall_confidence ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'low',
  observed_facts_json JSON NOT NULL,
  assumptions_json JSON NOT NULL,
  missing_information_json JSON NOT NULL,
  causal_paths_json JSON NOT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_rca_case_version (case_id, version_number),
  INDEX idx_rca_case_created (case_id, created_at),
  CONSTRAINT fk_rca_case_id FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rca_investigation_version FOREIGN KEY (investigation_version_id) REFERENCES investigation_versions(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_rca_agent_run FOREIGN KEY (agent_run_id) REFERENCES agent_runs(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_rca_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rca_five_whys (
  id CHAR(36) NOT NULL PRIMARY KEY,
  rca_version_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  path_label VARCHAR(120) NOT NULL DEFAULT 'Primary Path',
  sequence_number TINYINT UNSIGNED NOT NULL,
  question TEXT NOT NULL,
  proposed_answer TEXT NULL,
  explanation TEXT NOT NULL,
  confidence ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'low',
  validation_status ENUM('supported', 'partially_supported', 'unverified', 'contradicted') NOT NULL DEFAULT 'unverified',
  is_hypothesis BOOLEAN NOT NULL DEFAULT TRUE,
  missing_information_json JSON NOT NULL,
  supporting_evidence_json JSON NOT NULL,
  contradicting_evidence_json JSON NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_rca_whys_version_seq (rca_version_id, path_label, sequence_number),
  INDEX idx_rca_whys_case (case_id),
  CONSTRAINT fk_rca_whys_version FOREIGN KEY (rca_version_id) REFERENCES rca_versions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rca_whys_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rca_fishbone_causes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  rca_version_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  category ENUM('Man', 'Machine', 'Method', 'Material', 'Measurement', 'Environment') NOT NULL,
  cause_description TEXT NOT NULL,
  reasoning TEXT NOT NULL,
  confidence ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'low',
  validation_status ENUM('supported', 'partially_supported', 'unverified', 'contradicted', 'human_verified') NOT NULL DEFAULT 'unverified',
  is_direct_evidence BOOLEAN NOT NULL DEFAULT FALSE,
  supporting_evidence_json JSON NOT NULL,
  contradicting_evidence_json JSON NOT NULL,
  required_additional_evidence_json JSON NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_rca_fishbone_version_cat (rca_version_id, category),
  INDEX idx_rca_fishbone_case (case_id),
  CONSTRAINT fk_rca_fishbone_version FOREIGN KEY (rca_version_id) REFERENCES rca_versions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rca_fishbone_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rca_cause_candidates (
  id CHAR(36) NOT NULL PRIMARY KEY,
  rca_version_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  cause_track ENUM('occurrence', 'escape') NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  reasoning TEXT NOT NULL,
  grounding_type ENUM('directly_supported', 'inferred', 'hypothesis') NOT NULL DEFAULT 'hypothesis',
  confidence ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'low',
  validation_status ENUM('supported', 'partially_supported', 'unverified', 'contradicted', 'human_verified') NOT NULL DEFAULT 'unverified',
  supporting_evidence_json JSON NOT NULL,
  contradicting_evidence_json JSON NOT NULL,
  evidence_gaps_json JSON NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_rca_candidates_version_track (rca_version_id, cause_track),
  INDEX idx_rca_candidates_case (case_id),
  CONSTRAINT fk_rca_candidates_version FOREIGN KEY (rca_version_id) REFERENCES rca_versions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rca_candidates_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rca_evidence_references (
  id CHAR(36) NOT NULL PRIMARY KEY,
  rca_version_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  entity_type ENUM('five_why', 'fishbone', 'occurrence_cause', 'escape_cause') NOT NULL,
  entity_id CHAR(36) NOT NULL,
  stance ENUM('supporting', 'contradicting') NOT NULL,
  evidence_id CHAR(36) NOT NULL,
  reference_type ENUM('page', 'row', 'document') NOT NULL,
  reference_number INT UNSIGNED NULL,
  excerpt VARCHAR(500) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_rca_refs_version (rca_version_id),
  INDEX idx_rca_refs_entity (entity_type, entity_id),
  CONSTRAINT fk_rca_refs_version FOREIGN KEY (rca_version_id) REFERENCES rca_versions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rca_refs_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rca_refs_evidence FOREIGN KEY (evidence_id) REFERENCES evidence_files(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
