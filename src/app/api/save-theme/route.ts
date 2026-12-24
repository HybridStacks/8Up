import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { currentUser, sessionCookieOptions, SESSION_COOKIE } from '@/lib/auth';
import { csrfGuard, handleError, jsonFail, jsonOk } from '@/lib/api-helpers';
import type { ThemeMode } from '@/lib/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Persists the theme preference server-side for signed-in users, matching the
 * original's api/save_theme.php. Anonymous visitors are stored in localStorage
 * by the ThemeProvider instead, so this is a silent no-op for them.
 */
export async function POST(req: Request): Promise<NextResponse> {
  try {
    const blocked = csrfGuard(req);
    if (blocked) return blocked;
    const user = await currentUser();
    if (!user) return jsonOk({ message: 'Saved locally.' });

    const body = (await req.json().catch(() => ({}))) as { theme_mode?: string };
    const mode = body.theme_mode === 'dark' ? 'dark' : body.theme_mode === 'light' ? 'light' : null;
    if (!mode) return jsonFail('Unknown theme mode.', 400);

    const { db } = await import('@/lib/db');
    db().prepare('UPDATE users SET theme_mode = ? WHERE id = ?').run(mode as ThemeMode, user.id);

    const jar = await cookies();
    jar.set('8up_theme', mode, sessionCookieOptions);

    return jsonOk({ message: 'Theme saved.' });
  } catch (err) {
    return handleError(err);
  }
}
