import { NextResponse } from 'next/server';
import { generateJob, GenerateError } from '@/lib/generate';
import { csrfGuard, handleError, jsonFail, jsonOk } from '@/lib/api-helpers';
import { currentUser } from '@/lib/auth';
import { getSetting } from '@/lib/db';
import { LIMITS, type GenerateKind } from '@/lib/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** Heavy CPU work on the image pipeline — never cache this. */
export const maxDuration = 60;

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function bool(value: unknown): boolean {
  return value === true || value === 'true' || value === 1;
}

function num(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return undefined;
}

class BodyTooLargeError extends Error {}

/**
 * Reads the JSON body with a hard byte ceiling. Content-Length is advisory and
 * can be omitted with chunked encoding, so the stream itself must be bounded.
 */
async function readBoundedJson(req: Request, maxBytes: number): Promise<Record<string, unknown>> {
  if (!req.body) return {};
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const blocked = csrfGuard(req);
    if (blocked) return blocked;
    if (getSetting('allow_public_uploads', '1') !== '1') {
      const user = await currentUser();
      if (!user) return jsonFail('Public uploads are currently disabled.', 403);
    }

    const declared = Number(req.headers.get('content-length') ?? 0);
    if (declared > LIMITS.maxBodyBytes) {
      return jsonFail('Upload is too large. Please use smaller images.', 413);
    }

    let raw: Record<string, unknown>;
    try {
      raw = await readBoundedJson(req, LIMITS.maxBodyBytes);
    } catch (err) {
      if (err instanceof BodyTooLargeError) {
        return jsonFail('Upload is too large. Please use smaller images.', 413);
      }
      return jsonFail('Invalid request body.', 400);
    }

    const result = await generateJob({
      jobTitle: str(raw.job_title),
      frontImage: str(raw.front_image) || null,
      backImage: str(raw.back_image) || null,
      generate: (str(raw.generate) || 'both') as GenerateKind,
      autoCrop: bool(raw.auto_crop),
      enhance: bool(raw.enhance),
      crossingEnabled: bool(raw.crossing_enabled),
      crossingText: str(raw.crossing_text),
      crossingSize: num(raw.crossing_size),
      crossingOpacity: num(raw.crossing_opacity),
      crossingBold: bool(raw.crossing_bold),
      copies: num(raw.copies),
      userId: (await currentUser())?.id ?? null,
    });

    return jsonOk({
      message: result.message,
      job_id: result.publicId,
      docx_url: result.docxUrl,
      pdf_url: result.pdfUrl,
      pdf_preview_url: result.pdfPreviewUrl,
    });
  } catch (err) {
    if (err instanceof GenerateError) return jsonFail(err.message, err.status);
    return handleError(err);
  }
}

/** Mirrors the original endpoint's behaviour so clients can probe it. */
export async function GET(): Promise<NextResponse> {
  return jsonFail('Invalid request.', 405);
}
