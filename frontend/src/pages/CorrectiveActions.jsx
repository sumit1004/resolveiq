import { useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';
import { Drawer } from '../components/feedback/Drawer.jsx';

export function CorrectiveActions() {
  const [selectedTask, setSelectedTask] = useState(null);
  const actions = [];

  const columns = [
    { key: 'title', header: 'Action' },
    { key: 'owner_label', header: 'Owner' },
    { key: 'department', header: 'Department' },
    { key: 'priority', header: 'Priority', render: (r) => <StatusBadge status={r.priority} /> },
    { key: 'due_date', header: 'Deadline' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'evidence',
      header: 'Completion Evidence',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedTask(r)}>
          Details
        </Button>
      )
    }
  ];

  return (
    <PageContainer
      title="Corrective & Preventive Actions"
      subtitle="Assign containment, corrective, and verification tasks with proof of completion."
      breadcrumbs={[{ label: 'Overview', to: '/' }, { label: 'Corrective Actions' }]}
    >
      <DataTable
        columns={columns}
        rows={actions}
        emptyTitle="No corrective actions assigned"
        emptyDescription="Approved containment and corrective action tasks will appear here once Phase 2/3 action workflows are connected."
      />

      <Drawer
        isOpen={Boolean(selectedTask)}
        title={selectedTask?.title || 'Task Details'}
        onClose={() => setSelectedTask(null)}
      >
        <p className="form-hint">
          Task details and completion evidence upload controls will render here.
        </p>
      </Drawer>
    </PageContainer>
  );
}
