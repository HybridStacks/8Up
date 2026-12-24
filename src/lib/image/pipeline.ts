import 'server-only';
import sharp from 'sharp';
import { LIMITS } from '@/lib/config';
import { hexToRgbTriplet } from '@/lib/color';
import { detectCardRegion } from './detect';

export interface CrossingOptions {
  text: string;
  /** 60–200, matching the original slider. 140 is the default. */
  size: number;
  /** 10–100. 70 is the default. */
  opacity: number;
  bold: boolean;
  /** Text/rules colour in hex; the original stamps red ("FOR VERIFICATION"). */
  color?: string;
}

export interface ProcessedImage {
  buffer: Buffer;
  width: number;
  height: number;
}

const SUPPORTED = new Set(['jpeg', 'jpg', 'png', 'webp', 'gif', 'tif', 'tiff', 'avif']);

/**
 * Pulls the payload out of a `data:image/...;base64,...` string. Accepts a raw
 * base64 body too, since some clients strip the prefix.
 */
export function decodeDataUrl(input: string): { buffer: Buffer; mime: string } {
  const match = /^data:([\w/+.-]+);base64,(.*)$/s.exec(input.trim());
  const mime = match?.[1] ?? 'image/jpeg';
  const b64 = match?.[2] ?? input.trim();

  if (!b64) throw new Error('Image payload is empty.');

  // Validate base64 shape before allocating a buffer from it.
  const cleaned = b64.replace(/\s/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new Error('Image payload is not valid base64.');
  }

  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.byteLength === 0) throw new Error('Image payload decoded to zero bytes.');
  if (buffer.byteLength > LIMITS.maxImageBytes) {
    throw new Error(`Image exceeds the ${LIMITS.maxImageBytes / 1024 / 1024}MB limit.`);
  }
  return { buffer, mime };
}

/**
 * Server-side truth about the upload. The original only checked
 * `file.type.startsWith('image/')` in the browser, which is trivially spoofed —
 * we sniff the real format with sharp and reject anything unexpected.
 */
export async function assertRealImage(buffer: Buffer): Promise<sharp.Metadata> {
  let meta: sharp.Metadata;
  try {
    meta = await sharp(buffer, { limitInputPixels: 100_000_000 }).metadata();
  } catch {
    throw new Error('That file could not be read as an image.');
  }
  if (!meta.format || !SUPPORTED.has(meta.format)) {
    throw new Error(`Unsupported image format: ${meta.format ?? 'unknown'}.`);
  }
  if (!meta.width || !meta.height) throw new Error('Image has no usable dimensions.');
  if (meta.width < 40 || meta.height < 40) {
    throw new Error('Image is too small to be an ID card.');
  }
  return meta;
}

/**
 * Magic-byte sniff for the handful of formats we accept. Used when serving a
 * stored file, where the filename extension is not trustworthy.
 */
export function sniffImageMime(buffer: Buffer): string {
  if (buffer.length < 12) return 'application/octet-stream';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return 'image/gif';
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }
  return 'application/octet-stream';
}

/** Flattens transparency onto white, applies EXIF rotation, and caps the long
 *  edge at 3000px (the original cropper's maxWidth/maxHeight). */
