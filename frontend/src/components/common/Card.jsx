export function Card({ title = '', actions = null, children, className = '', noPadding = false }) {
  return (
    <div
      className={`card ${className}`.trim()}
      style={noPadding ? { padding: 0, overflow: 'hidden' } : undefined}
    >
      {(title || actions) && (
        <div
          className="card-header"
          style={noPadding ? { padding: 'var(--card-padding) var(--card-padding) 0' } : undefined}
        >
          {title && <h2 className="card-title">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}
