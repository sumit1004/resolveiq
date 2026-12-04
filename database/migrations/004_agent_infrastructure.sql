-- ResolveIQ Phase 2A Migration: AI Foundation & Agent Infrastructure
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

UPDATE agent_runs SET status = 'waiting_for_input' WHERE status = 'waiting';

ALTER TABLE agent_runs
  MODIFY COLUMN status ENUM('queued', 'running', 'waiting_for_input', 'completed', 'failed', 'cancelled') NOT NULL DEFAULT 'queued',
  ADD COLUMN error_code VARCHAR(80) NULL AFTER error_message,
  ADD COLUMN input_tokens INT UNSIGNED NULL AFTER model_name,
  ADD COLUMN output_tokens INT UNSIGNED NULL AFTER input_tokens,
  ADD COLUMN estimated_cost DECIMAL(12, 6) NULL AFTER output_tokens,
  ADD COLUMN duration_ms INT UNSIGNED NULL AFTER completed_at,
  ADD COLUMN steps_executed INT UNSIGNED NOT NULL DEFAULT 0 AFTER duration_ms,
  ADD COLUMN tool_calls_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER steps_executed,
  ADD COLUMN created_by CHAR(36) NULL AFTER created_at,
  ADD INDEX idx_agent_runs_case_agent_status (case_id, agent_name, status),
  ADD CONSTRAINT fk_agent_runs_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE;
