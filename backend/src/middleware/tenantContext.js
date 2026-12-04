import defaultPool from '../config/database.js';
import { getPermissionsForRole } from '../config/permissions.js';
import { mapOrgRoleToAppRole } from '../config/plans.js';
import { AppError } from '../utils/apiResponse.js';

export function createTenantContextMiddleware(db = defaultPool) {
  return async function requireTenantContext(req, _res, next) {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', {
          statusCode: 401,
          code: 'UNAUTHORIZED'
        });
      }

      const requestedOrgId = req.headers['x-organization-id'];
      const hasExplicitHeader = typeof requestedOrgId === 'string' && requestedOrgId.trim().length > 0;

      let rows;
      if (hasExplicitHeader) {
        const [result] = await db.query(
          `SELECT m.organization_id, m.role AS org_role, m.status AS membership_status,
                  o.name AS org_name, o.slug AS org_slug, o.status AS org_status, o.plan_tier
           FROM organization_memberships m
           INNER JOIN organizations o ON o.id = m.organization_id
           WHERE m.user_id = ? AND m.organization_id = ?
           LIMIT 1`,
          [req.user.id, requestedOrgId.trim()]
        );
        rows = result;
      } else {
        const [result] = await db.query(
          `SELECT m.organization_id, m.role AS org_role, m.status AS membership_status,
                  o.name AS org_name, o.slug AS org_slug, o.status AS org_status, o.plan_tier
           FROM organization_memberships m
           INNER JOIN organizations o ON o.id = m.organization_id
           WHERE m.user_id = ? AND m.status = 'active'
           ORDER BY m.created_at ASC
           LIMIT 1`,
          [req.user.id]
        );
        rows = result;
      }

      const membership = rows[0];
      if (!membership) {
        throw new AppError('You do not belong to the requested organization', {
          statusCode: 403,
          code: 'TENANT_ACCESS_DENIED'
        });
      }

      if (membership.membership_status !== 'active') {
        throw new AppError('Organization membership is not active', {
          statusCode: 403,
          code: 'TENANT_MEMBERSHIP_INACTIVE'
        });
      }

      if (membership.org_status !== 'active') {
        throw new AppError('Organization account is suspended or closed', {
          statusCode: 403,
          code: 'TENANT_SUSPENDED'
        });
      }

      const effectiveAppRole = mapOrgRoleToAppRole(membership.org_role);
      req.tenant = {
        organizationId: membership.organization_id,
        organizationName: membership.org_name,
        organizationSlug: membership.org_slug,
        planTier: membership.plan_tier,
        orgRole: membership.org_role
      };
      req.user = {
        ...req.user,
        organizationId: membership.organization_id,
        orgRole: membership.org_role,
        role: req.user.role || effectiveAppRole,
        permissions: getPermissionsForRole(req.user.role || effectiveAppRole)
      };

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export default createTenantContextMiddleware();
