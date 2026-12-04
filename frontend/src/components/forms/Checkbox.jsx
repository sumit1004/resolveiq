export function Checkbox({ id, label, checked, onChange, ...props }) {
  const checkboxId = id || props.name;
  return (
    <label className="form-check" htmlFor={checkboxId}>
      <input
        id={checkboxId}
        type="checkbox"
        checked={Boolean(checked)}
        onChange={onChange}
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}
