import { Router } from 'express';
import { requireAuth as defaultRequireAuth } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import defaultRequireTenantContext from '../middleware/tenantContext.js';
import defaultBillingService from '../services/billingService.js';
import defaultEntitlementService from '../services/entitlementService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createBillingRoutes({
  billingService = defaultBillingService,
  entitlementService = defaultEntitlementService,
  requireAuth = defaultRequireAuth,
  requireTenantContext = defaultRequireTenantContext
} = {}) {
  const router = Router();

  router.post('/webhooks/razorpay', async (req, res, next) => {
    try {
      const signature = req.headers['x-razorpay-signature'];
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
      const rawBody = JSON.stringify(req.body || {});
      const result = await billingService.processWebhookEvent({
        rawBody,
        signature,
        payload: req.body,
        webhookSecret
      });
      return sendSuccess(res, { data: result });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/subscription', requireAuth, requireTenantContext, async (req, res, next) => {
    try {
      const [overview, usage] = await Promise.all([
        billingService.getSubscriptionOverview(req.tenant.organizationId),
        entitlementService.getUsageSummary(req.tenant.organizationId)
      ]);
      return sendSuccess(res, { data: { ...overview, usage } });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/checkout', requireAuth, requireTenantContext, requireCsrf, async (req, res, next) => {
    try {
      const result = await billingService.initiatePlanChange({
        organizationId: req.tenant.organizationId,
        planTier: req.body?.planTier
      });
      return sendSuccess(res, { data: result });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/cancel', requireAuth, requireTenantContext, requireCsrf, async (req, res, next) => {
    try {
      const result = await billingService.cancelSubscription(req.tenant.organizationId);
      return sendSuccess(res, { data: result });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export default createBillingRoutes();
