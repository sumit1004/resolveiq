import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { SESSION_TTL_MS, generateOpaqueToken, hashToken } from '../utils/cookies.js';

export function createSessionService(db = defaultPool) {
  return {
    async createSession(userId, ttlMs = SESSION_TTL_MS) {
      const id = crypto.randomUUID();
      const sessionToken = generateOpaqueToken(32);
      const csrfToken = generateOpaqueToken(32);
      const sessionTokenHash = hashToken(sessionToken);
      const csrfTokenHash = hashToken(csrfToken);
      const expiresAt = new Date(Date.now() + ttlMs);

      await db.query(
        `INSERT INTO sessions (id, user_id, session_token_hash, csrf_token_hash, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
        [id, userId, sessionTokenHash, csrfTokenHash, expiresAt]
      );

      return {
        sessionId: id,
        sessionToken,
        csrfToken,
        expiresAt
      };
    },

    async findActiveSessionByToken(rawToken) {
      if (!rawToken || typeof rawToken !== 'string') {
        return null;
      }

      const tokenHash = hashToken(rawToken);
      const [rows] = await db.query(
        `SELECT
           s.id AS session_id,
           s.user_id,
           s.csrf_token_hash,
           s.expires_at,
           s.revoked_at,
           s.last_activity_at,
           u.id AS u_id,
           u.full_name,
           u.email,
           u.role,
           u.department,
           u.designation,
           u.status,
           u.last_login_at,
           u.created_at,
           u.updated_at
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.session_token_hash = ?
         LIMIT 1`,
        [tokenHash]
      );

      const row = rows[0];
      if (!row) {
        return null;
      }

      if (row.revoked_at !== null) {
        return { expiredOrRevoked: true, reason: 'revoked' };
      }

      const expiresAtMs = new Date(row.expires_at).getTime();
      if (Number.isNaN(expiresAtMs) || expiresAtMs <= Date.now()) {
        return { expiredOrRevoked: true, reason: 'expired' };
      }

      return {
        expiredOrRevoked: false,
        session: {
          id: row.session_id,
          userId: row.user_id,
          csrfTokenHash: row.csrf_token_hash,
          expiresAt: row.expires_at,
          lastActivityAt: row.last_activity_at
        },
        user: {
          id: row.u_id,
          full_name: row.full_name,
          email: row.email,
          role: row.role,
          department: row.department,
          designation: row.designation,
          status: row.status,
          last_login_at: row.last_login_at,
          created_at: row.created_at,
          updated_at: row.updated_at
        }
      };
    },

    async touchSessionActivity(sessionId) {
      await db.query(
        'UPDATE sessions SET last_activity_at = CURRENT_TIMESTAMP(3) WHERE id = ?',
        [sessionId]
      );
    },

    async revokeSessionById(sessionId) {
      await db.query(
        'UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE id = ? AND revoked_at IS NULL',
        [sessionId]
      );
    },

    async revokeAllUserSessions(userId, exceptSessionId = null) {
      if (exceptSessionId) {
        await db.query(
          'UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE user_id = ? AND id <> ? AND revoked_at IS NULL',
          [userId, exceptSessionId]
        );
      } else {
        await db.query(
          'UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE user_id = ? AND revoked_at IS NULL',
          [userId]
        );
      }
    },

    async cleanupExpiredSessions() {
      const [result] = await db.query(
        `DELETE FROM sessions
         WHERE expires_at < DATE_SUB(CURRENT_TIMESTAMP(3), INTERVAL 1 DAY)
            OR (revoked_at IS NOT NULL AND revoked_at < DATE_SUB(CURRENT_TIMESTAMP(3), INTERVAL 7 DAY))`
      );
      return result?.affectedRows || 0;
    }
  };
}

export default createSessionService();
