import { NextResponse } from 'next/server';
import { findJob, readArtifact } from '@/lib/jobs';
import { currentUser } from '@/lib/auth';
import { handleError, jsonFail } from '@/lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Stored processed image for a job side. Staff-only: these are user uploads. */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string; side: string }> },
): Promise<NextResponse> {
  try {
    if (!(await currentUser())) return jsonFail('Authentication required.', 401);

    const { id, side } = await ctx.params;
    if (side !== 'front' && side !== 'back') return jsonFail('Unknown side.', 404);

    if (!findJob(id)) return jsonFail('Job not found.', 404);

    const data = await readArtifact(id, `${side}-clean.jpg`);
    if (!data) return jsonFail('Image not found.', 404);

    return new NextResponse(new Uint8Array(data), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Content-Length': String(data.byteLength),
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
