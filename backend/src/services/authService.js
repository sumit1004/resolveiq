import defaultPool from '../config/database.js';
import { getPermissionsForRole } from '../config/permissions.js';
import { AppError } from '../utils/apiResponse.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import defaultSessionService from './sessionService.js';

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    department: user.department ?? null,
    designation: user.designation ?? null,
    status: user.status,
    last_login_at: user.last_login_at ?? null,
    created_at: user.created_at ?? null,
    updated_at: user.updated_at ?? null
  };
}

export function createAuthService(db = defaultPool, sessionService = defaultSessionService) {
  return {
    async login({ email, password }) {
      const normalizedEmail = email.trim().toLowerCase();

      const [rows] = await db.query(
        `SELECT id, full_name, email, password_hash, role, department, designation, status,
                last_login_at, created_at, updated_at
         FROM users
         WHERE email = ?
         LIMIT 1`,
        [normalizedEmail]
      );

      const user = rows[0];
      if (!user) {
        throw new AppError('Invalid email or password', {
          statusCode: 401,
          code: 'INVALID_CREDENTIALS'
        });
      }

      const passwordMatches = await verifyPassword(password, user.password_hash);
      if (!passwordMatches) {
        throw new AppError('Invalid email or password', {
          statusCode: 401,
          code: 'INVALID_CREDENTIALS'
        });
      }

      if (user.status !== 'active') {
        throw new AppError('Account is inactive. Please contact your administrator.', {
          statusCode: 403,
          code: 'ACCOUNT_INACTIVE'
        });
      }

      // Always create a fresh session to prevent session fixation
      const session = await sessionService.createSession(user.id);

      await db.query('UPDATE users SET last_login_at = CURRENT_TIMESTAMP(3) WHERE id = ?', [
        user.id
      ]);

      // Opportunistic expired session cleanup
      sessionService.cleanupExpiredSessions().catch(() => {});

      const sanitized = sanitizeUser({
        ...user,
        last_login_at: new Date().toISOString()
      });

      return {
        user: sanitized,
        permissions: getPermissionsForRole(user.role),
        session
      };
    },

    async logout(sessionId) {
      if (sessionId) {
        await sessionService.revokeSessionById(sessionId);
      }
    },

    async changePassword({ userId, currentSessionId, currentPassword, newPassword }) {
      const [rows] = await db.query(
        'SELECT id, password_hash, status FROM users WHERE id = ? LIMIT 1',
        [userId]
      );
      const user = rows[0];
      if (!user || user.status !== 'active') {
        throw new AppError('User account not found or inactive', {
          statusCode: 403,
          code: 'ACCOUNT_INACTIVE'
        });
      }

      const matches = await verifyPassword(currentPassword, user.password_hash);
      if (!matches) {
        throw new AppError('Current password is incorrect', {
          statusCode: 400,
          code: 'INVALID_CURRENT_PASSWORD'
        });
      }

      if (currentPassword === newPassword) {
        throw new AppError('New password must be different from current password', {
          statusCode: 400,
          code: 'PASSWORD_UNCHANGED'
        });
      }

      const newHash = await hashPassword(newPassword);
      await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, userId]);

      // Revoke all other sessions for security
      await sessionService.revokeAllUserSessions(userId, currentSessionId);
    }
  };
}

export default createAuthService();
