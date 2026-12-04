import { AlertTriangle } from 'lucide-react';
import { Button } from '../common/Button.jsx';

export function ErrorState({
  title = 'Something went wrong',
  message = 'Unable to load the requested data.',
  onRetry = null
}) {
  return (
    <div className="state-panel state-panel--error" role="alert">
      <div className="state-panel-icon" style={{ color: 'var(--color-danger)' }} aria-hidden="true">
        <AlertTriangle size={28} strokeWidth={1.75} />
      </div>
      <div className="state-panel-title">{title}</div>
      <p className="state-panel-desc">{message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
