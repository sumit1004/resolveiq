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

      const safeQuery = async (sql, params = []) => {
        try {
          const [rows] = await db.query(sql, params);
          return rows;
        } catch {
          return [];
        }
      };

      const actionScope = isPrivileged ? '' : 'AND (ca.assigned_to = ? OR c.assigned_to = ? OR c.created_by = ?)';
      const actionParams = isPrivileged ? [...scopeParams] : [...scopeParams, actorUser.id, actorUser.id, actorUser.id];
      const orgFilter = actorUser.organizationId ? 'AND c.organization_id = ?' : '';
      const orgFilterParams = actorUser.organizationId ? [actorUser.organizationId] : [];

      const [actionStatsRows, evReqRows, myTasksRows, userCountRows, orgRows] = await Promise.all([
        safeQuery(
          `SELECT
             SUM(CASE WHEN ca.approval_status = 'approved' AND ca.execution_status IN ('pending','assigned','in_progress','not_started') THEN 1 ELSE 0 END) AS pending_actions,
             SUM(CASE WHEN ca.approval_status = 'approved' AND ca.execution_status NOT IN ('completed','verified') AND ca.due_date IS NOT NULL AND ca.due_date < CURDATE() THEN 1 ELSE 0 END) AS overdue_actions,
             SUM(CASE WHEN ca.execution_status IN ('pending_verification','completed') AND ca.verification_status IS NULL THEN 1 ELSE 0 END) AS awaiting_verification
           FROM corrective_actions ca
           INNER JOIN cases c ON c.id = ca.case_id
           WHERE 1=1 ${orgFilter} ${actionScope}`,
          [...orgFilterParams, ...(isPrivileged ? [] : [actorUser.id, actorUser.id, actorUser.id])]
        ),
        safeQuery(
          `SELECT COUNT(*) AS count
           FROM evidence_requests er
           INNER JOIN cases c ON c.id = er.case_id
           WHERE er.status = 'open' ${scopeAnd}`,
          scopeParams
        ),
        safeQuery(
          `SELECT ca.id, ca.case_id, c.case_number, ca.title, ca.execution_status, ca.due_date
           FROM corrective_actions ca
           INNER JOIN cases c ON c.id = ca.case_id
           WHERE ca.assigned_to = ? ${orgFilter}
             AND ca.execution_status NOT IN ('verified')
           ORDER BY ca.due_date IS NULL, ca.due_date ASC
           LIMIT 5`,
          [actorUser.id, ...orgFilterParams]
        ),
        actorUser.role === ROLES.ADMIN
          ? safeQuery(`SELECT COUNT(*) AS count FROM users WHERE status = 'active'`)
          : Promise.resolve([]),
        actorUser.role === ROLES.ADMIN && actorUser.organizationId
          ? safeQuery(`SELECT name, status, plan_tier FROM organizations WHERE id = ? LIMIT 1`, [
              actorUser.organizationId
            ])
          : Promise.resolve([])
      ]);

      const statusMap = new Map(statusRows.map((r) => [r.status, Number(r.count)]));
      const runMap = new Map(agentRunRows.map((r) => [r.status, Number(r.count)]));
      const totalComplaints = statusRows.reduce((acc, r) => acc + Number(r.count), 0);
      const closedCount = statusMap.get('closed') || 0;
      const actionStats = actionStatsRows[0] || {};

      return {
        role: actorUser.role,
        totals: {
          totalComplaints,
          openCases: totalComplaints - closedCount,
          newComplaints: statusMap.get('new') || 0,
          activeInvestigations: statusMap.get('investigating') || 0,
          waitingForEvidence:
            (statusMap.get('waiting_for_evidence') || 0) +
            (statusMap.get('waiting_for_information') || 0),
          pendingApprovals: statusMap.get('pending_approval') || 0,
          casesAwaitingClosure:
            (statusMap.get('ready_for_closure') || 0) + (statusMap.get('report_review') || 0),
          evidenceFailures: Number(evidenceFailRows[0]?.count || 0),
          evidenceRequestsOpen: Number(evReqRows[0]?.count || 0),
          completedAgentRuns: runMap.get('completed') || 0,
          failedAgentRuns: runMap.get('failed') || 0,
          findingsCreated: Number(findingsCountRows[0]?.count || 0),
          pendingActions: Number(actionStats.pending_actions || 0),
          overdueActions: Number(actionStats.overdue_actions || 0),
          actionsAwaitingVerification: Number(actionStats.awaiting_verification || 0),
          activeUsers: Number(userCountRows[0]?.count || 0)
        },
        organization: orgRows[0] || null,
        myTasks: myTasksRows,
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
