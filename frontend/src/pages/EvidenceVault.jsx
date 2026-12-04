import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, RefreshCw, Trash2 } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';
import { Drawer } from '../components/feedback/Drawer.jsx';
import { LoadingState } from '../components/feedback/LoadingState.jsx';
import { ErrorState } from '../components/feedback/ErrorState.jsx';
import { ConfirmDialog } from '../components/feedback/ConfirmDialog.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import {
  archiveEvidenceRequest,
  getEvidenceDownloadUrl,
  getEvidenceExtractionRequest,
  listAllEvidenceRequest,
  processEvidenceRequest
} from '../services/evidence.service.js';
import { formatTimestamp } from '../utils/formatters.js';

export function EvidenceVault() {
  const { hasPermission } = useAuth();
  const { addToast } = useToast();

  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [archiveTarget, setArchiveTarget] = useState(null);

  const [previewTarget, setPreviewTarget] = useState(null);
  const [extraction, setExtraction] = useState(null);
  const [extractionLoading, setExtractionLoading] = useState(false);
  const [extractionError, setExtractionError] = useState('');
  const [retryingId, setRetryingId] = useState(null);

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

  const openPreview = async (fileRow) => {
    setPreviewTarget(fileRow);
    setExtraction(null);
    setExtractionError('');
    setExtractionLoading(true);
    try {
      const res = await getEvidenceExtractionRequest(fileRow.id);
      setExtraction(res.data?.extraction || null);
    } catch (err) {
      setExtractionError(err.message || 'Extraction preview is not available.');
    } finally {
      setExtractionLoading(false);
    }
  };

  const handleRetryProcess = async (fileRow) => {
    setRetryingId(fileRow.id);
    try {
      await processEvidenceRequest(fileRow.id, true);
      addToast({
        title: 'Evidence Processed',
        message: `${fileRow.original_filename} parsed successfully.`,
        variant: 'success'
      });
      await loadFiles();
    } catch (err) {
      addToast({
        title: 'Processing Failed',
        message: err.message || 'Could not process file.',
        variant: 'error'
      });
      await loadFiles();
    } finally {
      setRetryingId(null);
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
      await loadFiles();
    } catch (err) {
      addToast({ title: 'Archive Failed', message: err.message, variant: 'error' });
    }
  };

  const columns = [
    {
      key: 'original_filename',
      header: 'Filename',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.original_filename}</div>
          {r.extraction_error && (
            <div className="form-error" style={{ maxWidth: '280px' }}>
              {r.extraction_error}
            </div>
          )}
        </div>
      )
    },
    {
      key: 'case_number',
      header: 'Case #',
      render: (r) => <Link to={`/cases/${r.case_id}`}>{r.case_number}</Link>
    },
    {
      key: 'file_extension',
      header: 'Type',
      render: (r) => String(r.file_extension || '').toUpperCase()
    },
    {
      key: 'page_or_row_count',
      header: 'Pages / Rows',
      render: (r) =>
        r.page_or_row_count !== null && r.page_or_row_count !== undefined
          ? `${r.page_or_row_count} ${r.file_extension === 'pdf' ? 'pages' : 'rows'}`
          : '—'
    },
    {
      key: 'processing_status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.processing_status} />
    },
    { key: 'created_at', header: 'Upload Date', render: (r) => formatTimestamp(r.created_at) },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div style={{ display: 'flex', gap: '6px' }}>
          <Button variant="secondary" size="sm" onClick={() => openPreview(r)}>
            <Eye size={14} />
            <span>Preview</span>
          </Button>
          {hasPermission('evidence.upload') &&
            (r.processing_status === 'failed' || r.processing_status === 'uploaded') && (
              <Button
                variant="secondary"
                size="sm"
                disabled={retryingId === r.id}
                onClick={() => handleRetryProcess(r)}
              >
                <RefreshCw size={14} />
                <span>{retryingId === r.id ? 'Processing...' : 'Process'}</span>
              </Button>
            )}
          <a href={getEvidenceDownloadUrl(r.id)} className="btn btn-secondary btn-sm" download>
            <Download size={14} />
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
      subtitle="Uploaded supplier inspection logs, calibration certificates, and extracted document content."
      breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Evidence' }]}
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

      <Drawer
        isOpen={Boolean(previewTarget)}
        title={previewTarget?.original_filename || 'Extracted Content'}
        onClose={() => setPreviewTarget(null)}
      >
        {extractionLoading ? (
          <LoadingState message="Loading extracted content..." />
        ) : extractionError ? (
          <ErrorState title="No Extraction Available" message={extractionError} />
        ) : extraction ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <StatusBadge status={extraction.extractionStatus} />
              <span className="form-hint">
                Parser: {extraction.parserVersion} ·{' '}
                {extraction.documentFormat === 'pdf'
                  ? `${extraction.totalPages} pages`
                  : `${extraction.totalRows} rows`}
              </span>
            </div>

            {extraction.extractionStatus === 'requires_manual_review' && (
              <div className="alert alert--info">
                This scanned PDF has no extractable text and requires manual review.
              </div>
            )}

            {extraction.chunks?.map((chunk) => (
              <div
                key={chunk.id}
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px',
                  backgroundColor: 'var(--color-surface-muted)'
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                  {chunk.type === 'page'
                    ? `Page ${chunk.referenceNumber}`
                    : `Row ${chunk.referenceNumber}`}
                </div>
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'inherit',
                    fontSize: '13px'
                  }}
                >
                  {chunk.text || '(No text on this page)'}
                </pre>
              </div>
            ))}
          </div>
        ) : null}
      </Drawer>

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
