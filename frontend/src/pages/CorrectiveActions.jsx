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
  generateActionPlanRequest,
  getCaseActionPlanRequest,
  getCaseActionPlanVersionRequest,
  getCaseRcaRequest,
  getCaseRcaValidationRequest,
  getCaseRcaVersionRequest,
  listCaseActionPlansRequest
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

function ActionCard({ action, causeById, fileNameById }) {
  const sourceCause = causeById.get(action.sourceCauseId);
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
          <div>
            <strong>Failure Condition:</strong> {action.verification.failureCondition} |{' '}
            <strong>Escalation:</strong> {action.verification.escalationRecommendation}
          </div>
        </div>
      )}
    </div>
  );
}

export function CorrectiveActions() {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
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
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const fileNameById = useMemo(() => {
    const map = new Map();
    for (const f of evidenceFiles) map.set(f.id, f.original_filename);
    return map;
  }, [evidenceFiles]);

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
        const detailRes = await getCaseActionPlanRequest(caseId, loadedPlans[0].id);
        const fullPlan = detailRes.data?.plan || null;
        setActivePlan(fullPlan);
        setActivePlanVersion(fullPlan?.latestVersion || null);
      } else {
        setActivePlan(null);
        setActivePlanVersion(null);
      }
    } catch (err) {
      setError(err.message || 'Failed to load Action Planner workspace.');
    } finally {
      setLoading(false);
    }
  }, [caseId]);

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
    const rcaObj = rcaVerRes.data?.version || null;
    setActiveRca(rcaObj);
    setValidationState(valRes?.data || null);

    const matchingPlan = plans.find((p) => p.rcaVersionNumber === Number(versionNum));
    if (matchingPlan) {
      const detailRes = await getCaseActionPlanRequest(caseId, matchingPlan.id);
      setActivePlan(detailRes.data?.plan || null);
      setActivePlanVersion(detailRes.data?.plan?.latestVersion || null);
    } else {
      setActivePlan(null);
      setActivePlanVersion(null);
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
    setError('');
    try {
      const res = await generateActionPlanRequest(caseId, {
        rca_version: selectedRcaVersion || undefined,
        run_type: activePlan ? 'reinvestigation' : 'initial'
      });
      const generatedPlan = res.data?.plan || null;
      setActivePlan(generatedPlan);
      setActivePlanVersion(generatedPlan?.latestVersion || null);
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
      addToast({
        title: 'Action Plan Generation Failed',
        message: err.message || 'Unable to generate action plan.',
        variant: 'error'
      });
    } finally {
      setGenerating(false);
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

  return (
    <PageContainer
      title={caseRecord ? `Action Planner — ${caseRecord.case_number}` : 'Corrective & Preventive Action Planner'}
      subtitle="Draft containment, corrective, preventive, escape-prevention, and verification plans grounded in validated RCA."
      breadcrumbs={[
        { label: 'Overview', to: '/' },
        { label: 'Complaints', to: '/complaints' },
        { label: 'Action Planner' }
      ]}
      actions={
        caseId && (
          <>
            <Button variant="secondary" onClick={loadWorkspace} disabled={loading || generating}>
              <RefreshCw size={15} />
              <span>Refresh</span>
            </Button>
            <Link to={`/root-cause/${caseId}`} className="btn btn-secondary">
              Back to Root Cause
            </Link>
            {hasPermission('actions.create') && (
              <Button variant="primary" onClick={handleGeneratePlan} disabled={generating || !activeRca}>
                <Play size={15} />
                <span>{generating ? 'Planning...' : activePlan ? 'Regenerate Draft Plan' : 'Generate Draft Plan'}</span>
              </Button>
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
            <EmptyState
              title="No complaint cases available"
              description="Create a complaint case and complete RCA before generating an action plan."
            />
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
          <Button variant="secondary" onClick={loadWorkspace}>
            Retry
          </Button>
        </Card>
      ) : !activeRca ? (
        <Card title="RCA Required">
          <EmptyState
            title="No Root Cause Analysis found for this case"
            description="Generate an RCA (and optionally validate causes) before creating an action plan."
          />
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
                      <span>{c.title}</span>{' '}
                      <StatusBadge status={val ? val.validationStatus : c.validationStatus} />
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
                      <span>{c.title}</span>{' '}
                      <StatusBadge status={val ? val.validationStatus : c.validationStatus} />
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          {!activePlanVersion ? (
            <Card title="No Action Plan Generated Yet">
              <EmptyState
                title="Draft action plan not generated"
                description="Click Generate Draft Plan to create evidence-grounded containment, corrective, preventive, and escape-prevention recommendations."
              />
            </Card>
          ) : (
            <>
              {activePlanVersion.isDraftOnly && (
                <Card>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--color-warning)' }}>
                    <AlertTriangle size={18} />
                    <strong>
                      DRAFT RECOMMENDATIONS ONLY — AI-generated actions are not approved, assigned, or executed. Human approval belongs to Phase 3D.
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
                <p className="form-hint" style={{ marginBottom: '8px' }}>
                  <strong>Eligibility:</strong> {activePlanVersion.eligibility?.reason}
                </p>
                {activePlanVersion.missingInformation?.length > 0 && (
                  <div>
                    <strong>Missing Information:</strong>
                    <ul style={{ marginTop: '4px', paddingLeft: '18px' }}>
                      {activePlanVersion.missingInformation.map((m, idx) => (
                        <li key={idx}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>

              <Card title="Containment & Correction Recommendations">
                {containmentActions.length === 0 ? (
                  <EmptyState title="No containment actions" description="None generated for this version." />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {containmentActions.map((a) => (
                      <ActionCard key={a.id} action={a} causeById={causeById} fileNameById={fileNameById} />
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
                        <ActionCard key={a.id} action={a} causeById={causeById} fileNameById={fileNameById} />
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
                        <ActionCard key={a.id} action={a} causeById={causeById} fileNameById={fileNameById} />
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
                      <ActionCard key={a.id} action={a} causeById={causeById} fileNameById={fileNameById} />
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
                        <strong>v{pv.versionNumber}</strong> — {pv.planStatus} ({pv.isDraftOnly ? 'DRAFT' : 'Verified Basis'})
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
            </>
          )}
        </div>
      )}
    </PageContainer>
  );
}
