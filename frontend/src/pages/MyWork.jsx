import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { getMyWorkRequest } from '../services/v2.service.js';
import { formatTimestamp } from '../utils/formatters.js';

export function MyWork() {
  const { user, hasPermission } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadWork = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getMyWorkRequest();
      setTasks(res.data?.tasks || []);
    } catch (err) {
      setError(err.message || 'Unable to load your work queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWork();
  }, [loadWork]);

  return (
    <PageContainer
      title="My Work"
      subtitle="Decisions, assigned actions, and evidence requests waiting on you."
      breadcrumbs={[{ label: 'My Work' }]}
      actions={
        <div style={{ display: 'flex', gap: '8px' }}>
          <Button variant="secondary" onClick={loadWork} disabled={loading}>
            <RefreshCw size={15} strokeWidth={1.5} />
            <span>Refresh</span>
          </Button>
          {hasPermission('cases.create') && (
            <Link to="/complaints/new" className="btn btn-primary">
              <Plus size={15} strokeWidth={1.5} />
              <span>Register Complaint</span>
            </Link>
          )}
        </div>
      }
    >
      {error && <div className="alert alert--error" style={{ marginBottom: '16px' }}>{error}</div>}

      <Card title={`Action Queue (${tasks.length})`}>
        {loading ? (
          <LoadingState message="Loading your assigned work..." />
        ) : tasks.length === 0 ? (
          <EmptyState
            title="No pending work assigned to you"
            description={
              user?.role === 'admin'
                ? 'Organization settings, users, and billing are healthy. Check All Cases or Organization if needed.'
                : 'ResolveIQ is coordinating active cases. You will be notified in Inbox when human review or action is required.'
            }
            action={
              <Link to="/complaints" className="btn btn-secondary">
                Browse All Cases
              </Link>
            }
          />
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {tasks.map((task) => (
              <div
                key={task.id}
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px',
                  backgroundColor: 'var(--color-surface)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '16px',
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ minWidth: '240px', flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                    <strong>{task.title}</strong>
                    {task.caseNumber && <code>{task.caseNumber}</code>}
                    <StatusBadge status={task.status} />
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>
                    {task.reason}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                    {task.evidenceRequired && <span>Required evidence: {task.evidenceRequired}</span>}
                    {task.dueDate && <span>Due: {formatTimestamp(task.dueDate)}</span>}
                  </div>
                </div>
                <Link to={task.actionUrl} className="btn btn-primary">
                  {task.actionLabel}
                </Link>
              </div>
            ))}
          </div>
        )}
      </Card>
    </PageContainer>
  );
}
