import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { canTransitionCaseStatus, CASE_STATUSES } from '../config/caseStatus.js';
import { hasPermission, PERMISSIONS, ROLES } from '../config/permissions.js';
import { AppError } from '../utils/apiResponse.js';
import defaultActivityService from './activityService.js';

function formatCaseNumber(year, sequenceValue) {
  return `RIQ-${year}-${String(sequenceValue).padStart(6, '0')}`;
}

function toMysqlDate(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function toMysqlDateTime(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 23).replace('T', ' ');
}

export function canUserAccessCase(user, caseRecord) {
  if (!user || !caseRecord) return false;
  if (
    user.organizationId &&
    caseRecord.organization_id &&
    user.organizationId !== caseRecord.organization_id
  ) {
    return false;
  }
  if (user.role === ROLES.ADMIN || user.role === ROLES.QUALITY_MANAGER) {
    return true;
  }
  if (caseRecord.assigned_to === user.id || caseRecord.created_by === user.id) {
    return true;
  }
  return (
    Array.isArray(caseRecord.participant_user_ids) &&
    caseRecord.participant_user_ids.includes(user.id)
  );
}

export function createCaseService(db = defaultPool, activityService = defaultActivityService) {
  async function generateNextCaseNumber(connection) {
    const year = new Date().getUTCFullYear();
    await connection.query(
      `INSERT INTO case_sequences (seq_year, current_value) VALUES (?, 1)
       ON DUPLICATE KEY UPDATE current_value = current_value + 1`,
      [year]
    );
    const [rows] = await connection.query(
      'SELECT current_value FROM case_sequences WHERE seq_year = ? FOR UPDATE',
      [year]
    );
    const seq = rows[0]?.current_value || 1;
    return formatCaseNumber(year, seq);
  }

  return {
    async createCase(payload, actorUser) {
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const id = crypto.randomUUID();
        const caseNumber = await generateNextCaseNumber(connection);
        const organizationId =
          actorUser.organizationId || '00000000-0000-4000-8000-000000000001';

        await connection.query(
          `INSERT INTO cases (
            id, case_number, customer_name, supplier_name, part_number, part_description,
            batch_number, defect_category, defect_description, rejected_quantity, inspected_quantity,
            measurement_value, measurement_unit, tolerance_min, tolerance_max,
            complaint_reference, complaint_date, response_deadline, severity, status,
            assigned_to, created_by, additional_notes, organization_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            caseNumber,
            payload.customer_name ?? null,
            payload.supplier_name ?? null,
            payload.part_number,
            payload.part_description ?? null,
            payload.batch_number,
            payload.defect_category ?? null,
            payload.defect_description,
            payload.rejected_quantity ?? 0,
            payload.inspected_quantity ?? null,
            payload.measurement_value ?? null,
            payload.measurement_unit ?? null,
            payload.tolerance_min ?? null,
            payload.tolerance_max ?? null,
            payload.complaint_reference ?? null,
            toMysqlDate(payload.complaint_date),
            toMysqlDateTime(payload.response_deadline),
            payload.severity ?? 'medium',
            CASE_STATUSES.NEW,
            null,
            actorUser.id,
            payload.additional_notes ?? null,
            organizationId
          ]
        );

        await activityService.recordActivity(
          {
            caseId: id,
            actorUserId: actorUser.id,
            eventType: 'case_created',
            description: `Case ${caseNumber} created for part ${payload.part_number} (batch ${payload.batch_number}).`,
            metadata: { case_number: caseNumber, severity: payload.severity ?? 'medium' }
          },
          connection
        );

        await connection.commit();
        return this.getCaseById(id, actorUser);
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async listCases(filters, actorUser) {
      const conditions = [];
      const params = [];

      if (actorUser.organizationId) {
        conditions.push('c.organization_id = ?');
        params.push(actorUser.organizationId);
      }

      if (actorUser.role !== ROLES.ADMIN && actorUser.role !== ROLES.QUALITY_MANAGER) {
        conditions.push('(c.assigned_to = ? OR c.created_by = ?)');
        params.push(actorUser.id, actorUser.id);
      }

      if (filters.search) {
        conditions.push(
          '(c.case_number LIKE ? OR c.part_number LIKE ? OR c.batch_number LIKE ? OR c.customer_name LIKE ? OR c.supplier_name LIKE ? OR c.defect_description LIKE ?)'
        );
        const like = `%${filters.search}%`;
        params.push(like, like, like, like, like, like);
      }

      if (filters.status) {
        conditions.push('c.status = ?');
        params.push(filters.status);
      }

      if (filters.severity) {
        conditions.push('c.severity = ?');
        params.push(filters.severity);
      }

      if (filters.customer) {
        conditions.push('c.customer_name LIKE ?');
        params.push(`%${filters.customer}%`);
      }

      if (filters.supplier) {
        conditions.push('c.supplier_name LIKE ?');
        params.push(`%${filters.supplier}%`);
      }

      if (filters.assigned_to) {
        conditions.push('c.assigned_to = ?');
        params.push(filters.assigned_to);
      }

      if (filters.fromDate) {
        conditions.push('c.created_at >= ?');
        params.push(`${toMysqlDate(filters.fromDate)} 00:00:00.000`);
      }

      if (filters.toDate) {
        conditions.push('c.created_at <= ?');
        params.push(`${toMysqlDate(filters.toDate)} 23:59:59.999`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const sortColumnMap = {
        created_at: 'c.created_at',
        updated_at: 'c.updated_at',
        severity: 'c.severity',
        case_number: 'c.case_number',
        response_deadline: 'c.response_deadline'
      };
      const sortCol = sortColumnMap[filters.sortBy] || 'c.created_at';
      const sortDir = filters.sortOrder === 'asc' ? 'ASC' : 'DESC';

      const [countRows] = await db.query(
        `SELECT COUNT(*) AS total FROM cases c ${whereClause}`,
        params
      );
      const total = Number(countRows[0]?.total || 0);
      const limit = filters.limit || 10;
      const page = filters.page || 1;
      const offset = (page - 1) * limit;

      const [rows] = await db.query(
        `SELECT c.*,
                assignee.full_name AS assigned_to_name,
                creator.full_name AS created_by_name
         FROM cases c
         LEFT JOIN users assignee ON assignee.id = c.assigned_to
         LEFT JOIN users creator ON creator.id = c.created_by
         ${whereClause}
         ORDER BY ${sortCol} ${sortDir}, c.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      return {
        cases: rows,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit))
        }
      };
    },

    async getCaseById(id, actorUser) {
      const [rows] = await db.query(
        `SELECT c.*,
                assignee.full_name AS assigned_to_name,
                assignee.email AS assigned_to_email,
                creator.full_name AS created_by_name
         FROM cases c
         LEFT JOIN users assignee ON assignee.id = c.assigned_to
         LEFT JOIN users creator ON creator.id = c.created_by
         WHERE c.id = ?
         LIMIT 1`,
        [id]
      );

      const caseRecord = rows[0];
      if (!caseRecord) {
        throw new AppError('Case not found', { statusCode: 404, code: 'CASE_NOT_FOUND' });
      }

      try {
        const [participantRows] = await db.query(
          `SELECT cp.user_id, cp.participant_role, u.full_name, u.email, u.role
           FROM case_participants cp
           INNER JOIN users u ON u.id = cp.user_id
           WHERE cp.case_id = ? AND cp.status = 'active'`,
          [id]
        );
        caseRecord.participants = participantRows || [];
        caseRecord.participant_user_ids = (participantRows || []).map((p) => p.user_id);
      } catch {
        caseRecord.participants = [];
        caseRecord.participant_user_ids = [];
      }

      if (!canUserAccessCase(actorUser, caseRecord)) {
        throw new AppError('You do not have access to this case', {
          statusCode: 403,
          code: 'CASE_ACCESS_DENIED'
        });
      }

      return caseRecord;
    },

    async updateCase(id, updates, actorUser) {
      const existing = await this.getCaseById(id, actorUser);

      // Re-validate merged quantities & tolerances against existing values
      const nextRejected =
        updates.rejected_quantity !== undefined
          ? updates.rejected_quantity
          : existing.rejected_quantity;
      const nextInspected =
        updates.inspected_quantity !== undefined
          ? updates.inspected_quantity
          : existing.inspected_quantity;
      if (nextInspected !== null && nextRejected > nextInspected) {
        throw new AppError('Rejected quantity cannot exceed inspected quantity', {
          statusCode: 400,
          code: 'INVALID_QUANTITY'
        });
      }

      const nextTolMin =
        updates.tolerance_min !== undefined ? updates.tolerance_min : existing.tolerance_min;
      const nextTolMax =
        updates.tolerance_max !== undefined ? updates.tolerance_max : existing.tolerance_max;
      if (
        nextTolMin !== null &&
        nextTolMax !== null &&
        Number(nextTolMin) > Number(nextTolMax)
      ) {
        throw new AppError('Minimum tolerance cannot exceed maximum tolerance', {
          statusCode: 400,
          code: 'INVALID_MEASUREMENT'
        });
      }

      const allowedFields = [
        'customer_name',
        'supplier_name',
        'complaint_reference',
        'part_number',
        'part_description',
        'batch_number',
        'defect_category',
        'defect_description',
        'rejected_quantity',
        'inspected_quantity',
        'measurement_value',
        'measurement_unit',
        'tolerance_min',
        'tolerance_max',
        'complaint_date',
        'response_deadline',
        'severity',
        'additional_notes'
      ];

      const setClauses = [];
      const params = [];
      const changedFields = [];

      for (const field of allowedFields) {
        if (updates[field] !== undefined) {
          setClauses.push(`${field} = ?`);
          if (field === 'complaint_date') {
            params.push(toMysqlDate(updates[field]));
          } else if (field === 'response_deadline') {
            params.push(toMysqlDateTime(updates[field]));
          } else {
            params.push(updates[field]);
          }
          changedFields.push(field);
        }
      }

      if (setClauses.length === 0) {
        return existing;
      }

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query(`UPDATE cases SET ${setClauses.join(', ')} WHERE id = ?`, [
          ...params,
          id
        ]);

        await activityService.recordActivity(
          {
            caseId: id,
            actorUserId: actorUser.id,
            eventType: 'case_updated',
            description: `Updated fields: ${changedFields.join(', ')}.`,
            metadata: { changedFields }
          },
          connection
        );

        await connection.commit();
        return this.getCaseById(id, actorUser);
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async assignCase(id, assignedTo, actorUser) {
      await this.getCaseById(id, actorUser);

      let targetUser = null;
      if (assignedTo !== null) {
        const [userRows] = await db.query(
          'SELECT id, full_name, status FROM users WHERE id = ? LIMIT 1',
          [assignedTo]
        );
        targetUser = userRows[0];
        if (!targetUser || targetUser.status !== 'active') {
          throw new AppError('Assignee user not found or inactive', {
            statusCode: 400,
            code: 'INVALID_ASSIGNEE'
          });
        }
      }

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query('UPDATE cases SET assigned_to = ? WHERE id = ?', [assignedTo, id]);

        await activityService.recordActivity(
          {
            caseId: id,
            actorUserId: actorUser.id,
            eventType: 'case_assigned',
            description: targetUser
              ? `Case assigned to ${targetUser.full_name}.`
              : 'Case unassigned.',
            metadata: { assigned_to: assignedTo }
          },
          connection
        );

        await connection.commit();
        return this.getCaseById(id, actorUser);
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async updateCaseStatus(id, nextStatus, reason, actorUser) {
      const existing = await this.getCaseById(id, actorUser);

      if (nextStatus === CASE_STATUSES.CLOSED && !hasPermission(actorUser.role, PERMISSIONS.CASES_CLOSE)) {
        throw new AppError('You do not have permission to close cases', {
          statusCode: 403,
          code: 'FORBIDDEN'
        });
      }

      if (!canTransitionCaseStatus(existing.status, nextStatus)) {
        throw new AppError(
          `Invalid status transition from "${existing.status}" to "${nextStatus}"`,
          { statusCode: 400, code: 'INVALID_STATUS_TRANSITION' }
        );
      }

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query('UPDATE cases SET status = ? WHERE id = ?', [nextStatus, id]);

        await activityService.recordActivity(
          {
            caseId: id,
            actorUserId: actorUser.id,
            eventType: 'status_changed',
            description: `Status changed from ${existing.status} to ${nextStatus}${
              reason ? ` (${reason})` : ''
            }.`,
            metadata: { from: existing.status, to: nextStatus, reason: reason ?? null }
          },
          connection
        );

        await connection.commit();
        return this.getCaseById(id, actorUser);
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    }
  };
}

export default createCaseService();
