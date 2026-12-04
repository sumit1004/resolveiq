import { Badge } from './Badge.jsx';

const STATUS_VARIANT_MAP = {
  active: 'success',
  ok: 'success',
  connected: 'success',
  completed: 'success',
  parsed: 'success',
  approved: 'success',
  verified: 'success',
  closed: 'success',
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  critical: 'danger',
  waiting_for_evidence: 'warning',
  needs_information: 'warning',
  needs_ocr: 'warning',
  requires_manual_review: 'warning',
  pending: 'warning',
  pending_approval: 'warning',
  incomplete: 'neutral',
  running: 'info',
  in_progress: 'info',
  case_created: 'info',
  inactive: 'danger',
  suspended: 'danger',
  failed: 'danger',
  rejected: 'danger',
  overdue: 'danger',
  disconnected: 'danger'
};

export function StatusBadge({ status }) {
  const normalized = String(status || 'unknown').toLowerCase();
  const variant = STATUS_VARIANT_MAP[normalized] || 'neutral';
  const label = normalized.replace(/_/g, ' ');
  return <Badge variant={variant}>{label}</Badge>;
}
