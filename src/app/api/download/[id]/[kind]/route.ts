import { NextResponse } from 'next/server';
import { findJob, readArtifact } from '@/lib/jobs';
import { handleError, jsonFail } from '@/lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MIME: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
};

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string; kind: string }> }
): Promise<NextResponse> {
  try {
    const { id, kind } = await ctx.params;

    if (kind !== 'docx' && kind !== 'pdf') return jsonFail('Unknown artifact.', 404);

    const job = findJob(id);
    if (!job) return jsonFail('Job not found.', 404);

    const stored = kind === 'docx' ? job.docx_path : job.pdf_path;
    if (!stored) return jsonFail(`No ${kind.toUpperCase()} was generated for this job.`, 404);

    const data = await readArtifact(id, `cards.${kind}`);
    if (!data) return jsonFail('Artifact file is missing from storage.', 410);

    const safeTitle = job.job_title.replace(/[^\w\s-]/g, '').trim().slice(0, 50) || 'snapgrid';
    const shortId = job.public_id.slice(0, 8);
    const filename = `${safeTitle.replace(/\s+/g, '-').toLowerCase()}-${shortId}.${kind}`;

    return new NextResponse(new Uint8Array(data), {
      headers: {
        'Content-Type': MIME[kind]!,
        'Content-Length': String(data.byteLength),
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    return handleError(err);
  }
}