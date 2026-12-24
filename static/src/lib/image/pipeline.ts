/**
 * Browser-side image pipeline — the Canvas equivalent of the server's
 * sharp pipeline. Everything runs locally: no image ever leaves the browser.
 */

import { LIMITS } from '@/lib/config';

export interface CrossingOptions {
  text: string;
  size: number;   // 60–200, default 100
  opacity: number; // 10–100, default 50
  bold: boolean;
  color?: string;
}

export interface ProcessedImage {
  canvas: HTMLCanvasElement;
  jpeg: Uint8Array;
  width: number;
  height: number;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file could not be read as an image.'));
    img.src = src;
  });
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.92): Uint8Array {
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/** Draws onto a fresh canvas: honors EXIF orientation, flattens onto white, caps long edge. */
async function normalise(dataUrl: string): Promise<HTMLCanvasElement> {
  const img = await loadImage(dataUrl);
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  if (!sw || !sh) throw new Error('Image has no usable dimensions.');
  if (sw < 40 || sh < 40) throw new Error('Image is too small to be an ID card.');

  const scale = Math.min(1, LIMITS.maxImageEdge / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is unavailable.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

/**
 * Trims a flat border using the top-left pixel as reference (like sharp.trim),
 * with a degenerate guard so a flat scan cannot collapse to nothing.
 */
function trimBorder(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const ctx = src.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;
  const { data } = ctx.getImageData(0, 0, w, h);
  const at = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return [(data[i] ?? 0), (data[i + 1] ?? 0), (data[i + 2] ?? 0)] as const;
  };
  const threshold = 12 * 3;
  const isBg = (x: number, y: number) => {
    const [r, g, b] = at(x, y);
    const [br, bg, bb] = at(0, 0);
    return Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb) <= threshold;
  };

  let left = 0, top = 0, right = w - 1, bottom = h - 1;
  while (left < right && isBg(left, Math.floor(h / 2))) left += 1;
  while (right > left && isBg(right, Math.floor(h / 2))) right -= 1;
  while (top < bottom && isBg(Math.floor(w / 2), top)) top += 1;
  while (bottom > top && isBg(Math.floor(w / 2), bottom)) bottom -= 1;

  const cw = right - left + 1;
  const ch = bottom - top + 1;
  if (cw < 40 || ch < 40 || (cw * ch) / (w * h) <= 0.05) return src;

  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const octx = out.getContext('2d');
  if (!octx) return src;
  octx.drawImage(src, left, top, cw, ch, 0, 0, cw, ch);
  return out;
}

/** Conservative contrast + saturation + light sharpening via Canvas filters. */
function enhance(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  if (!ctx) return src;
  ctx.filter = 'contrast(1.12) saturate(1.12) brightness(1.02)';
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';
  return out;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function crossingSvg(width: number, height: number, opts: CrossingOptions): string {
  const cx = width / 2;
  const cy = height / 2;
  const scale = opts.size / 140;
  const alpha = Math.max(0.05, Math.min(1, opts.opacity / 100));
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
    <text x="${cx}" y="${cy}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}"
          font-weight="${opts.bold ? 700 : 400}" letter-spacing="${letterSpacing.toFixed(2)}"
          fill="${color}" fill-opacity="${alpha.toFixed(2)}" text-anchor="middle"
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

async function applyCrossing(src: HTMLCanvasElement, opts: CrossingOptions): Promise<HTMLCanvasElement> {
  const text = opts.text.trim();
  if (!text) return src;
  const svg = crossingSvg(src.width, src.height, opts);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const overlay = await loadImage(url);
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  if (!ctx) return src;
  ctx.drawImage(src, 0, 0);
  ctx.drawImage(overlay, 0, 0, src.width, src.height);
  return out;
}

export async function processImage(
  dataUrl: string,
  opts: { autoCrop: boolean; enhance: boolean; crossing?: CrossingOptions | null },
): Promise<ProcessedImage> {
  if (!dataUrl.startsWith('data:image/')) throw new Error('Please select a valid image file.');
  const bytes = dataUrlToBytes(dataUrl);
  if (bytes.byteLength > LIMITS.maxImageBytes) throw new Error('Image exceeds the 12MB limit.');

  let canvas = await normalise(dataUrl);
  if (opts.autoCrop) canvas = trimBorder(canvas);
  if (opts.enhance) canvas = enhance(canvas);
  if (opts.crossing && opts.crossing.text.trim()) canvas = await applyCrossing(canvas, opts.crossing);

  return { canvas, jpeg: canvasToJpeg(canvas), width: canvas.width, height: canvas.height };
}
