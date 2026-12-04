import { useCallback, useEffect, useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { useToast } from '../hooks/useToast.js';
import {
  cancelSubscriptionRequest,
  getSubscriptionOverviewRequest,
  initiatePlanChangeRequest
} from '../services/organization.service.js';

export function Billing() {
  const { addToast } = useToast();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getSubscriptionOverviewRequest();
      setOverview(res.data);
    } catch (err) {
      addToast({ title: 'Unable to load billing', message: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const handlePlanSelect = async (tier) => {
    try {
      const res = await initiatePlanChangeRequest(tier);
      addToast({
        title: `Plan Change (${tier})`,
        message: res.data?.message || 'Checkout initiated.',
        variant: 'info'
      });
    } catch (err) {
      addToast({ title: 'Plan change failed', message: err.message, variant: 'error' });
    }
  };

  return (
    <PageContainer
      title="Subscription & Usage"
      subtitle="Current plan entitlements, metered usage, and billing status."
      breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Billing' }]}
    >
      {loading ? (
        <p>Loading subscription details...</p>
      ) : (
        <>
          <div className="grid-2" style={{ gap: '20px', marginBottom: '20px' }}>
            <Card title="Current Subscription">
              <p>
                <strong>Plan:</strong> {overview?.currentPlan?.displayName} (
                {overview?.currentPlan?.monthlyPriceInr
                  ? `₹${overview.currentPlan.monthlyPriceInr}/mo hypothesis`
                  : 'Custom'}
                )
              </p>
              <p>
                <strong>Subscription Status:</strong>{' '}
                <StatusBadge status={overview?.subscription?.status || 'trialing'} />
              </p>
              <p>
                <strong>Gateway Status:</strong> <code>{overview?.paymentGatewayStatus}</code>
              </p>
              {overview?.subscription?.cancel_at_period_end ? (
                <p>Scheduled to cancel at end of current period.</p>
              ) : (
                <Button
                  variant="secondary"
                  onClick={async () => {
                    await cancelSubscriptionRequest();
                    addToast({ title: 'Cancellation scheduled', variant: 'info' });
                    loadBilling();
                  }}
                >
                  Cancel at Period End
                </Button>
              )}
            </Card>

            <Card title={`Monthly Usage (${overview?.usage?.periodYm || ''})`}>
              <ul>
                <li>
                  Active Users: {overview?.usage?.usage?.activeUsers ?? 0} /{' '}
                  {overview?.currentPlan?.limits?.activeUsers ?? 'Unlimited'}
                </li>
                <li>
                  Monthly Cases: {overview?.usage?.usage?.monthlyCases ?? 0} /{' '}
                  {overview?.currentPlan?.limits?.monthlyCases ?? 'Unlimited'}
                </li>
                <li>
                  AI Runs: {overview?.usage?.usage?.monthlyAiRuns ?? 0} /{' '}
                  {overview?.currentPlan?.limits?.monthlyAiRuns ?? 'Unlimited'}
                </li>
                <li>
                  Report Exports: {overview?.usage?.usage?.monthlyExports ?? 0} /{' '}
                  {overview?.currentPlan?.limits?.monthlyExports ?? 'Unlimited'}
                </li>
              </ul>
            </Card>
          </div>

          <Card title="Available Plans (Pricing Hypotheses)">
            <div className="kpi-grid">
              {(overview?.availablePlans || []).map((plan) => (
                <div key={plan.tier} className="kpi-card">
                  <div className="kpi-card__label">{plan.displayName}</div>
                  <div className="kpi-card__value">
                    {plan.monthlyPriceInr ? `₹${plan.monthlyPriceInr}/mo` : 'Custom'}
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => handlePlanSelect(plan.tier)}
                    disabled={overview?.currentPlan?.tier === plan.tier}
                  >
                    {overview?.currentPlan?.tier === plan.tier ? 'Current Plan' : 'Select Plan'}
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Billing History" style={{ marginTop: '20px' }}>
            {overview?.billingHistory?.length ? (
              <ul>
                {overview.billingHistory.map((ev) => (
                  <li key={ev.id}>
                    {ev.event_type} — ₹{ev.amount_inr} ({ev.status})
                  </li>
                ))}
              </ul>
            ) : (
              <p>No payment transactions recorded.</p>
            )}
          </Card>
        </>
      )}
    </PageContainer>
  );
}
