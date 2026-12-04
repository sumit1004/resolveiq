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
      const scopeWhere = isPrivileged ? '' : 'WHERE (c.assigned_to = ? OR c.created_by = ?)';
      const scopeParams = isPrivileged ? [] : [actorUser.id, actorUser.id];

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

      const recentActivity = await activityService.listRecentActivities(
        8,
        isPrivileged ? null : actorUser.id
      );

      const statusMap = new Map(statusRows.map((r) => [r.status, Number(r.count)]));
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
