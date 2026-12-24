/** src/lib/image/detect.ts
 *  Pure‑TypeScript card‑region detector – uses only sharp raw pixels
 *  (no native OpenCV required). Returns a bounding box or null; the
 *  pipeline can fall back to trimBorder().
 */

import sharp from 'sharp';

export interface DetectedRegion {
  /** Bounding box in pixel coordinates (relative to the original image size) */
  bbox: { left: number; top: number; width: number; height: number };
  /** Optional 4 corner points if a quad is found; null → use bbox only. */
  corners: [number, number][] | null;
  confidence: number; // 0‑1, used for fallback decisions
}

/**
 * Detects the ID‑card region in a sharp‑processed buffer.
 * @param buffer – raw JPEG/ PNG buffer (already EXIF‑rotated, flattened)
 * @param width_px – original width in pixels
 * @param height_px – original height in pixels
 */
export async function detectCardRegion(
  buffer: Buffer,
  width_px: number,
  height_px: number
): Promise<DetectedRegion | null> {
  // 1. Grab single-channel grayscale luminance via sharp .raw().
  //    .raw() must be the final output directive: chaining .png() encodes the
  //    buffer as a PNG file, whose header bytes would be mistaken for pixels.
  const { data: grayBuf, info } = await sharp(buffer)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width;
  const height = info.height;
  if (width !== width_px || height !== height_px) {
    return null;
  }

  // One byte per pixel; downstream code indexes lum[y * width + x].
  const lum = new Uint8ClampedArray(grayBuf.buffer, grayBuf.byteOffset, width * height);

  // 2. Median luminance
  const sorted = [...lum].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;

  // 3. Canny‑like thresholds (sigma = 0.33)
  const sigma = 0.33;
  const lower = Math.max(0, Math.round((1 - sigma) * median));
  const upper = Math.min(255, Math.round((1 + sigma) * median));

  // 4. Simple Sobel edge detection (3×3 kernels)
  const Gx = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const Gy = [-1, -2, -1, 0, 0, 0, 1, 2, 1];

  const magnitude = new Float32Array(width_px * height_px);
  for (let y = 1; y < height_px - 1; y++) {
    for (let x = 1; x < width_px - 1; x++) {
      let gx = 0, gy = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const idx = (y + ky) * width_px + (x + kx);
          const val = lum[idx] ?? 0;
          const gxIdx = (ky + 1) * 3 + (kx + 1);
          gx += val * (Gx[gxIdx] ?? 0);
          gy += val * (Gy[gxIdx] ?? 0);
        }
      }
      magnitude[y * width_px + x] = Math.hypot(gx, gy);
    }
  }

  // 5. Hysteresis thresholding
  const high = upper;
  const low = lower;
  const suppressed = new Uint8Array(width_px * height_px);

  // Mark strong edges
  for (let i = 0; i < magnitude.length; i++) {
    if ((magnitude[i] ?? 0) >= high) suppressed[i] = 255;
  }

  // Connect weak edges to strong ones (4‑connectivity)
  for (let y = 1; y < height_px - 1; y++) {
    for (let x = 1; x < width_px - 1; x++) {
      const idx = y * width_px + x;
      if (suppressed[idx] === 0 && (magnitude[idx] ?? 0) >= low) {
        const n = [
          suppressed[(y - 1) * width_px + x] ?? 0,
          suppressed[(y + 1) * width_px + x] ?? 0,
          suppressed[y * width_px + (x - 1)] ?? 0,
          suppressed[y * width_px + (x + 1)] ?? 0,
        ];
        if (n.some(v => v === 255)) suppressed[idx] = 255;
      }
    }
  }

  // 6. Find largest connected component (blob) via flood‑fill
  const visited = new Uint8Array(width_px * height_px).fill(0);
  let bestArea = 0;
  let bestBox = { left: 0, top: 0, width: 0, height: 0 };

  const fill = (sy: number, sx: number) => {
    const stack: { x: number; y: number }[] = [{ y: sy, x: sx }];
    let minX = sx, maxX = sx, minY = sy, maxY = sy;
    let area = 0;
    while (stack.length) {
      const pt = stack.pop();
      if (!pt) continue;
      const { x, y } = pt;
      if (x < 0 || x >= width_px || y < 0 || y >= height_px) continue;
      const i = y * width_px + x;
      if (visited[i] || suppressed[i] !== 255) continue;
      visited[i] = 1;
      area++;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      stack.push({ x: x + 1, y });
      stack.push({ x: x - 1, y });
      stack.push({ x, y: y + 1 });
      stack.push({ x, y: y - 1 });
    }
    if (area > bestArea) {
      bestArea = area;
      bestBox = { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
    }
  };

  for (let y = 0; y < height_px; y++) {
    for (let x = 0; x < width_px; x++) {
      const i = y * width_px + x;
      if (suppressed[i] === 255 && visited[i] === 0) {
        fill(y, x);
      }
    }
  }

  // 7. Reject tiny blobs (< 5 % of frame)
  const minArea = 0.05 * width_px * height_px;
  if (bestArea < minArea) return null;

  const confidence = bestArea / (width_px * height_px);

  return {
    bbox: bestBox,
    corners: null,
    confidence,
  };
}