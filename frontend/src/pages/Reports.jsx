import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, FileCheck2, RefreshCw } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { getCaseByIdRequest, listCasesRequest } from '../services/case.service.js';
import {
  closeCaseRequest,
  getCaseComplianceRequest,
  getCaseEightDReportRequest,
  prepareCaseEightDReportRequest
} from '../services/agent.service.js';

export function Reports() {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { addToast } = useToast();

  const [casesList, setCasesList] = useState([]);
  const [caseRecord, setCaseRecord] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [compliance, setCompliance] = useState(null);
  const [closureJustification, setClosureJustification] = useState('');
  const [loading, setLoading] = useState(true);
  const [preparing, setPreparing] = useState(false);
  const [closing, setClosing] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      if (!caseId) {
        const listRes = await listCasesRequest({ limit: 25, page: 1 });
        setCasesList(listRes.data?.cases || []);
        setCaseRecord(null);
        return;
      }
      const [caseRes, repRes, compRes] = await Promise.all([
        getCaseByIdRequest(caseId),
        getCaseEightDReportRequest(caseId),
        getCaseComplianceRequest(caseId).catch(() => null)
      ]);
      setCaseRecord(caseRes.data?.case || null);
      setReportData(repRes.data || null);
      setCompliance(compRes?.data?.compliance || null);
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handlePrepareDraft = async () => {
    if (!caseId) return;
    setPreparing(true);
    try {
      const res = await prepareCaseEightDReportRequest(caseId);
      setReportData(res.data || null);
      addToast({ title: '8D Draft Prepared', message: 'D0–D8 sections updated from verified case data.', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Prepare Failed', message: err.message, variant: 'error' });
    } finally {
      setPreparing(false);
    }
  };

  const handleCloseCase = async () => {
    if (!caseId) return;
    if (!window.confirm('Confirm closing this complaint case and approving the 8D report?')) return;
    setClosing(true);
    try {
      await closeCaseRequest(caseId, { closure_justification: closureJustification.trim() });
      setClosureJustification('');
      await loadReport();
      addToast({ title: 'Case Closed', message: 'Case closed and 8D report approved.', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Closure Blocked', message: err.message, variant: 'error' });
    } finally {
      setClosing(false);
    }
  };

  const activeReport = reportData?.report || reportData?.livePreview || null;
  const sections = activeReport?.sections || [];
  const incomplete = activeReport?.incompleteSections || [];

  return (
    <PageContainer
      title={caseRecord ? `8D Quality Report — ${caseRecord.case_number}` : '8D Quality Reports'}
      subtitle="Structured D0–D8 supplier recovery report built from verified case, RCA, and CAPA data."
      breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Reports' }]}
      actions={
        caseId && (
          <>
            <Button variant="secondary" onClick={loadReport} disabled={loading || preparing}>
              <RefreshCw size={15} />
              <span>Refresh</span>
            </Button>
            <Link to={`/actions/${caseId}`} className="btn btn-secondary">
              Action Board
            </Link>
            {hasPermission('reports.generate') && (
              <Button variant="primary" onClick={handlePrepareDraft} disabled={preparing}>
                <FileCheck2 size={15} />
                <span>{preparing ? 'Preparing...' : 'Prepare 8D Draft'}</span>
              </Button>
            )}
          </>
        )
      }
    >
      {loading ? (
        <LoadingState message="Loading 8D report workspace..." />
      ) : !caseId ? (
        <Card title="Select a Case for 8D Report">
          {casesList.length === 0 ? (
            <EmptyState title="No cases available" description="Create a case first." />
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
                  <Button variant="secondary" onClick={() => navigate(`/reports/${c.id}`)}>
                    Open 8D Report
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <Card
            title={reportData?.report ? `8D Report v${reportData.report.versionNumber}` : '8D Live Preview (Draft)'}
            actions={<StatusBadge status={activeReport?.reportStatus || 'draft'} />}
          >
            <p className="form-hint" style={{ marginBottom: 0 }}>
              Incomplete sections: {incomplete.length > 0 ? incomplete.join(', ') : 'None (ready for D8 closure)'}
            </p>
          </Card>

          <div className="eightd-list">
            {sections.map((section) => (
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
                  <StatusBadge status={section.status} />
                </div>
                <pre
                  style={{
                    margin: 0,
                    fontSize: '0.82rem',
                    whiteSpace: 'pre-wrap',
                    color: 'var(--color-text-secondary)'
                  }}
                >
                  {section.content ? JSON.stringify(section.content, null, 2) : 'Incomplete — no verified data yet.'}
                </pre>
              </div>
            ))}
          </div>

          {hasPermission('cases.close') && caseRecord?.status !== 'closed' && (
            <Card title="Case Closure & D8 Sign-Off Gate">
              <p className="form-hint">
                {compliance?.readyForClosure
                  ? 'All mandatory actions are verified and D0–D7 are complete. Provide closure justification to close this case.'
                  : `Closure blocked until all mandatory actions are verified and D0–D7 are complete. Incomplete: ${(compliance?.incompleteEightDSections || []).join(', ')}`}
              </p>
              <textarea
                className="form-control"
                rows={2}
                placeholder="Mandatory closure justification (min 10 chars)..."
                value={closureJustification}
                onChange={(e) => setClosureJustification(e.target.value)}
                disabled={closing}
              />
              <div style={{ marginTop: '8px' }}>
                <Button
                  variant="primary"
                  disabled={closing || !compliance?.readyForClosure || closureJustification.trim().length < 10}
                  onClick={handleCloseCase}
                >
                  <CheckCircle2 size={15} />
                  <span>{closing ? 'Closing...' : 'Approve 8D & Close Case'}</span>
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}
    </PageContainer>
  );
}
