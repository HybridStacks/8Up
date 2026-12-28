import 'server-only';
import { LIMITS, type GenerateKind } from './config';
import {
  applyCrossing,
  decodeDataUrl,
  processImage,
  type CrossingOptions,
} from './image/pipeline';
import { buildPdf, type Sheet } from './document/pdf';
import { buildDocx } from './document/docx';
import {
  attachArtifacts,
  createJob,
  markJobFailed,
  pruneUserJobs,
  writeArtifact,
} from './jobs';

export class GenerateError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = 'GenerateError';
  }
}

export interface GenerateRequest {
  jobTitle?: string;
  frontImage?: string | null;
  backImage?: string | null;
  generate: GenerateKind;
  autoCrop: boolean;
  enhance: boolean;
  crossingEnabled: boolean;
  crossingText?: string;
  crossingSize?: number;
  crossingOpacity?: number;
  crossingBold: boolean;
  copies?: number;
  userId: number | null;
}

export interface GenerateResult {
  publicId: string;
  docxUrl?: string;
  pdfUrl?: string;
  pdfPreviewUrl?: string;
  message: string;
}

const clamp = (value: number, min: number, max: number, fallback: number): number => {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
};

function title(value: string | undefined): string {
  const trimmed = (value ?? '').trim().slice(0, 120);
  if (trimmed) return trimmed;
  return `Public Job — ${new Date().toLocaleString()}`;
}

export async function generateJob(req: GenerateRequest): Promise<GenerateResult> {
  const frontRaw = req.frontImage ?? '';
  const backRaw = req.backImage ?? '';

  if (!frontRaw && !backRaw) {
    throw new GenerateError('Please upload at least one image.', 400);
  }

  if (!['docx', 'pdf', 'both'].includes(req.generate)) {
    throw new GenerateError('Unknown output format.', 400);
  }

  const crossing: CrossingOptions = {
    text: (req.crossingText ?? '').trim().slice(0, LIMITS.maxCrossingChars),
    size: clamp(req.crossingSize ?? 100, 60, 200, 100),
    opacity: clamp(req.crossingOpacity ?? 50, 10, 100, 50),
    bold: Boolean(req.crossingBold),
  };

  if (req.crossingEnabled && !crossing.text) {
    throw new GenerateError('Please choose a crossing text or enter custom text.', 400);
  }

  const jobTitle = title(req.jobTitle);
  const { publicId } = createJob({
    user_id: req.userId,
    job_title: jobTitle,
    has_front: frontRaw ? 1 : 0,
    has_back: backRaw ? 1 : 0,
    auto_crop: req.autoCrop ? 1 : 0,
    enhance: req.enhance ? 1 : 0,
    crossing_enabled: req.crossingEnabled ? 1 : 0,
    crossing_text: req.crossingEnabled ? crossing.text : '',
    crossing_size: crossing.size,
    crossing_opacity: crossing.opacity,
    crossing_bold: crossing.bold ? 1 : 0,
  });

  try {
    const sheets: Sheet[] = [];

    for (const [label, raw] of [
      ['Front', frontRaw],
      ['Back', backRaw],
    ] as const) {
      if (!raw) continue;

      const { buffer } = decodeDataUrl(raw);
      const processed = await processImage(buffer, {
        autoCrop: req.autoCrop,
        enhance: req.enhance,
      });

      // Keep the clean scan on disk untouched, matching "uploads stay clean".
      await writeArtifact(publicId, `${label.toLowerCase()}-clean.jpg`, processed.buffer);

      const printable = req.crossingEnabled
        ? await applyCrossing(processed, crossing)
        : processed.buffer;

      sheets.push({ label, image: printable, width: processed.width, height: processed.height });
    }

    const copies = clamp(req.copies ?? 1, 1, 50, 1);
    const artifacts: { docx?: string; pdf?: string } = {};

    if (req.generate === 'docx' || req.generate === 'both') {
      const docx = await buildDocx(sheets, { title: jobTitle, copies });
      artifacts.docx = await writeArtifact(publicId, 'cards.docx', docx);
    }

    if (req.generate === 'pdf' || req.generate === 'both') {
      const pdf = await buildPdf(sheets, { title: jobTitle, copies });
      artifacts.pdf = await writeArtifact(publicId, 'cards.pdf', Buffer.from(pdf));
    }

    attachArtifacts(publicId, artifacts);
    await pruneUserJobs(req.userId);

    const message = `Done — ${copies} ${copies === 1 ? 'copy' : 'copies'} of ${sheets.length === 2 ? 'front and back' : `${sheets[0]?.label ?? 'ID'} side`} generated.`;

    return {
      publicId,
      docxUrl: artifacts.docx ? `/api/download/${publicId}/docx` : undefined,
      pdfUrl: artifacts.pdf ? `/api/download/${publicId}/pdf` : undefined,
      pdfPreviewUrl: artifacts.pdf ? `/api/preview/${publicId}` : undefined,
      message,
    };
  } catch (err) {
    markJobFailed(publicId);
    if (err instanceof GenerateError) throw err;
    throw new GenerateError(
      err instanceof Error ? err.message : 'Document generation failed.',
      500,
    );
  }
}
