import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Play, RefreshCw, RotateCcw, Send, XCircle } from 'lucide-react';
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
  generateActionPlanRequest,
  getActionPlanApprovalHistoryRequest,
  getCaseActionPlanRequest,
  getCaseActionPlanVersionRequest,
  getCaseRcaRequest,
  getCaseRcaValidationRequest,
  getCaseRcaVersionRequest,
  listCaseActionPlansRequest,
  reviewActionPlanRequest,
  reviewCorrectiveActionRequest,
  submitActionPlanForApprovalRequest
} from '../services/agent.service.js';
import { formatTimestamp } from '../utils/formatters.js';

function EvidenceLinks({ refs, fileNameById, label }) {
  if (!Array.isArray(refs) || refs.length === 0) return null;
  return (
    <div style={{ fontSize: '0.85rem', marginTop: '4px' }}>
      <strong>{label}:</strong>{' '}
      {refs.map((r, idx) => {
        const fname = fileNameById.get(r.evidenceId) || r.evidenceId;
        const loc = r.referenceNumber ? `${r.referenceType} #${r.referenceNumber}` : r.referenceType;
        return (
          <span key={`${r.evidenceId}-${idx}`} style={{ marginRight: '8px' }}>
            [{fname} ({loc}){r.excerpt ? `: "${r.excerpt}"` : ''}]
          </span>
        );
      })}
    </div>
  );
}

