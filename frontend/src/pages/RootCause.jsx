import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Play, RefreshCw } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { getCaseByIdRequest, listCasesRequest } from '../services/case.service.js';
import { listCaseEvidenceRequest } from '../services/evidence.service.js';
import {
  getCaseRcaRequest,
  getCaseRcaVersionRequest,
  runCaseRcaRequest
} from '../services/agent.service.js';
import { formatTimestamp } from '../utils/formatters.js';

const FISHBONE_CATEGORIES = ['Man', 'Machine', 'Method', 'Material', 'Measurement', 'Environment'];

function EvidenceRefList({ refs, fileNameById, label }) {
  if (!Array.isArray(refs) || refs.length === 0) return null;
  return (
    <div style={{ marginTop: '6px', fontSize: '0.85rem' }}>
      <strong>{label}:</strong>{' '}
      {refs.map((ref, idx) => {
        const fname = fileNameById.get(ref.evidenceId) || ref.evidenceId;
        const loc = ref.referenceNumber ? `${ref.referenceType} #${ref.referenceNumber}` : ref.referenceType;
        return (
          <span key={`${ref.evidenceId}-${idx}`} style={{ marginRight: '8px' }}>
            [{fname} ({loc}){ref.excerpt ? `: "${ref.excerpt}"` : ''}]
          </span>
        );
      })}
    </div>
  );
}

