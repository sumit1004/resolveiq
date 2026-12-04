export function RadioGroup({ name, label, options = [], value, onChange }) {
  return (
    <div className="form-field">
      {label && <span className="form-label">{label}</span>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '4px' }}>
        {options.map((opt) => (
          <label key={opt.value} className="form-check">
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
            />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
