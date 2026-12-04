import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { CASE_STATUSES } from '../config/caseStatus.js';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { AppError } from '../utils/apiResponse.js';
import defaultActivityService from './activityService.js';
import defaultActionPlanService from './actionPlanService.js';
import defaultCaseService from './caseService.js';
import defaultRcaService from './rcaService.js';

function parseJsonField(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return value;
}

export function createActionApprovalService(
  db = defaultPool,
  caseService = defaultCaseService,
  actionPlanService = defaultActionPlanService,
  rcaService = defaultRcaService,
  activityService = defaultActivityService
) {
  async function assertCaseOpenForGovernance(caseId, actorUser) {
    const caseRecord = await caseService.getCaseById(caseId, actorUser);
    if (caseRecord.status === CASE_STATUSES.CLOSED) {
      throw new AppError('Cannot submit or review approvals for a closed case', {
        statusCode: 409,
        code: 'CASE_CLOSED'
      });
    }
    return caseRecord;
  }

  async function computeIsRcaOutdated(caseId, rcaVersionNumber, actorUser) {
    const rcaState = await rcaService.getLatestRca(caseId, actorUser);
    const latestNum = rcaState.latestVersion?.versionNumber || rcaVersionNumber;
    return Number(rcaVersionNumber) < Number(latestNum);
  }

  async function cloneRevisionAsDraft(connection, { plan, currentVersionRow, changeSummary, actorUser }) {
    const nextVersionNumber = Number(plan.current_version_number) + 1;
    const newVersionId = crypto.randomUUID();

    await connection.query(
      `INSERT INTO action_plan_versions (
        id, action_plan_id, case_id, rca_version_id, version_number, agent_run_id,
        plan_status, is_draft_only, eligibility_json, plan_summary,
        missing_information_json, assumptions_json, limitations_json, change_summary, created_by
      ) VALUES (?, ?, ?, ?, ?, NULL, 'draft', TRUE, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newVersionId,
        plan.id,
        plan.case_id,
        plan.rca_version_id,
        nextVersionNumber,
        typeof currentVersionRow.eligibility_json === 'string'
          ? currentVersionRow.eligibility_json
          : JSON.stringify(currentVersionRow.eligibility_json || {}),
        currentVersionRow.plan_summary,
        typeof currentVersionRow.missing_information_json === 'string'
          ? currentVersionRow.missing_information_json
          : JSON.stringify(currentVersionRow.missing_information_json || []),
        typeof currentVersionRow.assumptions_json === 'string'
          ? currentVersionRow.assumptions_json
          : JSON.stringify(currentVersionRow.assumptions_json || []),
        typeof currentVersionRow.limitations_json === 'string'
          ? currentVersionRow.limitations_json
          : JSON.stringify(currentVersionRow.limitations_json || []),
        changeSummary,
        actorUser.id
      ]
    );

    const [oldActions] = await connection.query(
      'SELECT * FROM corrective_actions WHERE plan_version_id = ?',
      [currentVersionRow.id]
    );

    for (const act of oldActions) {
      const newActionId = crypto.randomUUID();
      await connection.query(
        `INSERT INTO corrective_actions (
          id, action_plan_id, plan_version_id, case_id, source_cause_id, cause_track,
          action_type, title, description, cause_relationship, expected_outcome,
          priority, suggested_owner_role, assigned_user_id, suggested_duration_days,
          target_date, completion_criteria, required_evidence, status,
          evidence_backed_flag, missing_evidence_json, limitations_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?, 'draft', ?, ?, ?)`,
        [
          newActionId,
          plan.id,
          newVersionId,
          plan.case_id,
          act.source_cause_id,
          act.cause_track,
          act.action_type,
          act.title,
          act.description,
          act.cause_relationship,
          act.expected_outcome,
          act.priority,
          act.suggested_owner_role,
          act.suggested_duration_days,
          act.completion_criteria,
          act.required_evidence,
          act.evidence_backed_flag,
          typeof act.missing_evidence_json === 'string'
            ? act.missing_evidence_json
            : JSON.stringify(act.missing_evidence_json || []),
          typeof act.limitations_json === 'string'
            ? act.limitations_json
            : JSON.stringify(act.limitations_json || [])
        ]
      );

      const [oldEv] = await connection.query(
        'SELECT * FROM action_evidence WHERE action_id = ?',
        [act.id]
      );
      for (const ev of oldEv) {
        await connection.query(
          `INSERT INTO action_evidence (
            id, action_id, case_id, stance, evidence_id, reference_type, reference_number, excerpt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            newActionId,
            plan.case_id,
            ev.stance,
            ev.evidence_id,
            ev.reference_type,
            ev.reference_number,
            ev.excerpt
          ]
        );
      }

      const [oldVer] = await connection.query(
        'SELECT * FROM action_verifications WHERE action_id = ?',
        [act.id]
      );
      for (const vr of oldVer) {
        await connection.query(
          `INSERT INTO action_verifications (
            id, action_id, plan_version_id, case_id, verification_method, required_record,
            acceptance_criteria, observation_period_or_sample, verification_owner_role,
            failure_condition, escalation_recommendation
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            newActionId,
            newVersionId,
            plan.case_id,
            vr.verification_method,
            vr.required_record,
            vr.acceptance_criteria,
            vr.observation_period_or_sample,
            vr.verification_owner_role,
            vr.failure_condition,
            vr.escalation_recommendation
          ]
        );
      }
    }

    await connection.query(
      `UPDATE action_plans
       SET current_version_number = ?, plan_status = 'draft', is_draft_only = TRUE
       WHERE id = ?`,
      [nextVersionNumber, plan.id]
    );

    return { newVersionId, nextVersionNumber };
  }

  return {
    async submitPlanForApproval({ caseId, planId, actorUser }) {
      if (!hasPermission(actorUser?.role, PERMISSIONS.ACTIONS_CREATE)) {
        throw new AppError('You do not have permission to submit action plans for approval', {
          statusCode: 403,
          code: 'FORBIDDEN'
        });
      }

      await assertCaseOpenForGovernance(caseId, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const [planRows] = await connection.query(
          'SELECT * FROM action_plans WHERE id = ? AND case_id = ? FOR UPDATE',
          [planId, caseId]
        );
        if (planRows.length === 0) {
          throw new AppError('Action plan not found for this case', {
            statusCode: 404,
            code: 'ACTION_PLAN_NOT_FOUND'
          });
        }
        const plan = planRows[0];

        if (plan.plan_status === 'insufficient_evidence') {
          throw new AppError('Cannot submit an insufficient_evidence plan for approval', {
            statusCode: 409,
            code: 'PLAN_NOT_SUBMITTABLE'
          });
        }
        if (plan.plan_status !== 'draft') {
          throw new AppError(`Action plan in status "${plan.plan_status}" cannot be submitted for approval`, {
            statusCode: 409,
            code: 'INVALID_PLAN_TRANSITION'
          });
        }

        const [verRows] = await connection.query(
          'SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND version_number = ? FOR UPDATE',
          [plan.id, plan.current_version_number]
        );
        const currentVer = verRows[0];
        const [actions] = await connection.query(
          'SELECT id FROM corrective_actions WHERE plan_version_id = ?',
          [currentVer.id]
        );
        if (actions.length === 0) {
          throw new AppError('Cannot submit an action plan with zero actions', {
            statusCode: 409,
            code: 'PLAN_NOT_SUBMITTABLE'
          });
        }

        await connection.query(
          `UPDATE action_plans
           SET plan_status = 'pending_approval', submitted_by = ?, submitted_at = CURRENT_TIMESTAMP(3)
           WHERE id = ?`,
          [actorUser.id, plan.id]
        );
        await connection.query(
          `UPDATE action_plan_versions SET plan_status = 'pending_approval' WHERE id = ?`,
          [currentVer.id]
        );
        await connection.query(
          `UPDATE corrective_actions SET status = 'pending_approval' WHERE plan_version_id = ? AND status = 'draft'`,
          [currentVer.id]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'action_plan_submitted_for_approval',
            description: `Action plan v${plan.current_version_number} submitted for human approval.`,
            metadata: { action_plan_id: plan.id, plan_version: plan.current_version_number }
          },
          connection
        );

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      const updatedPlan = await actionPlanService.getActionPlanById(caseId, planId, actorUser);
      const isRcaOutdated = await computeIsRcaOutdated(caseId, updatedPlan.rcaVersionNumber, actorUser);
      return { ...updatedPlan, isRcaOutdated };
    },

    async reviewPlan({ caseId, planId, decision, justification, planVersion = null, actorUser }) {
      if (!hasPermission(actorUser?.role, PERMISSIONS.ACTIONS_APPROVE)) {
        throw new AppError('You do not have permission to approve or reject action plans', {
          statusCode: 403,
          code: 'FORBIDDEN'
        });
      }

      await assertCaseOpenForGovernance(caseId, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const [planRows] = await connection.query(
          'SELECT * FROM action_plans WHERE id = ? AND case_id = ? FOR UPDATE',
          [planId, caseId]
        );
        if (planRows.length === 0) {
          throw new AppError('Action plan not found for this case', {
            statusCode: 404,
            code: 'ACTION_PLAN_NOT_FOUND'
          });
        }
        const plan = planRows[0];

        if (planVersion !== null && Number(planVersion) !== Number(plan.current_version_number)) {
          throw new AppError(
            `Cannot review outdated plan version v${planVersion}; current version is v${plan.current_version_number}`,
            { statusCode: 409, code: 'OUTDATED_PLAN_VERSION' }
          );
        }

        if (!['pending_approval', 'partially_approved'].includes(plan.plan_status)) {
          throw new AppError(
            `Action plan in status "${plan.plan_status}" is not awaiting approval`,
            { statusCode: 409, code: 'PLAN_NOT_PENDING_APPROVAL' }
          );
        }

        // Conservative self-approval prohibition: creator cannot approve their own plan
        if (decision === 'approved' && plan.created_by && plan.created_by === actorUser.id) {
          throw new AppError('Action plan creator cannot approve their own plan', {
            statusCode: 403,
            code: 'SELF_APPROVAL_PROHIBITED'
          });
        }

        const [verRows] = await connection.query(
          'SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND version_number = ? FOR UPDATE',
          [plan.id, plan.current_version_number]
        );
        const currentVer = verRows[0];
        const previousStatus = plan.plan_status;

        await connection.query(
          `INSERT INTO action_approval_reviews (
            id, entity_type, entity_id, case_id, action_plan_id, plan_version_number,
            reviewer_user_id, decision, justification, previous_status, new_status
          ) VALUES (?, 'action_plan', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            plan.id,
            caseId,
            plan.id,
            plan.current_version_number,
            actorUser.id,
            decision,
            justification.trim(),
            previousStatus,
            decision
          ]
        );

        if (decision === 'approved') {
          await connection.query(
            `UPDATE corrective_actions
             SET status = 'approved'
             WHERE plan_version_id = ? AND status IN ('pending_approval', 'draft')`,
            [currentVer.id]
          );
          await connection.query(
            `UPDATE action_plan_versions SET plan_status = 'approved', is_draft_only = FALSE WHERE id = ?`,
            [currentVer.id]
          );
          await connection.query(
            `UPDATE action_plans SET plan_status = 'approved', is_draft_only = FALSE WHERE id = ?`,
            [plan.id]
          );
        } else if (decision === 'rejected') {
          await connection.query(
            `UPDATE corrective_actions
             SET status = 'rejected'
             WHERE plan_version_id = ? AND status IN ('pending_approval', 'draft')`,
            [currentVer.id]
          );
          await connection.query(
            `UPDATE action_plan_versions SET plan_status = 'rejected' WHERE id = ?`,
            [currentVer.id]
          );
          await connection.query(
            `UPDATE action_plans SET plan_status = 'rejected' WHERE id = ?`,
            [plan.id]
          );
        } else {
          // changes_requested: mark current version changes_requested & create new editable draft revision
          await connection.query(
            `UPDATE corrective_actions
             SET status = 'changes_requested'
             WHERE plan_version_id = ? AND status IN ('pending_approval', 'draft')`,
            [currentVer.id]
          );
          await connection.query(
            `UPDATE action_plan_versions SET plan_status = 'changes_requested' WHERE id = ?`,
            [currentVer.id]
          );
          await cloneRevisionAsDraft(connection, {
            plan,
            currentVersionRow: currentVer,
            changeSummary: `Changes requested on v${plan.current_version_number}: ${justification.trim()}`,
            actorUser
          });
        }

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: `action_plan_${decision}`,
            description: `Action plan v${plan.current_version_number} marked as ${decision}.`,
            metadata: {
              action_plan_id: plan.id,
              plan_version: plan.current_version_number,
              decision
            }
          },
          connection
        );

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      const updatedPlan = await actionPlanService.getActionPlanById(caseId, planId, actorUser);
      const isRcaOutdated = await computeIsRcaOutdated(caseId, updatedPlan.rcaVersionNumber, actorUser);
      return { ...updatedPlan, isRcaOutdated };
    },

    async reviewAction({ caseId, actionId, decision, justification, planVersion = null, actorUser }) {
      if (!hasPermission(actorUser?.role, PERMISSIONS.ACTIONS_APPROVE)) {
        throw new AppError('You do not have permission to approve or reject corrective actions', {
          statusCode: 403,
          code: 'FORBIDDEN'
        });
      }

      await assertCaseOpenForGovernance(caseId, actorUser);

      let targetPlanId;
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const [actionRows] = await connection.query(
          'SELECT * FROM corrective_actions WHERE id = ? AND case_id = ? FOR UPDATE',
          [actionId, caseId]
        );
        if (actionRows.length === 0) {
          throw new AppError('Corrective action not found for this case', {
            statusCode: 404,
            code: 'ACTION_NOT_FOUND'
          });
        }
        const action = actionRows[0];
        targetPlanId = action.action_plan_id;

        const [planRows] = await connection.query(
          'SELECT * FROM action_plans WHERE id = ? FOR UPDATE',
          [action.action_plan_id]
        );
        const plan = planRows[0];

        const [verRows] = await connection.query(
          'SELECT * FROM action_plan_versions WHERE id = ? FOR UPDATE',
          [action.plan_version_id]
        );
        const verRow = verRows[0];

        if (Number(verRow.version_number) !== Number(plan.current_version_number)) {
          throw new AppError('Cannot review an action from an outdated plan version', {
            statusCode: 409,
            code: 'OUTDATED_PLAN_VERSION'
          });
        }
        if (planVersion !== null && Number(planVersion) !== Number(plan.current_version_number)) {
          throw new AppError(
            `Cannot review outdated plan version v${planVersion}; current version is v${plan.current_version_number}`,
            { statusCode: 409, code: 'OUTDATED_PLAN_VERSION' }
          );
        }

        if (decision === 'approved' && plan.created_by && plan.created_by === actorUser.id) {
          throw new AppError('Action plan creator cannot approve actions in their own plan', {
            statusCode: 403,
            code: 'SELF_APPROVAL_PROHIBITED'
          });
        }

        if (['approved', 'rejected', 'cancelled', 'draft'].includes(action.status)) {
          throw new AppError(
            `Action in status "${action.status}" cannot be reviewed`,
            { statusCode: 409, code: 'INVALID_APPROVAL_STATE' }
          );
        }

        const previousStatus = action.status;
        await connection.query(
          `UPDATE corrective_actions SET status = ? WHERE id = ?`,
          [decision, action.id]
        );

        await connection.query(
          `INSERT INTO action_approval_reviews (
            id, entity_type, entity_id, case_id, action_plan_id, plan_version_number,
            reviewer_user_id, decision, justification, previous_status, new_status
          ) VALUES (?, 'corrective_action', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            action.id,
            caseId,
            plan.id,
            plan.current_version_number,
            actorUser.id,
            decision,
            justification.trim(),
            previousStatus,
            decision
          ]
        );

        // Recalculate plan status from all actions in current version
        const [allActions] = await connection.query(
          'SELECT id, status FROM corrective_actions WHERE plan_version_id = ?',
          [verRow.id]
        );
        const statuses = allActions.map((a) => (a.id === action.id ? decision : a.status));

        if (decision === 'changes_requested') {
          await connection.query(
            `UPDATE action_plan_versions SET plan_status = 'changes_requested' WHERE id = ?`,
            [verRow.id]
          );
          await cloneRevisionAsDraft(connection, {
            plan,
            currentVersionRow: verRow,
            changeSummary: `Changes requested for "${action.title}" on v${plan.current_version_number}: ${justification.trim()}`,
            actorUser
          });
        } else {
          let nextPlanStatus = 'pending_approval';
          let nextIsDraftOnly = true;
          if (statuses.every((s) => s === 'approved')) {
            nextPlanStatus = 'approved';
            nextIsDraftOnly = false;
          } else if (statuses.every((s) => s === 'rejected')) {
            nextPlanStatus = 'rejected';
          } else if (statuses.some((s) => s === 'approved')) {
            nextPlanStatus = 'partially_approved';
            nextIsDraftOnly = false;
          }

          await connection.query(
            `UPDATE action_plan_versions SET plan_status = ?, is_draft_only = ? WHERE id = ?`,
            [nextPlanStatus, nextIsDraftOnly, verRow.id]
          );
          await connection.query(
            `UPDATE action_plans SET plan_status = ?, is_draft_only = ? WHERE id = ?`,
            [nextPlanStatus, nextIsDraftOnly, plan.id]
          );
        }

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: `corrective_action_${decision}`,
            description: `Action "${action.title}" marked as ${decision} (Plan v${plan.current_version_number}).`,
            metadata: {
              action_id: action.id,
              action_plan_id: plan.id,
              plan_version: plan.current_version_number,
              decision
            }
          },
          connection
        );

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      const updatedPlan = await actionPlanService.getActionPlanById(caseId, targetPlanId, actorUser);
      const isRcaOutdated = await computeIsRcaOutdated(caseId, updatedPlan.rcaVersionNumber, actorUser);
      return { ...updatedPlan, isRcaOutdated };
    },

    async getApprovalHistory(caseId, planId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      await actionPlanService.getActionPlanById(caseId, planId, actorUser);

      const [rows] = await db.query(
        `SELECT r.*, u.full_name AS reviewer_name, u.role AS reviewer_role
         FROM action_approval_reviews r
         LEFT JOIN users u ON u.id = r.reviewer_user_id
         WHERE r.action_plan_id = ? AND r.case_id = ?
         ORDER BY r.created_at DESC`,
        [planId, caseId]
      );

      return rows.map((r) => ({
        id: r.id,
        entityType: r.entity_type,
        entityId: r.entity_id,
        caseId: r.case_id,
        actionPlanId: r.action_plan_id,
        planVersionNumber: Number(r.plan_version_number),
        reviewerUserId: r.reviewer_user_id,
        reviewerName: r.reviewer_name || null,
        reviewerRole: r.reviewer_role || null,
        decision: r.decision,
        justification: r.justification,
        previousStatus: r.previous_status,
        newStatus: r.new_status,
        createdAt: r.created_at
      }));
    },

    async listPendingApprovals(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const plans = await actionPlanService.listActionPlans(caseId, actorUser);
      const pendingPlans = [];
      for (const p of plans) {
        if (['pending_approval', 'partially_approved'].includes(p.planStatus)) {
          const isRcaOutdated = await computeIsRcaOutdated(caseId, p.rcaVersionNumber, actorUser);
          pendingPlans.push({ ...p, isRcaOutdated });
        }
      }
      return pendingPlans;
    }
  };
}

export default createActionApprovalService();
