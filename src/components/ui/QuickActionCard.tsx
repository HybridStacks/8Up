import Link from 'next/link';

export function QuickActionCard({
  href,
  icon,
  title,
  detail,
}: {
  href: string;
  icon: string;
  title: string;
  detail: string;
}) {
  return (
    <Link href={href} className="quick-action-card">
      <div className="quick-action-icon">
        <i className={`bi ${icon}`} aria-hidden="true" />
      </div>
      <div>
        <strong style={{ display: 'block', fontSize: '.9rem' }}>{title}</strong>
        <small className="text-secondary">{detail}</small>
      </div>
    </Link>
  );
}

export function EmptyState({
  icon,
  title,
  detail,
  action,
}: {
  icon: string;
  title: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <i className={`bi ${icon}`} aria-hidden="true" />
      <h3>{title}</h3>
      {detail && <p>{detail}</p>}
      {action}
    </div>
  );
}

export function Badge({
  children,
  tone = 'secondary',
}: {
  children: React.ReactNode;
  tone?: 'secondary' | 'success' | 'danger' | 'primary';
}) {
  const styles: Record<string, { background: string; color: string }> = {
    secondary: { background: 'var(--hover-bg)', color: 'var(--text-secondary)' },
    success: { background: 'rgba(34,197,94,.12)', color: '#22c55e' },
    danger: { background: 'rgba(239,68,68,.12)', color: '#ef4444' },
    primary: { background: 'rgba(var(--primary-rgb),.12)', color: 'var(--primary)' },
  };
  return <span className="badge" style={styles[tone]}>{children}</span>;
}
