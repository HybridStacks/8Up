import { PDFDocument, rgb } from 'pdf-lib';
import { A4, computeGrid, DEFAULT_GRID, type GridOptions } from './grid';

export interface Sheet {
  label: string;
  image: Uint8Array;
  width: number;
  height: number;
}

export interface BuildPdfOptions {
  title?: string;
  grid?: GridOptions;
}

/** Same 2x4 CR80 A4 print sheet as the server build, rendered entirely in-browser. */
export async function buildPdf(sheets: Sheet[], opts: BuildPdfOptions = {}): Promise<Uint8Array> {
  if (sheets.length === 0) throw new Error('No sheets to render.');

  const doc = await PDFDocument.create();
  doc.setTitle(opts.title ?? '8Up');
  doc.setProducer('8Up');
  doc.setCreator('8Up');
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));

  const layout = computeGrid(A4, opts.grid ?? DEFAULT_GRID);
  const guide = opts.grid?.guide ?? DEFAULT_GRID.guide;

  for (const sheet of sheets) {
    const page = doc.addPage([A4.widthPt, A4.heightPt]);
    const embedded = await doc.embedJpg(sheet.image);

    for (const cell of layout.cells) {
      const drawY = A4.heightPt - (cell.y + cell.height);
      page.drawImage(embedded, {
        x: cell.x,
        y: drawY,
        width: cell.width,
        height: cell.height,
      });
    }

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
