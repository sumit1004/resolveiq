import {
  getPermissionsForRole,
  hasAnyPermission,
  hasPermission,
  ROLES
} from '../config/permissions.js';
import defaultSessionService from '../services/sessionService.js';
import { sanitizeUser } from '../services/authService.js';
import { AppError } from '../utils/apiResponse.js';
import { clearAuthCookies, parseCookies, SESSION_COOKIE_NAME } from '../utils/cookies.js';

export function createAuthMiddleware(sessionService = defaultSessionService) {
  async function requireAuth(req, res, next) {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];

      if (!rawToken) {
        throw new AppError('Authentication required', {
          statusCode: 401,
          code: 'UNAUTHORIZED'
        });
      }

      const result = await sessionService.findActiveSessionByToken(rawToken);
      if (!result || result.expiredOrRevoked) {
        clearAuthCookies(res);
        throw new AppError('Session is invalid or has expired', {
          statusCode: 401,
          code: 'SESSION_EXPIRED'
        });
      }

      if (result.user.status !== 'active') {
        clearAuthCookies(res);
        throw new AppError('Account is inactive', {
          statusCode: 403,
          code: 'ACCOUNT_INACTIVE'
        });
      }

      // Refresh last_activity_at asynchronously without blocking request
      sessionService.touchSessionActivity(result.session.id).catch(() => {});

      req.session = result.session;
      req.user = {
        ...sanitizeUser(result.user),
        permissions: getPermissionsForRole(result.user.role)
      };

      next();
    } catch (error) {
      next(error);
    }
  }

  async function optionalAuth(req, res, next) {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];

      if (!rawToken) {
        req.session = null;
        req.user = null;
        return next();
      }

      const result = await sessionService.findActiveSessionByToken(rawToken);
      if (!result || result.expiredOrRevoked || result.user.status !== 'active') {
        if (result && (result.expiredOrRevoked || result.user.status !== 'active')) {
          clearAuthCookies(res);
        }
        req.session = null;
        req.user = null;
        return next();
      }

      sessionService.touchSessionActivity(result.session.id).catch(() => {});

      req.session = result.session;
      req.user = {
        ...sanitizeUser(result.user),
        permissions: getPermissionsForRole(result.user.role)
      };

      return next();
    } catch {
      req.session = null;
      req.user = null;
      return next();
    }
  }

  function requirePermission(permission) {
    return (req, _res, next) => {
      if (!req.user) {
        return next(
          new AppError('Authentication required', {
            statusCode: 401,
            code: 'UNAUTHORIZED'
          })
        );
      }

      if (!hasPermission(req.user.role, permission)) {
        return next(
          new AppError('You do not have permission to perform this action', {
            statusCode: 403,
            code: 'FORBIDDEN'
          })
        );
      }

      return next();
    };
  }

  function requireAnyPermission(permissions = []) {
    return (req, _res, next) => {
      if (!req.user) {
        return next(
          new AppError('Authentication required', {
            statusCode: 401,
            code: 'UNAUTHORIZED'
          })
        );
      }

      if (!hasAnyPermission(req.user.role, permissions)) {
        return next(
          new AppError('You do not have permission to perform this action', {
            statusCode: 403,
            code: 'FORBIDDEN'
          })
        );
      }

      return next();
    };
  }

  function requireRole(...allowedRoles) {
    return (req, _res, next) => {
      if (!req.user) {
        return next(
          new AppError('Authentication required', {
            statusCode: 401,
            code: 'UNAUTHORIZED'
          })
        );
      }

      if (!allowedRoles.includes(req.user.role)) {
        return next(
          new AppError('You do not have the required role to access this resource', {
            statusCode: 403,
            code: 'FORBIDDEN'
          })
        );
      }

      return next();
    };
  }

  /**
   * Case-level authorization foundation for Phase 1C+.
   * Admins and Quality Managers can access all cases; Production Managers and
   * Inspection Engineers can access cases assigned to them or created by them.
   */
  function canAccessCase(user, caseRecord) {
    if (!user || !caseRecord) return false;
    if (user.role === ROLES.ADMIN || user.role === ROLES.QUALITY_MANAGER) {
      return true;
    }
    return caseRecord.assigned_to === user.id || caseRecord.created_by === user.id;
  }

  return {
    requireAuth,
    optionalAuth,
    requirePermission,
    requireAnyPermission,
    requireRole,
    canAccessCase
  };
}

const defaultAuthMiddleware = createAuthMiddleware();
export const {
  requireAuth,
  optionalAuth,
  requirePermission,
  requireAnyPermission,
  requireRole,
  canAccessCase
} = defaultAuthMiddleware;
