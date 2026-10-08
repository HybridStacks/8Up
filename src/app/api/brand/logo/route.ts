import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getSetting } from '@/lib/db';
import { LOGOS_DIR } from '@/lib/config';
import { handleError, jsonFail } from '@/lib/api-helpers';
import { sniffImageMime } from '@/lib/image/pipeline';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Public: the brand logo is rendered in the topbar before login. */
export async function GET(): Promise<NextResponse> {
  try {
    const stored = getSetting('logo_path');
    if (!stored) return jsonFail('No logo configured.', 404);

    const target = path.join(LOGOS_DIR, path.basename(stored));
    if (!fs.existsSync(target)) return jsonFail('Logo file is missing.', 404);

    const data = fs.readFileSync(target);
    return new NextResponse(new Uint8Array(data), {
      headers: {
        // Sniffed from the bytes: the stored filename says .png even when the
        // upload was a JPEG, and a wrong Content-Type breaks the <img>.
        'Content-Type': sniffImageMime(data),
        'Content-Length': String(data.byteLength),
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
