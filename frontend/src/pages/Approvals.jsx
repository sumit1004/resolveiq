import { useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';
import { Drawer } from '../components/feedback/Drawer.jsx';

export function Approvals() {
  const [selectedApproval, setSelectedApproval] = useState(null);
  const approvals = [];

  const columns = [
    { key: 'approval_type', header: 'Approval Type' },
    { key: 'case_number', header: 'Related Case' },
    { key: 'requester', header: 'Requester' },
    { key: 'created_at', header: 'Date' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'details',
      header: 'Details',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedApproval(r)}>
          Review
        </Button>
      )
    }
  ];

  return (
    <PageContainer
      title="Approval Center"
      subtitle="Human-in-the-loop governance for root causes, containment, corrective actions, and 8D closure."
      breadcrumbs={[{ label: 'Overview', to: '/' }, { label: 'Approvals' }]}
    >
      <DataTable
        columns={columns}
        rows={approvals}
        emptyTitle="No pending approvals"
        emptyDescription="Items requiring human reviewer sign-off will appear here when workflow approvals are triggered."
      />

      <Drawer
        isOpen={Boolean(selectedApproval)}
        title="Approval Review"
        onClose={() => setSelectedApproval(null)}
      >
        <p className="form-hint">Approval decision controls and audit comments will appear here.</p>
      </Drawer>
    </PageContainer>
  );
}
