import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Lightweight liveness/readiness probe for Coolify, Docker and uptime monitors. */
export async function GET(): Promise<NextResponse> {
  try {
    db().prepare('SELECT 1').get();
    return NextResponse.json({ status: 'ok', app: '8Up' });
  } catch {
    return NextResponse.json({ status: 'error' }, { status: 503 });
  }
}
