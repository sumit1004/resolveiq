import { Navigate, useLocation } from 'react-router-dom';
import { LoadingState } from '../feedback/LoadingState.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { AccessDenied } from '../../pages/AccessDenied.jsx';

export function ProtectedRoute({ children, requiredPermission = null }) {
  const { isAuthenticated, isLoading, hasPermission } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div style={{ padding: '48px 16px' }}>
        <LoadingState message="Verifying your session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <AccessDenied />;
  }

  return children;
}
