export function Input({
  id,
  label,
  required = false,
  hint = '',
  error = '',
  className = '',
  ...props
}) {
  const inputId = id || props.name;
  return (
    <div className="form-field">
      {label && (
        <label className="form-label" htmlFor={inputId}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}
      <input
        id={inputId}
        className={`form-control ${error ? 'form-control--error' : ''} ${className}`.trim()}
        aria-invalid={Boolean(error)}
        {...props}
      />
      {error ? (
        <span className="form-error">{error}</span>
      ) : hint ? (
        <span className="form-hint">{hint}</span>
      ) : null}
    </div>
  );
}
