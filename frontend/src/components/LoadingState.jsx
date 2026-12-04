export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="state-panel" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <div className="state-panel-title">{message}</div>
    </div>
  );
}
