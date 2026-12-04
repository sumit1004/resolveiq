import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Bot,
  Building2,
  CheckSquare,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  FolderOpen,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  User,
  Users,
  X
} from 'lucide-react';
import { Button } from '../components/common/Button.jsx';
import { Dropdown } from '../components/common/Dropdown.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';

export function AppLayout() {
  const { user, logout, hasPermission } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const navGroups = [
    {
      label: 'Operations',
      items: [
        { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, permission: 'dashboard.view' },
        { to: '/complaints', label: 'Complaints', icon: ShieldAlert, permission: 'cases.view' },
        { to: '/evidence', label: 'Evidence', icon: FolderOpen, permission: 'evidence.view' },
        { to: '/investigations', label: 'Investigations', icon: Activity, permission: 'cases.view' },
        { to: '/root-cause', label: 'Root Cause', icon: GitBranch, permission: 'rca.view' },
        { to: '/actions', label: 'Corrective Actions', icon: CheckSquare, permission: 'actions.view' }
      ]
    },
    {
      label: 'Governance & AI',
      items: [
        { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, permission: 'actions.approve' },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet, permission: 'reports.view' },
        { to: '/agent-activity', label: 'Agent Activity', icon: Bot, permission: 'cases.view' }
      ]
    },
    {
      label: 'Administration',
      items: [
        { to: '/organization', label: 'Organization', icon: Building2, permission: null },
        { to: '/billing', label: 'Billing & Usage', icon: CreditCard, permission: null },
        { to: '/users', label: 'Users', icon: Users, permission: 'users.view' },
        { to: '/settings', label: 'Settings', icon: Settings, permission: null }
      ]
    }
  ];

  const handleLogout = async () => {
    await logout();
    addToast({ title: 'Signed out', message: 'Your session has been closed.', variant: 'info' });
    navigate('/login', { replace: true });
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const q = searchTerm.trim();
    if (!q) return;
    navigate(`/complaints?search=${encodeURIComponent(q)}`);
  };

  const initials = (user?.full_name || 'RQ')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {sidebarOpen && (
        <div
          className="app-sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`app-sidebar ${sidebarOpen ? 'app-sidebar--open' : ''}`.trim()}>
        <div className="app-brand" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="app-brand-mark">RQ</div>
            <div>
              <div className="app-brand-title">ResolveIQ</div>
              <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                Supplier Quality
              </div>
            </div>
          </div>
          <Button
            variant="icon"
            className="app-mobile-menu-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </Button>
        </div>

        <nav className="app-nav" aria-label="Primary navigation">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter(
              (item) => !item.permission || hasPermission(item.permission)
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label}>
                <div className="app-nav-section">{group.label}</div>
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `app-nav-link ${isActive ? 'app-nav-link--active' : ''}`.trim()
                      }
                    >
                      <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <div className="app-topbar-left">
            <Button
              variant="icon"
              className="app-mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </Button>
            <form className="app-topbar-search" onSubmit={handleSearchSubmit} role="search">
              <Search size={15} className="app-topbar-search-icon" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search complaints by case, part, or batch"
                placeholder="Search case, part, batch..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </form>
          </div>

          <div className="app-topbar-right">
            <Dropdown
              trigger={
                <Button variant="icon" aria-label="Notifications">
                  <Bell size={17} />
                </Button>
              }
              header="Notifications"
            >
              <div style={{ padding: '10px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                No new notifications. Real-time alerts will appear here in later phases.
              </div>
            </Dropdown>

            <Dropdown
              trigger={
                <button type="button" className="app-user-trigger" aria-label="User menu">
                  <span className="app-user-avatar">{initials}</span>
                  <span className="app-user-meta">
                    <span className="app-user-name">{user?.full_name}</span>
                    <span className="app-user-role">
                      {user?.role}
                      {user?.department ? ` · ${user.department}` : ''}
                    </span>
                  </span>
                </button>
              }
              header={
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                    {user?.full_name}
                  </div>
                  <div>{user?.email}</div>
                </div>
              }
            >
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                onClick={() => navigate('/settings')}
              >
                <User size={15} />
                <span>Profile &amp; Security</span>
              </button>
              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                onClick={handleLogout}
              >
                <LogOut size={15} />
                <span>Sign out</span>
              </button>
            </Dropdown>
          </div>
        </header>

        <main id="main-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
