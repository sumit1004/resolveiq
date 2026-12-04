import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';
import { Drawer } from '../components/feedback/Drawer.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { getAgentRunLogsRequest, listAgentRunsRequest } from '../services/agent.service.js';
import { formatTimestamp } from '../utils/formatters.js';

export function AgentActivity() {
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedRun, setSelectedRun] = useState(null);
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listAgentRunsRequest();
      setRuns(res.data?.runs || []);
    } catch (err) {
      setError(err.message || 'Unable to load agent runs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  const inspectRun = async (run) => {
    setSelectedRun(run);
    setLogs([]);
    setLogsLoading(true);
    try {
      const res = await getAgentRunLogsRequest(run.id);
      setLogs(res.data?.logs || []);
    } catch {
      setLogs([]);
    } finally {
      setLogsLoading(false);
    }
  };

  const columns = [
    { key: 'agent_name', header: 'Agent' },
    {
      key: 'case_number',
      header: 'Case #',
      render: (r) => <Link to={`/cases/${r.case_id}`}>{r.case_number}</Link>
    },
    { key: 'run_type', header: 'Trigger', render: (r) => r.run_type || 'manual' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'retry_count', header: 'Retries', render: (r) => r.retry_count ?? 0 },
    {
      key: 'review_gate',
      header: 'Governance',
      render: (r) =>
        r.status === 'completed'
          ? 'Human review pending/gated'
          : r.status === 'failed'
          ? 'Failed'
          : r.status
    },
    { key: 'model_name', header: 'Model', render: (r) => r.model_name || '—' },
    { key: 'tool_calls_count', header: 'Tools' },
    {
      key: 'tokens',
      header: 'Tokens (In/Out)',
      render: (r) =>
        r.input_tokens !== null ? `${r.input_tokens} / ${r.output_tokens ?? 0}` : '—'
    },
    {
      key: 'estimated_cost',
      header: 'Est. Cost',
      render: (r) =>
        r.estimated_cost !== null && r.estimated_cost !== undefined
          ? `$${Number(r.estimated_cost).toFixed(6)}`
          : '—'
    },
    { key: 'started_at', header: 'Started', render: (r) => formatTimestamp(r.started_at) },
    {
      key: 'details',
      header: 'Details',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => inspectRun(r)}>
          Inspect
        </Button>
      )
    }
  ];

  return (
    <PageContainer
      title="Agent Activity & Audit Logs"
      subtitle="Trace specialist runs, allowlisted tool invocations, token usage, and execution errors."
      breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Agent Activity' }]}
      actions={
        <Button variant="secondary" onClick={loadRuns} disabled={loading}>
          <RefreshCw size={15} />
          <span>Refresh</span>
        </Button>
      }
    >
      <DataTable
        columns={columns}
        rows={runs}
        loading={loading}
        error={error}
        onRetry={loadRuns}
        emptyTitle="No agent runs recorded"
        emptyDescription="Run Intake & Triage from any Case Details page to view execution traces here."
      />

      <Drawer
        isOpen={Boolean(selectedRun)}
        title={selectedRun ? `${selectedRun.agent_name} · ${selectedRun.case_number}` : 'Run Details'}
        onClose={() => setSelectedRun(null)}
      >
        {selectedRun && (() => {
          let parsedSummary = null;
          try {
            parsedSummary =
              typeof selectedRun.summary_json === 'string'
                ? JSON.parse(selectedRun.summary_json)
                : selectedRun.summary_json;
          } catch {
            parsedSummary = null;
          }
          const lastStep = logs.length > 0 ? logs[logs.length - 1] : null;
          return (
            <div
              style={{
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                padding: '12px',
                marginBottom: '12px',
                backgroundColor: 'var(--color-surface-muted)',
                fontSize: '13px'
              }}
            >
              <div><strong>Case:</strong> {selectedRun.case_number}</div>
              <div><strong>Trigger:</strong> {selectedRun.run_type || 'manual'}</div>
              <div><strong>Status:</strong> {selectedRun.status} (Retries: {selectedRun.retry_count ?? 0})</div>
              <div><strong>Last Completed Step:</strong> {lastStep ? `${lastStep.event_type}${lastStep.tool_name ? ` (${lastStep.tool_name})` : ''}` : 'None recorded'}</div>
              {parsedSummary?.findingsCount !== undefined && (
                <div><strong>Findings Created:</strong> {parsedSummary.findingsCount}</div>
              )}
              {parsedSummary?.evidenceCount !== undefined && (
                <div><strong>Evidence Analysed:</strong> {parsedSummary.evidenceCount}</div>
              )}
              {Array.isArray(parsedSummary?.missingInformation) && parsedSummary.missingInformation.length > 0 && (
                <div><strong>Missing Evidence:</strong> {parsedSummary.missingInformation.join('; ')}</div>
              )}
              <div>
                <strong>Human Review:</strong>{' '}
                {selectedRun.status === 'completed'
                  ? 'Required before CAPA approval or case closure'
                  : 'N/A (run not completed)'}
              </div>
            </div>
          );
        })()}
        {selectedRun?.error_message && (
          <div className="alert alert--error" style={{ marginBottom: '12px' }}>
            {selectedRun.error_code ? `[${selectedRun.error_code}] ` : ''}
            {selectedRun.error_message}
          </div>
        )}
        {logsLoading ? (
          <LoadingState message="Loading execution logs..." />
        ) : logs.length === 0 ? (
          <p className="form-hint">No logs recorded for this run.</p>
        ) : (
          <div style={{ display: 'grid', gap: '8px' }}>
            {logs.map((log) => (
              <div
                key={log.id}
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px',
                  backgroundColor: 'var(--color-surface-muted)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <strong style={{ fontSize: '12px' }}>
                    {log.event_type}
                    {log.tool_name ? ` (${log.tool_name})` : ''}
                  </strong>
                  <StatusBadge status={log.status} />
                </div>
                <div className="form-hint">{log.message}</div>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </PageContainer>
  );
}
