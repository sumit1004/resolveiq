import { Router } from 'express';
import { requireAuth as defaultRequireAuth } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import defaultRequireTenantContext from '../middleware/tenantContext.js';
import defaultOrganizationService from '../services/organizationService.js';
import defaultEntitlementService from '../services/entitlementService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createOrganizationRoutes({
  organizationService = defaultOrganizationService,
  entitlementService = defaultEntitlementService,
  requireAuth = defaultRequireAuth,
  requireTenantContext = defaultRequireTenantContext
} = {}) {
  const router = Router();

  router.get('/my', requireAuth, async (req, res, next) => {
    try {
      const organizations = await organizationService.listUserOrganizations(req.user.id);
      return sendSuccess(res, { data: { organizations } });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      const organization = await organizationService.createOrganization(req.body || {}, req.user);
      return sendSuccess(res, { statusCode: 201, data: { organization } });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/invitations/accept', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      const result = await organizationService.acceptInvitation({
        token: req.body?.token,
        user: req.user
      });
      return sendSuccess(res, { data: result });
    } catch (err) {
      return next(err);
    }
  });

  // Platform super-admin listing (metadata + subscription status only, never customer evidence)
  router.get('/platform/all', requireAuth, async (req, res, next) => {
    try {
      const organizations = await organizationService.listAllOrganizationsPlatform(req.user);
      return sendSuccess(res, { data: { organizations } });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/platform/:orgId/status', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      const organization = await organizationService.setOrganizationStatus(
        req.params.orgId,
        req.body?.status,
        req.user
      );
      return sendSuccess(res, { data: { organization } });
    } catch (err) {
      return next(err);
    }
  });

  // Tenant-scoped endpoints below
  router.get('/current', requireAuth, requireTenantContext, async (req, res, next) => {
    try {
      const [organization, usage] = await Promise.all([
        organizationService.getOrganization(req.tenant.organizationId),
        entitlementService.getUsageSummary(req.tenant.organizationId)
      ]);
      return sendSuccess(res, { data: { organization, tenant: req.tenant, usage } });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/current', requireAuth, requireTenantContext, requireCsrf, async (req, res, next) => {
    try {
      const organization = await organizationService.updateOrganization(
        req.tenant.organizationId,
        req.body || {},
        req.tenant.orgRole
      );
      return sendSuccess(res, { data: { organization } });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/current/members', requireAuth, requireTenantContext, async (req, res, next) => {
    try {
      const members = await organizationService.listMembers(req.tenant.organizationId);
      const invitations = await organizationService.listInvitations(req.tenant.organizationId);
      return sendSuccess(res, { data: { members, invitations } });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/current/invitations', requireAuth, requireTenantContext, requireCsrf, async (req, res, next) => {
    try {
      const result = await organizationService.inviteMember(
        req.tenant.organizationId,
        req.body || {},
        req.user,
        req.tenant.orgRole
      );
      return sendSuccess(res, { statusCode: 201, data: result });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/current/invitations/:invitationId', requireAuth, requireTenantContext, requireCsrf, async (req, res, next) => {
    try {
      const result = await organizationService.revokeInvitation(
        req.tenant.organizationId,
        req.params.invitationId,
        req.tenant.orgRole
      );
      return sendSuccess(res, { data: result });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/current/members/:userId/role', requireAuth, requireTenantContext, requireCsrf, async (req, res, next) => {
    try {
      const result = await organizationService.updateMemberRole(
        req.tenant.organizationId,
        req.params.userId,
        req.body?.role,
        req.tenant.orgRole
      );
      return sendSuccess(res, { data: result });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/current/members/:userId', requireAuth, requireTenantContext, requireCsrf, async (req, res, next) => {
    try {
      const result = await organizationService.removeMember(
        req.tenant.organizationId,
        req.params.userId,
        req.tenant.orgRole
      );
      return sendSuccess(res, { data: result });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/current/export', requireAuth, requireTenantContext, async (req, res, next) => {
    try {
      const exportData = await organizationService.exportOrganizationMetadata(
        req.tenant.organizationId
      );
      return sendSuccess(res, { data: exportData });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export default createOrganizationRoutes();
