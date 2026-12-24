import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { deleteJob } from '@/lib/jobs';
import { csrfGuard, handleError, jsonFail, jsonOk } from '@/lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const blocked = csrfGuard(req);
    if (blocked) return blocked;
    await requireAdmin();
    const { id } = await ctx.params;

    if (!deleteJob(id)) return jsonFail('Job not found.', 404);
    return jsonOk({ message: 'Job deleted.' });
  } catch (err) {
    return handleError(err);
  }
}
