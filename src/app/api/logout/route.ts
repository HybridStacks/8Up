import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { logout, SESSION_COOKIE } from '@/lib/auth';
import { handleError, jsonOk } from '@/lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(): Promise<NextResponse> {
  try {
    const jar = await cookies();
    logout(jar.get(SESSION_COOKIE)?.value);
    jar.delete(SESSION_COOKIE);
    return jsonOk({ message: 'Signed out.' });
  } catch (err) {
    return handleError(err);
  }
}
