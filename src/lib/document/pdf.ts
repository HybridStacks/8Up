import 'server-only';
import { PDFDocument, rgb } from 'pdf-lib';
import { A4, computeGrid, DEFAULT_GRID, type GridOptions } from './grid';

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
}

/**
 * Renders the original app's print sheet: each processed card image is drawn
 * stretched to the true-CR80 cell in a 2x4 grid, one A4 page per side, then
 * the dashed cut guides are painted over the row/column seams (the original
 * places images first, guides afterwards, exactly like TCPDF output).
 */
export async function buildPdf(sheets: Sheet[], opts: BuildPdfOptions = {}): Promise<Uint8Array> {
  if (sheets.length === 0) throw new Error('No sheets to render.');

  const doc = await PDFDocument.create();
  doc.setTitle(opts.title ?? 'Snapgrid');
  doc.setProducer('Snapgrid');
  doc.setCreator('Snapgrid');
  // Fixed date keeps output byte-reproducible for the same inputs.
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));

  const layout = computeGrid(A4, opts.grid ?? DEFAULT_GRID);
  const guide = opts.grid?.guide ?? DEFAULT_GRID.guide;

  for (const sheet of sheets) {
    // PDF pages are bottom-up: PDF origin is the bottom-left corner.
    const page = doc.addPage([A4.widthPt, A4.heightPt]);
    const embedded = await doc.embedJpg(sheet.image);

    for (const cell of layout.cells) {
      // Draw at the exact card cell size (stretched), matching the original's
      // `cm <cellW> 0 0 <cellH> x y` operator. PDF y is flipped (top-down cell).
      const drawY = A4.heightPt - (cell.y + cell.height);
      page.drawImage(embedded, {
        x: cell.x,
        y: drawY,
        width: cell.width,
        height: cell.height,
      });
    }

    // Dashed cut guides, on top of the cards, exactly like the original.
    const guideColor = rgb(0, 0, 0);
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

  return doc.save({ useObjectStreams: false });
}