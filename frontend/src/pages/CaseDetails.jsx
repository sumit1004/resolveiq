import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Download, Edit3, Search, Trash2, Upload } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Input } from '../components/forms/Input.jsx';
import { Select } from '../components/forms/Select.jsx';
import { Textarea } from '../components/forms/Textarea.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { ErrorState } from '../components/feedback/ErrorState.jsx';
import { ConfirmDialog } from '../components/feedback/ConfirmDialog.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import {
  assignCaseRequest,
  getCaseByIdRequest,
  listCaseLogsRequest,
  updateCaseRequest,
  updateCaseStatusRequest
} from '../services/case.service.js';
import {
  archiveEvidenceRequest,
  getEvidenceDownloadUrl,
  listCaseEvidenceRequest,
  searchCaseEvidenceRequest,
  uploadCaseEvidenceRequest
} from '../services/evidence.service.js';
import { getCaseTriageRequest, runCaseTriageRequest } from '../services/agent.service.js';
import { listAssignableUsersRequest } from '../services/user.service.js';
import { formatTimestamp } from '../utils/formatters.js';

const SEVERITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' }
];

const STATUS_TRANSITIONS = {
  new: ['under_review', 'investigating', 'waiting_for_information', 'waiting_for_evidence'],
  under_review: ['investigating', 'waiting_for_information', 'waiting_for_evidence', 'pending_approval', 'closed'],
  investigating: ['waiting_for_information', 'waiting_for_evidence', 'pending_approval', 'action_in_progress', 'report_review'],
  waiting_for_information: ['under_review', 'investigating', 'waiting_for_evidence'],
  waiting_for_evidence: ['under_review', 'investigating', 'waiting_for_information'],
  pending_approval: ['investigating', 'action_in_progress', 'report_review', 'closed'],
  action_in_progress: ['pending_approval', 'report_review', 'closed'],
  report_review: ['pending_approval', 'action_in_progress', 'closed'],
  closed: []
};

