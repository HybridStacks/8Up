import 'server-only';
import { PDFDocument, rgb } from 'pdf-lib';
import { A4, cardCellOrder, computeGrid, DEFAULT_GRID, type GridOptions } from './grid';

export interface Sheet {
  label: string;
  image: Buffer;
  /** Source pixel dimensions (informational; cards are stretched to the cell). */
  width: number;
  height: number;
}

export interface BuildPdfOptions {
  title?: string;
  grid?: GridOptions;
  /** Number of card copies (front + back pairs), 1–50, default 1. */
  copies?: number;
}

/**
 * Renders the original app's print sheet: each processed card image is drawn
 * stretched to the true-CR80 cell in a 2x4 grid, then the dashed cut guides are
 * painted over the row/column seams. `copies` controls how many card copies
 * (front + back pairs) are placed; front fills the left column first, back
 * mirrors it so duplex printing aligns the two sides.
 */
export async function buildPdf(sheets: Sheet[], opts: BuildPdfOptions = {}): Promise<Uint8Array> {
  if (sheets.length === 0) throw new Error('No sheets to render.');

  const copies = Math.min(50, Math.max(1, Math.round(opts.copies ?? 1) || 1));
  const grid = opts.grid ?? DEFAULT_GRID;
  const layout = computeGrid(A4, grid);
  const guide = grid.guide;
  const perPage = layout.cells.length;
  const totalPages = Math.ceil(copies / perPage);
  const guideColor = rgb(0, 0, 0);

  const doc = await PDFDocument.create();
  doc.setTitle(opts.title ?? '8Up');
  doc.setProducer('8Up');
  doc.setCreator('8Up');
  // Fixed date keeps output byte-reproducible for the same inputs.
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));

  // Embed each processed image once, then place it once per copy.
  const embedded = await Promise.all(sheets.map((sheet) => doc.embedJpg(sheet.image)));

  // Emit pages in duplex order: front page, then its matching back page, so
  // each physical sheet prints front on one side and back on the other.
  for (let p = 0; p < totalPages; p += 1) {
    const start = p * perPage;
    const count = Math.min(perPage, copies - start);

    for (let i = 0; i < sheets.length; i += 1) {
      const image = embedded[i]!;
      const isBack = sheets[i]!.label === 'Back';
      const order = cardCellOrder(grid.columns, grid.rows, isBack);
      // PDF pages are bottom-up: PDF origin is the bottom-left corner.
      const page = doc.addPage([A4.widthPt, A4.heightPt]);

      for (let k = 0; k < count; k += 1) {
        const cell = layout.cells[order[k]!]!;
        // Draw at the exact card cell size (stretched), matching the original's
        // `cm <cellW> 0 0 <cellH> x y` operator. PDF y is flipped (top-down cell).
        const drawY = A4.heightPt - (cell.y + cell.height);
        page.drawImage(image, {
          x: cell.x,
          y: drawY,
          width: cell.width,
          height: cell.height,
        });
      }

      // Dashed cut guides, on top of the cards, exactly like the original.
      if (guide.verticalX !== undefined) {
        page.drawLine({
          start: { x: guide.verticalX, y: 0 },
          end: { x: guide.verticalX, y: A4.heightPt },
          thickness: guide.lineWidthPt,
          color: guideColor,
          dashArray: guide.dash,
          dashPhase: 0,
        });
      }
      for (const y of guide.horizontalY) {
        page.drawLine({
          start: { x: 0, y },
          end: { x: A4.widthPt, y },
          thickness: guide.lineWidthPt,
          color: guideColor,
          dashArray: guide.dash,
          dashPhase: 0,
        });
      }
    }
  }

  return doc.save({ useObjectStreams: false });
}
