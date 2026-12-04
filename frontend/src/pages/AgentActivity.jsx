import { useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';
import { Drawer } from '../components/feedback/Drawer.jsx';

export function AgentActivity() {
  const [selectedRun, setSelectedRun] = useState(null);
  const runs = [];

  const columns = [
    { key: 'agent_name', header: 'Agent Name' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'started_at', header: 'Started At' },
    { key: 'completed_at', header: 'Completed At' },
    { key: 'tool_calls', header: 'Tool Calls' },
    {
      key: 'details',
      header: 'Details',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedRun(r)}>
          Inspect
        </Button>
      )
    }
  ];

  return (
    <PageContainer
      title="Agent Activity & Audit Logs"
      subtitle="Trace specialist runs, allowlisted tool invocations, and execution errors."
      breadcrumbs={[{ label: 'Overview', to: '/' }, { label: 'Agent Activity' }]}
    >
      <DataTable
        columns={columns}
        rows={runs}
        emptyTitle="No agent runs recorded"
        emptyDescription="AI specialist execution logs from agent_runs and agent_logs will appear here in Phase 3."
      />

      <Drawer
        isOpen={Boolean(selectedRun)}
        title="Agent Run Details"
        onClose={() => setSelectedRun(null)}
      >
        <p className="form-hint">Tool call inputs, outputs, and error traces will display here.</p>
      </Drawer>
    </PageContainer>
  );
}
