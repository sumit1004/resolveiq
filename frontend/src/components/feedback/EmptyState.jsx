import { Inbox } from 'lucide-react';

export function EmptyState({
  title = 'No records found',
  description = 'There is no data to display yet.',
  icon: Icon = Inbox,
  action = null
}) {
  return (
    <div className="state-panel">
      <div className="state-panel-icon" aria-hidden="true">
        <Icon size={28} strokeWidth={1.5} />
      </div>
      <div className="state-panel-title">{title}</div>
      <p className="state-panel-desc">{description}</p>
      {action}
    </div>
  );
}
