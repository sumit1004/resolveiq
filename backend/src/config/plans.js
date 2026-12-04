import { ROLES } from './permissions.js';

export const ORG_ROLES = Object.freeze({
  ORG_OWNER: 'org_owner',
  ORG_ADMIN: 'org_admin',
  QUALITY_MANAGER: 'quality_manager',
  QUALITY_ENGINEER: 'quality_engineer',
  ACTION_OWNER: 'action_owner',
  VIEWER: 'viewer'
});

export const VALID_ORG_ROLES = Object.freeze(Object.values(ORG_ROLES));

/**
 * Maps an organization membership role to core application RBAC role.
 */
export function mapOrgRoleToAppRole(orgRole) {
  switch (orgRole) {
    case ORG_ROLES.ORG_OWNER:
    case ORG_ROLES.ORG_ADMIN:
      return ROLES.ADMIN;
    case ORG_ROLES.QUALITY_MANAGER:
      return ROLES.QUALITY_MANAGER;
    case ORG_ROLES.ACTION_OWNER:
      return ROLES.PRODUCTION_MANAGER;
    case ORG_ROLES.QUALITY_ENGINEER:
      return ROLES.INSPECTION_ENGINEER;
    case ORG_ROLES.VIEWER:
    default:
      return ROLES.INSPECTION_ENGINEER;
  }
}

/**
 * Unvalidated SaaS plan pricing & entitlement hypotheses (INR/month).
 * Enforced centrally by entitlementService on the backend.
 */
export const PLAN_CATALOG = Object.freeze({
  starter: {
    tier: 'starter',
    displayName: 'Starter',
    monthlyPriceInr: 1999,
    pricingStatus: 'hypothesis',
    limits: {
      activeUsers: 5,
      monthlyCases: 15,
      monthlyAiRuns: 60,
      storageMb: 500,
      monthlyExports: 30,
      retentionDays: 180
    }
  },
  growth: {
    tier: 'growth',
    displayName: 'Growth',
    monthlyPriceInr: 5999,
    pricingStatus: 'hypothesis',
    limits: {
      activeUsers: 15,
      monthlyCases: 75,
      monthlyAiRuns: 300,
      storageMb: 2048,
      monthlyExports: 200,
      retentionDays: 365
    }
  },
  professional: {
    tier: 'professional',
    displayName: 'Professional',
    monthlyPriceInr: 12999,
    pricingStatus: 'hypothesis',
    limits: {
      activeUsers: 50,
      monthlyCases: 300,
      monthlyAiRuns: 1500,
      storageMb: 10240,
      monthlyExports: 1000,
      retentionDays: 1095
    }
  },
  enterprise: {
    tier: 'enterprise',
    displayName: 'Enterprise',
    monthlyPriceInr: null,
    pricingStatus: 'custom',
    limits: {
      activeUsers: null,
      monthlyCases: null,
      monthlyAiRuns: null,
      storageMb: null,
      monthlyExports: null,
      retentionDays: 2555
    }
  }
});

export function getPlanDefinition(planTier = 'starter') {
  return PLAN_CATALOG[planTier] || PLAN_CATALOG.starter;
}
