import { LIMITS, type GenerateKind } from './config';
import { processImage, type CrossingOptions } from './image/pipeline';
import { buildPdf, type Sheet } from './document/pdf';
import { buildDocx } from './document/docx';

export interface GenerateRequest {
  jobTitle?: string;
  frontImage: string | null;
  backImage: string | null;
  generate: GenerateKind;
  autoCrop: boolean;
  enhance: boolean;
  crossingEnabled: boolean;
  crossingText?: string;
  crossingSize?: number;
  crossingOpacity?: number;
  crossingBold: boolean;
  copies?: number;
}

export interface GenerateResult {
  docxBlob?: Blob;
  pdfBlob?: Blob;
  message: string;
}

const clamp = (value: number, min: number, max: number, fallback: number): number => {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
};

export async function generateInBrowser(req: GenerateRequest): Promise<GenerateResult> {
  if (!req.frontImage && !req.backImage) throw new Error('Please upload at least one image.');
  if (!['docx', 'pdf', 'both'].includes(req.generate)) throw new Error('Unknown output format.');

  const crossing: CrossingOptions = {
    text: (req.crossingText ?? '').trim().slice(0, LIMITS.maxCrossingChars),
    size: clamp(req.crossingSize ?? 100, 60, 200, 100),
    opacity: clamp(req.crossingOpacity ?? 50, 10, 100, 50),
    bold: Boolean(req.crossingBold),
  };
  if (req.crossingEnabled && !crossing.text) {
    throw new Error('Please choose a crossing text or enter custom text.');
  }

  const sheets: Sheet[] = [];
  for (const [label, raw] of [['Front', req.frontImage], ['Back', req.backImage]] as const) {
    if (!raw) continue;
    const processed = await processImage(raw, {
      autoCrop: req.autoCrop,
      enhance: req.enhance,
      crossing: req.crossingEnabled ? crossing : null,
    });
    sheets.push({ label, image: processed.jpeg, width: processed.width, height: processed.height });
  }

  const title = req.jobTitle?.trim() || '8Up';
  const copies = clamp(req.copies ?? 1, 1, 50, 1);
  const result: GenerateResult = {
    message: `Done — ${copies} ${copies === 1 ? 'copy' : 'copies'} of ${sheets.length === 2 ? 'front and back' : (sheets[0]?.label ?? 'ID')} generated.`,
  };

  if (req.generate === 'docx' || req.generate === 'both') {
    result.docxBlob = await buildDocx(sheets, { title, copies });
  }
  if (req.generate === 'pdf' || req.generate === 'both') {
    const bytes = await buildPdf(sheets, { title, copies });
    result.pdfBlob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  }

  return result;
}
