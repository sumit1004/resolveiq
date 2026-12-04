import { Link } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';

export function AccessDenied() {
  return (
    <PageContainer title="Access Denied">
      <EmptyState
        icon={ShieldOff}
        title="403 — Insufficient Permissions"
        description="Your current role does not have permission to access this page. Contact your workspace administrator if you need access."
        action={
          <Link to="/dashboard" className="btn btn-primary">
            Return to Overview
          </Link>
        }
      />
    </PageContainer>
  );
}
