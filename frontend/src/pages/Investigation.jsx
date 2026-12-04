import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Tooltip } from '../components/common/Tooltip.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';
import { getCaseByIdRequest } from '../services/case.service.js';

export function Investigation() {
  const { caseId } = useParams();
  const [caseRecord, setCaseRecord] = useState(null);
  const [loading, setLoading] = useState(Boolean(caseId));

  useEffect(() => {
    if (!caseId) {
      setLoading(false);
      return;
    }
    let active = true;
    getCaseByIdRequest(caseId)
      .then((res) => {
        if (active) setCaseRecord(res.data?.case || null);
      })
      .catch(() => {
        if (active) setCaseRecord(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [caseId]);

  return (
    <PageContainer
      title={caseRecord ? `Case ${caseRecord.case_number}` : 'Investigation Workspace'}
      subtitle="Evidence-led investigation timeline, findings, and specialist orchestration."
      breadcrumbs={[
        { label: 'Overview', to: '/' },
        { label: 'Complaints', to: '/complaints' },
        { label: 'Investigation' }
      ]}
      actions={
        <Tooltip text="AI re-investigation will be enabled in Phase 3">
          <Button variant="secondary" disabled>
            Re-run Investigation (Phase 3)
          </Button>
        </Tooltip>
      }
    >
      {loading ? (
        <LoadingState message="Loading case workspace..." />
      ) : (
        <div className="grid-3col-workspace">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <Card title="Case Summary">
              {caseRecord ? (
                <dl className="profile-dl">
                  <div>
                    <dt>Part / Batch</dt>
                    <dd>
                      {caseRecord.part_number} · {caseRecord.batch_number}
                    </dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <StatusBadge status={caseRecord.status} />
                    </dd>
                  </div>
                  <div>
                    <dt>Defect</dt>
                    <dd>{caseRecord.defect_description}</dd>
                  </div>
                </dl>
              ) : (
                <p className="form-hint" style={{ marginBottom: 0 }}>
                  Select a complaint from the Complaints list or connect the Case API in Phase 2 to
                  inspect live case metadata.
                </p>
              )}
            </Card>

            <Card title="Evidence Summary">
              <EmptyState
                title="No evidence attached"
                description="Uploaded PDF/CSV files and parse status will appear here."
              />
            </Card>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <Card title="Investigation Timeline & Agent Activity">
              <EmptyState
                title="No investigation runs yet"
                description="Chronological specialist steps, tool calls, and state transitions will stream here once AI orchestration is enabled."
              />
            </Card>

            <Card title="Extracted Findings">
              <EmptyState
                title="No findings recorded"
                description="Deterministic and AI-extracted evidence findings with source references will appear here."
              />
            </Card>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <Card title="Investigation Status">
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <StatusBadge status={caseRecord?.status || 'pending'} />
              </div>
            </Card>

            <Card title="Missing Information">
              <EmptyState
                title="No open evidence requests"
                description="Missing documentation flagged during triage will be listed here."
              />
            </Card>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
