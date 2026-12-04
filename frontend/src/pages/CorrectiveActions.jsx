import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  XCircle
} from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Drawer } from '../components/feedback/Drawer.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { getCaseByIdRequest, listCasesRequest } from '../services/case.service.js';
import { listCaseEvidenceRequest } from '../services/evidence.service.js';
import { listAssignableUsersRequest } from '../services/user.service.js';
import {
  addActionProgressRequest,
  assignActionRequest,
  generateActionPlanRequest,
  getActionExecutionDetailsRequest,
  getActionPlanApprovalHistoryRequest,
  getCaseActionPlanRequest,
  getCaseActionPlanVersionRequest,
  getCaseComplianceRequest,
  getCaseRcaRequest,
  getCaseRcaValidationRequest,
  getCaseRcaVersionRequest,
  listCaseActionPlansRequest,
  reviewActionPlanRequest,
  reviewCorrectiveActionRequest,
  startActionRequest,
  submitActionForVerificationRequest,
  submitActionPlanForApprovalRequest,
  uploadActionCompletionEvidenceRequest,
  verifyActionRequest
} from '../services/agent.service.js';
import { formatTimestamp } from '../utils/formatters.js';

const EXECUTION_FILTERS = [
  { key: 'all', label: 'All Actions' },
  { key: 'assigned_to_me', label: 'Assigned to Me' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'pending_verification', label: 'Pending Verification' },
  { key: 'verified', label: 'Verified' },
  { key: 'failed_verification', label: 'Failed Verification' }
];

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
  onOpenExecution,
  submittingId
}) {
  const sourceCause = causeById.get(action.sourceCauseId);
  const isBusy = submittingId === action.id;
  const isExecutable = [
    'approved',
    'assigned',
    'in_progress',
    'submitted_for_verification',
    'verified',
    'failed_verification'
  ].includes(action.status);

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
            {action.targetDate ? ` · Target: ${String(action.targetDate).slice(0, 10)}` : ''}
            {action.isOverdue ? ' · OVERDUE' : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <StatusBadge status={action.priority} />
          <StatusBadge status={action.status} />
          {isExecutable && (
            <Button variant="secondary" size="sm" onClick={() => onOpenExecution(action)}>
              <ClipboardCheck size={14} />
              <span>Execution / Verify</span>
            </Button>
          )}
        </div>
      </div>

      <p style={{ margin: 0 }}>{action.description}</p>
      <p className="form-hint" style={{ margin: 0 }}>
        <strong>Related Cause:</strong> {sourceCause ? sourceCause.title : action.sourceCauseId} — {action.causeRelationship}
      </p>
      <p className="form-hint" style={{ margin: 0 }}>
        <strong>Completion Criteria:</strong> {action.completionCriteria} | <strong>Required Evidence:</strong> {action.requiredEvidence}
      </p>
      {action.latestProgressNote && (
        <p className="form-hint" style={{ margin: 0 }}>
          <strong>Latest Progress ({action.latestProgressCategory || 'update'}):</strong> {action.latestProgressNote}
          {action.selfReportedProgressPct !== null ? ` (${action.selfReportedProgressPct}% self-reported)` : ''}
        </p>
      )}

      <EvidenceLinks refs={action.supportingEvidence} fileNameById={fileNameById} label="Supporting Evidence" />
      <EvidenceLinks refs={action.contradictingEvidence} fileNameById={fileNameById} label="Contradicting Evidence" />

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
  const [assignableUsers, setAssignableUsers] = useState([]);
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
  const [compliance, setCompliance] = useState(null);
  const [executionFilter, setExecutionFilter] = useState('all');

  const [selectedAction, setSelectedAction] = useState(null);
  const [executionDetails, setExecutionDetails] = useState(null);
  const [assignForm, setAssignForm] = useState({ assigned_user_id: '', target_date: '', instructions: '' });
  const [progressForm, setProgressForm] = useState({ category: 'progress', update_text: '', self_reported_pct: '' });
  const [evidenceFile, setEvidenceFile] = useState(null);
  const [evidenceDesc, setEvidenceDesc] = useState('');
  const [verifyForm, setVerifyForm] = useState({ result: 'passed', verification_notes: '', missing_text: '' });
  const [execBusy, setExecBusy] = useState(false);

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
    const [detailRes, histRes, compRes] = await Promise.all([
      getCaseActionPlanRequest(targetCaseId, planId),
      getActionPlanApprovalHistoryRequest(targetCaseId, planId),
      getCaseComplianceRequest(targetCaseId).catch(() => null)
    ]);
    const fullPlan = detailRes.data?.plan || null;
    setActivePlan(fullPlan);
    setActivePlanVersion(fullPlan?.latestVersion || null);
    setApprovalHistory(histRes.data?.history || []);
    setCompliance(compRes?.data?.compliance || null);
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

      const [caseRes, evRes, rcaRes, plansRes, usersRes] = await Promise.all([
        getCaseByIdRequest(caseId),
        listCaseEvidenceRequest(caseId),
        getCaseRcaRequest(caseId),
        listCaseActionPlansRequest(caseId),
        listAssignableUsersRequest().catch(() => ({ data: { users: [] } }))
      ]);
      setCaseRecord(caseRes.data?.case || null);
      setEvidenceFiles(evRes.data?.files || []);
      setAssignableUsers(usersRes.data?.users || []);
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
        setCompliance(null);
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

  const openExecutionDrawer = async (action) => {
    setSelectedAction(action);
    setAssignForm({
      assigned_user_id: action.assignedUserId || '',
      target_date: action.targetDate ? String(action.targetDate).slice(0, 10) : '',
      instructions: ''
    });
    const res = await getActionExecutionDetailsRequest(caseId, action.id);
    setExecutionDetails(res.data || null);
  };

  const refreshExecutionAndPlan = async (actionId) => {
    const [execRes] = await Promise.all([
      getActionExecutionDetailsRequest(caseId, actionId),
      activePlan?.id ? loadPlanDetails(caseId, activePlan.id) : Promise.resolve()
    ]);
    setExecutionDetails(execRes.data || null);
  };

  const handleAssignAction = async () => {
    if (!selectedAction || !assignForm.assigned_user_id) return;
    setExecBusy(true);
    try {
      await assignActionRequest(caseId, selectedAction.id, {
        assigned_user_id: assignForm.assigned_user_id,
        target_date: assignForm.target_date || null,
        instructions: assignForm.instructions || null
      });
      await refreshExecutionAndPlan(selectedAction.id);
      addToast({ title: 'Action Assigned', message: 'Owner and target date saved.', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Assignment Failed', message: err.message, variant: 'error' });
    } finally {
      setExecBusy(false);
    }
  };

  const handleStartAction = async () => {
    if (!selectedAction) return;
    setExecBusy(true);
    try {
      await startActionRequest(caseId, selectedAction.id);
      await refreshExecutionAndPlan(selectedAction.id);
      addToast({ title: 'Execution Started', message: 'Action is now in_progress.', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Start Failed', message: err.message, variant: 'error' });
    } finally {
      setExecBusy(false);
    }
  };

  const handleAddProgress = async () => {
    if (!selectedAction) return;
    setExecBusy(true);
    try {
      await addActionProgressRequest(caseId, selectedAction.id, {
        category: progressForm.category,
        update_text: progressForm.update_text,
        self_reported_pct: progressForm.self_reported_pct === '' ? null : Number(progressForm.self_reported_pct)
      });
      setProgressForm({ category: 'progress', update_text: '', self_reported_pct: '' });
      await refreshExecutionAndPlan(selectedAction.id);
      addToast({ title: 'Progress Recorded', message: 'Progress update saved.', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Progress Failed', message: err.message, variant: 'error' });
    } finally {
      setExecBusy(false);
    }
  };

  const handleUploadCompletionEvidence = async () => {
    if (!selectedAction || !evidenceFile) return;
    setExecBusy(true);
    try {
      await uploadActionCompletionEvidenceRequest(caseId, selectedAction.id, {
        file: evidenceFile,
        description: evidenceDesc
      });
      setEvidenceFile(null);
      setEvidenceDesc('');
      await refreshExecutionAndPlan(selectedAction.id);
      addToast({
        title: 'Completion Evidence Linked',
        message: 'Evidence uploaded (action requires verification before completion).',
        variant: 'success'
      });
    } catch (err) {
      addToast({ title: 'Upload Failed', message: err.message, variant: 'error' });
    } finally {
      setExecBusy(false);
    }
  };

  const handleSubmitVerification = async () => {
    if (!selectedAction) return;
    setExecBusy(true);
    try {
      await submitActionForVerificationRequest(caseId, selectedAction.id, {});
      await refreshExecutionAndPlan(selectedAction.id);
      addToast({ title: 'Submitted for Verification', message: 'Ready for authorized human verification.', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Submit Failed', message: err.message, variant: 'error' });
    } finally {
      setExecBusy(false);
    }
  };

  const handleVerifyAction = async () => {
    if (!selectedAction) return;
    setExecBusy(true);
    try {
      const missingArr = verifyForm.missing_text
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await verifyActionRequest(caseId, selectedAction.id, {
        result: verifyForm.result,
        verification_notes: verifyForm.verification_notes,
        missing_information: missingArr
      });
      setVerifyForm({ result: 'passed', verification_notes: '', missing_text: '' });
      await refreshExecutionAndPlan(selectedAction.id);
      addToast({ title: 'Verification Recorded', message: `Result: ${verifyForm.result}`, variant: 'success' });
    } catch (err) {
      addToast({ title: 'Verification Failed', message: err.message, variant: 'error' });
    } finally {
      setExecBusy(false);
    }
  };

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
      if (generatedPlan?.id) await loadPlanDetails(caseId, generatedPlan.id);
      const plansRes = await listCaseActionPlansRequest(caseId);
      setPlans(plansRes.data?.plans || []);
      addToast({
        title: generatedPlan?.planStatus === 'insufficient_evidence' ? 'Action Plan Blocked' : 'Draft Action Plan Generated',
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
      addToast({ title: 'Submitted for Approval', message: 'Awaiting human review.', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Submission Failed', message: err.message, variant: 'error' });
    } finally {
      setSubmittingPlan(false);
    }
  };

  const handlePlanReview = async (decision) => {
    if (!caseId || !activePlan?.id) return;
    if (decision !== 'changes_requested' && !window.confirm(`Confirm marking this action plan as "${decision}"?`)) return;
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
    if (decision !== 'changes_requested' && !window.confirm(`Confirm marking this action as "${decision}"?`)) return;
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

  const filteredActions = useMemo(() => {
    const all = activePlanVersion?.actions || [];
    if (executionFilter === 'assigned_to_me') return all.filter((a) => a.assignedUserId === user?.id);
    if (executionFilter === 'overdue') return all.filter((a) => a.isOverdue);
    if (executionFilter === 'blocked') return all.filter((a) => a.latestProgressCategory === 'blocked');
    if (executionFilter === 'pending_verification') return all.filter((a) => a.status === 'submitted_for_verification');
    if (executionFilter === 'verified') return all.filter((a) => a.status === 'verified');
    if (executionFilter === 'failed_verification') return all.filter((a) => a.status === 'failed_verification');
    return all;
  }, [activePlanVersion, executionFilter, user]);

  const containmentActions = filteredActions.filter((a) => a.actionType === 'containment' || a.actionType === 'correction');
  const correctiveActions = filteredActions.filter((a) => a.actionType === 'corrective');
  const preventiveActions = filteredActions.filter((a) => a.actionType === 'preventive');
  const escapeActions = filteredActions.filter((a) => a.actionType === 'escape_prevention');

  const isViewingCurrentVersion =
    activePlan && activePlanVersion && Number(activePlan.currentVersionNumber) === Number(activePlanVersion.versionNumber);
  const canApprove = hasPermission('actions.approve') && isViewingCurrentVersion;
  const isPlanCreator = Boolean(activePlan?.createdBy && user?.id && activePlan.createdBy === user.id);

  return (
    <PageContainer
      title={caseRecord ? `Action Board & Compliance — ${caseRecord.case_number}` : 'Corrective & Preventive Action Planner'}
      subtitle="CAPA planning, human governance, task execution, completion evidence, and verification."
      breadcrumbs={[
        { label: 'Overview', to: '/dashboard' },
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
              Root Cause
            </Link>
            {hasPermission('reports.view') && (
              <Link to={`/reports/${caseId}`} className="btn btn-secondary">
                8D Report & Closure
              </Link>
            )}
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
        <LoadingState message="Loading Action Board & Compliance workspace..." />
      ) : !caseId ? (
        <Card title="Select a Case for Action Execution">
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
                    <strong>{c.case_number}</strong> — {c.part_number} <StatusBadge status={c.status} />
                  </div>
                  <Button variant="secondary" onClick={() => navigate(`/actions/${c.id}`)}>
                    Open Action Board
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
          {compliance && (
            <Card title="Compliance & Execution Readiness" actions={<StatusBadge status={compliance.readyForClosure ? 'verified' : 'pending'} />}>
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '0.9rem' }}>
                <span><strong>Actions Verified:</strong> {compliance.verifiedCount}/{compliance.totalActions}</span>
                <span><strong>Overdue:</strong> {compliance.overdueCount}</span>
                <span><strong>Blocked:</strong> {compliance.blockedActions.length}</span>
                <span><strong>Missing Evidence:</strong> {compliance.missingCompletionEvidence.length}</span>
                <span><strong>Pending Verification:</strong> {compliance.pendingVerification.length}</span>
                <span><strong>Incomplete 8D:</strong> {compliance.incompleteEightDSections.join(', ') || 'None'}</span>
              </div>
            </Card>
          )}

          {activePlanVersion && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {EXECUTION_FILTERS.map((f) => (
                <Button
                  key={f.key}
                  variant={executionFilter === f.key ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setExecutionFilter(f.key)}
                >
                  {f.label}
                </Button>
              ))}
            </div>
          )}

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
                      Outdated RCA Warning: This action plan references RCA v{activePlan.rcaVersionNumber}, which has been superseded.
                    </strong>
                  </div>
                </Card>
              )}

              <Card
                title={`Action Plan v${activePlanVersion.versionNumber}`}
                actions={<StatusBadge status={activePlanVersion.planStatus} />}
              >
                <p style={{ marginBottom: '6px' }}>{activePlanVersion.planSummary}</p>
                {canApprove && ['pending_approval', 'partially_approved'].includes(activePlanVersion.planStatus) && (
                  <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '10px', marginTop: '10px' }}>
                    <strong>Plan-Level Governance Review</strong>
                    {isPlanCreator && (
                      <p className="form-hint" style={{ color: 'var(--color-warning)', margin: '4px 0' }}>
                        Self-approval policy: another authorized reviewer must approve this plan.
                      </p>
                    )}
                    <textarea
                      className="form-control"
                      rows={2}
                      placeholder="Mandatory justification (min 10 characters)..."
                      value={planJustification}
                      onChange={(e) => setPlanJustification(e.target.value)}
                      disabled={submittingPlan}
                    />
                    <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                      {!isPlanCreator && (
                        <Button variant="primary" disabled={submittingPlan || planJustification.trim().length < 10} onClick={() => handlePlanReview('approved')}>
                          Approve Entire Plan
                        </Button>
                      )}
                      <Button variant="secondary" disabled={submittingPlan || planJustification.trim().length < 10} onClick={() => handlePlanReview('changes_requested')}>
                        Request Changes
                      </Button>
                      <Button variant="danger" disabled={submittingPlan || planJustification.trim().length < 10} onClick={() => handlePlanReview('rejected')}>
                        Reject Plan
                      </Button>
                    </div>
                  </div>
                )}
              </Card>

              <Card title="Containment & Correction">
                {containmentActions.length === 0 ? (
                  <EmptyState title="No matching containment actions" description="None match the current filter." />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {containmentActions.map((a) => (
                      <ActionCard key={a.id} action={a} causeById={causeById} fileNameById={fileNameById} canReviewAction={canApprove} justificationValue={actionJustifications[a.id] || ''} onJustificationChange={(id, val) => setActionJustifications((p) => ({ ...p, [id]: val }))} onReviewAction={handleActionReview} onOpenExecution={openExecutionDrawer} submittingId={submittingId} />
                    ))}
                  </div>
                )}
              </Card>

              <div className="grid-2col">
                <Card title="Corrective Actions (Occurrence)">
                  {correctiveActions.length === 0 ? (
                    <EmptyState title="No matching corrective actions" description="None match the current filter." />
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {correctiveActions.map((a) => (
                        <ActionCard key={a.id} action={a} causeById={causeById} fileNameById={fileNameById} canReviewAction={canApprove} justificationValue={actionJustifications[a.id] || ''} onJustificationChange={(id, val) => setActionJustifications((p) => ({ ...p, [id]: val }))} onReviewAction={handleActionReview} onOpenExecution={openExecutionDrawer} submittingId={submittingId} />
                      ))}
                    </div>
                  )}
                </Card>

                <Card title="Escape-Prevention Actions">
                  {escapeActions.length === 0 ? (
                    <EmptyState title="No matching escape actions" description="None match the current filter." />
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {escapeActions.map((a) => (
                        <ActionCard key={a.id} action={a} causeById={causeById} fileNameById={fileNameById} canReviewAction={canApprove} justificationValue={actionJustifications[a.id] || ''} onJustificationChange={(id, val) => setActionJustifications((p) => ({ ...p, [id]: val }))} onReviewAction={handleActionReview} onOpenExecution={openExecutionDrawer} submittingId={submittingId} />
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              <Card title="Preventive Actions">
                {preventiveActions.length === 0 ? (
                  <EmptyState title="No matching preventive actions" description="None match the current filter." />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {preventiveActions.map((a) => (
                      <ActionCard key={a.id} action={a} causeById={causeById} fileNameById={fileNameById} canReviewAction={canApprove} justificationValue={actionJustifications[a.id] || ''} onJustificationChange={(id, val) => setActionJustifications((p) => ({ ...p, [id]: val }))} onReviewAction={handleActionReview} onOpenExecution={openExecutionDrawer} submittingId={submittingId} />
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
                        <div key={h.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: '8px 10px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <strong>{h.entityType} (v{h.planVersionNumber})</strong>
                            <StatusBadge status={h.decision} />
                          </div>
                          <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>{h.justification}</p>
                          <div className="form-hint" style={{ marginBottom: 0 }}>
                            {h.reviewerName || h.reviewerUserId} · {formatTimestamp(h.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card title="Plan Version History">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {(activePlan?.versions || []).map((pv) => (
                      <div key={pv.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
                        <div>
                          <strong>v{pv.versionNumber}</strong> — {pv.planStatus}
                        </div>
                        <Button variant={activePlanVersion.versionNumber === pv.versionNumber ? 'primary' : 'secondary'} onClick={() => handleSelectPlanVersion(pv.versionNumber)}>
                          {activePlanVersion.versionNumber === pv.versionNumber ? 'Viewing' : 'View'}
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

      <Drawer
        isOpen={Boolean(selectedAction)}
        title={selectedAction ? `Execution & Verification — ${selectedAction.title}` : 'Action Execution'}
        onClose={() => {
          setSelectedAction(null);
          setExecutionDetails(null);
        }}
      >
        {executionDetails && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <strong>Current Status:</strong> <StatusBadge status={executionDetails.action.status} />
              {executionDetails.action.isOverdue && <span style={{ color: 'var(--color-danger)', marginLeft: '8px' }}>OVERDUE</span>}
            </div>

            {hasPermission('actions.assign') && ['approved', 'assigned'].includes(executionDetails.action.status) && (
              <div style={{ border: '1px solid var(--color-border)', padding: '10px', borderRadius: 'var(--radius-sm)' }}>
                <strong>Assign Owner &amp; Target Date</strong>
                <select
                  className="form-control"
                  value={assignForm.assigned_user_id}
                  onChange={(e) => setAssignForm((p) => ({ ...p, assigned_user_id: e.target.value }))}
                  style={{ marginTop: '6px' }}
                >
                  <option value="">Select user...</option>
                  {assignableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.role})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  className="form-control"
                  value={assignForm.target_date}
                  onChange={(e) => setAssignForm((p) => ({ ...p, target_date: e.target.value }))}
                  style={{ marginTop: '6px' }}
                />
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="Internal instructions..."
                  value={assignForm.instructions}
                  onChange={(e) => setAssignForm((p) => ({ ...p, instructions: e.target.value }))}
                  style={{ marginTop: '6px' }}
                />
                <Button variant="primary" size="sm" onClick={handleAssignAction} disabled={execBusy || !assignForm.assigned_user_id} style={{ marginTop: '8px' }}>
                  Save Assignment
                </Button>
              </div>
            )}

            {executionDetails.action.status === 'assigned' && (
              <Button variant="primary" onClick={handleStartAction} disabled={execBusy}>
                Start Work
              </Button>
            )}

            {['assigned', 'in_progress', 'failed_verification'].includes(executionDetails.action.status) && (
              <div style={{ border: '1px solid var(--color-border)', padding: '10px', borderRadius: 'var(--radius-sm)' }}>
                <strong>Post Progress Update</strong>
                <select
                  className="form-control"
                  value={progressForm.category}
                  onChange={(e) => setProgressForm((p) => ({ ...p, category: e.target.value }))}
                  style={{ marginTop: '6px' }}
                >
                  <option value="progress">progress</option>
                  <option value="blocked">blocked</option>
                  <option value="clarification_required">clarification_required</option>
                  <option value="ready_for_verification">ready_for_verification</option>
                </select>
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="Progress note..."
                  value={progressForm.update_text}
                  onChange={(e) => setProgressForm((p) => ({ ...p, update_text: e.target.value }))}
                  style={{ marginTop: '6px' }}
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="form-control"
                  placeholder="Self-reported % (optional)"
                  value={progressForm.self_reported_pct}
                  onChange={(e) => setProgressForm((p) => ({ ...p, self_reported_pct: e.target.value }))}
                  style={{ marginTop: '6px' }}
                />
                <Button variant="secondary" size="sm" onClick={handleAddProgress} disabled={execBusy || progressForm.update_text.trim().length < 3} style={{ marginTop: '8px' }}>
                  Submit Progress
                </Button>
              </div>
            )}

            {hasPermission('evidence.upload') && ['assigned', 'in_progress', 'failed_verification'].includes(executionDetails.action.status) && (
              <div style={{ border: '1px solid var(--color-border)', padding: '10px', borderRadius: 'var(--radius-sm)' }}>
                <strong>Upload Completion Evidence</strong>
                <input
                  type="file"
                  accept=".pdf,.csv"
                  className="form-control"
                  onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                  style={{ marginTop: '6px' }}
                />
                <input
                  type="text"
                  className="form-control"
                  placeholder="Evidence description (min 5 chars)..."
                  value={evidenceDesc}
                  onChange={(e) => setEvidenceDesc(e.target.value)}
                  style={{ marginTop: '6px' }}
                />
                <Button variant="secondary" size="sm" onClick={handleUploadCompletionEvidence} disabled={execBusy || !evidenceFile || evidenceDesc.trim().length < 5} style={{ marginTop: '8px' }}>
                  Upload &amp; Link Evidence
                </Button>
              </div>
            )}

            {executionDetails.action.status === 'in_progress' && (
              <Button variant="primary" onClick={handleSubmitVerification} disabled={execBusy || executionDetails.completionEvidence.length === 0}>
                Submit for Verification
              </Button>
            )}

            <div className="grid-2col" style={{ border: '1px solid var(--color-border)', padding: '10px', borderRadius: 'var(--radius-sm)' }}>
              <div>
                <strong>Criteria</strong>
                <p className="form-hint">{executionDetails.action.completion_criteria}</p>
                {executionDetails.verificationCriteria && (
                  <p className="form-hint">
                    <strong>Acceptance:</strong> {executionDetails.verificationCriteria.acceptance_criteria}
                  </p>
                )}
              </div>
              <div>
                <strong>Submitted Evidence ({executionDetails.completionEvidence.length})</strong>
                {executionDetails.completionEvidence.map((ev) => (
                  <div key={ev.id} className="form-hint">
                    {ev.original_filename} — {ev.description}
                  </div>
                ))}
              </div>
            </div>

            {hasPermission('actions.verify') && executionDetails.action.status === 'submitted_for_verification' && (
              <div style={{ border: '1px solid var(--color-border)', padding: '10px', borderRadius: 'var(--radius-sm)' }}>
                <strong>Human Effectiveness Verification</strong>
                <select
                  className="form-control"
                  value={verifyForm.result}
                  onChange={(e) => setVerifyForm((p) => ({ ...p, result: e.target.value }))}
                  style={{ marginTop: '6px' }}
                >
                  <option value="passed">passed (Mark Verified)</option>
                  <option value="failed">failed (Failed Verification)</option>
                  <option value="inconclusive">inconclusive (Return to In Progress)</option>
                </select>
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="Verification justification / notes..."
                  value={verifyForm.verification_notes}
                  onChange={(e) => setVerifyForm((p) => ({ ...p, verification_notes: e.target.value }))}
                  style={{ marginTop: '6px' }}
                />
                {verifyForm.result === 'inconclusive' && (
                  <textarea
                    className="form-control"
                    rows={2}
                    placeholder="Missing information (one per line)..."
                    value={verifyForm.missing_text}
                    onChange={(e) => setVerifyForm((p) => ({ ...p, missing_text: e.target.value }))}
                    style={{ marginTop: '6px' }}
                  />
                )}
                <Button variant="primary" size="sm" onClick={handleVerifyAction} disabled={execBusy || verifyForm.verification_notes.trim().length < 5} style={{ marginTop: '8px' }}>
                  Record Verification
                </Button>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </PageContainer>
  );
}
