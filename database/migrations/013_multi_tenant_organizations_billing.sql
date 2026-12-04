-- Phase 4D: Multi-Tenant Organizations, Memberships, Invitations, Entitlements, Usage Metering & Billing

CREATE TABLE IF NOT EXISTS organizations (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(120) NOT NULL,
  industry VARCHAR(100) NULL,
  company_size VARCHAR(50) NULL,
  country VARCHAR(80) NOT NULL DEFAULT 'India',
  timezone VARCHAR(80) NOT NULL DEFAULT 'Asia/Kolkata',
  status ENUM('active', 'suspended', 'closed') NOT NULL DEFAULT 'active',
  plan_tier ENUM('starter', 'growth', 'professional', 'enterprise') NOT NULL DEFAULT 'starter',
  settings_json JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_organizations_slug (slug),
  KEY idx_organizations_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_memberships (
  id CHAR(36) NOT NULL PRIMARY KEY,
  organization_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  role ENUM('org_owner', 'org_admin', 'quality_manager', 'quality_engineer', 'action_owner', 'viewer') NOT NULL DEFAULT 'quality_engineer',
  status ENUM('active', 'suspended', 'removed') NOT NULL DEFAULT 'active',
  invited_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_org_member (organization_id, user_id),
  KEY idx_org_members_user (user_id, status),
  CONSTRAINT fk_org_members_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_members_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_members_invited_by FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_invitations (
  id CHAR(36) NOT NULL PRIMARY KEY,
  organization_id CHAR(36) NOT NULL,
  email VARCHAR(255) NOT NULL,
  role ENUM('org_owner', 'org_admin', 'quality_manager', 'quality_engineer', 'action_owner', 'viewer') NOT NULL DEFAULT 'quality_engineer',
  token_hash CHAR(64) NOT NULL,
  status ENUM('pending', 'accepted', 'revoked', 'expired') NOT NULL DEFAULT 'pending',
  invited_by CHAR(36) NULL,
  expires_at DATETIME(3) NOT NULL,
  accepted_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_org_invite_token_hash (token_hash),
  KEY idx_org_invites_org_status (organization_id, status),
  CONSTRAINT fk_org_invites_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_invites_invited_by FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_subscriptions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  organization_id CHAR(36) NOT NULL,
  plan_tier ENUM('starter', 'growth', 'professional', 'enterprise') NOT NULL DEFAULT 'starter',
  status ENUM('trialing', 'active', 'past_due', 'grace_period', 'cancelled') NOT NULL DEFAULT 'trialing',
  provider VARCHAR(40) NOT NULL DEFAULT 'manual',
  provider_subscription_id VARCHAR(120) NULL,
  provider_customer_id VARCHAR(120) NULL,
  current_period_start DATETIME(3) NULL,
  current_period_end DATETIME(3) NULL,
  grace_period_end DATETIME(3) NULL,
  cancel_at_period_end TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_org_subscription_org (organization_id),
  CONSTRAINT fk_org_sub_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_usage_meters (
  id CHAR(36) NOT NULL PRIMARY KEY,
  organization_id CHAR(36) NOT NULL,
  period_ym CHAR(7) NOT NULL,
  cases_created INT UNSIGNED NOT NULL DEFAULT 0,
  ai_runs INT UNSIGNED NOT NULL DEFAULT 0,
  ai_tokens BIGINT UNSIGNED NOT NULL DEFAULT 0,
  storage_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  report_exports INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_org_usage_period (organization_id, period_ym),
  CONSTRAINT fk_org_usage_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usage_events (
  id CHAR(36) NOT NULL PRIMARY KEY,
  organization_id CHAR(36) NOT NULL,
  metric VARCHAR(64) NOT NULL,
  delta BIGINT NOT NULL DEFAULT 1,
  idempotency_key VARCHAR(160) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_usage_events_idempotency (idempotency_key),
  KEY idx_usage_events_org_created (organization_id, created_at),
  CONSTRAINT fk_usage_events_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS billing_events (
  id CHAR(36) NOT NULL PRIMARY KEY,
  organization_id CHAR(36) NOT NULL,
  provider_event_id VARCHAR(160) NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  amount_inr INT UNSIGNED NOT NULL DEFAULT 0,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  status VARCHAR(40) NOT NULL,
  receipt_ref VARCHAR(120) NULL,
  payload_json JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_billing_provider_event (provider_event_id),
  KEY idx_billing_org_created (organization_id, created_at),
  CONSTRAINT fk_billing_events_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO organizations (
  id, name, slug, industry, company_size, country, timezone, status, plan_tier, settings_json
) VALUES (
  '00000000-0000-4000-8000-000000000001',
  'ResolveIQ Legacy Organization',
  'default-legacy-org',
  'Precision Manufacturing',
  '50-200',
  'India',
  'Asia/Kolkata',
  'active',
  'growth',
  JSON_OBJECT('defaultReportFormat', '8d_standard', 'requireDualApproval', false)
);

INSERT IGNORE INTO organization_subscriptions (
  id, organization_id, plan_tier, status, provider, current_period_start, current_period_end
) VALUES (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000001',
  'growth',
  'active',
  'manual',
  CURRENT_TIMESTAMP(3),
  DATE_ADD(CURRENT_TIMESTAMP(3), INTERVAL 30 DAY)
);

INSERT IGNORE INTO organization_memberships (id, organization_id, user_id, role, status)
SELECT
  UUID(),
  '00000000-0000-4000-8000-000000000001',
  u.id,
  CASE u.role
    WHEN 'admin' THEN 'org_owner'
    WHEN 'quality_manager' THEN 'quality_manager'
    WHEN 'production_manager' THEN 'action_owner'
    ELSE 'quality_engineer'
  END,
  IF(u.status = 'active', 'active', 'suspended')
FROM users u;

ALTER TABLE cases ADD COLUMN organization_id CHAR(36) NULL AFTER id;

UPDATE cases
SET organization_id = '00000000-0000-4000-8000-000000000001'
WHERE organization_id IS NULL;

ALTER TABLE cases MODIFY COLUMN organization_id CHAR(36) NOT NULL;
ALTER TABLE cases ADD CONSTRAINT fk_cases_organization FOREIGN KEY (organization_id) REFERENCES organizations(id);
CREATE INDEX idx_cases_org_created ON cases (organization_id, created_at);
