export function Textarea({
  id,
  label,
  required = false,
  hint = '',
  error = '',
  rows = 3,
  className = '',
  ...props
}) {
  const textareaId = id || props.name;
  return (
    <div className="form-field">
      {label && (
        <label className="form-label" htmlFor={textareaId}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}
      <textarea
        id={textareaId}
        rows={rows}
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
