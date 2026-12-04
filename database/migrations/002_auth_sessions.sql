-- ResolveIQ Phase 1B Migration: Authentication & Server-Side Sessions
-- MySQL 8+ | InnoDB | utf8mb4_unicode_ci

-- Normalize any legacy 'reviewer' role rows before tightening ENUM to the 4 canonical Phase 1B roles
UPDATE users SET role = 'quality_manager' WHERE role = 'reviewer';

ALTER TABLE users
  MODIFY COLUMN role ENUM('admin', 'quality_manager', 'production_manager', 'inspection_engineer') NOT NULL;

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
