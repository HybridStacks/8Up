import { BRAND_PRESETS } from '@/lib/color';

const TONE_STYLE: Record<string, { background: string; color: string }> = {
  purple: { background: 'rgba(var(--primary-rgb),.12)', color: 'var(--primary)' },
  green: { background: 'rgba(34,197,94,.12)', color: '#22c55e' },
  blue: { background: 'rgba(59,130,246,.12)', color: '#3b82f6' },
  orange: { background: 'rgba(249,115,22,.12)', color: '#f97316' },
};

/** Port of the .stat-card / .stat-icon / .stat-info trio from app.css. */
export function StatCard({
  icon,
  tone = 'purple',
  value,
  label,
}: {
  icon: string;
  tone?: 'purple' | 'green' | 'blue' | 'orange';
  value: number | string;
  label: string;
}) {
  const style = TONE_STYLE[tone] ?? TONE_STYLE.purple!;
  return (
    <div className="stat-card">
      <div className="stat-icon" style={style}>
        <i className={`bi ${icon}`} aria-hidden="true" />
      </div>
      <div className="stat-info">
        <h3>{value}</h3>
        <p>{label}</p>
      </div>
    </div>
  );
}

/** Small horizontal swatch picker used by the settings page. */
export function ColorSwatches({
  value,
  onChange,
}: {
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="d-flex flex-wrap gap-2">
      {BRAND_PRESETS.map((preset) => (
        <button
          key={preset.hex}
          type="button"
          className={`color-swatch${value.toLowerCase() === preset.hex ? ' active' : ''}`}
          style={{ background: preset.hex }}
          title={`${preset.name} (${preset.hex})`}
          aria-label={`${preset.name} brand colour`}
          aria-pressed={value.toLowerCase() === preset.hex}
          onClick={() => onChange(preset.hex)}
        />
      ))}
      <label className="color-swatch" style={{ display: 'grid', placeItems: 'center' }}>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Custom brand colour"
          style={{ opacity: 0, width: '100%', height: '100%', cursor: 'pointer' }}
        />
        <i className="bi bi-eyedropper" aria-hidden="true" style={{ color: '#fff' }} />
      </label>
    </div>
  );
}
