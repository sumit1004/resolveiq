export function Select({
  id,
  label,
  required = false,
  options = [],
  error = '',
  className = '',
  ...props
}) {
  const selectId = id || props.name;
  return (
    <div className="form-field">
      {label && (
        <label className="form-label" htmlFor={selectId}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}
      <select
        id={selectId}
        className={`form-control ${error ? 'form-control--error' : ''} ${className}`.trim()}
        aria-invalid={Boolean(error)}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <span className="form-error">{error}</span>}
    </div>
  );
}
