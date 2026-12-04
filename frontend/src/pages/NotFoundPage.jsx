import { Link } from 'react-router-dom';
import { PageContainer } from '../components/PageContainer.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

export function NotFoundPage() {
  return (
    <PageContainer title="Page Not Found">
      <EmptyState
        title="404 — Route Not Found"
        description="The page you requested does not exist in this Phase 1A shell."
        action={
          <Link to="/" className="btn btn-primary">
            Return to Foundation Home
          </Link>
        }
      />
    </PageContainer>
  );
}
