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
  console.error('[8up] unhandled error:', err);
  return jsonFail(process.env.NODE_ENV === 'production' ? 'Unexpected server error.' : message, 500);
}

/**
 * Only honour forwarding headers when deployed behind a trusted reverse proxy
 * (Coolify/Traefik, nginx). Otherwise a caller can forge x-forwarded-for to
 * bypass login rate limiting. Default is untrusted → shared 'local' bucket.
 */
export const TRUST_PROXY = process.env.TRUST_HOST === '1' || process.env.TRUST_PROXY === '1';

export function clientKey(req: Request): string {
  if (!TRUST_PROXY) return 'local';
  const fwd = req.headers.get('x-forwarded-for');
  return fwd?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}

/**
 * Same-origin check for state-changing requests (CSRF defence in depth).
 * Browsers send Origin on cross-site POST/PATCH/DELETE; reject any mismatch.
 * Non-browser clients that omit Origin are allowed (they cannot carry an
 * httpOnly SameSite=Lax session cookie cross-site anyway).
 */
export function csrfGuard(req: Request): NextResponse | null {
  const origin = req.headers.get('origin');
  if (!origin) return null;

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return jsonFail('Invalid Origin header.', 403);
  }

  const host = (
    (TRUST_PROXY ? req.headers.get('x-forwarded-host') : null) ||
    req.headers.get('host') ||
    ''
  ).toLowerCase();

  if (!host || originHost !== host) {
    return jsonFail('Cross-origin request rejected.', 403);
  }
  return null;
}
