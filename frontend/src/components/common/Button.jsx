export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  ...props
}) {
  const sizeClass = size === 'sm' ? 'btn-sm' : '';
  const iconClass = variant === 'icon' ? 'btn-ghost btn-icon' : `btn-${variant}`;
  return (
    <button
      type={type}
      className={`btn ${iconClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}
