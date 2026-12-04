import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { EmptyState } from '../components/feedback/EmptyState.jsx';

export function NotFound() {
  return (
    <PageContainer title="Page Not Found">
      <EmptyState
        title="404 — Route Not Found"
        description="The page you requested does not exist."
        action={
          <Link to="/" className="btn btn-primary">
            Return to Overview
          </Link>
        }
      />
    </PageContainer>
  );
}
