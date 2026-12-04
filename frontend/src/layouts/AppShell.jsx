import { NavLink, Outlet } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Platform Foundation' },
  { to: '/cases', label: 'Cases (Phase 1B+)' }
];

export function AppShell() {
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="app-brand">
          <div className="app-brand-mark">RQ</div>
          <div>
            <div className="app-brand-title">ResolveIQ</div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              Supplier Quality Recovery
            </div>
          </div>
        </div>

        <nav className="app-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `app-nav-link ${isActive ? 'app-nav-link--active' : ''}`.trim()
              }
            >
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <div style={{ fontWeight: 600 }}>Phase 1A — Application Shell</div>
          <div className="app-topbar-meta">Environment: {import.meta.env.MODE}</div>
        </header>
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
