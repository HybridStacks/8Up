import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { csrfGuard, handleError, jsonFail, jsonOk } from '@/lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface UserRow {
  id: number;
  username: string;
  role: 'admin' | 'staff';
  is_active: number;
  created_at: string;
  last_login_at: string | null;
  job_count?: number;
}

const USERNAME_RE = /^[A-Za-z0-9._-]{3,32}$/;

export async function GET(): Promise<NextResponse> {
  try {
    await requireAdmin();
    const rows = db()
      .prepare(
        `SELECT u.id, u.username, u.role, u.is_active, u.created_at, u.last_login_at,
                (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS job_count
           FROM users u
          ORDER BY u.id ASC`,
      )
      .all() as unknown as UserRow[];
    return jsonOk({ users: rows });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const blocked = csrfGuard(req);
    if (blocked) return blocked;
    const admin = await requireAdmin();
    const body = (await req.json()) as Record<string, unknown>;

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = body.role === 'admin' ? 'admin' : 'staff';

    if (!USERNAME_RE.test(username)) {
      return jsonFail(
        'Username must be 3–32 characters: letters, digits, dot, dash or underscore.',
        400,
      );
    }
    if (password.length < 8) {
      return jsonFail('Password must be at least 8 characters.', 400);
    }

    const exists = db().prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) return jsonFail('That username is already taken.', 409);

    db()
      .prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)')
      .run(username, hashPassword(password), role);

    void admin;
    return jsonOk({ message: `Created ${username}.` });
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(req: Request): Promise<NextResponse> {
  try {
    const blocked = csrfGuard(req);
    if (blocked) return blocked;
    const admin = await requireAdmin();
    const body = (await req.json()) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isInteger(id)) return jsonFail('Invalid user id.', 400);

    const target = db()
      .prepare('SELECT id, role, is_active FROM users WHERE id = ?')
      .get(id) as { id: number; role: string; is_active: number } | undefined;
    if (!target) return jsonFail('User not found.', 404);

    if (typeof body.password === 'string' && body.password) {
      if (body.password.length < 8) {
        return jsonFail('Password must be at least 8 characters.', 400);
      }
      db().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(body.password), id);
      // Force other devices to re-authenticate.
      db().prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    }

    if (typeof body.role === 'string' && (body.role === 'admin' || body.role === 'staff')) {
      if (target.id === admin.id && body.role !== 'admin') {
        return jsonFail('You cannot remove your own administrator role.', 400);
      }
      db().prepare('UPDATE users SET role = ? WHERE id = ?').run(body.role, id);
    }

    if (typeof body.is_active === 'boolean') {
      if (target.id === admin.id && !body.is_active) {
        return jsonFail('You cannot deactivate your own account.', 400);
      }
      db().prepare('UPDATE users SET is_active = ? WHERE id = ?').run(body.is_active ? 1 : 0, id);
      if (!body.is_active) db().prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    }

    return jsonOk({ message: 'User updated.' });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(req: Request): Promise<NextResponse> {
  try {
    const blocked = csrfGuard(req);
    if (blocked) return blocked;
    const admin = await requireAdmin();
    const id = Number(new URL(req.url).searchParams.get('id'));
    if (!Number.isInteger(id)) return jsonFail('Invalid user id.', 400);
    if (id === admin.id) return jsonFail('You cannot delete your own account.', 400);

    const result = db().prepare('DELETE FROM users WHERE id = ?').run(id);
    if (result.changes === 0) return jsonFail('User not found.', 404);

    return jsonOk({ message: 'User deleted. Their jobs were kept but unlinked.' });
  } catch (err) {
    return handleError(err);
  }
}
