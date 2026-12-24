import { cookies } from 'next/headers';
import { cache } from 'react';
import { db } from './db';
import { verifyPassword, newSessionId } from './password';
import type { UserRole, ThemeMode } from './config';

export const SESSION_COOKIE = '8up_session';
const SESSION_TTL_DAYS = 7;

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  themeMode: ThemeMode;
}

interface UserRow {
  id: number;
  username: string;
  password_hash: string;
  role: UserRole;
  theme_mode: ThemeMode;
  is_active: number;
}

/**
 * Resolves the signed-in user for the current request. Memoised per request so
 * RSC + API handlers in the same pass hit the DB once.
 */
export const currentUser = cache(async (): Promise<AuthUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const row = db()
    .prepare(
      `SELECT u.id, u.username, u.role, u.theme_mode
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.id = ? AND s.expires_at > datetime('now') AND u.is_active = 1`,
    )
    .get(token) as
    | { id: number; username: string; role: UserRole; theme_mode: ThemeMode }
    | undefined;

  if (!row) return null;
  return { id: row.id, username: row.username, role: row.role, themeMode: row.theme_mode };
});

export async function requireUser(): Promise<AuthUser> {
  const user = await currentUser();
  if (!user) throw new AuthError('Authentication required', 401);
  return user;
}

export async function requireAdmin(): Promise<AuthUser> {
  const user = await requireUser();
  if (user.role !== 'admin') throw new AuthError('Administrator access required', 403);
  return user;
}

/**
 * Page counterpart to requireAdmin(). In a Server Component an unhandled throw
 * becomes a 500, so a staff member opening /users would see a crash page.
 * Convert only the 403 into null (the page then redirects to /forbidden) and
 * let real failures keep surfacing.
 */
export async function requireAdminOrNull(): Promise<AuthUser | null> {
  try {
    return await requireAdmin();
  } catch (error) {
    if (error instanceof AuthError && error.status === 403) return null;
    throw error;
  }
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/** Verifies credentials and opens a session. Returns null on any failure. */
export function login(
  username: string,
  password: string,
): { user: AuthUser; token: string } | null {
  const row = db()
    .prepare(
      'SELECT id, username, password_hash, role, theme_mode, is_active FROM users WHERE username = ?',
    )
    .get(username) as UserRow | undefined;

  // Always run a hash comparison so a missing user and a wrong password take
  // roughly the same time, denying a username-enumeration oracle.
  const stored = row?.password_hash ?? 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA';
  const ok = verifyPassword(password, stored);

  if (!row || !ok || row.is_active !== 1) return null;

  const token = newSessionId();
  db()
    .prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)')
    .run(
      token,
      row.id,
      new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000).toISOString().replace('T', ' ').slice(0, 19),
    );
  db().prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(row.id);

  return {
    token,
    user: {
      id: row.id,
      username: row.username,
      role: row.role,
      themeMode: row.theme_mode,
    },
  };
}

export function logout(token: string | undefined): void {
  if (!token) return;
  db().prepare('DELETE FROM sessions WHERE id = ?').run(token);
}

export function purgeExpiredSessions(): void {
  db().prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
}

/**
 * Fixed-window limiter for the login endpoint, persisted in SQLite so it
 * survives restarts and works across processes sharing the same DB.
 */
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60_000;

export function loginRateLimit(key: string): { ok: boolean; retryInSec: number } {
  const now = Date.now();
  const database = db();
  const row = database
    .prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?')
    .get(key) as { count: number; reset_at: number } | undefined;

  if (!row || row.reset_at <= now) {
    database
      .prepare('INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at')
      .run(key, now + WINDOW_MS);
    return { ok: true, retryInSec: 0 };
  }

  const count = row.count + 1;
  database.prepare('UPDATE rate_limits SET count = ? WHERE key = ?').run(count, key);
  if (count > MAX_ATTEMPTS) {
    return { ok: false, retryInSec: Math.ceil((row.reset_at - now) / 1000) };
  }
  return { ok: true, retryInSec: 0 };
}

export function clearLoginRateLimit(key: string): void {
  db().prepare('DELETE FROM rate_limits WHERE key = ?').run(key);
}

/** Periodic cleanup of expired rate-limit rows. */
export function purgeRateLimits(): void {
  db().prepare('DELETE FROM rate_limits WHERE reset_at <= ?').run(Date.now());
}

/**
 * Cookies get the `Secure` attribute in production, which means browsers will
 * only return them over HTTPS. That is the right default, but it also means a
 * production build served over plain http:// (a smoke test, or a LAN box with
 * no TLS) appears to "lose" the session. Set SESSION_COOKIE_SECURE=0 to opt out
 * of the flag explicitly for those cases; never do this on a public host.
 */
const cookieSecure =
  process.env.SESSION_COOKIE_SECURE !== undefined
    ? process.env.SESSION_COOKIE_SECURE !== '0'
    : process.env.NODE_ENV === 'production';

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_TTL_DAYS * 86_400,
  secure: cookieSecure,
};
