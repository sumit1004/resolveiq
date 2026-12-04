import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Play, RefreshCw } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { getCaseByIdRequest } from '../services/case.service.js';
import { listCaseEvidenceRequest } from '../services/evidence.service.js';
import {
  getCaseInvestigationRequest,
  runCaseInvestigationRequest,
  runFullWorkflowRequest
} from '../services/agent.service.js';
import { formatTimestamp } from '../utils/formatters.js';

export function Investigation() {
  const { caseId } = useParams();
  const { hasPermission } = useAuth();
  const { addToast } = useToast();

  const [caseRecord, setCaseRecord] = useState(null);
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [investigation, setInvestigation] = useState(null);
  const [loading, setLoading] = useState(Boolean(caseId));
  const [running, setRunning] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!caseId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [caseRes, evRes, invRes] = await Promise.all([
        getCaseByIdRequest(caseId),
        listCaseEvidenceRequest(caseId),
        getCaseInvestigationRequest(caseId)
      ]);
      setCaseRecord(caseRes.data?.case || null);
      setEvidenceFiles(evRes.data?.files || []);
      setInvestigation(invRes.data || null);
    } catch {
      setCaseRecord(null);
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleRunFullWorkflow = async () => {
    if (!caseId) return;
    setRunning(true);
    try {
      const hasPrior = (investigation?.versions?.length || 0) > 0;
      const res = await runFullWorkflowRequest(caseId, hasPrior ? 'reinvestigation' : 'initial');
      addToast({
        title: res.data?.status === 'completed' ? 'Full Investigation Complete' : 'Workflow Paused',
        message: res.message,
        variant: res.data?.status === 'completed' ? 'success' : 'warning'
      });
      await loadWorkspace();
    } catch (err) {
      addToast({
        title: 'Workflow Failed',
        message: err.message || 'Unable to execute Phase 2 workflow.',
        variant: 'error'
      });
    } finally {
      setRunning(false);
    }
  };

  const handleRunInvestigation = async () => {
    if (!caseId) return;
    setRunning(true);
    try {
      const hasPrior = (investigation?.versions?.length || 0) > 0;
      await runCaseInvestigationRequest(caseId, hasPrior ? 'reinvestigation' : 'initial');
      addToast({
        title: 'Evidence Investigation Complete',
        message: 'Findings, contradictions, and missing evidence requests have been updated.',
        variant: 'success'
      });
      await loadWorkspace();
    } catch (err) {
      addToast({
        title: 'Investigation Failed',
        message: err.message || 'Unable to run Evidence Investigator.',
        variant: 'error'
      });
    } finally {
      setRunning(false);
    }
  };

  const latestVersion = investigation?.latestVersion || null;
  const inventoryMatches = Array.isArray(latestVersion?.evidence_inventory_json)
    ? latestVersion.evidence_inventory_json
    : [];
  const contradictions = Array.isArray(latestVersion?.contradictions_json)
    ? latestVersion.contradictions_json
    : [];
  const findings = investigation?.findings || [];
  const evidenceRequests = investigation?.evidenceRequests || [];
  const versions = investigation?.versions || [];

  return (
    <PageContainer
      title={caseRecord ? `Investigation — ${caseRecord.case_number}` : 'Investigation Workspace'}
      subtitle="Evidence-led investigation timeline, traceable findings, contradictions, and missing proof."
      breadcrumbs={[
        { label: 'Overview', to: '/dashboard' },
        { label: 'Complaints', to: '/complaints' },
        { label: 'Investigation' }
      ]}
      actions={
        caseId && (
          <>
            <Button variant="secondary" onClick={loadWorkspace} disabled={loading}>
              <RefreshCw size={15} />
              <span>Refresh</span>
            </Button>
            {hasPermission('rca.view') && (
              <Link to={`/root-cause/${caseId}`} className="btn btn-secondary">
                Root Cause Analysis
              </Link>
            )}
            {hasPermission('investigation.run') && (
              <>
                <Button variant="secondary" onClick={handleRunInvestigation} disabled={running}>
                  <Play size={15} />
                  <span>
                    {running
                      ? 'Investigating...'
                      : versions.length > 0
                        ? 'Re-run Evidence Only'
                        : 'Run Evidence Only'}
                  </span>
                </Button>
                <Button variant="primary" onClick={handleRunFullWorkflow} disabled={running}>
                  <Play size={15} />
                  <span>
                    {running
                      ? 'Running...'
                      : versions.length > 0
                        ? 'Re-run Full Workflow'
                        : 'Run Full Investigation'}
                  </span>
                </Button>
              </>
            )}
          </>
        )
      }
    >
      {loading ? (
        <LoadingState message="Loading investigation workspace..." />
      ) : !caseId ? (
        <EmptyState
          title="No Case Selected"
          description="Select a complaint case from the Complaints page to open its Investigation Workspace."
          action={
            <Link to="/complaints" className="btn btn-primary">
              Browse Complaints
            </Link>
          }
        />
      ) : (
        <div className="grid-3col-workspace">
          {/* Left Column: Case Summary & Evidence Inventory */}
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
                    <dt>Status &amp; Severity</dt>
                    <dd style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                      <StatusBadge status={caseRecord.status} />
                      <StatusBadge status={caseRecord.severity} />
                    </dd>
                  </div>
                  <div>
                    <dt>Defect</dt>
                    <dd>{caseRecord.defect_description}</dd>
                  </div>
                </dl>
              ) : (
                <p className="form-hint">Case details unavailable.</p>
              )}
            </Card>

            <Card title="Evidence Inventory">
              {evidenceFiles.length === 0 ? (
                <EmptyState
                  title="No evidence attached"
                  description="Upload PDF or CSV files on the Case Details page."
                />
              ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {evidenceFiles.map((file) => {
                    const matchInfo = inventoryMatches.find((m) => m.evidenceId === file.id);
                    return (
                      <div
                        key={file.id}
                        style={{
                          border: '1px solid var(--color-border)',
                          borderRadius: 'var(--radius-md)',
                          padding: '8px 10px'
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: '13px' }}>
                          {file.original_filename}
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                          <StatusBadge status={file.processing_status} />
                          {matchInfo && (
                            <span className="form-hint">
                              Batch: {matchInfo.batchMatch} · Part: {matchInfo.partMatch}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Center Column: Findings, Contradictions & History */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <Card title={`Evidence Findings (${findings.length})`}>
              {findings.length === 0 ? (
                <EmptyState
                  title="No findings recorded yet"
                  description="Run the Evidence Investigator Agent to analyze uploaded documents."
                />
              ) : (
                <div style={{ display: 'grid', gap: '10px' }}>
                  {findings.map((f) => (
                    <div
                      key={f.id}
                      style={{
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        padding: '12px',
                        backgroundColor: 'var(--color-surface-muted)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                        <strong>{f.finding_title}</strong>
                        <StatusBadge status={f.finding_status} />
                      </div>
                      <p style={{ fontSize: '13px', marginBottom: '6px' }}>
                        {f.finding_description}
                      </p>
                      <div className="form-hint">
                        Category: {f.finding_category} · Confidence: {f.confidence} ·{' '}
                        {f.classification}
                      </div>
                      {f.sources?.length > 0 && (
                        <div className="form-hint" style={{ marginTop: '4px' }}>
                          Sources:{' '}
                          {f.sources
                            .map(
                              (s) =>
                                `${s.original_filename} (${s.reference_type}${
                                  s.reference_number ? ` ${s.reference_number}` : ''
                                })`
                            )
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title={`Contradictions (${contradictions.length})`}>
              {contradictions.length === 0 ? (
                <p className="form-hint" style={{ marginBottom: 0 }}>
                  No conflicting evidence sources detected.
                </p>
              ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {contradictions.map((c, idx) => (
                    <div key={idx} className="alert alert--error">
                      <strong>{c.description}</strong>
                      <div style={{ fontSize: '12px', marginTop: '4px' }}>
                        {c.sourceA} vs {c.sourceB} ({c.conflictingValues})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title={`Investigation History (${versions.length})`}>
              {versions.length === 0 ? (
                <p className="form-hint" style={{ marginBottom: 0 }}>
                  No investigation versions recorded yet.
                </p>
              ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {versions.map((v, idx) => (
                    <div
                      key={v.id}
                      style={{
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        padding: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>
                          Version {v.version_number} ({v.trigger_type})
                        </strong>
                        <StatusBadge status={idx === 0 ? 'active' : 'neutral'} />
                      </div>
                      <div className="form-hint">{formatTimestamp(v.created_at)}</div>
                      <p style={{ fontSize: '13px', margin: '6px 0 0' }}>{v.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Right Column: Missing Information & Evidence Requests */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <Card title={`Missing Evidence Requests (${evidenceRequests.length})`}>
              {evidenceRequests.length === 0 ? (
                <EmptyState
                  title="No open evidence requests"
                  description="Missing calibration or production documents will be listed here."
                />
              ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {evidenceRequests.map((req) => (
                    <div
                      key={req.id}
                      style={{
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        padding: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <strong style={{ fontSize: '13px' }}>{req.requested_information}</strong>
                        <StatusBadge status={req.priority} />
                      </div>
                      <div className="form-hint">{req.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
