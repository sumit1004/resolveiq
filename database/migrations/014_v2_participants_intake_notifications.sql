-- ResolveIQ V2: Unified Intake, Multi-Participant Case Access, Customer Portal Tokens & In-App Notifications

ALTER TABLE cases
  ADD COLUMN intake_source ENUM(
    'customer_portal',
    'internal_email',
    'internal_phone',
    'internal_whatsapp',
    'internal_meeting',
    'other'
  ) NOT NULL DEFAULT 'other' AFTER complaint_reference,
  ADD COLUMN customer_contact_name VARCHAR(150) NULL AFTER customer_name,
  ADD COLUMN customer_contact_email VARCHAR(255) NULL AFTER customer_contact_name,
  ADD COLUMN customer_contact_phone VARCHAR(40) NULL AFTER customer_contact_email,
  ADD COLUMN shipment_reference VARCHAR(120) NULL AFTER complaint_reference;

CREATE TABLE IF NOT EXISTS case_participants (
  id CHAR(36) NOT NULL PRIMARY KEY,
  case_id CHAR(36) NOT NULL,
  organization_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  participant_role ENUM('case_owner', 'contributor', 'action_owner', 'inspector', 'reviewer') NOT NULL DEFAULT 'contributor',
  status ENUM('active', 'removed') NOT NULL DEFAULT 'active',
  added_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_case_participant (case_id, user_id),
  KEY idx_case_participants_user (user_id, status),
  CONSTRAINT fk_cp_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
  CONSTRAINT fk_cp_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_cp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_portal_tokens (
  id CHAR(36) NOT NULL PRIMARY KEY,
  organization_id CHAR(36) NOT NULL,
  case_id CHAR(36) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  customer_email VARCHAR(255) NULL,
  status ENUM('active', 'revoked', 'expired') NOT NULL DEFAULT 'active',
  expires_at DATETIME(3) NOT NULL,
  last_accessed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_portal_token_hash (token_hash),
  KEY idx_portal_case (case_id, status),
  CONSTRAINT fk_cpt_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_cpt_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id CHAR(36) NOT NULL PRIMARY KEY,
  organization_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  case_id CHAR(36) NULL,
  notification_type VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body VARCHAR(500) NOT NULL,
  action_url VARCHAR(255) NULL,
  idempotency_key VARCHAR(180) NULL,
  read_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_notifications_idempotency (idempotency_key),
  KEY idx_notifications_user_read (user_id, read_at, created_at),
  CONSTRAINT fk_notif_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Backfill existing assigned/created users into case_participants safely
INSERT IGNORE INTO case_participants (id, case_id, organization_id, user_id, participant_role, status)
SELECT UUID(), c.id, c.organization_id, c.created_by, 'case_owner', 'active'
FROM cases c
WHERE c.created_by IS NOT NULL;

INSERT IGNORE INTO case_participants (id, case_id, organization_id, user_id, participant_role, status)
SELECT UUID(), c.id, c.organization_id, c.assigned_to, 'contributor', 'active'
FROM cases c
WHERE c.assigned_to IS NOT NULL AND c.assigned_to <> IFNULL(c.created_by, '');
