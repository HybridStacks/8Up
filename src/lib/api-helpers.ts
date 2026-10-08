import { NextResponse } from 'next/server';
import { AuthError } from './auth';

export function jsonOk<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ success: true, ...data }, init);
}

export function jsonFail(message: string, status = 400, extra?: Record<string, unknown>): NextResponse {
  return NextResponse.json({ success: false, message, ...extra }, { status });
}

/** Uniform error envelope so the client only ever handles one shape. */
export function handleError(err: unknown): NextResponse {
  if (err instanceof AuthError) return jsonFail(err.message, err.status);

  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  console.error('[snapgrid] unhandled error:', err);
  return jsonFail(process.env.NODE_ENV === 'production' ? 'Unexpected server error.' : message, 500);
}

/** Best-effort client identity for rate limiting. */
export function clientKey(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  const ip = fwd?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
  return ip;
}
