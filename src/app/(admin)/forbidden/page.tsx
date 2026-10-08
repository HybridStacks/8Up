import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { requireUser } from '@/lib/auth';

export const metadata = { title: 'Access denied \u2014 Snapgrid' };

export default async function ForbiddenPage() {
  const user = await requireUser().catch(() => null);
  if (!user) redirect('/login');

  return (
    <AdminShell user={user} title="Access denied" subtitle="403 \u2014 forbidden">
      <div className="card">
        <div className="card-body">
          <div className="empty-state">
            <i className="bi bi-shield-lock" aria-hidden="true" />
            <h3>You don&apos;t have access to this page</h3>
            <p>
              Your account is signed in as <strong>{user.username}</strong> with the{' '}
              <strong>{user.role}</strong> role. This area is limited to administrators.
            </p>
            <Link className="btn btn-primary" href="/dashboard">
              <i className="bi bi-speedometer2" aria-hidden="true" /> Back to dashboard
            </Link>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
