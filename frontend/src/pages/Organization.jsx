import { useCallback, useEffect, useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { Input } from '../components/forms/Input.jsx';
import { Select } from '../components/forms/Select.jsx';
import { CustomerPortalCard } from '../components/organization/CustomerPortalCard.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { useToast } from '../hooks/useToast.js';
import {
  getCurrentOrganizationRequest,
  getMyOrganizationsRequest,
  getOrganizationMembersRequest,
  inviteOrganizationMemberRequest,
  removeMemberRequest,
  revokeInvitationRequest,
  updateMemberRoleRequest,
  updateOrganizationRequest
} from '../services/organization.service.js';

const ORG_ROLE_OPTIONS = [
  { value: 'org_admin', label: 'Organization Admin' },
  { value: 'quality_manager', label: 'Quality Manager' },
  { value: 'quality_engineer', label: 'Quality Engineer' },
  { value: 'action_owner', label: 'Action Owner' },
  { value: 'viewer', label: 'Viewer' }
];

export function Organization() {
  const { addToast } = useToast();
  const [org, setOrg] = useState(null);
  const [myOrgs, setMyOrgs] = useState([]);
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [orgName, setOrgName] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [industry, setIndustry] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('quality_engineer');
  const [lastToken, setLastToken] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [currRes, myRes, memRes] = await Promise.all([
        getCurrentOrganizationRequest(),
        getMyOrganizationsRequest(),
        getOrganizationMembersRequest()
      ]);
      const currentOrg = currRes.data?.organization;
      setOrg(currentOrg);
      setOrgName(currentOrg?.name || '');
      setTimezone(currentOrg?.timezone || 'Asia/Kolkata');
      setIndustry(currentOrg?.industry || '');
      setMyOrgs(myRes.data?.organizations || []);
      setMembers(memRes.data?.members || []);
      setInvitations(memRes.data?.invitations || []);
    } catch (err) {
      addToast({ title: 'Organization load failed', message: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveOrg = async (e) => {
    e.preventDefault();
    try {
      await updateOrganizationRequest({ name: orgName, timezone, industry });
      addToast({ title: 'Organization updated', variant: 'success' });
      loadData();
    } catch (err) {
      addToast({ title: 'Update failed', message: err.message, variant: 'error' });
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    try {
      const res = await inviteOrganizationMemberRequest({ email: inviteEmail, role: inviteRole });
      setLastToken(res.data?.manualInviteToken || '');
      setInviteEmail('');
      const emailSent = res.data?.emailDeliveryStatus === 'sent';
      addToast({
        title: emailSent ? 'Invitation sent' : 'Invitation created',
        message: emailSent
          ? 'Invitation email delivered via Resend.'
          : 'Email delivery is not configured; share the one-time token manually.',
        variant: emailSent ? 'success' : 'info'
      });
      loadData();
    } catch (err) {
      addToast({ title: 'Invite failed', message: err.message, variant: 'error' });
    }
  };

  return (
    <PageContainer
      title="Organization Management"
      subtitle="Manage tenant profile, member roles, and secure invitations."
      breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Organization' }]}
    >
      <div className="grid-2" style={{ gap: '20px', marginBottom: '20px' }}>
        <Card title="Organization Profile & Settings">
          {loading ? (
            <p>Loading organization...</p>
          ) : (
            <form onSubmit={handleSaveOrg} className="stack-md">
              <Input
                label="Organization Name"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                required
              />
              <Input
                label="Industry"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
              />
              <Input
                label="Timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
              <div>
                <strong>Slug:</strong> <code>{org?.slug}</code> &nbsp;|&nbsp;{' '}
                <strong>Status:</strong> <StatusBadge status={org?.status || 'active'} />
              </div>
              <Button type="submit" variant="primary">
                Save Organization Settings
              </Button>
            </form>
          )}
        </Card>

        <Card title="Your Organizations & Invitations">
          <div style={{ marginBottom: '16px' }}>
            <strong>Active Memberships ({myOrgs.length}):</strong>
            <ul>
              {myOrgs.map((item) => (
                <li key={item.id}>
                  {item.name} (<code>{item.org_role}</code>)
                </li>
              ))}
            </ul>
          </div>
          <form onSubmit={handleInvite} className="stack-md">
            <Input
              label="Invite Member Email"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
            />
            <Select
              label="Role"
              options={ORG_ROLE_OPTIONS}
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
            />
            <Button type="submit" variant="secondary">
              Create Invitation
            </Button>
          </form>
          {lastToken && (
            <div className="alert alert--info" style={{ marginTop: '12px' }}>
              Manual Invite Token (shown once): <code>{lastToken}</code>
            </div>
          )}
        </Card>
      </div>

      <div style={{ marginBottom: '20px' }}>
        <CustomerPortalCard organization={org} loading={loading} />
      </div>

      <Card title={`Members (${members.length}) & Pending Invitations (${invitations.length})`}>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>{m.full_name}</td>
                  <td>{m.email}</td>
                  <td>
                    <Select
                      aria-label={`Role for ${m.email}`}
                      options={[{ value: 'org_owner', label: 'Owner' }, ...ORG_ROLE_OPTIONS]}
                      value={m.role}
                      onChange={async (e) => {
                        try {
                          await updateMemberRoleRequest(m.user_id, e.target.value);
                          addToast({ title: 'Role updated', variant: 'success' });
                          loadData();
                        } catch (err) {
                          addToast({ title: 'Error', message: err.message, variant: 'error' });
                        }
                      }}
                    />
                  </td>
                  <td>
                    <StatusBadge status={m.status} />
                  </td>
                  <td>
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        try {
                          await removeMemberRequest(m.user_id);
                          addToast({ title: 'Member removed', variant: 'info' });
                          loadData();
                        } catch (err) {
                          addToast({ title: 'Error', message: err.message, variant: 'error' });
                        }
                      }}
                    >
                      Remove
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {invitations.length > 0 && (
          <div style={{ marginTop: '16px' }}>
            <h3>Invitations</h3>
            <ul>
              {invitations.map((inv) => (
                <li key={inv.id} style={{ marginBottom: '6px' }}>
                  {inv.email} — <code>{inv.role}</code> — <StatusBadge status={inv.status} />
                  {inv.status === 'pending' && (
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        await revokeInvitationRequest(inv.id);
                        loadData();
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </PageContainer>
  );
}