export function CaseDetails() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'overview';
  const { hasPermission } = useAuth();
  const { addToast } = useToast();

  const [caseData, setCaseData] = useState(null);
  const [files, setFiles] = useState([]);
  const [logs, setLogs] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [evidenceSearch, setEvidenceSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchingEvidence, setSearchingEvidence] = useState(false);
  const [triage, setTriage] = useState(null);
  const [runningTriage, setRunningTriage] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [caseRes, filesRes, logsRes, triageRes] = await Promise.all([
        getCaseByIdRequest(id),
        listCaseEvidenceRequest(id),
        listCaseLogsRequest(id),
        getCaseTriageRequest(id).catch(() => ({ data: { latest: null } }))
      ]);
      setTriage(triageRes.data?.latest || null);
      const c = caseRes.data?.case;
      setCaseData(c);
      setEditForm({
        customer_name: c.customer_name || '',
        supplier_name: c.supplier_name || '',
        part_number: c.part_number || '',
        batch_number: c.batch_number || '',
        defect_category: c.defect_category || '',
        defect_description: c.defect_description || '',
        severity: c.severity || 'medium',
        additional_notes: c.additional_notes || ''
      });
      setFiles(filesRes.data?.files || []);
      setLogs(logsRes.data?.logs || []);

      if (hasPermission('cases.assign')) {
        try {
          const usersRes = await listAssignableUsersRequest();
          setUsers(usersRes.data?.users || []);
        } catch {
          // Ignore if unavailable
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to load case details.');
    } finally {
      setLoading(false);
    }
  }, [id, hasPermission]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    setSavingEdit(true);
    try {
      await updateCaseRequest(id, editForm);
      addToast({ title: 'Case Updated', message: 'Changes saved.', variant: 'success' });
      setIsEditing(false);
      await loadAll();
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, variant: 'error' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    if (!nextStatus) return;
    try {
      await updateCaseStatusRequest(id, { status: nextStatus });
      addToast({
        title: 'Status Updated',
        message: `Case moved to ${nextStatus.replace(/_/g, ' ')}.`,
        variant: 'success'
      });
      await loadAll();
    } catch (err) {
      addToast({ title: 'Status Transition Failed', message: err.message, variant: 'error' });
    }
  };

  const handleAssignChange = async (assignedTo) => {
    try {
      await assignCaseRequest(id, assignedTo || null);
      addToast({ title: 'Assignment Updated', message: 'Case owner updated.', variant: 'success' });
      await loadAll();
    } catch (err) {
      addToast({ title: 'Assignment Failed', message: err.message, variant: 'error' });
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await uploadCaseEvidenceRequest(id, file);
      addToast({ title: 'File Uploaded', message: `${file.name} attached.`, variant: 'success' });
      await loadAll();
    } catch (err) {
      addToast({ title: 'Upload Failed', message: err.message, variant: 'error' });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    try {
      await archiveEvidenceRequest(archiveTarget.id);
      addToast({
        title: 'File Archived',
        message: `${archiveTarget.original_filename} archived.`,
        variant: 'info'
      });
      setArchiveTarget(null);
      await loadAll();
    } catch (err) {
      addToast({ title: 'Archive Failed', message: err.message, variant: 'error' });
    }
  };

  const handleEvidenceSearch = async (event) => {
    event.preventDefault();
    const q = evidenceSearch.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    setSearchingEvidence(true);
    try {
      const res = await searchCaseEvidenceRequest(id, q);
      setSearchResults(res.data?.matches || []);
    } catch (err) {
      addToast({ title: 'Search Failed', message: err.message, variant: 'error' });
    } finally {
      setSearchingEvidence(false);
    }
  };

  const handleRunTriage = async () => {
    setRunningTriage(true);
    try {
      const res = await runCaseTriageRequest(id, triage ? 'reinvestigation' : 'initial');
      setTriage(res.data?.triage || null);
      addToast({
        title: 'Intake & Triage Complete',
        message: 'Triage assessment and recommendations saved.',
        variant: 'success'
      });
      await loadAll();
    } catch (err) {
      addToast({
        title: 'Triage Failed',
        message: err.message || 'Unable to run Intake & Triage Agent.',
        variant: 'error'
      });
    } finally {
      setRunningTriage(false);
    }
  };

  if (loading) {
    return (
      <PageContainer title="Case Details">
        <LoadingState message="Loading complaint case..." />
      </PageContainer>
    );
  }

  if (error || !caseData) {
    return (
      <PageContainer title="Case Details">
        <ErrorState title="Case Unavailable" message={error || 'Case not found.'} onRetry={loadAll} />
      </PageContainer>
    );
  }

  const allowedNextStatuses = STATUS_TRANSITIONS[caseData.status] || [];

  const fileColumns = [
    { key: 'original_filename', header: 'Filename' },
    { key: 'file_extension', header: 'Type', render: (r) => r.file_extension.toUpperCase() },
    { key: 'file_size', header: 'Size', render: (r) => `${(r.file_size / 1024).toFixed(1)} KB` },
    {
      key: 'processing_status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.processing_status} />
    },
    { key: 'uploaded_by_name', header: 'Uploaded By', render: (r) => r.uploaded_by_name || '—' },
    { key: 'created_at', header: 'Uploaded At', render: (r) => formatTimestamp(r.created_at) },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div style={{ display: 'flex', gap: '8px' }}>
          <a
            href={getEvidenceDownloadUrl(r.id)}
            className="btn btn-secondary btn-sm"
            download
          >
            <Download size={14} />
            <span>Download</span>
          </a>
          {hasPermission('evidence.upload') && (
            <Button variant="danger" size="sm" onClick={() => setArchiveTarget(r)}>
              <Trash2 size={14} />
            </Button>
          )}
        </div>
      )
    }
  ];

  return (
    <PageContainer
      title={`${caseData.case_number} — ${caseData.part_number}`}
      subtitle={`Batch ${caseData.batch_number} · Created by ${caseData.created_by_name || 'Unknown'} on ${formatTimestamp(caseData.created_at)}`}
      breadcrumbs={[
        { label: 'Overview', to: '/dashboard' },
        { label: 'Complaints', to: '/complaints' },
        { label: caseData.case_number }
      ]}
      actions={
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <StatusBadge status={caseData.severity} />
          <StatusBadge status={caseData.status} />
          {hasPermission('cases.update') && (
            <Button variant="secondary" onClick={() => setIsEditing((p) => !p)}>
              <Edit3 size={15} />
              <span>{isEditing ? 'Cancel Edit' : 'Edit Case'}</span>
            </Button>
          )}
          <Link to={`/investigations/${caseData.id}`} className="btn btn-primary">
            Investigation Workspace
          </Link>
        </div>
      }
    >
      <div
        role="tablist"
        aria-label="Case Workspace Sections"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '20px',
          paddingBottom: '12px',
          borderBottom: '1px solid var(--color-border)'
        }}
      >
        {[
          { key: 'overview', label: '1. Overview' },
          { key: 'investigation', label: '2. Agent Investigation' },
          { key: 'evidence', label: `3. Evidence (${files.length})` },
          { key: 'decisions', label: '4. Decisions' },
          { key: 'actions', label: '5. Actions' },
          { key: 'report', label: '6. Report (8D)' }
        ].map((tab) => (
          <Button
            key={tab.key}
            role="tab"
            aria-selected={activeTab === tab.key}
            variant={activeTab === tab.key ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setSearchParams({ tab: tab.key })}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {activeTab === 'investigation' && (
        <Card title="Agent Investigation & Hypotheses" style={{ marginBottom: '20px' }}>
          <p className="form-hint">
            Triage status: <strong>{triage ? 'Completed' : 'Not yet run'}</strong>
            {triage?.recommended_severity ? ` · Recommended severity: ${triage.recommended_severity}` : ''}
          </p>
          {triage?.complaint_summary && <p>{triage.complaint_summary}</p>}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to={`/investigations/${caseData.id}`} className="btn btn-primary">
              Open Full Investigation &amp; Findings
            </Link>
            <Link to={`/root-cause/${caseData.id}`} className="btn btn-secondary">
              Open 5-Why &amp; 6M Root Cause
            </Link>
          </div>
        </Card>
      )}

      {activeTab === 'decisions' && (
        <Card title="Human Decisions & Approvals" style={{ marginBottom: '20px' }}>
          <p className="form-hint">
            AI recommendations require explicit human review. Self-approval is prohibited.
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to={`/root-cause/${caseData.id}`} className="btn btn-secondary">
              Review Root Causes
            </Link>
            <Link to={`/actions/${caseData.id}`} className="btn btn-primary">
              Review &amp; Approve CAPA Plan
            </Link>
          </div>
        </Card>
      )}

      {activeTab === 'actions' && (
        <Card title="Corrective Actions & Verification" style={{ marginBottom: '20px' }}>
          <p className="form-hint">
            Manage action owners, execution progress, completion evidence, and effectiveness verification.
          </p>
          <Link to={`/actions/${caseData.id}`} className="btn btn-primary">
            Open Actions &amp; Verification Panel
          </Link>
        </Card>
      )}

      {activeTab === 'report' && (
        <Card title="D0–D8 Report & Closure" style={{ marginBottom: '20px' }}>
          <p className="form-hint">
            Review D0–D8 completeness, missing information warnings, and final human closure gate.
          </p>
          <Link to={`/reports/${caseData.id}`} className="btn btn-primary">
            Open 8D Report &amp; Closure
          </Link>
        </Card>
      )}

      {Array.isArray(caseData.participants) && caseData.participants.length > 0 && activeTab === 'overview' && (
        <Card title={`Case Participants (${caseData.participants.length})`} style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {caseData.participants.map((p) => (
              <span
                key={p.user_id}
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '4px 10px',
                  fontSize: '12px',
                  backgroundColor: 'var(--color-surface-muted)'
                }}
              >
                <strong>{p.full_name}</strong> ({p.participant_role})
              </span>
            ))}
          </div>
        </Card>
      )}

      <div className="grid-2col">
        <Card title="Case Information">
          {isEditing ? (
            <form onSubmit={handleSaveEdit}>
              <div className="form-grid-2">
                <Input
                  label="Customer"
                  value={editForm.customer_name}
                  onChange={(e) => setEditForm((f) => ({ ...f, customer_name: e.target.value }))}
                />
                <Input
                  label="Supplier"
                  value={editForm.supplier_name}
                  onChange={(e) => setEditForm((f) => ({ ...f, supplier_name: e.target.value }))}
                />
                <Input
                  label="Part Number"
                  required
                  value={editForm.part_number}
                  onChange={(e) => setEditForm((f) => ({ ...f, part_number: e.target.value }))}
                />
                <Input
                  label="Batch Number"
                  required
                  value={editForm.batch_number}
                  onChange={(e) => setEditForm((f) => ({ ...f, batch_number: e.target.value }))}
                />
              </div>
              <Select
                label="Severity"
                options={SEVERITY_OPTIONS}
                value={editForm.severity}
                onChange={(e) => setEditForm((f) => ({ ...f, severity: e.target.value }))}
              />
              <Textarea
                label="Defect Description"
                required
                value={editForm.defect_description}
                onChange={(e) => setEditForm((f) => ({ ...f, defect_description: e.target.value }))}
              />
              <Textarea
                label="Additional Notes"
                value={editForm.additional_notes}
                onChange={(e) => setEditForm((f) => ({ ...f, additional_notes: e.target.value }))}
              />
              <Button type="submit" variant="primary" disabled={savingEdit}>
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </Button>
            </form>
          ) : (
            <dl className="profile-dl">
              <div>
                <dt>Customer / Reference</dt>
                <dd>
                  {caseData.customer_name || '—'} ({caseData.complaint_reference || 'No ref'})
                </dd>
              </div>
              <div>
                <dt>Supplier</dt>
                <dd>{caseData.supplier_name || '—'}</dd>
              </div>
              <div>
                <dt>Defect</dt>
                <dd>{caseData.defect_description}</dd>
              </div>
              <div>
                <dt>Quantities (Rejected / Inspected)</dt>
                <dd>
                  {caseData.rejected_quantity ?? 0} / {caseData.inspected_quantity ?? '—'}
                </dd>
              </div>
              <div>
                <dt>Measurement &amp; Tolerance</dt>
                <dd>
                  {caseData.measurement_value !== null
                    ? `${caseData.measurement_value} ${caseData.measurement_unit || ''} (Tol: ${caseData.tolerance_min ?? '—'} to ${caseData.tolerance_max ?? '—'})`
                    : 'No numeric measurement'}
                </dd>
              </div>
              <div>
                <dt>Response Deadline</dt>
                <dd>{formatTimestamp(caseData.response_deadline)}</dd>
              </div>
            </dl>
          )}
        </Card>

        <Card title="Workflow Controls & Assignment">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {hasPermission('cases.update') && (
              <Select
                label="Transition Case Status"
                options={[
                  { value: '', label: `Current: ${caseData.status.replace(/_/g, ' ')}` },
                  ...allowedNextStatuses.map((s) => ({
                    value: s,
                    label: `Move to: ${s.replace(/_/g, ' ')}`
                  }))
                ]}
                value=""
                onChange={(e) => handleStatusChange(e.target.value)}
                disabled={allowedNextStatuses.length === 0}
              />
            )}

            {hasPermission('cases.assign') && (
              <Select
                label="Assigned Owner"
                options={[
                  { value: '', label: 'Unassigned' },
                  ...users.map((u) => ({ value: u.id, label: `${u.full_name} (${u.role})` }))
                ]}
                value={caseData.assigned_to || ''}
                onChange={(e) => handleAssignChange(e.target.value)}
              />
            )}

            <div>
              <div className="form-label" style={{ marginBottom: '6px' }}>
                Last Updated
              </div>
              <div className="form-hint">{formatTimestamp(caseData.updated_at)}</div>
            </div>
          </div>
        </Card>
      </div>

      <div style={{ marginBottom: 'var(--section-gap)' }}>
        <Card
          title="Evidence Attachments (PDF / CSV)"
          noPadding
          actions={
            hasPermission('evidence.upload') && (
              <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} />
                <span>{uploading ? 'Uploading...' : 'Upload Evidence'}</span>
                <input
                  type="file"
                  accept=".pdf,.csv"
                  style={{ display: 'none' }}
                  disabled={uploading}
                  onChange={handleFileUpload}
                />
              </label>
            )
          }
        >
          <DataTable
            columns={fileColumns}
            rows={files}
            emptyTitle="No evidence files attached"
            emptyDescription="Upload PDF complaint reports or CSV inspection logs for this case."
          />
        </Card>
      </div>

      <div style={{ marginBottom: 'var(--section-gap)' }}>
        <Card
          title="Intake & Triage Specialist Assessment"
          actions={
            hasPermission('investigation.run') && (
              <Button variant="primary" size="sm" onClick={handleRunTriage} disabled={runningTriage}>
                {runningTriage
                  ? 'Running Triage...'
                  : triage
                    ? 'Re-run Intake & Triage'
                    : 'Run Intake & Triage'}
              </Button>
            )
          }
        >
          {!triage ? (
            <p className="form-hint" style={{ marginBottom: 0 }}>
              No triage assessment has been run for this case yet. Click &ldquo;Run Intake &amp;
              Triage&rdquo; to extract structured facts, detect missing fields, and evaluate
              severity/routing recommendations.
            </p>
          ) : (
            <div className="grid-2col" style={{ marginBottom: 0 }}>
              <div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
                  <strong>Recommended Severity:</strong>
                  <StatusBadge status={triage.recommended_severity} />
                  <span className="form-hint">Confidence: {triage.ai_confidence}</span>
                </div>
                <p style={{ fontSize: 'var(--text-sm)', marginBottom: '8px' }}>
                  {triage.severity_reason}
                </p>
                <div style={{ fontSize: 'var(--text-sm)' }}>
                  <strong>Suggested Routing:</strong>{' '}
                  <StatusBadge status={triage.suggested_role} />
                  <div className="form-hint" style={{ marginTop: '4px' }}>
                    {triage.routing_reason}
                  </div>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-sm)', marginBottom: '6px' }}>
                  <strong>Missing Information:</strong>{' '}
                  {Array.isArray(triage.missing_fields_json) && triage.missing_fields_json.length > 0
                    ? triage.missing_fields_json.join(', ')
                    : 'None detected'}
                </div>
                <div style={{ fontSize: 'var(--text-sm)' }}>
                  <strong>Contradictions:</strong>{' '}
                  {Array.isArray(triage.contradictions_json) && triage.contradictions_json.length > 0
                    ? triage.contradictions_json.map((c, idx) => (
                        <div key={idx} className="form-error">
                          {c.description}
                        </div>
                      ))
                    : 'None detected'}
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      <div style={{ marginBottom: 'var(--section-gap)' }}>
        <Card title="Search Extracted Evidence Content">
          <form className="filter-bar" onSubmit={handleEvidenceSearch} style={{ marginBottom: searchResults.length ? '12px' : 0 }}>
            <Input
              name="evidenceSearch"
              placeholder="Search part, batch, defect, measurement..."
              value={evidenceSearch}
              onChange={(e) => setEvidenceSearch(e.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={searchingEvidence}>
              <Search size={14} />
              <span>{searchingEvidence ? 'Searching...' : 'Search Content'}</span>
            </Button>
          </form>
          {searchResults.length > 0 && (
            <div style={{ display: 'grid', gap: '8px' }}>
              {searchResults.map((match) => (
                <div
                  key={match.chunkId}
                  style={{
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    padding: '10px',
                    backgroundColor: 'var(--color-surface-muted)'
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 600 }}>
                    {match.originalFilename} ·{' '}
                    {match.referenceType === 'page'
                      ? `Page ${match.referenceNumber}`
                      : `Row ${match.referenceNumber}`}
                  </div>
                  <div className="form-hint" style={{ marginTop: '4px' }}>
                    {match.snippet}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card title="Case Activity History">
        {logs.length === 0 ? (
          <p className="form-hint" style={{ marginBottom: 0 }}>
            No activity recorded yet.
          </p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '8px' }}>
            {logs.map((log) => (
              <li key={log.id}>
                <strong>{log.description}</strong>{' '}
                <span className="form-hint">
                  — {log.actor_name || 'System'} · {formatTimestamp(log.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        title="Archive Evidence File"
        message={`Archive "${archiveTarget?.original_filename}"? The file record will be preserved in audit history.`}
        confirmLabel="Archive"
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </PageContainer>
  );
}
