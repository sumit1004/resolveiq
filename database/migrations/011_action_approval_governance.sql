-- ResolveIQ Phase 3D Migration: Human Approval & Governance System
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

ALTER TABLE action_plans
  MODIFY COLUMN plan_status ENUM(
    'draft',
    'insufficient_evidence',
    'pending_approval',
    'partially_approved',
    'approved',
    'rejected',
    'changes_requested'
  ) NOT NULL DEFAULT 'draft',
  ADD COLUMN submitted_by CHAR(36) NULL AFTER created_by,
  ADD COLUMN submitted_at DATETIME(3) NULL AFTER submitted_by,
  ADD CONSTRAINT fk_action_plans_submitted_by FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE action_plan_versions
  MODIFY COLUMN plan_status ENUM(
    'draft',
    'insufficient_evidence',
    'pending_approval',
    'partially_approved',
    'approved',
    'rejected',
    'changes_requested'
  ) NOT NULL DEFAULT 'draft',
  ADD COLUMN change_summary TEXT NULL AFTER limitations_json;

ALTER TABLE corrective_actions
  MODIFY COLUMN status ENUM(
    'draft',
    'pending_approval',
    'approved',
    'rejected',
    'changes_requested',
    'assigned',
    'in_progress',
    'submitted_for_verification',
    'verified',
    'failed_verification',
    'cancelled'
  ) NOT NULL DEFAULT 'draft';

CREATE TABLE IF NOT EXISTS action_approval_reviews (
  id CHAR(36) NOT NULL PRIMARY KEY,
  entity_type ENUM('action_plan', 'corrective_action') NOT NULL,
  entity_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  action_plan_id CHAR(36) NOT NULL,
  plan_version_number INT UNSIGNED NOT NULL,
  reviewer_user_id CHAR(36) NOT NULL,
  decision ENUM('approved', 'rejected', 'changes_requested') NOT NULL,
  justification TEXT NOT NULL,
  previous_status VARCHAR(50) NOT NULL,
  new_status VARCHAR(50) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_aar_plan_ver (action_plan_id, plan_version_number, created_at),
  INDEX idx_aar_case (case_id, created_at),
  INDEX idx_aar_entity (entity_type, entity_id),
  CONSTRAINT fk_aar_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_aar_plan FOREIGN KEY (action_plan_id) REFERENCES action_plans(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_aar_reviewer FOREIGN KEY (reviewer_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
