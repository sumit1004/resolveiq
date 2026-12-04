import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';

const FISHBONE_CATEGORIES = [
  'Machine',
  'Method',
  'Material',
  'Measurement',
  'Manpower',
  'Environment'
];

export function RootCause() {
  return (
    <PageContainer
      title="Root Cause Analysis"
      subtitle="Structured 5-Why, 6M Fishbone analysis, and evidence-backed hypotheses."
      breadcrumbs={[{ label: 'Overview', to: '/' }, { label: 'Root Cause' }]}
      actions={
        <div style={{ display: 'flex', gap: '8px' }}>
          <Button variant="secondary" disabled>
            Request More Evidence (Phase 3)
          </Button>
          <Button variant="primary" disabled>
            Approve Hypothesis (Phase 3)
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        <Card title="Problem Description">
          <p className="form-hint" style={{ marginBottom: 0 }}>
            No active case selected. Select a complaint to view its formal defect statement.
          </p>
        </Card>

        <Card title="5-Why Chain">
          <EmptyState
            title="5-Why analysis not started"
            description="Structured 5-Why causal steps will populate here after evidence investigation."
          />
        </Card>

        <Card title="Fishbone (6M) Diagram Area">
          <div className="fishbone-grid">
            {FISHBONE_CATEGORIES.map((category) => (
              <div
                key={category}
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px',
                  backgroundColor: 'var(--color-surface-muted)'
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: '4px' }}>{category}</div>
                <div className="form-hint">No factors recorded</div>
              </div>
            ))}
          </div>
        </Card>

        <div className="grid-2col">
          <Card title="Candidate Hypotheses">
            <EmptyState
              title="No hypotheses proposed"
              description="AI-proposed and reviewer-verified root cause hypotheses will appear here."
            />
          </Card>

          <Card title="Supporting & Missing Evidence">
            <EmptyState
              title="No evidence mapped"
              description="Supporting proof and missing evidence gaps will be listed here."
            />
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
