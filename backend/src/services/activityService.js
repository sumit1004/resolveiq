import crypto from 'node:crypto';
import defaultPool from '../config/database.js';

export function createActivityService(db = defaultPool) {
  return {
    async recordActivity(
      { caseId, actorUserId = null, eventType, description, metadata = null },
      executor = db
    ) {
      const id = crypto.randomUUID();
      await executor.query(
        `INSERT INTO case_activities (id, case_id, actor_user_id, event_type, description, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, caseId, actorUserId, eventType, description, metadata ? JSON.stringify(metadata) : null]
      );
      return id;
    },

    async listCaseActivities(caseId) {
      const [rows] = await db.query(
        `SELECT a.id, a.case_id, a.actor_user_id, a.event_type, a.description, a.metadata_json, a.created_at,
                u.full_name AS actor_name, u.role AS actor_role
         FROM case_activities a
         LEFT JOIN users u ON u.id = a.actor_user_id
         WHERE a.case_id = ?
         ORDER BY a.created_at DESC`,
        [caseId]
      );
      return rows;
    },

    async listRecentActivities(limit = 10, actorScopeUserId = null, organizationId = null) {
      const conditions = [];
      const params = [];
      if (organizationId) {
        conditions.push('c.organization_id = ?');
        params.push(organizationId);
      }
      if (actorScopeUserId) {
        conditions.push('(c.assigned_to = ? OR c.created_by = ?)');
        params.push(actorScopeUserId, actorScopeUserId);
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      params.push(limit);

      const [rows] = await db.query(
        `SELECT a.id, a.case_id, a.event_type, a.description, a.created_at,
                c.case_number, u.full_name AS actor_name
         FROM case_activities a
         INNER JOIN cases c ON c.id = a.case_id
         LEFT JOIN users u ON u.id = a.actor_user_id
         ${whereClause}
         ORDER BY a.created_at DESC
         LIMIT ?`,
        params
      );
      return rows;
    }
  };
}

export default createActivityService();
