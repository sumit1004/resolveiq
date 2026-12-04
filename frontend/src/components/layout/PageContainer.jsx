import { Breadcrumb } from '../common/Breadcrumb.jsx';

export function PageContainer({ title, subtitle = '', breadcrumbs = [], actions = null, children }) {
  return (
    <section className="page-container">
      <header className="page-header">
        <div>
          {breadcrumbs.length > 0 && (
            <div style={{ marginBottom: '6px' }}>
              <Breadcrumb items={breadcrumbs} />
            </div>
          )}
          <h1 style={{ marginBottom: 0 }}>{title}</h1>
          {subtitle && <p className="page-subtitle">{subtitle}</p>}
        </div>
        {actions && <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>{actions}</div>}
      </header>
      {children}
    </section>
  );
}
