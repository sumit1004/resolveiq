import { PageContainer } from '../components/layout/PageContainer.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';

const EIGHT_D_DISCIPLINES = [
  { code: 'D0', title: 'Preparation & Emergency Response' },
  { code: 'D1', title: 'Establish the Investigation Team' },
  { code: 'D2', title: 'Describe the Problem' },
  { code: 'D3', title: 'Interim Containment Actions' },
  { code: 'D4', title: 'Root Cause & Escape Point Analysis' },
  { code: 'D5', title: 'Permanent Corrective Actions' },
  { code: 'D6', title: 'Implementation & Validation' },
  { code: 'D7', title: 'Preventive Measures' },
  { code: 'D8', title: 'Team Recognition & Closure' }
];

export function Reports() {
  return (
    <PageContainer
      title="8D Quality Reports"
      subtitle="Structured D0–D8 supplier recovery report layout with reviewer sign-off gates."
      breadcrumbs={[{ label: 'Overview', to: '/' }, { label: 'Reports' }]}
      actions={
        <Button variant="secondary" disabled>
          Export 8D Report (Phase 3)
        </Button>
      }
    >
      <div className="eightd-list">
        {EIGHT_D_DISCIPLINES.map((section) => (
          <div key={section.code} className="eightd-item">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '6px'
              }}
            >
              <h2 style={{ margin: 0, fontSize: 'var(--text-base)' }}>
                {section.code} — {section.title}
              </h2>
              <StatusBadge status="incomplete" />
            </div>
            <p className="form-hint" style={{ marginBottom: 0 }}>
              Pending case selection and verified investigation data.
            </p>
          </div>
        ))}
      </div>
    </PageContainer>
  );
}
