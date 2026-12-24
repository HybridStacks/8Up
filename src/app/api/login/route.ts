import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { login, loginRateLimit, clearLoginRateLimit, sessionCookieOptions, SESSION_COOKIE } from '@/lib/auth';
import { clientKey, csrfGuard, handleError, jsonFail, jsonOk } from '@/lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const blocked = csrfGuard(req);
    if (blocked) return blocked;
    const limitKey = clientKey(req);
    const limit = loginRateLimit(limitKey);
    if (!limit.ok) {
      return jsonFail(
        `Too many attempts. Try again in ${Math.ceil(limit.retryInSec / 60)} minute(s).`,
        429,
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username.trim().slice(0, 64) : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      return jsonFail('Username and password are required.', 400);
    }

    const result = login(username, password);
    if (!result) return jsonFail('Invalid username or password.', 401);

    clearLoginRateLimit(limitKey);

    const jar = await cookies();
    jar.set(SESSION_COOKIE, result.token, sessionCookieOptions);

    return jsonOk({
      message: 'Signed in.',
      user: { username: result.user.username, role: result.user.role },
    });
  } catch (err) {
    return handleError(err);
  }
}
