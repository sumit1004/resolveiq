import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { getPlanDefinition } from '../config/plans.js';
import { AppError } from '../utils/apiResponse.js';

export function getCurrentPeriodYm(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

export function createEntitlementService(db = defaultPool) {
  async function getUsageSummary(organizationId, periodYm = getCurrentPeriodYm()) {
    const [orgRows] = await db.query(
      'SELECT id, plan_tier, status FROM organizations WHERE id = ? LIMIT 1',
      [organizationId]
    );
    const org = orgRows[0];
    if (!org) {
      throw new AppError('Organization not found', { statusCode: 404, code: 'ORGANIZATION_NOT_FOUND' });
    }

    const [usageRows] = await db.query(
      `SELECT cases_created, ai_runs, ai_tokens, storage_bytes, report_exports
       FROM organization_usage_meters
       WHERE organization_id = ? AND period_ym = ? LIMIT 1`,
      [organizationId, periodYm]
    );
    const [memberRows] = await db.query(
      `SELECT COUNT(*) AS active_users
       FROM organization_memberships
       WHERE organization_id = ? AND status = 'active'`,
      [organizationId]
    );

    const meter = usageRows[0] || {
      cases_created: 0,
      ai_runs: 0,
      ai_tokens: 0,
      storage_bytes: 0,
      report_exports: 0
    };
    const plan = getPlanDefinition(org.plan_tier);

    return {
      organizationId,
      periodYm,
      plan,
      usage: {
        activeUsers: Number(memberRows[0]?.active_users || 0),
        monthlyCases: Number(meter.cases_created || 0),
        monthlyAiRuns: Number(meter.ai_runs || 0),
        aiTokens: Number(meter.ai_tokens || 0),
        storageBytes: Number(meter.storage_bytes || 0),
        monthlyExports: Number(meter.report_exports || 0)
      }
    };
  }

  async function assertEntitlement({ organizationId, metric, delta = 1 }) {
    const summary = await getUsageSummary(organizationId);
    const limit = summary.plan.limits[metric];
    if (limit === null || limit === undefined) {
      return summary;
    }

    let current = summary.usage[metric] ?? 0;
    if (metric === 'storageMb') {
      current = (summary.usage.storageBytes || 0) / (1024 * 1024);
    }

    if (current + delta > limit) {
      throw new AppError(
        `Organization plan limit exceeded for ${metric} (${summary.plan.displayName} limit: ${limit})`,
        {
          statusCode: 403,
          code: 'PLAN_LIMIT_EXCEEDED',
          details: { metric, limit, current, planTier: summary.plan.tier }
        }
      );
    }

    return summary;
  }

  async function recordUsageEvent({
    organizationId,
    metric,
    delta = 1,
    idempotencyKey = crypto.randomUUID(),
    periodYm = getCurrentPeriodYm()
  }) {
    if (!organizationId || !metric || delta <= 0) return { recorded: false };

    const columnMap = {
      monthlyCases: 'cases_created',
      monthlyAiRuns: 'ai_runs',
      aiTokens: 'ai_tokens',
      storageBytes: 'storage_bytes',
      monthlyExports: 'report_exports'
    };
    const col = columnMap[metric];
    if (!col) {
      throw new AppError(`Unsupported usage metric: ${metric}`, {
        statusCode: 400,
        code: 'INVALID_USAGE_METRIC'
      });
    }

    const [insertRes] = await db.query(
      `INSERT IGNORE INTO usage_events (id, organization_id, metric, delta, idempotency_key)
       VALUES (?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), organizationId, metric, delta, idempotencyKey]
    );

    if (insertRes.affectedRows === 0) {
      return { recorded: false, duplicate: true };
    }

    await db.query(
      `INSERT INTO organization_usage_meters (id, organization_id, period_ym, ${col})
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE ${col} = ${col} + VALUES(${col})`,
      [crypto.randomUUID(), organizationId, periodYm, delta]
    );

    return { recorded: true, duplicate: false };
  }

  return {
    getUsageSummary,
    assertEntitlement,
    recordUsageEvent
  };
}

export default createEntitlementService();
