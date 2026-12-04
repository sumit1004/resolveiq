import { useCallback, useEffect, useState } from 'react';
import { PageContainer } from '../components/PageContainer.jsx';
import { Button } from '../components/Button.jsx';
import { Modal } from '../components/Modal.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { ErrorState } from '../components/ErrorState.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Input } from '../components/Input.jsx';
import { getHealthStatus } from '../services/apiClient.js';
import { useToast } from '../hooks/useToast.js';
import { formatTimestamp } from '../utils/formatters.js';

export function HomePage() {
  const { addToast } = useToast();
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getHealthStatus();
      setHealth(response.data);
    } catch (err) {
      setError(err.message || 'Unable to reach backend health endpoint.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  return (
    <PageContainer
      title="ResolveIQ Foundation"
      subtitle="Phase 1A project shell, backend connectivity, and UI component primitives."
      actions={
        <>
          <Button variant="secondary" onClick={loadHealth} disabled={loading}>
            Refresh Health
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setIsModalOpen(true);
            }}
          >
            Test Modal & Toast
          </Button>
        </>
      }
    >
      <div className="grid-cards">
        <div className="card">
          <h2>Backend Health Status</h2>
          {loading ? (
            <LoadingState message="Checking /api/health..." />
          ) : error ? (
            <ErrorState title="Backend Unreachable" message={error} onRetry={loadHealth} />
          ) : health ? (
            <div>
              <p style={{ marginBottom: '8px' }}>
                <span
                  className={`badge ${
                    health.status === 'ok' ? 'badge--success' : 'badge--warning'
                  }`}
                >
                  Server: {health.status}
                </span>{' '}
                <span
                  className={`badge ${
                    health.database?.status === 'connected' ? 'badge--success' : 'badge--danger'
                  }`}
                >
                  Database: {health.database?.status || 'unknown'}
                </span>
              </p>
              <p className="form-hint" style={{ marginBottom: '4px' }}>
                Environment: <strong>{health.environment}</strong>
              </p>
              <p className="form-hint" style={{ marginBottom: 0 }}>
                Last checked: {formatTimestamp(health.timestamp)}
              </p>
            </div>
          ) : null}
        </div>

        <div className="card">
          <h2>Planned AI Specialist Architecture</h2>
          <p className="form-hint">
            Agent execution tables (<code>agent_runs</code>, <code>agent_logs</code>) and backend
            orchestrator placeholders are ready for later phases:
          </p>
          <ul style={{ paddingLeft: '18px', marginBottom: 0 }}>
            <li>Intake &amp; Triage Agent</li>
            <li>Evidence Investigator Agent</li>
            <li>Root Cause &amp; Action Planner Agent</li>
            <li>Execution &amp; Compliance Agent</li>
          </ul>
        </div>
      </div>

      <EmptyState
        title="Case Workspace Coming in Phase 1B"
        description="Complaint intake, evidence uploads, and 8D investigation workflows will be implemented in subsequent phases."
      />

      <Modal
        isOpen={isModalOpen}
        title="Foundation Modal Check"
        onClose={() => setIsModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setIsModalOpen(false);
                addToast({
                  title: 'Foundation Verified',
                  message: 'Modal and Toast notification primitives are working.',
                  variant: 'success'
                });
              }}
            >
              Trigger Toast
            </Button>
          </>
        }
      >
        <Input
          label="Sample Controlled Input"
          name="sampleInput"
          placeholder="e.g. MB-204"
          hint="Global form controls, labels, and focus states are configured."
        />
      </Modal>
    </PageContainer>
  );
}
