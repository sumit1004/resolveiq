export function PageContainer({ title, subtitle = '', actions = null, children }) {
  return (
    <section className="page-container">
      <header className="page-header">
        <div>
          <h1 style={{ marginBottom: subtitle ? '4px' : 0 }}>{title}</h1>
          {subtitle && <p className="page-subtitle">{subtitle}</p>}
        </div>
        {actions && <div style={{ display: 'flex', gap: '8px' }}>{actions}</div>}
      </header>
      {children}
    </section>
  );
}
