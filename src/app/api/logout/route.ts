import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { logout, SESSION_COOKIE } from '@/lib/auth';
import { csrfGuard, handleError, jsonOk } from '@/lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const blocked = csrfGuard(req);
    if (blocked) return blocked;
    const jar = await cookies();
    logout(jar.get(SESSION_COOKIE)?.value);
    jar.delete(SESSION_COOKIE);
    return jsonOk({ message: 'Signed out.' });
  } catch (err) {
    return handleError(err);
  }
}
