import defaultPool from '../config/database.js';
import { ROLES } from '../config/permissions.js';
import defaultActivityService from './activityService.js';

export function createDashboardService(
  db = defaultPool,
  activityService = defaultActivityService
) {
  return {
    async getSummary(actorUser) {
      const isPrivileged =
        actorUser.role === ROLES.ADMIN || actorUser.role === ROLES.QUALITY_MANAGER;
      const whereParts = [];
      const scopeParams = [];
      if (actorUser.organizationId) {
        whereParts.push('c.organization_id = ?');
        scopeParams.push(actorUser.organizationId);
      }
      if (!isPrivileged) {
        whereParts.push('(c.assigned_to = ? OR c.created_by = ?)');
        scopeParams.push(actorUser.id, actorUser.id);
      }
      const scopeWhere = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
      const scopeAnd = whereParts.length > 0 ? `AND ${whereParts.join(' AND ')}` : '';

      const [statusRows] = await db.query(
        `SELECT c.status, COUNT(*) AS count
         FROM cases c
         ${scopeWhere}
         GROUP BY c.status`,
        scopeParams
      );

      const [severityRows] = await db.query(
        `SELECT c.severity, COUNT(*) AS count
         FROM cases c
         ${scopeWhere}
         GROUP BY c.severity`,
        scopeParams
      );

      const [recentCases] = await db.query(
        `SELECT c.id, c.case_number, c.customer_name, c.part_number, c.batch_number,
                c.severity, c.status, c.created_at
         FROM cases c
         ${scopeWhere}
         ORDER BY c.created_at DESC
         LIMIT 5`,
        scopeParams
      );

      const [evidenceFailRows] = await db.query(
        `SELECT COUNT(*) AS count
         FROM evidence_files ef
         INNER JOIN cases c ON c.id = ef.case_id
         WHERE ef.archived_at IS NULL AND ef.processing_status = 'failed' ${scopeAnd}`,
        scopeParams
      );

      const [agentRunRows] = await db.query(
        `SELECT r.status, COUNT(*) AS count
         FROM agent_runs r
         INNER JOIN cases c ON c.id = r.case_id
         ${scopeWhere}
         GROUP BY r.status`,
        scopeParams
      );

      const [findingsCountRows] = await db.query(
        `SELECT COUNT(*) AS count
         FROM evidence_findings f
         INNER JOIN cases c ON c.id = f.case_id
         ${scopeWhere}`,
        scopeParams
      );

      const recentActivity = await activityService.listRecentActivities(
        8,
        isPrivileged ? null : actorUser.id,
        actorUser.organizationId || null
      );

      const statusMap = new Map(statusRows.map((r) => [r.status, Number(r.count)]));
      const runMap = new Map(agentRunRows.map((r) => [r.status, Number(r.count)]));
      const totalComplaints = statusRows.reduce((acc, r) => acc + Number(r.count), 0);
      const closedCount = statusMap.get('closed') || 0;

      return {
        totals: {
          totalComplaints,
          openCases: totalComplaints - closedCount,
          activeInvestigations: statusMap.get('investigating') || 0,
          waitingForEvidence:
            (statusMap.get('waiting_for_evidence') || 0) +
            (statusMap.get('waiting_for_information') || 0),
          pendingApprovals: statusMap.get('pending_approval') || 0,
          evidenceFailures: Number(evidenceFailRows[0]?.count || 0),
          completedAgentRuns: runMap.get('completed') || 0,
          failedAgentRuns: runMap.get('failed') || 0,
          findingsCreated: Number(findingsCountRows[0]?.count || 0),
          overdueActions: 0
        },
        statusDistribution: statusRows.map((r) => ({
          status: r.status,
          count: Number(r.count)
        })),
        severityDistribution: severityRows.map((r) => ({
          severity: r.severity,
          count: Number(r.count)
        })),
        recentCases,
        recentActivity
      };
    }
  };
}

export default createDashboardService();
