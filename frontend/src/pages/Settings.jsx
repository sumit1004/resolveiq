import { useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Button } from '../components/common/Button.jsx';
import { Input } from '../components/forms/Input.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { changePasswordRequest } from '../services/auth.service.js';
import { CustomerPortalCard } from '../components/organization/CustomerPortalCard.jsx';

export function Settings() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setError('');

    if (!currentPassword || !newPassword) {
      setError('Both current and new passwords are required.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await changePasswordRequest({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      addToast({
        title: 'Password Updated',
        message: 'Your password was changed and other active sessions were signed out.',
        variant: 'success'
      });
    } catch (err) {
      setError(err.message || 'Failed to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageContainer
      title="Workspace Settings & Profile"
      subtitle="View your account role and update your password."
      breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Settings' }]}
    >
      <div className="grid-2col">
        <Card title="Account Information">
          <dl className="profile-dl">
            <div>
              <dt>Full Name</dt>
              <dd>{user?.full_name}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{user?.email}</dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>
                <StatusBadge status={user?.role} />
              </dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{user?.department || '—'}</dd>
            </div>
            <div>
              <dt>Designation</dt>
              <dd>{user?.designation || '—'}</dd>
            </div>
          </dl>
        </Card>

        <Card title="Change Password">
          {error && (
            <div className="alert alert--error" role="alert" style={{ marginBottom: '12px' }}>
              {error}
            </div>
          )}
          <form onSubmit={handlePasswordChange}>
            <Input
              id="current-password"
              type="password"
              label="Current Password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={submitting}
            />
            <Input
              id="new-password"
              type="password"
              label="New Password"
              required
              hint="Minimum 8 characters."
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={submitting}
            />
            <Input
              id="confirm-password"
              type="password"
              label="Confirm New Password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={submitting}
            />
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </Card>
      </div>

      <div id="customer-portal" style={{ marginTop: '20px' }}>
        <CustomerPortalCard />
      </div>
    </PageContainer>
  );
}
