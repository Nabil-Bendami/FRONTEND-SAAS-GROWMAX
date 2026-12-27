import type { LucideIcon } from 'lucide-react';

export function Metric({
  label,
  value,
  icon: Icon,
  badge,
  accent = false,
  loading = false,
  hint,
}: {
  accent?: boolean;
  label: string;
  value: string;
  icon: LucideIcon;
  badge?: { text: string; type: 'warning' | 'info' };
  /** Renders a shimmer in place of the figure while the aggregate is in flight. */
  loading?: boolean;
  hint?: string;
}) {
  return (
    <div className={`card metric dashboard-metric ${accent ? 'accent' : ''}`} aria-busy={loading || undefined}>
      <div className="row">
        <span className="eyebrow">{label}</span>
        <div className="metric-icon">
          <Icon size={18} />
        </div>
      </div>
      {loading ? (
        <div className="metric-skeleton" role="presentation" />
      ) : (
        <div className="metric-value">{value}</div>
      )}
      {hint && !loading && <span className="metric-hint">{hint}</span>}
      {badge && <span className={`badge ${badge.type}`}>{badge.text}</span>}
    </div>
  );
}
