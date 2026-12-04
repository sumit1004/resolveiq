import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Play, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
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
  getCaseRcaValidationRequest,
  getCaseRcaVersionRequest,
  reviewCaseRcaCauseRequest,
  runCaseRcaRequest,
  validateCaseRcaVersionRequest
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

function CandidateCard({
  cand,
  aiValidation,
  humanReviewsForCandidate,
  fileNameById,
  canReview,
  justificationValue,
  onJustificationChange,
  onSubmitReview,
  reviewSubmittingId
}) {
  const latestHumanReview = humanReviewsForCandidate[0] || null;
  const isSubmitting = reviewSubmittingId === cand.id;

  return (
    <div
      style={{
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-md)',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
        <div>
          <strong>{cand.title}</strong>
          <div className="form-hint" style={{ marginBottom: 0 }}>
            Track: {cand.causeTrack === 'occurrence' ? 'Occurrence (Production)' : 'Escape (QC / Detection)'} · Grounding: {cand.groundingType}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <StatusBadge status={aiValidation ? aiValidation.validationStatus : cand.validationStatus} />
          <StatusBadge status={aiValidation ? aiValidation.confidence : cand.confidence} />
          {latestHumanReview && <StatusBadge status={latestHumanReview.decision} />}
        </div>
      </div>

      <p style={{ margin: 0 }}>{cand.description}</p>
      <p className="form-hint" style={{ margin: 0 }}>
        {cand.reasoning}
      </p>

      <EvidenceRefList refs={cand.supportingEvidence} fileNameById={fileNameById} label="RCA Supporting" />
      <EvidenceRefList refs={cand.contradictingEvidence} fileNameById={fileNameById} label="RCA Contradicting" />

      {aiValidation && (
        <div
          style={{
            backgroundColor: 'var(--color-surface-muted)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            padding: '10px',
            fontSize: '0.88rem'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
            <strong>AI Validation Assessment (Advisory — Not Human Verified)</strong>
            <span>Coverage: {aiValidation.evidenceCoverage}</span>
          </div>
          <p style={{ margin: '4px 0' }}>{aiValidation.validationReasoning}</p>
          <p style={{ margin: '4px 0' }}>
            <strong>Confidence Calibration ({aiValidation.confidence}):</strong> {aiValidation.confidenceReasoning}
          </p>
          <p style={{ margin: '4px 0' }}>
            <strong>Counts:</strong> {aiValidation.supportingEvidenceCount} supporting · {aiValidation.contradictingEvidenceCount} contradicting · {aiValidation.missingEvidenceCount} missing
          </p>
          <p style={{ margin: '4px 0' }}>
            <strong>Major Uncertainty:</strong> {aiValidation.majorUncertainty}
          </p>
          <EvidenceRefList refs={aiValidation.supportingEvidence} fileNameById={fileNameById} label="Validated Supporting" />
          <EvidenceRefList refs={aiValidation.contradictingEvidence} fileNameById={fileNameById} label="Validated Contradicting" />
          {aiValidation.missingEvidence?.length > 0 && (
            <div style={{ marginTop: '4px' }}>
              <strong>Missing Evidence:</strong> {aiValidation.missingEvidence.join('; ')}
            </div>
          )}
          {aiValidation.requiredInvestigation?.length > 0 && (
            <div style={{ marginTop: '4px' }}>
              <strong>Required Investigation:</strong> {aiValidation.requiredInvestigation.join('; ')}
            </div>
          )}
        </div>
      )}

      {cand.evidenceGaps?.length > 0 && !aiValidation && (
        <div style={{ fontSize: '0.85rem' }}>
          <strong>Evidence Gaps:</strong> {cand.evidenceGaps.join('; ')}
        </div>
      )}

      <div
        style={{
          borderTop: '1px solid var(--color-border)',
          paddingTop: '8px',
          fontSize: '0.88rem'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <strong>Human Review Status:</strong>
          <span>
            {latestHumanReview
              ? `${latestHumanReview.decision} by ${latestHumanReview.reviewerName || 'Quality Manager'} (${formatTimestamp(latestHumanReview.reviewedAt)})`
              : 'Pending Quality Manager Review'}
          </span>
        </div>

        {humanReviewsForCandidate.length > 0 && (
          <ul style={{ margin: '4px 0 8px 0', paddingLeft: '18px' }}>
            {humanReviewsForCandidate.map((rev) => (
              <li key={rev.id}>
                <strong>{rev.decision}</strong> — {rev.justification} ({rev.reviewerName || rev.reviewedBy}, {formatTimestamp(rev.reviewedAt)})
              </li>
            ))}
          </ul>
        )}

        {canReview && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
            <textarea
              className="form-control"
              rows={2}
              placeholder="Mandatory justification (min 10 characters) before verifying or rejecting this cause..."
              value={justificationValue}
              onChange={(e) => onJustificationChange(cand.id, e.target.value)}
              disabled={isSubmitting}
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button
                variant="primary"
                disabled={isSubmitting || (justificationValue || '').trim().length < 10}
                onClick={() => onSubmitReview(cand.id, 'human_verified')}
              >
                <CheckCircle2 size={14} />
                <span>{isSubmitting ? 'Saving...' : 'Mark Human Verified'}</span>
              </Button>
              <Button
                variant="danger"
                disabled={isSubmitting || (justificationValue || '').trim().length < 10}
                onClick={() => onSubmitReview(cand.id, 'human_rejected')}
              >
                <XCircle size={14} />
                <span>{isSubmitting ? 'Saving...' : 'Mark Human Rejected'}</span>
              </Button>
            </div>
          </div>
        )}
      </div>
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
  const [validationState, setValidationState] = useState(null);
  const [justifications, setJustifications] = useState({});
  const [reviewSubmittingId, setReviewSubmittingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState('');

  const fileNameById = useMemo(() => {
    const map = new Map();
    for (const f of evidenceFiles) {
      map.set(f.id, f.original_filename);
    }
    return map;
  }, [evidenceFiles]);

  const loadValidationForVersion = useCallback(async (targetCaseId, versionNum) => {
    if (!targetCaseId || !versionNum) {
      setValidationState(null);
      return;
    }
    try {
      const valRes = await getCaseRcaValidationRequest(targetCaseId, versionNum);
      setValidationState(valRes.data || null);
    } catch {
      setValidationState(null);
    }
  }, []);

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
        setValidationState(null);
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
      if (latest?.versionNumber) {
        await loadValidationForVersion(caseId, latest.versionNumber);
      } else {
        setValidationState(null);
      }
    } catch (err) {
      setError(err.message || 'Failed to load Root Cause Analysis data.');
    } finally {
      setLoading(false);
    }
  }, [caseId, loadValidationForVersion]);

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
      await loadValidationForVersion(caseId, Number(versionNum));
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
      if (latest?.versionNumber) {
        await loadValidationForVersion(caseId, latest.versionNumber);
      }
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

  const handleRunValidation = async () => {
    if (!caseId || !activeRca?.versionNumber) return;
    setValidating(true);
    setError('');
    try {
      const hasPrev = (validationState?.validationVersions?.length || 0) > 0;
      const res = await validateCaseRcaVersionRequest(
        caseId,
        activeRca.versionNumber,
        hasPrev ? 'reinvestigation' : 'initial'
      );
      setValidationState(res.data || null);
      addToast({
        title: 'RCA Validation Complete',
        message: `Validation v${res.data?.latestValidation?.validationVersionNumber || 1} completed.`,
        variant: res.data?.latestValidation?.overallStatus === 'insufficient_evidence' ? 'warning' : 'success'
      });
    } catch (err) {
      addToast({
        title: 'Validation Failed',
        message: err.message || 'Unable to validate RCA hypotheses.',
        variant: 'error'
      });
    } finally {
      setValidating(false);
    }
  };

  const handleJustificationChange = (causeId, value) => {
    setJustifications((prev) => ({ ...prev, [causeId]: value }));
  };

  const handleSubmitReview = async (causeId, decision) => {
    if (!caseId || !activeRca?.versionNumber) return;
    const justification = (justifications[causeId] || '').trim();
    if (justification.length < 10) {
      addToast({
        title: 'Justification Required',
        message: 'Please enter at least 10 characters explaining your verification or rejection.',
        variant: 'warning'
      });
      return;
    }
    setReviewSubmittingId(causeId);
    try {
      const res = await reviewCaseRcaCauseRequest(caseId, activeRca.versionNumber, causeId, {
        decision,
        justification,
        validation_version_id: validationState?.latestValidation?.id || null
      });
      setValidationState((prev) => ({
        ...(prev || {}),
        humanReviews: res.data?.humanReviews || []
      }));
      setJustifications((prev) => ({ ...prev, [causeId]: '' }));
      addToast({
        title: 'Human Review Recorded',
        message: `Cause marked as ${decision}.`,
        variant: 'success'
      });
    } catch (err) {
      addToast({
        title: 'Review Failed',
        message: err.message || 'Unable to record human review.',
        variant: 'error'
      });
    } finally {
      setReviewSubmittingId(null);
    }
  };

  const latestValidation = validationState?.latestValidation || null;
  const validationVersions = validationState?.validationVersions || [];
  const humanReviews = validationState?.humanReviews || [];

  const validationByCandidateId = useMemo(() => {
    const map = new Map();
    for (const cv of latestValidation?.candidateValidations || []) {
      map.set(cv.candidateId, cv);
    }
    return map;
  }, [latestValidation]);

  const reviewsByCandidateId = useMemo(() => {
    const map = new Map();
    for (const r of humanReviews) {
      if (!map.has(r.candidateId)) map.set(r.candidateId, []);
      map.get(r.candidateId).push(r);
    }
    return map;
  }, [humanReviews]);

  const canReview = hasPermission('rca.review');

  return (
    <PageContainer
      title={caseRecord ? `Root Cause Analysis — ${caseRecord.case_number}` : 'Root Cause Analysis'}
      subtitle="Evidence-grounded Five Whys, 6M Fishbone, Occurrence vs Escape validation, and Quality Manager review."
      breadcrumbs={[
        { label: 'Overview', to: '/dashboard' },
        { label: 'Complaints', to: '/complaints' },
        { label: 'Root Cause' }
      ]}
      actions={
        caseId && (
          <>
            <Button variant="secondary" onClick={loadRcaWorkspace} disabled={loading || running || validating}>
              <RefreshCw size={15} />
              <span>Refresh</span>
            </Button>
            <Link to={`/investigations/${caseId}`} className="btn btn-secondary">
              Back to Investigation
            </Link>
            {hasPermission('actions.view') && (
              <Link to={`/actions/${caseId}`} className="btn btn-secondary">
                Action Planner
              </Link>
            )}
            {hasPermission('investigation.run') && (
              <>
                <Button variant="secondary" onClick={handleRunRca} disabled={running || validating}>
                  <Play size={15} />
                  <span>
                    {running ? 'Analyzing...' : versions.length > 0 ? 'Re-run RCA' : 'Generate RCA'}
                  </span>
                </Button>
                {activeRca && (
                  <Button variant="primary" onClick={handleRunValidation} disabled={running || validating}>
                    <ShieldCheck size={15} />
                    <span>
                      {validating
                        ? 'Validating...'
                        : validationVersions.length > 0
                          ? 'Re-validate Causes'
                          : 'Validate Causes'}
                    </span>
                  </Button>
                )}
              </>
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
                Select a complaint case to inspect, validate, or review its Five Whys, 6M Fishbone, and Occurrence vs Escape RCA.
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

          <Card
            title={
              latestValidation
                ? `AI Validation & Confidence Calibration (Validation v${latestValidation.validationVersionNumber})`
                : 'AI Validation & Confidence Calibration'
            }
            actions={latestValidation && <StatusBadge status={latestValidation.overallStatus} />}
          >
            {!latestValidation ? (
              <EmptyState
                title="Cause validation has not been run for this RCA version"
                description="Click Validate Causes to evaluate Occurrence and Escape candidates independently against evidence."
              />
            ) : (
              <div>
                <p style={{ marginBottom: '8px' }}>{latestValidation.summary}</p>
                {latestValidation.overallStatus === 'insufficient_evidence' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-warning)' }}>
                    <AlertTriangle size={16} />
                    <span>Validation returned insufficient evidence; causes remain inconclusive or low confidence.</span>
                  </div>
                )}
              </div>
            )}
          </Card>

          <div className="grid-2col">
            <Card title="Occurrence Cause Candidates (Production)">
              {activeRca.occurrenceCauses.length === 0 ? (
                <EmptyState
                  title="No occurrence causes identified"
                  description="Insufficient evidence to propose production occurrence causes."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {activeRca.occurrenceCauses.map((cand) => (
                    <CandidateCard
                      key={cand.id}
                      cand={cand}
                      aiValidation={validationByCandidateId.get(cand.id) || null}
                      humanReviewsForCandidate={reviewsByCandidateId.get(cand.id) || []}
                      fileNameById={fileNameById}
                      canReview={canReview}
                      justificationValue={justifications[cand.id] || ''}
                      onJustificationChange={handleJustificationChange}
                      onSubmitReview={handleSubmitReview}
                      reviewSubmittingId={reviewSubmittingId}
                    />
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
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {activeRca.escapeCauses.map((cand) => (
                    <CandidateCard
                      key={cand.id}
                      cand={cand}
                      aiValidation={validationByCandidateId.get(cand.id) || null}
                      humanReviewsForCandidate={reviewsByCandidateId.get(cand.id) || []}
                      fileNameById={fileNameById}
                      canReview={canReview}
                      justificationValue={justifications[cand.id] || ''}
                      onJustificationChange={handleJustificationChange}
                      onSubmitReview={handleSubmitReview}
                      reviewSubmittingId={reviewSubmittingId}
                    />
                  ))}
                </div>
              )}
            </Card>
          </div>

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

            <Card title={`Validation History (RCA v${activeRca.versionNumber})`}>
              {validationVersions.length === 0 ? (
                <EmptyState
                  title="No validation runs yet"
                  description="Validation versions will appear here after running Validate Causes."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {validationVersions.map((vv) => (
                    <div
                      key={vv.id}
                      style={{
                        padding: '8px 12px',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-sm)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>Validation v{vv.validationVersionNumber}</strong>
                        <StatusBadge status={vv.overallStatus} />
                      </div>
                      <p className="form-hint" style={{ margin: '4px 0 0 0' }}>
                        {vv.summary} ({formatTimestamp(vv.createdAt)})
                      </p>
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
