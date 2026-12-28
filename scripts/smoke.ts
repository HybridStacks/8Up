/**
 * End-to-end exercise of the document pipeline, no browser involved.
 * Run: npm run smoke
 *
 * Verifies decode -> auto-crop -> enhance -> crossing -> PDF -> DOCX, then
 * re-opens the PDF to confirm the pages are really there.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';

import { decodeDataUrl, processImage, applyCrossing } from '../src/lib/image/pipeline';
import { buildPdf } from '../src/lib/document/pdf';
import { buildDocx } from '../src/lib/document/docx';
import { computeGrid, cardCellOrder, A4, DEFAULT_GRID } from '../src/lib/document/grid';

const OUT = path.join(os.tmpdir(), '8up-smoke');
fs.mkdirSync(OUT, { recursive: true });

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

/** A synthetic "scanned ID card" with a wide empty border for auto-crop to trim. */
function syntheticCard(label: string): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200">
    <rect width="1600" height="1200" fill="#f2f2f2"/>
    <rect x="260" y="220" width="1080" height="680" rx="28" fill="#ffffff" stroke="#1a1a2e" stroke-width="6"/>
    <circle cx="420" cy="400" r="92" fill="#4f46e5" opacity="0.85"/>
    <text x="560" y="380" font-family="Arial" font-size="58" font-weight="bold" fill="#1a1a2e">${label}</text>
    <text x="560" y="450" font-family="Arial" font-size="40" fill="#64748b">ID Number 4471-8890</text>
    <rect x="320" y="560" width="960" height="250" rx="14" fill="#eef2ff"/>
    <text x="360" y="640" font-family="Arial" font-size="36" fill="#312e81">SECTOR: EDUCATION</text>
    <text x="360" y="710" font-family="Arial" font-size="36" fill="#312e81">VALID: 2026 - 2030</text>
    <text x="360" y="780" font-family="Arial" font-size="30" fill="#4f46e5">GC SULTAN MULTAN</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function main(): Promise<void> {
  console.log('\n8Up pipeline smoke test\n' + '='.repeat(48));

  // ── 1. Decode + validate ────────────────────────────────────────────────
  console.log('\n[1] Decode and validate');
  const rawFront = await syntheticCard('FRONT');
  const rawBack = await syntheticCard('BACK');
  const dataUrl = `data:image/png;base64,${rawFront.toString('base64')}`;

  const decoded = decodeDataUrl(dataUrl);
  check('decodes a data URL', decoded.buffer.length > 0, `${decoded.buffer.length} bytes, ${decoded.mime}`);

  // decodeDataUrl is the syntactic gate; sharp is the semantic one. Both must
  // reject, just at different layers.
  let badBase64 = false;
  try {
    decodeDataUrl('data:image/png;base64,!!!!not-base64!!!!');
  } catch {
    badBase64 = true;
  }
  check('rejects malformed base64 at decode', badBase64);

  let notAnImage = false;
  try {
    await processImage(decodeDataUrl('data:image/png;base64,bm90LWFuLWltYWdl').buffer, {
      autoCrop: false,
      enhance: false,
    });
  } catch {
    notAnImage = true;
  }
  check('rejects valid base64 that is not an image', notAnImage);

  // ── 2. Processing ───────────────────────────────────────────────────────
  console.log('\n[2] Auto-crop + enhance');
  const before = await sharp(rawFront).metadata();
  const processed = await processImage(rawFront, { autoCrop: true, enhance: true });
  check(
    'auto-crop trims the empty border',
    processed.width < before.width! && processed.height < before.height!,
    `${before.width}x${before.height} -> ${processed.width}x${processed.height}`,
  );
  check('output is a bounded JPEG', processed.buffer[0] === 0xff && processed.buffer[1] === 0xd8);

  const untrimmed = await processImage(rawFront, { autoCrop: false, enhance: false });
  check('without auto-crop the size is preserved', untrimmed.width === before.width, `${untrimmed.width}px`);

  // ── 3. Crossing watermark ───────────────────────────────────────────────
  console.log('\n[3] Crossing watermark');
  const crossed = await applyCrossing(processed, {
    text: 'FOR VERIFICATION ONLY',
    size: 140,
    opacity: 70,
    bold: false,
  });
  check('produces a new JPEG', crossed[0] === 0xff && crossed[1] === 0xd8, `${crossed.length} bytes`);
  check(
    'differs from the clean image',
    Buffer.compare(crossed, processed.buffer) !== 0,
  );

  const unchanged = await applyCrossing(processed, { text: '   ', size: 140, opacity: 70, bold: false });
  check('empty text leaves the image untouched', Buffer.compare(unchanged, processed.buffer) === 0);

  const textOverflow = await applyCrossing(processed, {
    text: 'X'.repeat(300),
    size: 200,
    opacity: 100,
    bold: true,
  });
  check('survives extreme slider values', textOverflow.length > 0, `${textOverflow.length} bytes`);

  // The band is centred and rotated -24deg, so a horizontal strip through the
  // middle of the image always intersects it. Comparing mean luminance there
  // proves the text was actually composited, not just a valid JPEG.
  const meanLuma = async (buf: Buffer): Promise<number> => {
    const w = Math.min(500, processed.width);
    const h = Math.min(90, processed.height);
    const left = Math.floor((processed.width - w) / 2);
    const top = Math.floor((processed.height - h) / 2);
    const { data, info } = await sharp(buf)
      .extract({ left, top, width: w, height: h })
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let sum = 0;
    for (let i = 0; i < info.width * info.height; i += 1) sum += data[i] ?? 0;
    return sum / (info.width * info.height);
  };

  const lumaClean = await meanLuma(processed.buffer);
  const lumaCrossed = await meanLuma(crossed);
  const drop = ((lumaClean - lumaCrossed) / Math.max(1, lumaClean)) * 100;
  check(
    'band region is measurably darker',
    drop > 2,
    `luma ${lumaClean.toFixed(1)} -> ${lumaCrossed.toFixed(1)} (${drop.toFixed(1)}% darker)`,
  );

  // Outside the band, near the very top of the card, should be untouched.
  const cornerLuma = async (buf: Buffer): Promise<number> => {
    const size = Math.min(60, processed.width, processed.height);
    const { data, info } = await sharp(buf)
      .extract({ left: 4, top: 4, width: size, height: size })
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let sum = 0;
    for (let i = 0; i < info.width * info.height; i += 1) sum += data[i] ?? 0;
    return sum / (info.width * info.height);
  };
  const cornerDrop =
    Math.abs((await cornerLuma(processed.buffer)) - (await cornerLuma(crossed)));
  check('corner outside the band is left alone', cornerDrop < 3, `delta ${cornerDrop.toFixed(2)}`);

  // ── 4. Grid geometry ────────────────────────────────────────────────────
  console.log('\n[4] 2x4 A4 grid');
  const grid = computeGrid(A4);
  check('produces 8 cells', grid.cells.length === 8);
  const fits =
    DEFAULT_GRID.originX >= 0 &&
    DEFAULT_GRID.originY >= 0 &&
    DEFAULT_GRID.originX + grid.gridWidth <= A4.widthPt &&
    DEFAULT_GRID.originY + grid.gridHeight <= A4.heightPt;
  check(
    'fits inside the sheet',
    fits,
    `${(DEFAULT_GRID.originX + grid.gridWidth).toFixed(1)}x${(DEFAULT_GRID.originY + grid.gridHeight).toFixed(1)}pt of ${A4.widthPt}x${A4.heightPt}pt`,
  );
  // Cell measurements are reconstructed from a real reference PDF, so allow a
  // small reconstruction tolerance around the true CR80 ratio (85.6 / 53.98).
  check(
    'cell keeps the CR80 aspect ratio',
    Math.abs(grid.cellWidth / grid.cellHeight - 85.6 / 53.98) < 0.005,
    `${(grid.cellWidth / grid.cellHeight).toFixed(4)} vs ${(85.6 / 53.98).toFixed(4)}`,
  );

  // ── 5. PDF ──────────────────────────────────────────────────────────────
  console.log('\n[5] PDF generation');
  const sheets = [
    { label: 'Front', image: crossed },
    { label: 'Back', image: crossed },
  ];
  const pdf = await buildPdf(sheets, { title: 'Smoke Test' });
  check('has a PDF header', Buffer.from(pdf.subarray(0, 5)).toString() === '%PDF-');

  const reopened = await PDFDocument.load(pdf);
  check('re-opens with pdf-lib', reopened.getPageCount() === 2, `${reopened.getPageCount()} pages`);
  check('page is A4', Math.abs(reopened.getPage(0).getWidth() - A4.widthPt) < 0.5);

  const single = await buildPdf([{ label: 'Front', image: crossed }]);
  check('single-side job makes one page', (await PDFDocument.load(single)).getPageCount() === 1);

  // 1 copy: one card on the left of the front page, one on the right of the back page.
  const firstImageX = (ops: string): number => {
    const m = ops.match(/1 0 0 1 ([\d.]+) [\d.]+ cm/);
    return m ? Number(m[1]) : NaN;
  };
  const pageOps = (doc: PDFDocument, index: number): string => {
    const stream = doc.getPage(index).node.Contents().lookup(0);
    return zlib.inflateSync(Buffer.from(stream.getContents())).toString('latin1');
  };
  const oneCopy = await PDFDocument.load(pdf);
  const frontX = firstImageX(pageOps(oneCopy, 0));
  const backX = firstImageX(pageOps(oneCopy, 1));
  const layout1 = computeGrid(A4, DEFAULT_GRID);
  const expectedFrontX = layout1.cells[cardCellOrder(DEFAULT_GRID.columns, DEFAULT_GRID.rows, false)[0]!]!.x;
  const expectedBackX = layout1.cells[cardCellOrder(DEFAULT_GRID.columns, DEFAULT_GRID.rows, true)[0]!]!.x;
  check('1 copy: front card on left column', Math.abs(frontX - expectedFrontX) < 0.01 && frontX < A4.widthPt / 2, `x=${frontX.toFixed(2)}`);
  check('1 copy: back card on right column', Math.abs(backX - expectedBackX) < 0.01 && backX > A4.widthPt / 2, `x=${backX.toFixed(2)}`);

  // 2 copies: front cards sit side by side in the same row (col 1 + col 2).
  const twoCopies = await PDFDocument.load(await buildPdf(sheets, { copies: 2 }));
  const twoFrontOps = pageOps(twoCopies, 0);
  const twoPositions = [...twoFrontOps.matchAll(/1 0 0 1 ([\d.]+) ([\d.]+) cm/g)]
    .map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
    .filter((p) => p.x > 0);
  check(
    '2 copies: front cards side by side in one row',
    twoPositions.length === 2 && Math.abs(twoPositions[0]!.y - twoPositions[1]!.y) < 0.01
      && twoPositions[0]!.x < twoPositions[1]!.x
      && Math.abs(twoPositions[0]!.x - expectedFrontX) < 0.01,
    twoPositions.map((p) => `(${p.x.toFixed(1)},${p.y.toFixed(1)})`).join(' '),
  );

  // 9 copies: 2 pages per side (8 + 1), interleaved front/back => 4 pages.
  const nineCopies = await PDFDocument.load(await buildPdf(sheets, { copies: 9 }));
  check('9 copies: 4 pages (2 front + 2 back)', nineCopies.getPageCount() === 4, `${nineCopies.getPageCount()} pages`);

  fs.writeFileSync(path.join(OUT, 'smoke.pdf'), pdf);

  // ── 6. DOCX ─────────────────────────────────────────────────────────────
  console.log('\n[6] DOCX generation');
  const docx = await buildDocx(sheets, { title: 'Smoke Test' });
  check('has a ZIP header', docx[0] === 0x50 && docx[1] === 0x4b);
  check(
    'contains word/document.xml',
    docx.includes(Buffer.from('word/document.xml')),
    `${docx.length} bytes`,
  );
  const docxSingle = await buildDocx([{ label: 'Front', image: crossed }]);
  check('single-side job is smaller than two-sided', docxSingle.length < docx.length);

  fs.writeFileSync(path.join(OUT, 'smoke.docx'), docx);
  fs.writeFileSync(path.join(OUT, 'front-crossed.jpg'), crossed);
  fs.writeFileSync(path.join(OUT, 'front-clean.jpg'), processed.buffer);

  // ── 7. Image inspection ─────────────────────────────────────────────────
  console.log('\n[7] Preview artifacts');
  const preview = await sharp(crossed).resize({ width: 900 }).png().toBuffer();
  fs.writeFileSync(path.join(OUT, 'preview.png'), preview);
  check('wrote a viewable preview', preview.length > 0, path.join(OUT, 'preview.png'));

  console.log('\n' + '='.repeat(48));
  console.log(failures === 0 ? 'All checks passed.' : `${failures} check(s) FAILED.`);
  console.log(`Artifacts: ${OUT}\n`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('\nSmoke test crashed:', err);
  process.exit(1);
});
