import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { getPlanDefinition, PLAN_CATALOG } from '../config/plans.js';
import { AppError } from '../utils/apiResponse.js';

export function verifyRazorpaySignature({ rawBody, signature, webhookSecret }) {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const incomingBuf = Buffer.from(String(signature), 'utf8');
  if (expectedBuf.length !== incomingBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, incomingBuf);
}

export function createBillingService(db = defaultPool) {
  return {
    async getSubscriptionOverview(organizationId) {
      const [subRows] = await db.query(
        `SELECT * FROM organization_subscriptions WHERE organization_id = ? LIMIT 1`,
        [organizationId]
      );
      const [events] = await db.query(
        `SELECT id, event_type, amount_inr, currency, status, receipt_ref, created_at
         FROM billing_events
         WHERE organization_id = ?
         ORDER BY created_at DESC
         LIMIT 25`,
        [organizationId]
      );

      const sub = subRows[0] || {
        organization_id: organizationId,
        plan_tier: 'starter',
        status: 'trialing',
        provider: 'manual'
      };

      const razorpayConfigured = Boolean(
        process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
      );

      return {
        subscription: sub,
        currentPlan: getPlanDefinition(sub.plan_tier),
        availablePlans: Object.values(PLAN_CATALOG),
        paymentGatewayStatus: razorpayConfigured ? 'configured' : 'pending_credentials',
        billingHistory: events
      };
    },

    async initiatePlanChange({ organizationId, planTier }) {
      const plan = PLAN_CATALOG[planTier];
      if (!plan) {
        throw new AppError('Invalid plan tier requested', { statusCode: 400, code: 'INVALID_PLAN' });
      }

      const razorpayConfigured = Boolean(
        process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
      );

      if (!razorpayConfigured) {
        return {
          mode: 'pending_gateway_configuration',
          organizationId,
          requestedPlan: plan,
          message:
            'Live Razorpay credentials are not configured. Plan upgrade requires server-side payment gateway verification.'
        };
      }

      return {
        mode: 'checkout_ready',
        organizationId,
        requestedPlan: plan,
        provider: 'razorpay'
      };
    },

    async processWebhookEvent({ rawBody, signature, payload, webhookSecret }) {
      if (!verifyRazorpaySignature({ rawBody, signature, webhookSecret })) {
        throw new AppError('Invalid webhook signature', {
          statusCode: 401,
          code: 'INVALID_WEBHOOK_SIGNATURE'
        });
      }

      const providerEventId = payload?.eventId || payload?.id;
      const organizationId = payload?.organizationId;
      const eventType = payload?.eventType || 'subscription.charged';
      const planTier = payload?.planTier || 'growth';
      const amountInr = Number(payload?.amountInr || 0);

      if (!providerEventId || !organizationId) {
        throw new AppError('Invalid webhook payload', {
          statusCode: 400,
          code: 'INVALID_WEBHOOK_PAYLOAD'
        });
      }

      const [insertRes] = await db.query(
        `INSERT IGNORE INTO billing_events (id, organization_id, provider_event_id, event_type, amount_inr, currency, status, receipt_ref, payload_json)
         VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?)`,
        [
          crypto.randomUUID(),
          organizationId,
          providerEventId,
          eventType,
          amountInr,
          payload?.status || 'processed',
          payload?.receiptRef || null,
          JSON.stringify({ eventType, planTier, amountInr })
        ]
      );

      if (insertRes.affectedRows === 0) {
        return { processed: true, duplicate: true };
      }

      const nextStatusMap = {
        'subscription.activated': 'active',
        'subscription.charged': 'active',
        'payment.failed': 'past_due',
        'subscription.cancelled': 'cancelled'
      };
      const nextSubStatus = nextStatusMap[eventType] || 'active';

      await db.query(
        `UPDATE organization_subscriptions
         SET status = ?, plan_tier = ?
         WHERE organization_id = ?`,
        [nextSubStatus, planTier, organizationId]
      );
      if (nextSubStatus === 'active') {
        await db.query(`UPDATE organizations SET plan_tier = ? WHERE id = ?`, [
          planTier,
          organizationId
        ]);
      }

      return { processed: true, duplicate: false, status: nextSubStatus };
    },

    async cancelSubscription(organizationId) {
      await db.query(
        `UPDATE organization_subscriptions SET cancel_at_period_end = 1 WHERE organization_id = ?`,
        [organizationId]
      );
      return { cancelAtPeriodEnd: true };
    }
  };
}

export default createBillingService();
