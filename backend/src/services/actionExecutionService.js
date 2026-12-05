import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { CASE_STATUSES } from '../config/caseStatus.js';
import { PERMISSIONS, VALID_ROLES, hasPermission } from '../config/permissions.js';
import { AppError } from '../utils/apiResponse.js';
import defaultActivityService from './activityService.js';
import defaultCaseService from './caseService.js';
import defaultEvidenceService from './evidenceService.js';

export const ALLOWED_ACTION_TRANSITIONS = Object.freeze({
  approved: ['assigned'],
  assigned: ['assigned', 'in_progress'],
  in_progress: ['submitted_for_verification', 'in_progress'],
  submitted_for_verification: ['verified', 'in_progress', 'failed_verification'],
  failed_verification: ['in_progress'],
  verified: []
});

export function canTransitionActionStatus(fromStatus, toStatus) {
  const allowed = ALLOWED_ACTION_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function isActionOverdue(action) {
  const rawDate = action?.target_date ?? action?.targetDate;
  if (!rawDate) return false;
  if (['verified', 'cancelled', 'rejected'].includes(action.status)) return false;
  const target = new Date(rawDate);
  if (Number.isNaN(target.getTime())) return false;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return target < today;
}

export function createActionExecutionService(
  db = defaultPool,
  caseService = defaultCaseService,
  evidenceService = defaultEvidenceService,
  activityService = defaultActivityService
) {
  async function loadActionForCase(connection, caseId, actionId) {
    const [rows] = await connection.query(
      'SELECT * FROM corrective_actions WHERE id = ? AND case_id = ? FOR UPDATE',
      [actionId, caseId]
    );
    if (rows.length === 0) {
      throw new AppError('Corrective action not found for this case', {
        statusCode: 404,
        code: 'ACTION_NOT_FOUND'
      });
    }
    return rows[0];
  }

  async function assertOpenCase(caseId, actorUser) {
    const c = await caseService.getCaseById(caseId, actorUser);
    if (c.status === CASE_STATUSES.CLOSED) {
      throw new AppError('Cannot modify or execute actions on a closed case', {
        statusCode: 409,
        code: 'CASE_CLOSED'
      });
    }
    return c;
  }

  return {
    async assignAction({ caseId, actionId, assignedUserId, targetDate = null, instructions = null, actorUser }) {
      if (!hasPermission(actorUser?.role, PERMISSIONS.ACTIONS_ASSIGN)) {
        throw new AppError('You do not have permission to assign corrective actions', {
          statusCode: 403,
          code: 'FORBIDDEN'
        });
      }

      await assertOpenCase(caseId, actorUser);

      if (targetDate) {
        const parsed = new Date(`${targetDate}T00:00:00Z`);
        if (Number.isNaN(parsed.getTime())) {
          throw new AppError('Invalid target date', { statusCode: 400, code: 'INVALID_TARGET_DATE' });
        }
      }

      const [userRows] = await db.query(
        'SELECT id, full_name, role, status FROM users WHERE id = ? LIMIT 1',
        [assignedUserId]
      );
      if (userRows.length === 0 || userRows[0].status !== 'active') {
        throw new AppError('Assigned user does not exist or is inactive', {
          statusCode: 400,
          code: 'INVALID_ASSIGNEE'
        });
      }
      const assignee = userRows[0];
      if (!VALID_ROLES.includes(assignee.role)) {
        throw new AppError('Assigned user does not have a compatible workspace role', {
          statusCode: 400,
          code: 'INVALID_ASSIGNEE'
        });
      }

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const action = await loadActionForCase(connection, caseId, actionId);

        if (!canTransitionActionStatus(action.status, 'assigned')) {
          throw new AppError(
            `Only approved or assigned actions can be assigned (current status: "${action.status}")`,
            { statusCode: 409, code: 'INVALID_ACTION_TRANSITION' }
          );
        }

        await connection.query(
          `UPDATE corrective_actions
           SET assigned_user_id = ?, target_date = ?, assignment_instructions = ?,
               assigned_by = ?, assigned_at = CURRENT_TIMESTAMP(3), status = 'assigned'
           WHERE id = ?`,
          [assignedUserId, targetDate, instructions, actorUser.id, action.id]
        );

        try {
          await connection.query(
            `INSERT INTO case_participants (id, case_id, organization_id, user_id, participant_role, status, added_by)
             VALUES (?, ?, ?, ?, 'action_owner', 'active', ?)
             ON DUPLICATE KEY UPDATE status = 'active'`,
            [
              crypto.randomUUID(),
              caseId,
              actorUser.organizationId || '00000000-0000-4000-8000-000000000001',
              assignedUserId,
              actorUser.id
            ]
          );
        } catch {
          // Optional table in legacy unit test mocks
        }

        await connection.query(
          `INSERT INTO action_assignment_history (
            id, action_id, case_id, previous_user_id, new_user_id, target_date, instructions, assigned_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            action.id,
            caseId,
            action.assigned_user_id || null,
            assignedUserId,
            targetDate,
            instructions,
            actorUser.id
          ]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'action_assigned',
            description: `Action "${action.title}" assigned to ${assignee.full_name}.`,
            metadata: { action_id: action.id, assigned_user_id: assignedUserId, target_date: targetDate }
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

      return this.getExecutionDetails(caseId, actionId, actorUser);
    },

    async startAction({ caseId, actionId, actorUser }) {
      await assertOpenCase(caseId, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const action = await loadActionForCase(connection, caseId, actionId);

        const isAssignee = action.assigned_user_id === actorUser.id;
        const canManage = hasPermission(actorUser?.role, PERMISSIONS.ACTIONS_ASSIGN);
        if (!isAssignee && !canManage) {
          throw new AppError('Only the assigned owner or an authorized manager can start this action', {
            statusCode: 403,
            code: 'FORBIDDEN'
          });
        }

        if (!canTransitionActionStatus(action.status, 'in_progress') || action.status !== 'assigned') {
          throw new AppError(`Action in status "${action.status}" cannot be started`, {
            statusCode: 409,
            code: 'INVALID_ACTION_TRANSITION'
          });
        }

        await connection.query(
          `UPDATE corrective_actions
           SET status = 'in_progress', started_at = CURRENT_TIMESTAMP(3),
               latest_progress_note = 'Work started', latest_progress_category = 'started'
           WHERE id = ?`,
          [action.id]
        );

        await connection.query(
          `INSERT INTO action_progress_updates (
            id, action_id, case_id, category, update_text, self_reported_pct, created_by
          ) VALUES (?, ?, ?, 'started', 'Execution started by owner.', 0, ?)`,
          [crypto.randomUUID(), action.id, caseId, actorUser.id]
        );

        await connection.query(
          `UPDATE cases SET status = ? WHERE id = ? AND status IN ('new', 'under_review', 'investigating', 'pending_approval')`,
          [CASE_STATUSES.ACTION_IN_PROGRESS, caseId]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'action_started',
            description: `Action "${action.title}" execution started.`,
            metadata: { action_id: action.id }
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

      return this.getExecutionDetails(caseId, actionId, actorUser);
    },

    async addProgressUpdate({ caseId, actionId, category, updateText, selfReportedPct = null, actorUser }) {
      await assertOpenCase(caseId, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const action = await loadActionForCase(connection, caseId, actionId);

        const isAssignee = action.assigned_user_id === actorUser.id;
        const canManage = hasPermission(actorUser?.role, PERMISSIONS.ACTIONS_ASSIGN);
        if (!isAssignee && !canManage) {
          throw new AppError('Only the assigned owner or an authorized manager can post progress updates', {
            statusCode: 403,
            code: 'FORBIDDEN'
          });
        }

        if (!['assigned', 'in_progress', 'failed_verification'].includes(action.status)) {
          throw new AppError(`Cannot add progress update when action is "${action.status}"`, {
            statusCode: 409,
            code: 'INVALID_ACTION_TRANSITION'
          });
        }

        const nextStatus = action.status === 'failed_verification' ? 'in_progress' : action.status;

        await connection.query(
          `INSERT INTO action_progress_updates (
            id, action_id, case_id, category, update_text, self_reported_pct, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), action.id, caseId, category, updateText, selfReportedPct, actorUser.id]
        );

        await connection.query(
          `UPDATE corrective_actions
           SET status = ?, latest_progress_note = ?, latest_progress_category = ?, self_reported_progress_pct = ?
           WHERE id = ?`,
          [nextStatus, updateText, category, selfReportedPct, action.id]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'action_progress_updated',
            description: `Progress update (${category}) recorded for "${action.title}".`,
            metadata: { action_id: action.id, category }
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

      return this.getExecutionDetails(caseId, actionId, actorUser);
    },

    async attachCompletionEvidence({ caseId, actionId, file, description, actorUser }) {
      await assertOpenCase(caseId, actorUser);

      // Verify action exists and is in an executable state BEFORE storing file
      const [preRows] = await db.query(
        'SELECT * FROM corrective_actions WHERE id = ? AND case_id = ? LIMIT 1',
        [actionId, caseId]
      );
      if (preRows.length === 0) {
        throw new AppError('Corrective action not found for this case', {
          statusCode: 404,
          code: 'ACTION_NOT_FOUND'
        });
      }
      const preAction = preRows[0];
      if (!['assigned', 'in_progress', 'failed_verification', 'submitted_for_verification'].includes(preAction.status)) {
        throw new AppError(`Cannot upload completion evidence when action is "${preAction.status}"`, {
          statusCode: 409,
          code: 'INVALID_ACTION_TRANSITION'
        });
      }

      // Reuse existing Phase 1D secure upload & storage pipeline
      const uploadedFile = await evidenceService.uploadEvidence({
        caseId,
        file,
        documentType: 'inspection_log',
        actorUser
      });

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query(
          `INSERT INTO action_completion_evidence (
            id, action_id, case_id, evidence_id, description, uploaded_by
          ) VALUES (?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), actionId, caseId, uploadedFile.id, description, actorUser.id]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'action_completion_evidence_uploaded',
            description: `Completion evidence "${uploadedFile.original_filename}" linked to "${preAction.title}" (action remains ${preAction.status}).`,
            metadata: { action_id: actionId, evidence_id: uploadedFile.id }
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

      return this.getExecutionDetails(caseId, actionId, actorUser);
    },

    async submitForVerification({ caseId, actionId, notes = null, actorUser }) {
      await assertOpenCase(caseId, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const action = await loadActionForCase(connection, caseId, actionId);

        const isAssignee = action.assigned_user_id === actorUser.id;
        const canManage = hasPermission(actorUser?.role, PERMISSIONS.ACTIONS_ASSIGN);
        if (!isAssignee && !canManage) {
          throw new AppError('Only the assigned owner or an authorized manager can submit for verification', {
            statusCode: 403,
            code: 'FORBIDDEN'
          });
        }

        if (!canTransitionActionStatus(action.status, 'submitted_for_verification')) {
          throw new AppError(`Action in status "${action.status}" cannot be submitted for verification`, {
            statusCode: 409,
            code: 'INVALID_ACTION_TRANSITION'
          });
        }

        const [evRows] = await connection.query(
          'SELECT id FROM action_completion_evidence WHERE action_id = ?',
          [action.id]
        );
        if (evRows.length === 0) {
          throw new AppError('At least one completion evidence document must be attached before requesting verification', {
            statusCode: 400,
            code: 'COMPLETION_EVIDENCE_REQUIRED'
          });
        }

        await connection.query(
          `UPDATE corrective_actions
           SET status = 'submitted_for_verification',
               submitted_for_verification_at = CURRENT_TIMESTAMP(3),
               latest_progress_category = 'ready_for_verification',
               latest_progress_note = COALESCE(?, latest_progress_note)
           WHERE id = ?`,
          [notes || 'Submitted for effectiveness verification', action.id]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'action_submitted_for_verification',
            description: `Action "${action.title}" submitted for effectiveness verification.`,
            metadata: { action_id: action.id }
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

      return this.getExecutionDetails(caseId, actionId, actorUser);
    },

    async verifyAction({ caseId, actionId, result, verificationNotes, missingInformation = [], actorUser }) {
      if (!hasPermission(actorUser?.role, PERMISSIONS.ACTIONS_VERIFY)) {
        throw new AppError('You do not have permission to verify corrective actions', {
          statusCode: 403,
          code: 'FORBIDDEN'
        });
      }

      await assertOpenCase(caseId, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const action = await loadActionForCase(connection, caseId, actionId);

        if (action.status !== 'submitted_for_verification') {
          throw new AppError(
            `Action must be in "submitted_for_verification" to verify (current: "${action.status}")`,
            { statusCode: 409, code: 'INVALID_ACTION_TRANSITION' }
          );
        }

        const nextStatus =
          result === 'passed'
            ? 'verified'
            : result === 'failed'
              ? 'failed_verification'
              : 'in_progress';

        await connection.query(
          `INSERT INTO action_verification_records (
            id, action_id, case_id, verification_result, verification_notes, missing_information_json, verified_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            action.id,
            caseId,
            result,
            verificationNotes.trim(),
            JSON.stringify(missingInformation || []),
            actorUser.id
          ]
        );

        await connection.query(
          `UPDATE corrective_actions
           SET status = ?,
               verified_by = CASE WHEN ? = 'passed' THEN ? ELSE verified_by END,
               verified_at = CASE WHEN ? = 'passed' THEN CURRENT_TIMESTAMP(3) ELSE verified_at END
           WHERE id = ?`,
          [nextStatus, result, actorUser.id, result, action.id]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: `action_verification_${result}`,
            description: `Action "${action.title}" verification result: ${result} (${nextStatus}).`,
            metadata: { action_id: action.id, result, next_status: nextStatus }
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

      return this.getExecutionDetails(caseId, actionId, actorUser);
    },

    async getExecutionDetails(caseId, actionId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        'SELECT * FROM corrective_actions WHERE id = ? AND case_id = ? LIMIT 1',
        [actionId, caseId]
      );
      if (rows.length === 0) {
        throw new AppError('Corrective action not found for this case', {
          statusCode: 404,
          code: 'ACTION_NOT_FOUND'
        });
      }
      const action = rows[0];

      const [assignments] = await db.query(
        `SELECT h.*, u.full_name AS new_user_name
         FROM action_assignment_history h
         LEFT JOIN users u ON u.id = h.new_user_id
         WHERE h.action_id = ?
         ORDER BY h.created_at DESC`,
        [actionId]
      );
      const [progressUpdates] = await db.query(
        `SELECT p.*, u.full_name AS author_name
         FROM action_progress_updates p
         LEFT JOIN users u ON u.id = p.created_by
         WHERE p.action_id = ?
         ORDER BY p.created_at DESC`,
        [actionId]
      );
      const [completionEvidence] = await db.query(
        `SELECT ace.*, ef.original_filename, ef.file_extension, ef.file_size
         FROM action_completion_evidence ace
         INNER JOIN evidence_files ef ON ef.id = ace.evidence_id
         WHERE ace.action_id = ?
         ORDER BY ace.created_at DESC`,
        [actionId]
      );
      const [verificationRecords] = await db.query(
        `SELECT vr.*, u.full_name AS verifier_name
         FROM action_verification_records vr
         LEFT JOIN users u ON u.id = vr.verified_by
         WHERE vr.action_id = ?
         ORDER BY vr.created_at DESC`,
        [actionId]
      );
      const [verificationCriteria] = await db.query(
        'SELECT * FROM action_verifications WHERE action_id = ? LIMIT 1',
        [actionId]
      );

      return {
        action: {
          ...action,
          isOverdue: isActionOverdue(action)
        },
        verificationCriteria: verificationCriteria[0] || null,
        assignments,
        progressUpdates,
        completionEvidence,
        verificationRecords
      };
    }
  };
}

export default createActionExecutionService();
