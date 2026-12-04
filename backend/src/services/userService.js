import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { ROLES, VALID_ROLES } from '../config/permissions.js';
import { AppError } from '../utils/apiResponse.js';
import { hashPassword } from '../utils/password.js';
import { sanitizeUser } from './authService.js';
import defaultSessionService from './sessionService.js';

const USER_SELECT_COLUMNS =
  'id, full_name, email, role, department, designation, status, last_login_at, created_at, updated_at';

export function createUserService(db = defaultPool, sessionService = defaultSessionService) {
  return {
    async listUsers({ status, role, search } = {}) {
      const conditions = [];
      const params = [];

      if (status) {
        conditions.push('status = ?');
        params.push(status);
      }

      if (role) {
        conditions.push('role = ?');
        params.push(role);
      }

      if (search) {
        conditions.push('(full_name LIKE ? OR email LIKE ? OR department LIKE ?)');
        const like = `%${search.trim()}%`;
        params.push(like, like, like);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const [rows] = await db.query(
        `SELECT ${USER_SELECT_COLUMNS}
         FROM users
         ${whereClause}
         ORDER BY created_at DESC`,
        params
      );

      return rows.map(sanitizeUser);
    },

    async listAssignableUsers() {
      const [rows] = await db.query(
        `SELECT id, full_name, role, department
         FROM users
         WHERE status = 'active'
         ORDER BY full_name ASC`
      );
      return rows;
    },

    async getUserById(id) {
      const [rows] = await db.query(
        `SELECT ${USER_SELECT_COLUMNS} FROM users WHERE id = ? LIMIT 1`,
        [id]
      );
      const user = rows[0];
      if (!user) {
        throw new AppError('User not found', {
          statusCode: 404,
          code: 'USER_NOT_FOUND'
        });
      }
      return sanitizeUser(user);
    },

    async createUser({ full_name, email, password, role, department = null, designation = null }) {
      const normalizedEmail = email.trim().toLowerCase();

      if (!VALID_ROLES.includes(role)) {
        throw new AppError('Invalid role specified', {
          statusCode: 400,
          code: 'INVALID_ROLE'
        });
      }

      const [existing] = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [
        normalizedEmail
      ]);
      if (existing.length > 0) {
        throw new AppError('A user with this email already exists', {
          statusCode: 409,
          code: 'DUPLICATE_EMAIL'
        });
      }

      const id = crypto.randomUUID();
      const passwordHash = await hashPassword(password);

      await db.query(
        `INSERT INTO users (id, full_name, email, password_hash, role, department, designation, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
        [id, full_name.trim(), normalizedEmail, passwordHash, role, department, designation]
      );

      return this.getUserById(id);
    },

    async updateUser(id, updates, actorUser) {
      const existing = await this.getUserById(id);

      // Prevent non-admins from escalating or changing roles
      if (updates.role !== undefined) {
        if (actorUser.role !== ROLES.ADMIN) {
          throw new AppError('Only administrators can change user roles', {
            statusCode: 403,
            code: 'PRIVILEGE_ESCALATION_DENIED'
          });
        }
        if (!VALID_ROLES.includes(updates.role)) {
          throw new AppError('Invalid role specified', {
            statusCode: 400,
            code: 'INVALID_ROLE'
          });
        }
        if (actorUser.id === id && updates.role !== ROLES.ADMIN) {
          throw new AppError('Administrators cannot demote their own role', {
            statusCode: 400,
            code: 'SELF_DEMOTION_FORBIDDEN'
          });
        }
      }

      const nextEmail = updates.email ? updates.email.trim().toLowerCase() : existing.email;
      if (nextEmail !== existing.email) {
        const [dup] = await db.query('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1', [
          nextEmail,
          id
        ]);
        if (dup.length > 0) {
          throw new AppError('A user with this email already exists', {
            statusCode: 409,
            code: 'DUPLICATE_EMAIL'
          });
        }
      }

      const fields = [];
      const params = [];

      if (updates.full_name !== undefined) {
        fields.push('full_name = ?');
        params.push(updates.full_name.trim());
      }
      if (updates.email !== undefined) {
        fields.push('email = ?');
        params.push(nextEmail);
      }
      if (updates.role !== undefined) {
        fields.push('role = ?');
        params.push(updates.role);
      }
      if (updates.department !== undefined) {
        fields.push('department = ?');
        params.push(updates.department);
      }
      if (updates.designation !== undefined) {
        fields.push('designation = ?');
        params.push(updates.designation);
      }

      if (fields.length === 0) {
        return existing;
      }

      params.push(id);
      await db.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);

      return this.getUserById(id);
    },

    async updateUserStatus(id, status, actorUser) {
      await this.getUserById(id);

      if (actorUser.id === id && status !== 'active') {
        throw new AppError('You cannot deactivate or suspend your own account', {
          statusCode: 400,
          code: 'SELF_DEACTIVATION_FORBIDDEN'
        });
      }

      await db.query('UPDATE users SET status = ? WHERE id = ?', [status, id]);

      if (status !== 'active') {
        await sessionService.revokeAllUserSessions(id);
      }

      return this.getUserById(id);
    },

    async deactivateUser(id, actorUser) {
      // Safe archival/deactivation policy: preserve audit trail & historical records
      return this.updateUserStatus(id, 'inactive', actorUser);
    }
  };
}

export default createUserService();