function ActionCard({
  action,
  causeById,
  fileNameById,
  canReviewAction,
  justificationValue,
  onJustificationChange,
  onReviewAction,
  submittingId
}) {
  const sourceCause = causeById.get(action.sourceCauseId);
  const isBusy = submittingId === action.id;

  return (
    <div
      style={{
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-md)',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
        <div>
          <strong>{action.title}</strong>
          <div className="form-hint" style={{ marginBottom: 0 }}>
            Type: {action.actionType} · Track: {action.causeTrack} · Owner Role: {action.suggestedOwnerRole}
            {action.suggestedDurationDays ? ` · Target Duration: ${action.suggestedDurationDays} days` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <StatusBadge status={action.priority} />
          <StatusBadge status={action.status} />
        </div>
      </div>

      <p style={{ margin: 0 }}>{action.description}</p>
      <p className="form-hint" style={{ margin: 0 }}>
        <strong>Related Cause:</strong> {sourceCause ? sourceCause.title : action.sourceCauseId} — {action.causeRelationship}
      </p>
      <p className="form-hint" style={{ margin: 0 }}>
        <strong>Expected Outcome:</strong> {action.expectedOutcome}
      </p>
      <p className="form-hint" style={{ margin: 0 }}>
        <strong>Completion Criteria:</strong> {action.completionCriteria} | <strong>Required Evidence:</strong> {action.requiredEvidence}
      </p>

      {!action.evidenceBackedFlag && (
        <div style={{ color: 'var(--color-warning)', fontSize: '0.85rem' }}>
          Flagged for review: missing direct supporting evidence reference.
        </div>
      )}

      <EvidenceLinks refs={action.supportingEvidence} fileNameById={fileNameById} label="Supporting Evidence" />
      <EvidenceLinks refs={action.contradictingEvidence} fileNameById={fileNameById} label="Contradicting Evidence" />

      {action.verification && (
        <div
          style={{
            backgroundColor: 'var(--color-surface-muted)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            padding: '8px',
            fontSize: '0.85rem',
            marginTop: '4px'
          }}
        >
          <strong>Effectiveness Verification ({action.verification.verificationOwnerRole}):</strong>{' '}
          {action.verification.verificationMethod}
          <div>
            <strong>Required Record:</strong> {action.verification.requiredRecord} |{' '}
            <strong>Acceptance Criteria:</strong> {action.verification.acceptanceCriteria}
            {action.verification.observationPeriodOrSample
              ? ` | Sample/Period: ${action.verification.observationPeriodOrSample}`
              : ''}
          </div>
        </div>
      )}

      {canReviewAction && action.status === 'pending_approval' && (
        <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '8px', marginTop: '4px' }}>
          <textarea
            className="form-control"
            rows={2}
            placeholder="Mandatory justification (min 10 chars) to approve, reject, or request changes on this action..."
            value={justificationValue}
            onChange={(e) => onJustificationChange(action.id, e.target.value)}
            disabled={isBusy}
          />
          <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              disabled={isBusy || (justificationValue || '').trim().length < 10}
              onClick={() => onReviewAction(action.id, 'approved')}
            >
              <CheckCircle2 size={14} />
              <span>Approve</span>
            </Button>
            <Button
              variant="secondary"
              disabled={isBusy || (justificationValue || '').trim().length < 10}
              onClick={() => onReviewAction(action.id, 'changes_requested')}
            >
              <RotateCcw size={14} />
              <span>Request Changes</span>
            </Button>
            <Button
              variant="danger"
              disabled={isBusy || (justificationValue || '').trim().length < 10}
              onClick={() => onReviewAction(action.id, 'rejected')}
            >
              <XCircle size={14} />
              <span>Reject</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CorrectiveActions() {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const { addToast } = useToast();

  const [casesList, setCasesList] = useState([]);
  const [caseRecord, setCaseRecord] = useState(null);
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [rcaVersions, setRcaVersions] = useState([]);
  const [selectedRcaVersion, setSelectedRcaVersion] = useState(null);
  const [activeRca, setActiveRca] = useState(null);
  const [validationState, setValidationState] = useState(null);
  const [plans, setPlans] = useState([]);
  const [activePlan, setActivePlan] = useState(null);
  const [activePlanVersion, setActivePlanVersion] = useState(null);
  const [approvalHistory, setApprovalHistory] = useState([]);
  const [planJustification, setPlanJustification] = useState('');
  const [actionJustifications, setActionJustifications] = useState({});
  const [submittingId, setSubmittingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submittingPlan, setSubmittingPlan] = useState(false);
  const [error, setError] = useState('');

  const fileNameById = useMemo(() => {
    const map = new Map();
    for (const f of evidenceFiles) map.set(f.id, f.original_filename);
    return map;
  }, [evidenceFiles]);

  const loadPlanDetails = useCallback(async (targetCaseId, planId) => {
    const [detailRes, histRes] = await Promise.all([
      getCaseActionPlanRequest(targetCaseId, planId),
      getActionPlanApprovalHistoryRequest(targetCaseId, planId)
    ]);
    const fullPlan = detailRes.data?.plan || null;
    setActivePlan(fullPlan);
    setActivePlanVersion(fullPlan?.latestVersion || null);
    setApprovalHistory(histRes.data?.history || []);
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!caseId) {
        const listRes = await listCasesRequest({ limit: 25, page: 1 });
        setCasesList(listRes.data?.cases || []);
        setCaseRecord(null);
        return;
      }

      const [caseRes, evRes, rcaRes, plansRes] = await Promise.all([
        getCaseByIdRequest(caseId),
        listCaseEvidenceRequest(caseId),
        getCaseRcaRequest(caseId),
        listCaseActionPlansRequest(caseId)
      ]);
      setCaseRecord(caseRes.data?.case || null);
      setEvidenceFiles(evRes.data?.files || []);
      const rcaVers = rcaRes.data?.versions || [];
      setRcaVersions(rcaVers);
      const latestRca = rcaRes.data?.latestVersion || null;
      setActiveRca(latestRca);
      setSelectedRcaVersion(latestRca?.versionNumber || null);

      if (latestRca?.versionNumber) {
        const valRes = await getCaseRcaValidationRequest(caseId, latestRca.versionNumber).catch(() => null);
        setValidationState(valRes?.data || null);
      } else {
        setValidationState(null);
      }

      const loadedPlans = plansRes.data?.plans || [];
      setPlans(loadedPlans);
      if (loadedPlans.length > 0) {
        await loadPlanDetails(caseId, loadedPlans[0].id);
      } else {
        setActivePlan(null);
        setActivePlanVersion(null);
        setApprovalHistory([]);
      }
    } catch (err) {
      setError(err.message || 'Failed to load Action Planner workspace.');
    } finally {
      setLoading(false);
    }
  }, [caseId, loadPlanDetails]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleSelectRcaVersion = async (versionNum) => {
    if (!caseId || !versionNum) return;
    setSelectedRcaVersion(Number(versionNum));
    const [rcaVerRes, valRes] = await Promise.all([
      getCaseRcaVersionRequest(caseId, versionNum),
      getCaseRcaValidationRequest(caseId, versionNum).catch(() => null)
    ]);
    setActiveRca(rcaVerRes.data?.version || null);
    setValidationState(valRes?.data || null);

    const matchingPlan = plans.find((p) => p.rcaVersionNumber === Number(versionNum));
    if (matchingPlan) {
      await loadPlanDetails(caseId, matchingPlan.id);
    } else {
      setActivePlan(null);
      setActivePlanVersion(null);
      setApprovalHistory([]);
    }
  };

  const handleSelectPlanVersion = async (versionNum) => {
    if (!caseId || !activePlan?.id || !versionNum) return;
    const res = await getCaseActionPlanVersionRequest(caseId, activePlan.id, versionNum);
    setActivePlanVersion(res.data?.version || null);
  };

  const handleGeneratePlan = async () => {
    if (!caseId) return;
    setGenerating(true);
    try {
      const res = await generateActionPlanRequest(caseId, {
        rca_version: selectedRcaVersion || undefined,
        run_type: activePlan ? 'reinvestigation' : 'initial'
      });
      const generatedPlan = res.data?.plan || null;
      if (generatedPlan?.id) {
        await loadPlanDetails(caseId, generatedPlan.id);
      }
      const plansRes = await listCaseActionPlansRequest(caseId);
      setPlans(plansRes.data?.plans || []);
      addToast({
        title:
          generatedPlan?.planStatus === 'insufficient_evidence'
            ? 'Action Plan Blocked (Insufficient Evidence)'
            : 'Draft Action Plan Generated',
        message: generatedPlan?.generationSummary || 'Action plan generated.',
        variant: generatedPlan?.planStatus === 'insufficient_evidence' ? 'warning' : 'success'
      });
    } catch (err) {
      addToast({ title: 'Generation Failed', message: err.message, variant: 'error' });
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitForApproval = async () => {
    if (!caseId || !activePlan?.id) return;
    setSubmittingPlan(true);
    try {
      await submitActionPlanForApprovalRequest(caseId, activePlan.id);
      await loadPlanDetails(caseId, activePlan.id);
      addToast({
        title: 'Submitted for Approval',
        message: `Action plan v${activePlan.currentVersionNumber} is now awaiting human approval.`,
        variant: 'success'
      });
    } catch (err) {
      addToast({ title: 'Submission Failed', message: err.message, variant: 'error' });
    } finally {
      setSubmittingPlan(false);
    }
  };

  const handlePlanReview = async (decision) => {
    if (!caseId || !activePlan?.id) return;
    if (decision !== 'changes_requested' && !window.confirm(`Confirm marking this action plan as "${decision}"?`)) {
      return;
    }
    setSubmittingPlan(true);
    try {
      await reviewActionPlanRequest(caseId, activePlan.id, {
        decision,
        justification: planJustification.trim(),
        plan_version: activePlan.currentVersionNumber
      });
      setPlanJustification('');
      await loadPlanDetails(caseId, activePlan.id);
      addToast({ title: 'Plan Review Recorded', message: `Action plan marked as ${decision}.`, variant: 'success' });
    } catch (err) {
      addToast({ title: 'Review Failed', message: err.message, variant: 'error' });
    } finally {
      setSubmittingPlan(false);
    }
  };

  const handleActionReview = async (actionId, decision) => {
    if (!caseId || !activePlan?.id) return;
    const justification = (actionJustifications[actionId] || '').trim();
    if (decision !== 'changes_requested' && !window.confirm(`Confirm marking this action as "${decision}"?`)) {
      return;
    }
    setSubmittingId(actionId);
    try {
      await reviewCorrectiveActionRequest(caseId, actionId, {
        decision,
        justification,
        plan_version: activePlan.currentVersionNumber
      });
      setActionJustifications((prev) => ({ ...prev, [actionId]: '' }));
      await loadPlanDetails(caseId, activePlan.id);
      addToast({ title: 'Action Review Recorded', message: `Action marked as ${decision}.`, variant: 'success' });
    } catch (err) {
      addToast({ title: 'Action Review Failed', message: err.message, variant: 'error' });
    } finally {
      setSubmittingId(null);
    }
  };

  const causeById = useMemo(() => {
    const map = new Map();
    for (const c of activeRca?.occurrenceCauses || []) map.set(c.id, c);
    for (const c of activeRca?.escapeCauses || []) map.set(c.id, c);
    return map;
  }, [activeRca]);

  const validationByCauseId = useMemo(() => {
    const map = new Map();
    for (const cv of validationState?.latestValidation?.candidateValidations || []) {
      map.set(cv.candidateId, cv);
    }
    return map;
  }, [validationState]);

  const actions = activePlanVersion?.actions || [];
  const containmentActions = actions.filter((a) => a.actionType === 'containment' || a.actionType === 'correction');
  const correctiveActions = actions.filter((a) => a.actionType === 'corrective');
  const preventiveActions = actions.filter((a) => a.actionType === 'preventive');
  const escapeActions = actions.filter((a) => a.actionType === 'escape_prevention');

  const isViewingCurrentVersion =
    activePlan && activePlanVersion && Number(activePlan.currentVersionNumber) === Number(activePlanVersion.versionNumber);
  const canApprove = hasPermission('actions.approve') && isViewingCurrentVersion;
  const isPlanCreator = Boolean(activePlan?.createdBy && user?.id && activePlan.createdBy === user.id);

  return (
    <PageContainer
      title={caseRecord ? `Action Planner & Approvals — ${caseRecord.case_number}` : 'Corrective & Preventive Action Planner'}
      subtitle="Draft CAPA planning, human-in-the-loop approval governance, and immutable revision history."
      breadcrumbs={[
        { label: 'Overview', to: '/' },
        { label: 'Complaints', to: '/complaints' },
        { label: 'Action Planner' }
      ]}
      actions={
        caseId && (
          <>
            <Button variant="secondary" onClick={loadWorkspace} disabled={loading || generating || submittingPlan}>
              <RefreshCw size={15} />
              <span>Refresh</span>
            </Button>
            <Link to={`/root-cause/${caseId}`} className="btn btn-secondary">
              Back to Root Cause
            </Link>
            {hasPermission('actions.create') && (
              <>
                <Button variant="secondary" onClick={handleGeneratePlan} disabled={generating || !activeRca}>
                  <Play size={15} />
                  <span>{generating ? 'Planning...' : activePlan ? 'Regenerate Draft Plan' : 'Generate Draft Plan'}</span>
                </Button>
                {activePlan?.planStatus === 'draft' && (
                  <Button variant="primary" onClick={handleSubmitForApproval} disabled={submittingPlan}>
                    <Send size={15} />
                    <span>{submittingPlan ? 'Submitting...' : 'Submit for Approval'}</span>
                  </Button>
                )}
              </>
            )}
          </>
        )
      }
    >
      {loading ? (
        <LoadingState message="Loading Action Planner workspace..." />
      ) : !caseId ? (
        <Card title="Select a Case for Action Planning">
          {casesList.length === 0 ? (
            <EmptyState title="No complaint cases available" description="Create a case and complete RCA first." />
          ) : (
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
                  <Button variant="secondary" onClick={() => navigate(`/actions/${c.id}`)}>
                    Open Action Planner
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : error ? (
        <Card title="Action Planner Error">
          <p style={{ color: 'var(--color-danger)' }}>{error}</p>
          <Button variant="secondary" onClick={loadWorkspace}>Retry</Button>
        </Card>
      ) : !activeRca ? (
        <Card title="RCA Required">
          <EmptyState title="No Root Cause Analysis found" description="Generate an RCA before creating an action plan." />
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <Card
            title={`RCA Basis (v${activeRca.versionNumber})`}
            actions={
              rcaVersions.length > 1 && (
                <select
                  className="form-control"
                  value={selectedRcaVersion || ''}
                  onChange={(e) => handleSelectRcaVersion(e.target.value)}
                  style={{ width: 'auto' }}
                >
                  {rcaVersions.map((v) => (
                    <option key={v.id} value={v.versionNumber}>
                      RCA v{v.versionNumber} ({v.analysisStatus})
                    </option>
                  ))}
                </select>
              )
            }
          >
            <div className="grid-2col">
              <div>
                <strong>Occurrence Causes</strong>
                {(activeRca.occurrenceCauses || []).map((c) => {
                  const val = validationByCauseId.get(c.id);
                  return (
                    <div key={c.id} style={{ marginTop: '6px' }}>
                      <span>{c.title}</span> <StatusBadge status={val ? val.validationStatus : c.validationStatus} />
                    </div>
                  );
                })}
              </div>
              <div>
                <strong>Escape Causes</strong>
                {(activeRca.escapeCauses || []).map((c) => {
                  const val = validationByCauseId.get(c.id);
                  return (
                    <div key={c.id} style={{ marginTop: '6px' }}>
                      <span>{c.title}</span> <StatusBadge status={val ? val.validationStatus : c.validationStatus} />
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          {!activePlanVersion ? (
            <Card title="No Action Plan Generated Yet">
              <EmptyState title="Draft action plan not generated" description="Click Generate Draft Plan to create recommendations." />
            </Card>
          ) : (
            <>
              {activePlan?.isRcaOutdated && (
                <Card>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--color-danger)' }}>
                    <AlertTriangle size={18} />
                    <strong>
                      Outdated RCA Warning: This action plan references RCA v{activePlan.rcaVersionNumber}, which has been superseded by a newer RCA version.
                    </strong>
                  </div>
                </Card>
              )}

              {activePlanVersion.isDraftOnly && (
                <Card>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--color-warning)' }}>
                    <AlertTriangle size={18} />
                    <strong>
                      DRAFT RECOMMENDATIONS — Actions require explicit human approval before execution.
                    </strong>
                  </div>
                </Card>
              )}

              <Card
                title={`Action Plan v${activePlanVersion.versionNumber}`}
                actions={
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <StatusBadge status={activePlanVersion.planStatus} />
                    {(activePlan?.versions?.length || 0) > 1 && (
                      <select
                        className="form-control"
                        value={activePlanVersion.versionNumber}
                        onChange={(e) => handleSelectPlanVersion(e.target.value)}
                        style={{ width: 'auto' }}
                      >
                        {activePlan.versions.map((pv) => (
                          <option key={pv.id} value={pv.versionNumber}>
                            Plan v{pv.versionNumber} ({pv.planStatus})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                }
              >
                <p style={{ marginBottom: '6px' }}>{activePlanVersion.planSummary}</p>
                {activePlanVersion.changeSummary && (
                  <p className="form-hint" style={{ marginBottom: '6px' }}>
                    <strong>Revision Note:</strong> {activePlanVersion.changeSummary}
                  </p>
                )}
                <p className="form-hint" style={{ marginBottom: '8px' }}>
                  <strong>Eligibility:</strong> {activePlanVersion.eligibility?.reason}
                </p>

                {canApprove && ['pending_approval', 'partially_approved'].includes(activePlanVersion.planStatus) && (
                  <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '10px', marginTop: '10px' }}>
                    <strong>Plan-Level Governance Review</strong>
                    {isPlanCreator && (
                      <p className="form-hint" style={{ color: 'var(--color-warning)', margin: '4px 0' }}>
                        Self-approval policy: as the creator of this plan, another authorized reviewer must approve it (you may still reject or request changes).
                      </p>
                    )}
                    <textarea
                      className="form-control"
                      rows={2}
                      placeholder="Mandatory justification (min 10 characters) for plan-level decision..."
                      value={planJustification}
                      onChange={(e) => setPlanJustification(e.target.value)}
                      disabled={submittingPlan}
                    />
                    <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                      {!isPlanCreator && (
                        <Button
                          variant="primary"
                          disabled={submittingPlan || planJustification.trim().length < 10}
                          onClick={() => handlePlanReview('approved')}
                        >
                          <CheckCircle2 size={14} />
                          <span>Approve Entire Plan</span>
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        disabled={submittingPlan || planJustification.trim().length < 10}
                        onClick={() => handlePlanReview('changes_requested')}
                      >
                        <RotateCcw size={14} />
                        <span>Request Changes (New Draft)</span>
                      </Button>
                      <Button
                        variant="danger"
                        disabled={submittingPlan || planJustification.trim().length < 10}
                        onClick={() => handlePlanReview('rejected')}
                      >
                        <XCircle size={14} />
                        <span>Reject Plan</span>
                      </Button>
                    </div>
                  </div>
                )}
              </Card>

              <Card title="Containment & Correction Recommendations">
                {containmentActions.length === 0 ? (
                  <EmptyState title="No containment actions" description="None generated for this version." />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {containmentActions.map((a) => (
                      <ActionCard
                        key={a.id}
                        action={a}
                        causeById={causeById}
                        fileNameById={fileNameById}
                        canReviewAction={canApprove}
                        justificationValue={actionJustifications[a.id] || ''}
                        onJustificationChange={(id, val) => setActionJustifications((p) => ({ ...p, [id]: val }))}
                        onReviewAction={handleActionReview}
                        submittingId={submittingId}
                      />
                    ))}
                  </div>
                )}
              </Card>

              <div className="grid-2col">
                <Card title="Corrective Actions (Occurrence)">
                  {correctiveActions.length === 0 ? (
                    <EmptyState title="No corrective actions" description="None generated for this version." />
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {correctiveActions.map((a) => (
                        <ActionCard
                          key={a.id}
                          action={a}
                          causeById={causeById}
                          fileNameById={fileNameById}
                          canReviewAction={canApprove}
                          justificationValue={actionJustifications[a.id] || ''}
                          onJustificationChange={(id, val) => setActionJustifications((p) => ({ ...p, [id]: val }))}
                          onReviewAction={handleActionReview}
                          submittingId={submittingId}
                        />
                      ))}
                    </div>
                  )}
                </Card>

                <Card title="Escape-Prevention Actions (QC / Detection)">
                  {escapeActions.length === 0 ? (
                    <EmptyState title="No escape-prevention actions" description="None generated for this version." />
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {escapeActions.map((a) => (
                        <ActionCard
                          key={a.id}
                          action={a}
                          causeById={causeById}
                          fileNameById={fileNameById}
                          canReviewAction={canApprove}
                          justificationValue={actionJustifications[a.id] || ''}
                          onJustificationChange={(id, val) => setActionJustifications((p) => ({ ...p, [id]: val }))}
                          onReviewAction={handleActionReview}
                          submittingId={submittingId}
                        />
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              <Card title="Preventive Actions">
                {preventiveActions.length === 0 ? (
                  <EmptyState title="No preventive actions" description="None generated for this version." />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {preventiveActions.map((a) => (
                      <ActionCard
                        key={a.id}
                        action={a}
                        causeById={causeById}
                        fileNameById={fileNameById}
                        canReviewAction={canApprove}
                        justificationValue={actionJustifications[a.id] || ''}
                        onJustificationChange={(id, val) => setActionJustifications((p) => ({ ...p, [id]: val }))}
                        onReviewAction={handleActionReview}
                        submittingId={submittingId}
                      />
                    ))}
                  </div>
                )}
              </Card>

              <div className="grid-2col">
                <Card title="Approval History Timeline">
                  {approvalHistory.length === 0 ? (
                    <EmptyState title="No approval decisions recorded" description="Human review decisions will appear here." />
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {approvalHistory.map((h) => (
                        <div
                          key={h.id}
                          style={{
                            border: '1px solid var(--color-border)',
                            borderRadius: 'var(--radius-sm)',
                            padding: '8px 10px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong>
                              {h.entityType === 'action_plan' ? 'Action Plan' : 'Action'} (v{h.planVersionNumber})
                            </strong>
                            <StatusBadge status={h.decision} />
                          </div>
                          <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>{h.justification}</p>
                          <div className="form-hint" style={{ marginBottom: 0 }}>
                            {h.reviewerName || h.reviewerUserId} ({h.reviewerRole || 'reviewer'}) · {h.previousStatus} → {h.newStatus} · {formatTimestamp(h.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card title="Plan Version History">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {(activePlan?.versions || []).map((pv) => (
                      <div
                        key={pv.id}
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
                          <strong>v{pv.versionNumber}</strong> — {pv.planStatus} ({pv.isDraftOnly ? 'DRAFT' : 'Approved'})
                          <div className="form-hint" style={{ marginBottom: 0 }}>
                            {formatTimestamp(pv.createdAt)}
                          </div>
                        </div>
                        <Button
                          variant={activePlanVersion.versionNumber === pv.versionNumber ? 'primary' : 'secondary'}
                          onClick={() => handleSelectPlanVersion(pv.versionNumber)}
                        >
                          {activePlanVersion.versionNumber === pv.versionNumber ? 'Viewing' : 'View Version'}
                        </Button>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </>
          )}
        </div>
      )}
    </PageContainer>
  );
}
