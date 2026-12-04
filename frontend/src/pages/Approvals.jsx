import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { listCasesRequest } from '../services/case.service.js';
import { listCasePendingApprovalsRequest } from '../services/agent.service.js';
import { formatTimestamp } from '../utils/formatters.js';

export function Approvals() {
  const navigate = useNavigate();
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadPending = useCallback(async () => {
    setLoading(true);
    try {
      const casesRes = await listCasesRequest({ limit: 25, page: 1 });
      const cases = casesRes.data?.cases || [];
      const rows = [];
      for (const c of cases) {
        try {
          const pendRes = await listCasePendingApprovalsRequest(c.id);
          for (const plan of pendRes.data?.pendingPlans || []) {
            rows.push({
              id: plan.id,
              case_id: c.id,
              case_number: c.case_number,
              approval_type: `Action Plan v${plan.currentVersionNumber} (RCA v${plan.rcaVersionNumber})`,
              requester: c.part_number,
              created_at: formatTimestamp(plan.updatedAt || plan.createdAt),
              status: plan.planStatus
            });
          }
        } catch {
          // Skip cases without accessible pending plans
        }
      }
      setApprovals(rows);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const columns = [
    { key: 'approval_type', header: 'Approval Type' },
    { key: 'case_number', header: 'Related Case' },
    { key: 'requester', header: 'Part' },
    { key: 'created_at', header: 'Updated' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'details',
      header: 'Review',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => navigate(`/actions/${r.case_id}`)}>
          Open Review
        </Button>
      )
    }
  ];

  return (
    <PageContainer
      title="Approval Center"
      subtitle="Human-in-the-loop governance for corrective & preventive action plans."
      breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Approvals' }]}
    >
      {loading ? (
        <LoadingState message="Loading pending approvals..." />
      ) : (
        <DataTable
          columns={columns}
          rows={approvals}
          emptyTitle="No pending approvals"
          emptyDescription="Action plans submitted for human sign-off will appear here."
        />
      )}
    </PageContainer>
  );
}
