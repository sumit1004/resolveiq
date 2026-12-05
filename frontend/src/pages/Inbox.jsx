import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, RefreshCw } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import {
  listNotificationsRequest,
  markAllNotificationsReadRequest,
  markNotificationReadRequest
} from '../services/v2.service.js';
import { formatTimestamp } from '../utils/formatters.js';

export function Inbox() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listNotificationsRequest();
      setNotifications(res.data?.notifications || []);
    } catch (err) {
      setError(err.message || 'Unable to load inbox notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  return (
    <PageContainer
      title="Inbox"
      subtitle="Actionable updates from complaint intake, agent runs, evidence requests, and approval gates."
      breadcrumbs={[{ label: 'Inbox' }]}
      actions={
        <div style={{ display: 'flex', gap: '8px' }}>
          <Button variant="secondary" onClick={loadInbox} disabled={loading}>
            <RefreshCw size={15} strokeWidth={1.5} />
            <span>Refresh</span>
          </Button>
          {unreadCount > 0 && (
            <Button
              variant="secondary"
              onClick={async () => {
                await markAllNotificationsReadRequest();
                loadInbox();
              }}
            >
              <CheckCheck size={15} strokeWidth={1.5} />
              <span>Mark all read</span>
            </Button>
          )}
        </div>
      }
    >
      {error && <div className="alert alert--error" style={{ marginBottom: '16px' }}>{error}</div>}
      <Card title={`Notifications (${unreadCount} unread)`}>
        {loading ? (
          <LoadingState message="Loading inbox..." />
        ) : notifications.length === 0 ? (
          <EmptyState
            title="Your inbox is clear"
            description="New complaints, missing evidence requests, approval requests, and agent alerts appear here."
          />
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {notifications.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px 16px',
                  backgroundColor: item.read_at ? 'var(--color-surface)' : 'var(--color-surface-muted)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong>{item.title}</strong>
                    <StatusBadge status={item.read_at ? 'closed' : 'new'} />
                    {item.case_number && (
                      <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                        {item.case_number}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    {formatTimestamp(item.created_at)}
                  </span>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                  {item.body}
                </p>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {item.action_url && (
                    <Link to={item.action_url} className="btn btn-primary btn-sm">
                      Open Case
                    </Link>
                  )}
                  {!item.read_at && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        await markNotificationReadRequest(item.id);
                        loadInbox();
                      }}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </PageContainer>
  );
}
