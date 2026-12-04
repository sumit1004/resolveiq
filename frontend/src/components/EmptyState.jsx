export function EmptyState({
  title = 'No records found',
  description = 'There is no data to display yet.',
  action = null
}) {
  return (
    <div className="state-panel">
      <div className="state-panel-title">{title}</div>
      <p className="state-panel-desc">{description}</p>
      {action}
    </div>
  );
}