async function normalise(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer, { limitInputPixels: 100_000_000 })
    .rotate() // honour EXIF orientation before anything else
    .resize({
      width: LIMITS.maxImageEdge,
      height: LIMITS.maxImageEdge,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();
}

/**
 * "Auto Edge Crop" — trims the empty border around a scanned card.
 * sharp's trim() uses the top-left pixel as its reference colour, which is
 * exactly the flat background a phone scan leaves behind.
 */
async function trimBorder(buffer: Buffer): Promise<Buffer> {
  const before = await sharp(buffer).metadata();
  const beforeArea = (before.width ?? 1) * (before.height ?? 1);

  try {
    const trimmed = await sharp(buffer).trim({ threshold: 12 }).toBuffer();
    const after = await sharp(trimmed).metadata();

    const w = after.width ?? 0;
    const h = after.height ?? 0;

    // Reject a degenerate trim: a flat-colour scan can otherwise collapse the
    // card to nothing and leave the user with an unprintable job.
    if (w >= 40 && h >= 40 && (w * h) / beforeArea > 0.05) return trimmed;
  } catch {
    /* fall through to the un-trimmed image */
  }
  return buffer;
}

/**
 * "Magic Enhance" — contrast + saturation + sharpening, roughly a CamScanner
 * pass. Deliberately conservative so printed text stays legible.
 */
async function enhanceImage(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .normalize()
    .modulate({ brightness: 1.02, saturation: 1.12 })
    .sharpen({ sigma: 1, m1: 0.9, m2: 1.6, x1: 2, y2: 12, y3: 24 })
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();
}

/**
 * Runs the full client-independent pipeline. Each stage takes and returns a
 * Buffer, because a sharp instance is single-use once you call toBuffer().
 */
export async function processImage(
  buffer: Buffer,
  opts: { autoCrop: boolean; enhance: boolean },
): Promise<ProcessedImage> {
  await assertRealImage(buffer);

  let current = await normalise(buffer);
  if (opts.autoCrop) {
    const meta = await sharp(current).metadata();
    const region = await detectCardRegion(current, meta.width!, meta.height!);
    if (region) {
      current = await sharp(current)
        .extract({
          left: region.bbox.left,
          top: region.bbox.top,
          width: region.bbox.width,
          height: region.bbox.height,
        })
        .jpeg({ quality: 92, mozjpeg: true })
        .toBuffer();
    } else {
      current = await trimBorder(current);
    }
  }
  if (opts.enhance) current = await enhanceImage(current);

  const finalMeta = await sharp(current).metadata();
  if (!finalMeta.width || !finalMeta.height) throw new Error('Processing produced an empty image.');

  return { buffer: current, width: finalMeta.width, height: finalMeta.height };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Letter-spacing + the diagonal band, mirrored from .crossing-preview in app.css. */
function crossingSvg(
  width: number,
  height: number,
  opts: CrossingOptions,
): string {
  const cx = width / 2;
  const cy = height / 2;
  const scale = opts.size / 140;
  const alpha = Math.max(0.05, Math.min(1, opts.opacity / 100));

  // Original: font-size clamp(.55rem, 1.7vw, .75rem) against a 200px-tall
  // preview → ~7.5% of the preview's long edge. Scaled to the real image.
  const fontSize = Math.max(10, Math.round(width * 0.075 * scale));
  const letterSpacing = fontSize * 0.035;
  const charWidth = fontSize * (opts.bold ? 0.66 : 0.62);

  const text = escapeXml(opts.text.toUpperCase());
  const textWidth = text.length * (charWidth + letterSpacing);
  const padding = fontSize * 0.5;
  const bandWidth = Math.min(width * 2.2, textWidth + padding * 2);

const half = bandWidth / 2;
  const ruleGap = fontSize * 0.72;
  const color = opts.color ?? '#d40000';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <g transform="rotate(-24 ${cx} ${cy})">
    <text x="${cx}" y="${cy}"
          font-family="Arial, Helvetica, sans-serif"
          font-size="${fontSize}"
          font-weight="${opts.bold ? 700 : 400}"
          letter-spacing="${letterSpacing.toFixed(2)}"
          fill="${color}"
          fill-opacity="${alpha.toFixed(2)}"
          text-anchor="middle"
          dominant-baseline="middle">${text}</text>
    <line x1="${(cx - half).toFixed(1)}" y1="${(cy - ruleGap).toFixed(1)}"
          x2="${(cx + half).toFixed(1)}" y2="${(cy - ruleGap).toFixed(1)}"
          stroke="${color}" stroke-opacity="${alpha.toFixed(2)}" stroke-width="2" />
    <line x1="${(cx - half).toFixed(1)}" y1="${(cy + ruleGap).toFixed(1)}"
          x2="${(cx + half).toFixed(1)}" y2="${(cy + ruleGap).toFixed(1)}"
          stroke="${color}" stroke-opacity="${alpha.toFixed(2)}" stroke-width="2" />
  </g>
</svg>`;
}

/**
 * Burns the crossing band into a copy of the image. The clean processed image
 * is left untouched — "uploads stay clean", per the original's own copy.
 */
export async function applyCrossing(
  image: ProcessedImage,
  opts: CrossingOptions,
): Promise<Buffer> {
  const text = opts.text.trim();
  if (!text) return image.buffer;

  const svg = crossingSvg(image.width, image.height, opts);
  return sharp(image.buffer)
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();
}

/**
 * Paints a solid colour behind a transparent PNG so JPEG output has no alpha.
 * Used for the logo round-trip in settings.
 */
export async function flattenToJpeg(buffer: Buffer, background = '#ffffff'): Promise<Buffer> {
  const rgb = hexToRgbTriplet(background) ?? '255, 255, 255';
  const [r = 255, g = 255, b = 255] = rgb.split(',').map((n) => Number(n.trim()));
  return sharp(buffer).flatten({ background: { r, g, b } }).jpeg({ quality: 92 }).toBuffer();
}
