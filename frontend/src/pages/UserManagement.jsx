import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Button } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Input } from '../components/forms/Input.jsx';
import { Select } from '../components/forms/Select.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { Modal } from '../components/feedback/Modal.jsx';
import { ConfirmDialog } from '../components/feedback/ConfirmDialog.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import {
  createUserRequest,
  listUsersRequest,
  updateUserRequest,
  updateUserStatusRequest
} from '../services/user.service.js';

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'quality_manager', label: 'Quality Manager' },
  { value: 'production_manager', label: 'Production Manager' },
  { value: 'inspection_engineer', label: 'Inspection Engineer' }
];

const INITIAL_FORM = {
  full_name: '',
  email: '',
  password: '',
  role: 'quality_manager',
  department: '',
  designation: ''
};

export function UserManagement() {
  const { user: currentUser, hasPermission } = useAuth();
  const { addToast } = useToast();

  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalMode, setModalMode] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await listUsersRequest({ search, role: roleFilter });
      setUsers(response.data?.users || []);
    } catch (err) {
      setError(err.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreateModal = () => {
    setForm(INITIAL_FORM);
    setEditingUser(null);
    setFormError('');
    setModalMode('create');
  };

  const openEditModal = (userRow) => {
    setForm({
      full_name: userRow.full_name,
      email: userRow.email,
      password: '',
      role: userRow.role,
      department: userRow.department || '',
      designation: userRow.designation || ''
    });
    setEditingUser(userRow);
    setFormError('');
    setModalMode('edit');
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setFormError('');
    setSaving(true);

    try {
      if (modalMode === 'create') {
        await createUserRequest({
          full_name: form.full_name,
          email: form.email,
          password: form.password,
          role: form.role,
          department: form.department || null,
          designation: form.designation || null
        });
        addToast({ title: 'User Created', message: `${form.email} added.`, variant: 'success' });
      } else if (modalMode === 'edit' && editingUser) {
        await updateUserRequest(editingUser.id, {
          full_name: form.full_name,
          email: form.email,
          role: form.role,
          department: form.department || null,
          designation: form.designation || null
        });
        addToast({ title: 'User Updated', message: `${form.email} updated.`, variant: 'success' });
      }

      setModalMode(null);
      await loadUsers();
    } catch (err) {
      setFormError(err.message || 'Failed to save user.');
    } finally {
      setSaving(false);
    }
  };

  const confirmStatusToggle = async () => {
    if (!confirmTarget) return;
    const nextStatus = confirmTarget.status === 'active' ? 'inactive' : 'active';
    setStatusUpdating(true);
    try {
      await updateUserStatusRequest(confirmTarget.id, nextStatus);
      addToast({
        title: 'Status Updated',
        message: `${confirmTarget.full_name} is now ${nextStatus}.`,
        variant: 'success'
      });
      setConfirmTarget(null);
      await loadUsers();
    } catch (err) {
      addToast({
        title: 'Action Failed',
        message: err.message || 'Could not update user status.',
        variant: 'error'
      });
    } finally {
      setStatusUpdating(false);
    }
  };

  const columns = [
    {
      key: 'full_name',
      header: 'Name',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.full_name}</div>
          {row.designation && <div className="form-hint">{row.designation}</div>}
        </div>
      )
    },
    { key: 'email', header: 'Email' },
    { key: 'role', header: 'Role', render: (row) => <StatusBadge status={row.role} /> },
    { key: 'department', header: 'Department' },
    { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div style={{ display: 'flex', gap: '8px' }}>
          {hasPermission('users.update') && (
            <Button variant="secondary" size="sm" onClick={() => openEditModal(row)}>
              Edit
            </Button>
          )}
          {hasPermission('users.deactivate') && row.id !== currentUser?.id && (
            <Button
              variant={row.status === 'active' ? 'danger' : 'secondary'}
              size="sm"
              onClick={() => setConfirmTarget(row)}
            >
              {row.status === 'active' ? 'Deactivate' : 'Activate'}
            </Button>
          )}
        </div>
      )
    }
  ];

  return (
    <PageContainer
      title="User Management"
      subtitle="Manage workspace accounts, RBAC roles, and account status."
      breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Users' }]}
      actions={
        hasPermission('users.create') && (
          <Button variant="primary" onClick={openCreateModal}>
            <Plus size={15} />
            <span>Create User</span>
          </Button>
        )
      }
    >
      <div className="filter-bar">
        <Input
          name="userSearch"
          placeholder="Search name, email, department..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          name="roleFilter"
          options={[{ value: '', label: 'All Roles' }, ...ROLE_OPTIONS]}
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        />
      </div>

      <DataTable
        columns={columns}
        rows={users}
        loading={loading}
        error={error}
        onRetry={loadUsers}
        emptyTitle="No users found"
        emptyDescription="No users match the current filters."
      />

      <Modal
        isOpen={Boolean(modalMode)}
        title={modalMode === 'create' ? 'Create New User' : 'Edit User'}
        onClose={() => setModalMode(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalMode(null)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="user-form" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : modalMode === 'create' ? 'Create User' : 'Save Changes'}
            </Button>
          </>
        }
      >
        {formError && (
          <div className="alert alert--error" role="alert" style={{ marginBottom: '12px' }}>
            {formError}
          </div>
        )}
        <form id="user-form" onSubmit={handleSave}>
          <Input
            label="Full Name"
            name="full_name"
            required
            value={form.full_name}
            onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
          />
          <Input
            label="Email"
            name="email"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
          {modalMode === 'create' && (
            <Input
              label="Temporary Password"
              name="password"
              type="password"
              required
              hint="Minimum 8 characters."
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            />
          )}
          <Select
            label="Role"
            name="role"
            required
            options={ROLE_OPTIONS}
            value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
          />
          <Input
            label="Department"
            name="department"
            value={form.department}
            onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
          />
          <Input
            label="Designation"
            name="designation"
            value={form.designation}
            onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
          />
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        title={confirmTarget?.status === 'active' ? 'Deactivate User' : 'Activate User'}
        message={
          confirmTarget?.status === 'active'
            ? `Deactivating ${confirmTarget?.full_name} will immediately revoke their active sessions while preserving historical audit records.`
            : `Re-activate ${confirmTarget?.full_name}?`
        }
        confirmLabel={confirmTarget?.status === 'active' ? 'Deactivate' : 'Activate'}
        variant={confirmTarget?.status === 'active' ? 'danger' : 'primary'}
        loading={statusUpdating}
        onConfirm={confirmStatusToggle}
        onCancel={() => setConfirmTarget(null)}
      />
    </PageContainer>
  );
}
