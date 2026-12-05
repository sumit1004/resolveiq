import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import defaultEmailService from './emailService.js';

export function createNotificationService(db = defaultPool, { emailService = defaultEmailService } = {}) {
  return {
    async notifyUser({
      organizationId,
      userId,
      caseId = null,
      notificationType,
      title,
      body,
      actionUrl = null,
      idempotencyKey = null
    }) {
      if (!organizationId || !userId || !notificationType || !title) {
        return { created: false };
      }

      try {
        const [res] = await db.query(
          `INSERT IGNORE INTO notifications (
            id, organization_id, user_id, case_id, notification_type, title, body, action_url, idempotency_key
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            organizationId,
            userId,
            caseId,
            notificationType,
            String(title).slice(0, 200),
            String(body || '').slice(0, 500),
            actionUrl,
            idempotencyKey
          ]
        );
        const created = res.affectedRows > 0;
        if (created && emailService?.isConfigured?.()) {
          db.query('SELECT email, full_name FROM users WHERE id = ? LIMIT 1', [userId])
            .then(([userRows]) => {
              const recipient = userRows?.[0];
              if (recipient?.email) {
                return emailService.sendNotificationEmail({
                  to: recipient.email,
                  recipientName: recipient.full_name,
                  title,
                  body,
                  actionUrl
                });
              }
              return null;
            })
            .catch(() => {});
        }
        return { created };
      } catch {
        return { created: false };
      }
    },

    async notifyQualityManagers({
      organizationId,
      caseId = null,
      notificationType,
      title,
      body,
      actionUrl = null,
      idempotencyPrefix = null
    }) {
      try {
        const [qmRows] = await db.query(
          `SELECT u.id
           FROM users u
           LEFT JOIN organization_memberships m ON m.user_id = u.id AND m.organization_id = ?
           WHERE u.status = 'active'
             AND (u.role = 'quality_manager' OR m.role = 'quality_manager')`,
          [organizationId]
        );
        for (const row of qmRows) {
          await this.notifyUser({
            organizationId,
            userId: row.id,
            caseId,
            notificationType,
            title,
            body,
            actionUrl,
            idempotencyKey: idempotencyPrefix ? `${idempotencyPrefix}:${row.id}` : null
          });
        }
      } catch {
        // Non-fatal in minimal test DBs
      }
    },

    async listUserNotifications(userId, organizationId = null, { unreadOnly = false, limit = 50 } = {}) {
      const conditions = ['n.user_id = ?'];
      const params = [userId];
      if (organizationId) {
        conditions.push('n.organization_id = ?');
        params.push(organizationId);
      }
      if (unreadOnly) {
        conditions.push('n.read_at IS NULL');
      }
      params.push(limit);

      const [rows] = await db.query(
        `SELECT n.id, n.case_id, n.notification_type, n.title, n.body, n.action_url, n.read_at, n.created_at,
                c.case_number
         FROM notifications n
         LEFT JOIN cases c ON c.id = n.case_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY n.created_at DESC
         LIMIT ?`,
        params
      );
      return rows;
    },

    async markNotificationRead(notificationId, userId) {
      await db.query(
        `UPDATE notifications SET read_at = CURRENT_TIMESTAMP(3)
         WHERE id = ? AND user_id = ? AND read_at IS NULL`,
        [notificationId, userId]
      );
      return { read: true };
    },

    async markAllRead(userId, organizationId = null) {
      if (organizationId) {
        await db.query(
          `UPDATE notifications SET read_at = CURRENT_TIMESTAMP(3)
           WHERE user_id = ? AND organization_id = ? AND read_at IS NULL`,
          [userId, organizationId]
        );
      } else {
        await db.query(
          `UPDATE notifications SET read_at = CURRENT_TIMESTAMP(3)
           WHERE user_id = ? AND read_at IS NULL`,
          [userId]
        );
      }
      return { markedAll: true };
    }
  };
}

export default createNotificationService();
