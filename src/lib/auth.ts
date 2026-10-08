import { cookies } from 'next/headers';
import { cache } from 'react';
import { db } from './db';
import { verifyPassword, newSessionId } from './password';
import type { UserRole, ThemeMode } from './config';

export const SESSION_COOKIE = 'snapgrid_session';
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
 * Fixed-window limiter for the login endpoint. In-memory by design — a single
 * process is assumed. Swap for a shared store if this is ever scaled out.
 */
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60_000;

export function loginRateLimit(key: string): { ok: boolean; retryInSec: number } {
  const now = Date.now();
  const entry = attempts.get(key);

  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { ok: true, retryInSec: 0 };
  }

  entry.count += 1;
  if (entry.count > MAX_ATTEMPTS) {
    return { ok: false, retryInSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { ok: true, retryInSec: 0 };
}

export function clearLoginRateLimit(key: string): void {
  attempts.delete(key);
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
