import { Button } from './Button.jsx';

export function Pagination({ page = 1, totalPages = 1, totalItems = 0, onPageChange }) {
  if (totalPages <= 1 && totalItems === 0) return null;

  return (
    <div className="pagination">
      <span>
        Page {page} of {Math.max(totalPages, 1)} ({totalItems} total)
      </span>
      <div className="pagination-controls">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
