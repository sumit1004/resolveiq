import { Router } from 'express';
import defaultPool from '../config/database.js';
import { ROLES } from '../config/permissions.js';
import { requireAuth as defaultRequireAuth } from '../middleware/auth.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createMyWorkRoutes({
  db = defaultPool,
  requireAuth = defaultRequireAuth
} = {}) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user;
      const orgFilter = user.organizationId ? 'AND c.organization_id = ?' : '';
      const orgParams = user.organizationId ? [user.organizationId] : [];
      const tasks = [];

      const safeQuery = async (sql, params = []) => {
        try {
          const [rows] = await db.query(sql, params);
          return rows;
        } catch {
          return [];
        }
      };

      if (user.role === ROLES.QUALITY_MANAGER) {
        const [reviewCases, pendingPlans, closureCases, failedRuns] = await Promise.all([
          safeQuery(
            `SELECT c.id, c.case_number, c.part_number, c.status, c.severity, c.response_deadline
             FROM cases c
             WHERE c.status IN ('new', 'under_review', 'investigating', 'waiting_for_evidence') ${orgFilter}
             ORDER BY c.created_at DESC LIMIT 15`,
            orgParams
          ),
          safeQuery(
            `SELECT ap.id AS plan_id, ap.case_id, c.case_number, c.part_number, ap.submitted_at
             FROM action_plans ap
             INNER JOIN cases c ON c.id = ap.case_id
             WHERE ap.status = 'pending_approval' ${orgFilter}
             ORDER BY ap.submitted_at ASC LIMIT 10`,
            orgParams
          ),
          safeQuery(
            `SELECT c.id, c.case_number, c.part_number, c.status
             FROM cases c
             WHERE c.status IN ('ready_for_closure', 'report_review') ${orgFilter}
             LIMIT 10`,
            orgParams
          ),
          safeQuery(
            `SELECT r.id, r.case_id, c.case_number, r.agent_name, r.error_message
             FROM agent_runs r
             INNER JOIN cases c ON c.id = r.case_id
             WHERE r.status = 'failed' ${orgFilter}
             ORDER BY r.started_at DESC LIMIT 5`,
            orgParams
          )
        ]);

        for (const c of reviewCases) {
          tasks.push({
            id: `qm-case-${c.id}`,
            title: `Review complaint & investigation (${c.part_number})`,
            caseId: c.id,
            caseNumber: c.case_number,
            reason: `Case is currently in "${c.status}" state.`,
            actionLabel: 'Open Case Workspace',
            actionUrl: `/cases/${c.id}`,
            dueDate: c.response_deadline,
            status: c.status,
            priority: c.severity
          });
        }
        for (const p of pendingPlans) {
          tasks.push({
            id: `qm-plan-${p.plan_id}`,
            title: 'Approve or request changes on CAPA plan',
            caseId: p.case_id,
            caseNumber: p.case_number,
            reason: 'AI-drafted CAPA plan is waiting for human governance decision.',
            actionLabel: 'Review Decisions',
            actionUrl: `/cases/${p.case_id}?tab=decisions`,
            dueDate: null,
            status: 'pending_approval',
            priority: 'high'
          });
        }
        for (const c of closureCases) {
          tasks.push({
            id: `qm-close-${c.id}`,
            title: 'Final 8D review & case closure',
            caseId: c.id,
            caseNumber: c.case_number,
            reason: 'Actions verified; D0–D8 report ready for final closure sign-off.',
            actionLabel: 'Review 8D & Close',
            actionUrl: `/cases/${c.id}?tab=report`,
            dueDate: null,
            status: c.status,
            priority: 'medium'
          });
        }
        for (const r of failedRuns) {
          tasks.push({
            id: `qm-agent-${r.id}`,
            title: `Agent run failed (${r.agent_name})`,
            caseId: r.case_id,
            caseNumber: r.case_number,
            reason: r.error_message || 'Specialist run requires attention.',
            actionLabel: 'Inspect Investigation',
            actionUrl: `/cases/${r.case_id}?tab=investigation`,
            dueDate: null,
            status: 'failed',
            priority: 'high'
          });
        }
      } else if (user.role === ROLES.PRODUCTION_MANAGER) {
        const actions = await safeQuery(
          `SELECT ca.id, ca.case_id, c.case_number, ca.title, ca.status, ca.target_date, ca.required_evidence
           FROM corrective_actions ca
           INNER JOIN cases c ON c.id = ca.case_id
           WHERE ca.assigned_user_id = ? ${orgFilter}
             AND ca.status IN ('assigned', 'in_progress', 'rework_required')
           ORDER BY ca.target_date IS NULL, ca.target_date ASC LIMIT 20`,
          [user.id, ...orgParams]
        );
        for (const a of actions) {
          tasks.push({
            id: `pm-act-${a.id}`,
            title: a.title,
            caseId: a.case_id,
            caseNumber: a.case_number,
            reason: 'Assigned production corrective action.',
            evidenceRequired: a.required_evidence,
            actionLabel: 'Update & Submit Evidence',
            actionUrl: `/cases/${a.case_id}?tab=actions`,
            dueDate: a.target_date,
            status: a.status,
            priority: 'high'
          });
        }
      } else if (user.role === ROLES.INSPECTION_ENGINEER) {
        const [evReqs, verifyActions] = await Promise.all([
          safeQuery(
            `SELECT er.id, er.case_id, c.case_number, er.title, er.description, er.status
             FROM evidence_requests er
             INNER JOIN cases c ON c.id = er.case_id
             WHERE er.status = 'open' ${orgFilter}
             ORDER BY er.created_at DESC LIMIT 15`,
            orgParams
          ),
          safeQuery(
            `SELECT ca.id, ca.case_id, c.case_number, ca.title, ca.target_date
             FROM corrective_actions ca
             INNER JOIN cases c ON c.id = ca.case_id
             WHERE ca.status = 'pending_verification' ${orgFilter}
             LIMIT 15`,
            orgParams
          )
        ]);
        for (const reqItem of evReqs) {
          tasks.push({
            id: `insp-ev-${reqItem.id}`,
            title: reqItem.title || 'Upload requested inspection evidence',
            caseId: reqItem.case_id,
            caseNumber: reqItem.case_number,
            reason: reqItem.description || 'Missing inspection/measurement record.',
            actionLabel: 'Upload Evidence',
            actionUrl: `/cases/${reqItem.case_id}?tab=evidence`,
            dueDate: null,
            status: reqItem.status,
            priority: 'high'
          });
        }
        for (const v of verifyActions) {
          tasks.push({
            id: `insp-ver-${v.id}`,
            title: `Verify effectiveness: ${v.title}`,
            caseId: v.case_id,
            caseNumber: v.case_number,
            reason: 'Action marked complete and awaiting metrology verification.',
            actionLabel: 'Verify Action',
            actionUrl: `/cases/${v.case_id}?tab=actions`,
            dueDate: v.target_date,
            status: 'pending_verification',
            priority: 'medium'
          });
        }
      } else if (user.role === ROLES.ADMIN) {
        const [pendingInvites, pendingApprovals] = await Promise.all([
          user.organizationId
            ? safeQuery(
                `SELECT id, email, role, expires_at FROM organization_invitations
                 WHERE organization_id = ? AND status = 'pending' LIMIT 10`,
                [user.organizationId]
              )
            : Promise.resolve([]),
          safeQuery(
            `SELECT ap.id AS plan_id, ap.case_id, c.case_number
             FROM action_plans ap
             INNER JOIN cases c ON c.id = ap.case_id
             WHERE ap.status = 'pending_approval' ${orgFilter}
             LIMIT 10`,
            orgParams
          )
        ]);
        for (const inv of pendingInvites) {
          tasks.push({
            id: `adm-inv-${inv.id}`,
            title: `Pending invitation: ${inv.email} (${inv.role})`,
            caseId: null,
            caseNumber: null,
            reason: 'Share manual one-time invite token or revoke expired invite.',
            actionLabel: 'Manage Organization',
            actionUrl: '/organization',
            dueDate: inv.expires_at,
            status: 'pending',
            priority: 'low'
          });
        }
        for (const p of pendingApprovals) {
          tasks.push({
            id: `adm-app-${p.plan_id}`,
            title: 'Independent CAPA plan approval requested',
            caseId: p.case_id,
            caseNumber: p.case_number,
            reason: 'Awaiting independent approver sign-off.',
            actionLabel: 'Review Decisions',
            actionUrl: `/cases/${p.case_id}?tab=decisions`,
            dueDate: null,
            status: 'pending_approval',
            priority: 'medium'
          });
        }
      }

      return sendSuccess(res, {
        data: {
          role: user.role,
          tasks
        }
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export default createMyWorkRoutes();
