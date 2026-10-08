import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { UsersPanel } from '@/components/admin/UsersPanel';
import { requireAdminOrNull } from '@/lib/auth';
import { db } from '@/lib/db';
import type { UserRow } from '@/app/api/users/route';

export const metadata = { title: 'Users \u2014 Snapgrid' };

export default async function UsersPage() {
  const user = await requireAdminOrNull();
  if (!user) redirect('/forbidden');

  const rows = db()
    .prepare(
      `SELECT u.id, u.username, u.role, u.is_active, u.created_at, u.last_login_at,
              (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS job_count
         FROM users u
        ORDER BY u.id ASC`,
    )
    .all() as unknown as UserRow[];

  // node:sqlite hands back null-prototype objects, which React Server
  // Components refuse to serialize across the RSC boundary. Rebuild them.
  const users: UserRow[] = rows.map((row) => ({ ...row }));

  return (
    <AdminShell user={user} title="Users" subtitle="Manage who can sign in">
      <UsersPanel users={users} currentUserId={user.id} />
    </AdminShell>
  );
}
