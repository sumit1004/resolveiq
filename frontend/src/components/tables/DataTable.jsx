import { Pagination } from '../common/Pagination.jsx';
import { EmptyState } from '../feedback/EmptyState.jsx';
import { LoadingState } from '../feedback/LoadingState.jsx';
import { ErrorState } from '../feedback/ErrorState.jsx';

export function DataTable({
  columns = [],
  rows = [],
  keyField = 'id',
  loading = false,
  error = '',
  onRetry = null,
  emptyTitle = 'No records found',
  emptyDescription = 'There are no items matching your current view.',
  emptyAction = null,
  onRowClick = null,
  pagination = null
}) {
  if (loading) {
    return <LoadingState message="Loading table data..." />;
  }

  if (error) {
    return <ErrorState title="Unable to load data" message={error} onRetry={onRetry} />;
  }

  if (rows.length === 0) {
    return (
      <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
    );
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key}>{col.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row[keyField]}
              className={onRowClick ? 'is-clickable' : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((col) => (
                <td key={col.key}>
                  {col.render ? col.render(row) : row[col.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {pagination && <Pagination {...pagination} />}
    </div>
  );
}
