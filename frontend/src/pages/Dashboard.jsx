import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';
import { Skeleton } from '../components/feedback/Skeleton.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { getHealthStatus } from '../services/api.js';
import { getDashboardSummaryRequest } from '../services/dashboard.service.js';
import { formatTimestamp } from '../utils/formatters.js';

export function Dashboard() {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [summaryUnavailable, setSummaryUnavailable] = useState(false);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setSummaryUnavailable(false);

    const [healthResult, summaryResult] = await Promise.allSettled([
      getHealthStatus(),
      getDashboardSummaryRequest()
    ]);

    if (healthResult.status === 'fulfilled') {
      setHealth(healthResult.value.data);
    }

    if (summaryResult.status === 'fulfilled') {
      setSummary(summaryResult.value.data);
    } else {
      setSummary(null);
      setSummaryUnavailable(true);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const t = summary?.totals;
  const role = user?.role || summary?.role;

  const kpisByRole = {
    admin: [
      { label: 'Organization Status', value: summary?.organization?.status || health?.status || '—' },
      { label: 'Active Users', value: t?.activeUsers ?? '—' },
      { label: 'Active Cases', value: t?.openCases ?? '—' },
      { label: 'Plan Tier', value: summary?.organization?.plan_tier || '—' },
      { label: 'Pending Approvals', value: t?.pendingApprovals ?? '—' },
      { label: 'System Health', value: health?.database?.status || '—' }
    ],
    quality_manager: [
      { label: 'New Complaints', value: t?.newComplaints ?? '—' },
      { label: 'Active Investigations', value: t?.activeInvestigations ?? '—' },
      { label: 'Missing Evidence', value: t?.waitingForEvidence ?? '—' },
      { label: 'Pending Approvals', value: t?.pendingApprovals ?? '—' },
      { label: 'Awaiting Closure', value: t?.casesAwaitingClosure ?? '—' },
      { label: 'My Open Tasks', value: summary?.myTasks?.length ?? '—' }
    ],
    production_manager: [
      { label: 'Assigned Cases', value: t?.openCases ?? '—' },
      { label: 'Pending Actions', value: t?.pendingActions ?? '—' },
      { label: 'Overdue Actions', value: t?.overdueActions ?? '—' },
      { label: 'Evidence Requests', value: t?.evidenceRequestsOpen ?? '—' },
      { label: 'Awaiting Verification', value: t?.actionsAwaitingVerification ?? '—' },
      { label: 'My Open Tasks', value: summary?.myTasks?.length ?? '—' }
    ],
    inspection_engineer: [
      { label: 'Assigned Cases', value: t?.openCases ?? '—' },
      { label: 'Inspection Requests', value: t?.evidenceRequestsOpen ?? '—' },
      { label: 'Waiting for Evidence', value: t?.waitingForEvidence ?? '—' },
      { label: 'Evidence Failures', value: t?.evidenceFailures ?? '—' },
      { label: 'Awaiting Verification', value: t?.actionsAwaitingVerification ?? '—' },
      { label: 'My Open Tasks', value: summary?.myTasks?.length ?? '—' }
    ]
  };

  const kpis = kpisByRole[role] || kpisByRole.quality_manager;

  const recentColumns = [
    { key: 'case_number', header: 'Case #' },
    { key: 'customer_name', header: 'Customer' },
    { key: 'part_number', header: 'Part #' },
    { key: 'severity', header: 'Severity', render: (r) => <StatusBadge status={r.severity} /> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'created_at', header: 'Created', render: (r) => formatTimestamp(r.created_at) }
  ];

  return (
    <PageContainer
      title="Operations Overview"
      subtitle="Supplier quality complaints, investigation throughput, and pending governance actions."
      breadcrumbs={[{ label: 'Overview' }]}
      actions={
        <>
          <Button variant="secondary" onClick={loadDashboard} disabled={loading}>
            <RefreshCw size={15} />
            <span>Refresh</span>
          </Button>
          {hasPermission('cases.create') && (
            <Link to="/complaints/new" className="btn btn-primary">
              <Plus size={15} />
              <span>New Complaint</span>
            </Link>
          )}
        </>
      }
    >
      {summaryUnavailable && !loading && (
        <div className="alert alert--info" style={{ marginBottom: '20px' }}>
          Dashboard metrics summary is temporarily unavailable. Displaying live system health.
        </div>
      )}

      <div className="kpi-grid">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="kpi-card">
            <div className="kpi-label">{kpi.label}</div>
            {loading ? (
              <Skeleton width="64px" height="28px" />
            ) : (
              <div className="kpi-value">{kpi.value}</div>
            )}
            <div className="kpi-meta">
              {summary ? 'Live database count' : 'Awaiting dashboard API'}
            </div>
          </div>
        ))}
      </div>

      <div className="grid-2col">
        <Card title="Recent Complaints" noPadding>
          <DataTable
            columns={recentColumns}
            rows={summary?.recentCases || []}
            loading={loading}
            onRowClick={(row) => navigate(`/cases/${row.id}`)}
            emptyTitle="No recent complaints loaded"
            emptyDescription="Create a new complaint to start tracking supplier quality cases."
            emptyAction={
              hasPermission('cases.create') ? (
                <Link to="/complaints/new" className="btn btn-secondary btn-sm">
                  Open Complaint Intake
                </Link>
              ) : null
            }
          />
        </Card>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <Card title="Case Status Distribution">
            {summary?.statusDistribution?.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {summary.statusDistribution.map((item) => (
                  <div
                    key={item.status}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <StatusBadge status={item.status} />
                    <strong>{item.count}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="Status distribution unavailable"
                description="Status breakdown will populate automatically from persisted cases."
              />
            )}
          </Card>

          <Card title="My Tasks">
            {summary?.myTasks?.length ? (
              <ul style={{ margin: 0, paddingLeft: '18px' }}>
                {summary.myTasks.map((task) => (
                  <li key={task.id} style={{ marginBottom: '6px' }}>
                    <Link to={`/cases/${task.case_id}`}>{task.case_number}</Link> — {task.title}{' '}
                    (<StatusBadge status={task.execution_status} />)
                  </li>
                ))}
              </ul>
            ) : (
              <p className="form-hint" style={{ marginBottom: 0 }}>
                No open actions assigned to your user account.
              </p>
            )}
          </Card>

          <Card title="Recent Activity & System Health">
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px',
                paddingBottom: '12px',
                marginBottom: '12px',
                borderBottom: '1px solid var(--color-border)',
                fontSize: '12px',
                color: 'var(--color-text-secondary)'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                API <StatusBadge status={health?.status || 'unknown'} />
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                Database <StatusBadge status={health?.database?.status || 'unknown'} />
              </span>
            </div>
            {summary?.recentActivity?.length ? (
              <div style={{ display: 'grid', gap: '10px' }}>
                {summary.recentActivity.map((act) => (
                  <div
                    key={act.id}
                    style={{
                      paddingBottom: '10px',
                      borderBottom: '1px solid var(--color-border)',
                      fontSize: '13px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '2px' }}>
                      <Link to={`/cases/${act.case_id}`} style={{ fontWeight: 600 }}>
                        {act.case_number || 'Case'}
                      </Link>
                      <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                        {formatTimestamp(act.created_at)}
                      </span>
                    </div>
                    <div style={{ color: 'var(--color-text-primary)' }}>
                      {act.description || act.message || act.event_type}
                    </div>
                    {act.actor_name && (
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                        By {act.actor_name}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="form-hint" style={{ marginBottom: 0 }}>
                No recent activity events recorded yet.
              </p>
            )}
          </Card>

          <Card title="Quick Actions">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <Link to="/complaints" className="btn btn-secondary btn-sm">
                View All Complaints
              </Link>
              <Link to="/evidence" className="btn btn-secondary btn-sm">
                Evidence Vault
              </Link>
              <Link to="/approvals" className="btn btn-secondary btn-sm">
                Approval Center
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