export function RootCause() {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { addToast } = useToast();

  const [casesList, setCasesList] = useState([]);
  const [caseRecord, setCaseRecord] = useState(null);
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [activeRca, setActiveRca] = useState(null);
  const [versions, setVersions] = useState([]);
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const fileNameById = useMemo(() => {
    const map = new Map();
    for (const f of evidenceFiles) {
      map.set(f.id, f.original_filename);
    }
    return map;
  }, [evidenceFiles]);

  const loadRcaWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!caseId) {
        const listRes = await listCasesRequest({ limit: 25, page: 1 });
        setCasesList(listRes.data?.cases || []);
        setCaseRecord(null);
        setActiveRca(null);
        setVersions([]);
        setSelectedVersion(null);
        return;
      }

      const [caseRes, evRes, rcaRes] = await Promise.all([
        getCaseByIdRequest(caseId),
        listCaseEvidenceRequest(caseId),
        getCaseRcaRequest(caseId)
      ]);
      setCaseRecord(caseRes.data?.case || null);
      setEvidenceFiles(evRes.data?.files || []);
      const latest = rcaRes.data?.latestVersion || null;
      setActiveRca(latest);
      setVersions(rcaRes.data?.versions || []);
      setSelectedVersion(latest?.versionNumber || null);
    } catch (err) {
      setError(err.message || 'Failed to load Root Cause Analysis data.');
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    loadRcaWorkspace();
  }, [loadRcaWorkspace]);

  const handleSelectVersion = async (versionNum) => {
    if (!caseId || !versionNum) return;
    setLoading(true);
    setError('');
    try {
      const res = await getCaseRcaVersionRequest(caseId, versionNum);
      setActiveRca(res.data?.version || null);
      setSelectedVersion(Number(versionNum));
    } catch (err) {
      setError(err.message || 'Unable to load selected RCA version.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunRca = async () => {
    if (!caseId) return;
    setRunning(true);
    setError('');
    try {
      const res = await runCaseRcaRequest(caseId, versions.length > 0 ? 'reinvestigation' : 'initial');
      const latest = res.data?.latestVersion || null;
      setActiveRca(latest);
      setVersions(res.data?.versions || []);
      setSelectedVersion(latest?.versionNumber || null);
      addToast({
        title: 'Root Cause Analysis Complete',
        message: `RCA v${latest?.versionNumber || 1} generated (${latest?.analysisStatus || 'completed'}).`,
        variant: latest?.analysisStatus === 'insufficient_evidence' ? 'warning' : 'success'
      });
    } catch (err) {
      setError(err.message || 'Unable to generate Root Cause Analysis.');
      addToast({
        title: 'RCA Failed',
        message: err.message || 'Unable to generate Root Cause Analysis.',
        variant: 'error'
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <PageContainer
      title={caseRecord ? `Root Cause Analysis — ${caseRecord.case_number}` : 'Root Cause Analysis'}
      subtitle="Evidence-grounded Five Whys, 6M Fishbone, and Occurrence vs Escape cause candidates."
      breadcrumbs={[
        { label: 'Overview', to: '/' },
        { label: 'Complaints', to: '/complaints' },
        { label: 'Root Cause' }
      ]}
      actions={
        caseId && (
          <>
            <Button variant="secondary" onClick={loadRcaWorkspace} disabled={loading || running}>
              <RefreshCw size={15} />
              <span>Refresh</span>
            </Button>
            <Link to={`/investigations/${caseId}`} className="btn btn-secondary">
              Back to Investigation
            </Link>
            {hasPermission('investigation.run') && (
              <Button variant="primary" onClick={handleRunRca} disabled={running}>
                <Play size={15} />
                <span>
                  {running ? 'Analyzing...' : versions.length > 0 ? 'Re-run RCA' : 'Generate RCA'}
                </span>
              </Button>
            )}
          </>
        )
      }
    >
      {loading ? (
        <LoadingState message="Loading Root Cause Analysis workspace..." />
      ) : !caseId ? (
        <Card title="Select a Case for Root Cause Analysis">
          {casesList.length === 0 ? (
            <EmptyState
              title="No complaint cases available"
              description="Create a complaint case and upload evidence before running Root Cause Analysis."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <p className="form-hint" style={{ marginBottom: 0 }}>
                Select a complaint case to inspect or generate its Five Whys, 6M Fishbone, and Occurrence vs Escape RCA.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {casesList.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)'
                    }}
                  >
                    <div>
                      <strong>{c.case_number}</strong> — {c.part_number} ({c.batch_number || 'No batch'})
                      <div className="form-hint" style={{ marginBottom: 0 }}>
                        {c.defect_description}
                      </div>
                    </div>
                    <Button variant="secondary" onClick={() => navigate(`/root-cause/${c.id}`)}>
                      Open RCA
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      ) : error ? (
        <Card title="Root Cause Analysis Error">
          <p style={{ color: 'var(--color-danger)', marginBottom: '12px' }}>{error}</p>
          <Button variant="secondary" onClick={loadRcaWorkspace}>
            Retry
          </Button>
        </Card>
      ) : !activeRca ? (
        <Card title="No RCA Generated Yet">
          <EmptyState
            title="Root Cause Analysis has not been run for this case"
            description="Run Root Cause Analysis to generate evidence-grounded Five Whys, 6M Fishbone, and separated Occurrence vs Escape cause candidates."
          />
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {activeRca.analysisStatus === 'insufficient_evidence' && (
            <Card>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--color-warning)' }}>
                <AlertTriangle size={18} />
                <strong>
                  Insufficient Evidence: Available records do not support a confirmed root cause. Missing evidence is listed below.
                </strong>
              </div>
            </Card>
          )}

          <Card
            title={`RCA Overview (v${activeRca.versionNumber})`}
            actions={
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <StatusBadge status={activeRca.analysisStatus} />
                <StatusBadge status={activeRca.overallConfidence} />
                {versions.length > 1 && (
                  <select
                    className="form-control"
                    aria-label="Select RCA version"
                    value={selectedVersion || ''}
                    onChange={(e) => handleSelectVersion(e.target.value)}
                    style={{ width: 'auto' }}
                  >
                    {versions.map((v) => (
                      <option key={v.id} value={v.versionNumber}>
                        v{v.versionNumber} ({v.triggerType})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            }
          >
            <p style={{ marginBottom: '8px' }}>
              <strong>Problem Statement:</strong> {activeRca.problemStatement}
            </p>
            <p style={{ marginBottom: '12px' }}>{activeRca.summary}</p>

            <div className="grid-2col">
              <div>
                <strong>Observed Facts</strong>
                {activeRca.observedFacts.length === 0 ? (
                  <p className="form-hint">None recorded</p>
                ) : (
                  <ul style={{ marginTop: '6px', paddingLeft: '18px' }}>
                    {activeRca.observedFacts.map((fact, idx) => (
                      <li key={idx}>{fact}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <strong>Assumptions &amp; Hypotheses (Not Confirmed)</strong>
                {activeRca.assumptions.length === 0 ? (
                  <p className="form-hint">None recorded</p>
                ) : (
                  <ul style={{ marginTop: '6px', paddingLeft: '18px' }}>
                    {activeRca.assumptions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {activeRca.missingInformation.length > 0 && (
              <div style={{ marginTop: '12px' }}>
                <strong>Missing Evidence &amp; Investigation Questions</strong>
                <ul style={{ marginTop: '6px', paddingLeft: '18px' }}>
                  {activeRca.missingInformation.map((gap, idx) => (
                    <li key={idx}>{gap}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card title="Five Whys Chain">
            {activeRca.fiveWhys.length === 0 ? (
              <EmptyState
                title="Incomplete / Empty Five Whys Chain"
                description="Evidence was insufficient to construct causal Why levels without fabrication."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {activeRca.fiveWhys.map((why) => (
                  <div
                    key={why.id}
                    style={{
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <strong>
                        {why.pathLabel} — Why {why.sequenceNumber}: {why.question}
                      </strong>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <StatusBadge status={why.status} />
                        <StatusBadge status={why.confidence} />
                      </div>
                    </div>
                    <p style={{ marginTop: '6px', marginBottom: '4px' }}>
                      <strong>Proposed Answer:</strong>{' '}
                      {why.proposedAnswer || 'Unanswered (insufficient evidence — chain stopped)'}
                      {why.isHypothesis ? ' [Hypothesis]' : ''}
                    </p>
                    <p className="form-hint" style={{ marginBottom: '4px' }}>
                      {why.explanation}
                    </p>
                    <EvidenceRefList refs={why.supportingEvidence} fileNameById={fileNameById} label="Supporting" />
                    <EvidenceRefList refs={why.contradictingEvidence} fileNameById={fileNameById} label="Contradicting" />
                    {why.missingInformation?.length > 0 && (
                      <div style={{ marginTop: '6px', fontSize: '0.85rem' }}>
                        <strong>Missing Info:</strong> {why.missingInformation.join('; ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Fishbone (6M) Analysis">
            <div className="fishbone-grid">
              {FISHBONE_CATEGORIES.map((category) => {
                const causes = activeRca.fishbone?.[category] || [];
                return (
                  <div
                    key={category}
                    style={{
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      backgroundColor: 'var(--color-surface-muted)'
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: '8px' }}>{category}</div>
                    {causes.length === 0 ? (
                      <div className="form-hint">No candidate causes identified</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {causes.map((cause) => (
                          <div
                            key={cause.id}
                            style={{
                              backgroundColor: 'var(--color-surface)',
                              border: '1px solid var(--color-border)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '8px'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                              <strong>{cause.causeDescription}</strong>
                              <StatusBadge status={cause.validationStatus} />
                            </div>
                            <p className="form-hint" style={{ margin: '4px 0' }}>
                              {cause.reasoning} ({cause.isDirectEvidence ? 'Direct evidence' : 'Inferred/Hypothesis'}, confidence: {cause.confidence})
                            </p>
                            <EvidenceRefList refs={cause.supportingEvidence} fileNameById={fileNameById} label="Supporting" />
                            <EvidenceRefList refs={cause.contradictingEvidence} fileNameById={fileNameById} label="Contradicting" />
                            {cause.requiredAdditionalEvidence?.length > 0 && (
                              <div style={{ marginTop: '4px', fontSize: '0.8rem' }}>
                                <strong>Required Evidence:</strong> {cause.requiredAdditionalEvidence.join('; ')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="grid-2col">
            <Card title="Occurrence Cause Candidates (Production)">
              {activeRca.occurrenceCauses.length === 0 ? (
                <EmptyState
                  title="No occurrence causes identified"
                  description="Insufficient evidence to propose production occurrence causes."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {activeRca.occurrenceCauses.map((cand) => (
                    <div
                      key={cand.id}
                      style={{
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        padding: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <strong>{cand.title}</strong>
                        <StatusBadge status={cand.validationStatus} />
                      </div>
                      <p style={{ margin: '6px 0' }}>{cand.description}</p>
                      <p className="form-hint" style={{ marginBottom: '4px' }}>
                        {cand.reasoning} ({cand.groundingType}, confidence: {cand.confidence})
                      </p>
                      <EvidenceRefList refs={cand.supportingEvidence} fileNameById={fileNameById} label="Supporting" />
                      <EvidenceRefList refs={cand.contradictingEvidence} fileNameById={fileNameById} label="Contradicting" />
                      {cand.evidenceGaps?.length > 0 && (
                        <div style={{ marginTop: '4px', fontSize: '0.85rem' }}>
                          <strong>Evidence Gaps:</strong> {cand.evidenceGaps.join('; ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Escape / Detection Cause Candidates (QC)">
              {activeRca.escapeCauses.length === 0 ? (
                <EmptyState
                  title="No escape causes identified"
                  description="Insufficient evidence to propose inspection/detection escape causes."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {activeRca.escapeCauses.map((cand) => (
                    <div
                      key={cand.id}
                      style={{
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        padding: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <strong>{cand.title}</strong>
                        <StatusBadge status={cand.validationStatus} />
                      </div>
                      <p style={{ margin: '6px 0' }}>{cand.description}</p>
                      <p className="form-hint" style={{ marginBottom: '4px' }}>
                        {cand.reasoning} ({cand.groundingType}, confidence: {cand.confidence})
                      </p>
                      <EvidenceRefList refs={cand.supportingEvidence} fileNameById={fileNameById} label="Supporting" />
                      <EvidenceRefList refs={cand.contradictingEvidence} fileNameById={fileNameById} label="Contradicting" />
                      {cand.evidenceGaps?.length > 0 && (
                        <div style={{ marginTop: '4px', fontSize: '0.85rem' }}>
                          <strong>Evidence Gaps:</strong> {cand.evidenceGaps.join('; ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card title="Historical RCA Versions">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {versions.map((v) => (
                <div
                  key={v.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 12px',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)'
                  }}
                >
                  <div>
                    <strong>v{v.versionNumber}</strong> — {v.triggerType} ({v.analysisStatus}, confidence: {v.overallConfidence})
                    <div className="form-hint" style={{ marginBottom: 0 }}>
                      {formatTimestamp(v.createdAt)}
                    </div>
                  </div>
                  <Button
                    variant={selectedVersion === v.versionNumber ? 'primary' : 'secondary'}
                    onClick={() => handleSelectVersion(v.versionNumber)}
                  >
                    {selectedVersion === v.versionNumber ? 'Viewing' : 'View Version'}
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </PageContainer>
  );
}
