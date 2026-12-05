import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { getPortalStatusRequest } from '../services/v2.service.js';
import { formatTimestamp } from '../utils/formatters.js';

export function CustomerStatus() {
  const { token } = useParams();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getPortalStatusRequest(token)
      .then((res) => setComplaint(res.data?.complaint))
      .catch((err) => setError(err.message || 'Complaint status link is invalid or expired.'))
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--color-bg)', padding: '32px 16px' }}>
      <div style={{ maxWidth: '640px', margin: '0 auto' }}>
        <Card title="Customer Complaint Status">
          {loading ? (
            <LoadingState message="Checking complaint status..." />
          ) : error ? (
            <div className="alert alert--error">{error}</div>
          ) : (
            <div style={{ display: 'grid', gap: '10px', fontSize: '14px' }}>
              <div><strong>Supplier:</strong> {complaint.organizationName}</div>
              <div><strong>Reference:</strong> <code>{complaint.caseNumber}</code></div>
              <div><strong>Part / Batch:</strong> {complaint.partNumber} · {complaint.batchNumber}</div>
              <div><strong>Current Status:</strong> <StatusBadge status={complaint.statusCode} /> ({complaint.statusLabel})</div>
              <div><strong>Submitted:</strong> {formatTimestamp(complaint.submittedAt)}</div>
              <div><strong>Last Updated:</strong> {formatTimestamp(complaint.lastUpdatedAt)}</div>
            </div>
          )}
          <div style={{ marginTop: '16px' }}>
            <Link to="/" className="btn btn-secondary btn-sm">Back to ResolveIQ</Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
