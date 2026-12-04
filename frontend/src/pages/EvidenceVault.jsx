import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Trash2 } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';
import { ConfirmDialog } from '../components/feedback/ConfirmDialog.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import {
  archiveEvidenceRequest,
  getEvidenceDownloadUrl,
  listAllEvidenceRequest
} from '../services/evidence.service.js';
import { formatTimestamp } from '../utils/formatters.js';

export function EvidenceVault() {
  const { hasPermission } = useAuth();
  const { addToast } = useToast();

  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [archiveTarget, setArchiveTarget] = useState(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await listAllEvidenceRequest();
      setFiles(response.data?.files || []);
    } catch (err) {
      setError(err.message || 'Unable to load evidence files.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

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
      await loadFiles();
    } catch (err) {
      addToast({ title: 'Archive Failed', message: err.message, variant: 'error' });
    }
  };

  const columns = [
    { key: 'original_filename', header: 'Filename' },
    {
      key: 'case_number',
      header: 'Case #',
      render: (r) => <Link to={`/cases/${r.case_id}`}>{r.case_number}</Link>
    },
    { key: 'document_type', header: 'Document Type' },
    { key: 'file_size', header: 'Size', render: (r) => `${(r.file_size / 1024).toFixed(1)} KB` },
    { key: 'created_at', header: 'Upload Date', render: (r) => formatTimestamp(r.created_at) },
    { key: 'uploaded_by_name', header: 'Uploaded By', render: (r) => r.uploaded_by_name || '—' },
    {
      key: 'processing_status',
      header: 'Processing Status',
      render: (r) => <StatusBadge status={r.processing_status} />
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div style={{ display: 'flex', gap: '8px' }}>
          <a href={getEvidenceDownloadUrl(r.id)} className="btn btn-secondary btn-sm" download>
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
      title="Evidence Vault"
      subtitle="Central repository of supplier inspection logs, calibration certificates, and complaint PDFs."
      breadcrumbs={[{ label: 'Overview', to: '/' }, { label: 'Evidence' }]}
    >
      <DataTable
        columns={columns}
        rows={files}
        loading={loading}
        error={error}
        onRetry={loadFiles}
        emptyTitle="No evidence files uploaded"
        emptyDescription="Upload PDF or CSV evidence from any Case Details page or Complaint Intake."
      />

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        title="Archive Evidence File"
        message={`Archive "${archiveTarget?.original_filename}"?`}
        confirmLabel="Archive"
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </PageContainer>
  );
}
