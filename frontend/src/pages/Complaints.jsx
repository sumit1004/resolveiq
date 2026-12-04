import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Input } from '../components/forms/Input.jsx';
import { Select } from '../components/forms/Select.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { listCasesRequest } from '../services/case.service.js';
import { formatTimestamp } from '../utils/formatters.js';

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'new', label: 'New' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'investigating', label: 'Investigating' },
  { value: 'waiting_for_information', label: 'Waiting for Information' },
  { value: 'waiting_for_evidence', label: 'Waiting for Evidence' },
  { value: 'pending_approval', label: 'Pending Approval' },
  { value: 'action_in_progress', label: 'Action in Progress' },
  { value: 'verification', label: 'Verification' },
  { value: 'ready_for_closure', label: 'Ready for Closure' },
  { value: 'report_review', label: 'Report Review' },
  { value: 'closed', label: 'Closed' }
];

const SEVERITY_OPTIONS = [
  { value: '', label: 'All Severities' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' }
];

export function Complaints() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [severity, setSeverity] = useState(searchParams.get('severity') || '');
  const [fromDate, setFromDate] = useState(searchParams.get('fromDate') || '');
  const [toDate, setToDate] = useState(searchParams.get('toDate') || '');
  const [page, setPage] = useState(1);

  const [cases, setCases] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCases = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await listCasesRequest({
        search,
        status,
        severity,
        fromDate,
        toDate,
        page,
        limit: 10
      });
      setCases(response.data?.cases || []);
      setTotalItems(response.meta?.total || 0);
      setTotalPages(response.meta?.totalPages || 1);
    } catch (err) {
      if (err.status === 404) {
        setCases([]);
        setError('');
      } else {
        setError(err.message || 'Unable to load complaints.');
      }
    } finally {
      setLoading(false);
    }
  }, [search, status, severity, fromDate, toDate, page]);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  const applyFilters = (event) => {
    event.preventDefault();
    setPage(1);
    const next = {};
    if (search.trim()) next.search = search.trim();
    if (status) next.status = status;
    if (severity) next.severity = severity;
    if (fromDate) next.fromDate = fromDate;
    if (toDate) next.toDate = toDate;
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearch('');
    setStatus('');
    setSeverity('');
    setFromDate('');
    setToDate('');
    setPage(1);
    setSearchParams({});
  };

  const exportVisibleCsv = () => {
    const safeCell = (val) => {
      const str = String(val ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const headers = ['Case Number', 'Customer', 'Supplier', 'Part Number', 'Batch Number', 'Severity', 'Status', 'Owner', 'Created At'];
    const lines = [
      headers.join(','),
      ...cases.map((row) =>
        [
          row.case_number,
          row.customer_name,
          row.supplier_name,
          row.part_number,
          row.batch_number,
          row.severity,
          row.status,
          row.assigned_to_name || 'Unassigned',
          row.created_at
        ]
          .map(safeCell)
          .join(',')
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `resolveiq-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters = Boolean(search.trim() || status || severity || fromDate || toDate);

  const columns = [
    { key: 'case_number', header: 'Case #' },
    { key: 'customer_name', header: 'Customer' },
    { key: 'supplier_name', header: 'Supplier' },
    { key: 'part_number', header: 'Part #' },
    { key: 'batch_number', header: 'Batch #' },
    { key: 'defect_category', header: 'Defect', render: (r) => r.defect_category || r.defect_description },
    { key: 'severity', header: 'Severity', render: (r) => <StatusBadge status={r.severity} /> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'assigned_to_name', header: 'Owner', render: (r) => r.assigned_to_name || 'Unassigned' },
    { key: 'created_at', header: 'Created', render: (r) => formatTimestamp(r.created_at) }
  ];

  return (
    <PageContainer
      title="Supplier Quality Complaints"
      subtitle="Track incoming customer complaints, batch defects, and investigation status."
      breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Complaints' }]}
      actions={
        <>
          <Button variant="secondary" onClick={exportVisibleCsv} disabled={loading || cases.length === 0}>
            Export CSV
          </Button>
          {hasPermission('cases.create') && (
            <Link to="/complaints/new" className="btn btn-primary">
              <Plus size={15} />
              <span>Create Complaint</span>
            </Link>
          )}
        </>
      }
    >
      <form className="filter-bar" onSubmit={applyFilters}>
        <Input
          name="search"
          aria-label="Search complaints"
          placeholder="Search case, part, batch..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          name="status"
          aria-label="Filter by status"
          options={STATUS_OPTIONS}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        />
        <Select
          name="severity"
          aria-label="Filter by severity"
          options={SEVERITY_OPTIONS}
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value);
            setPage(1);
          }}
        />
        <Input
          name="fromDate"
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
        />
        <Input
          name="toDate"
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
        />
        <Button type="submit" variant="secondary">
          Apply Filters
        </Button>
        {hasActiveFilters && (
          <Button type="button" variant="ghost" onClick={resetFilters}>
            Reset
          </Button>
        )}
      </form>

      <DataTable
        columns={columns}
        rows={cases}
        loading={loading}
        error={error}
        onRetry={loadCases}
        onRowClick={(row) => navigate(`/cases/${row.id}`)}
        emptyTitle="No complaints available"
        emptyDescription="No complaint cases match your current filters."
        emptyAction={
          hasPermission('cases.create') ? (
            <Link to="/complaints/new" className="btn btn-primary">
              Log First Complaint
            </Link>
          ) : null
        }
        pagination={{
          page,
          totalPages,
          totalItems,
          onPageChange: setPage
        }}
      />
    </PageContainer>
  );
}
