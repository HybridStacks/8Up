import 'server-only';
import {
  AlignmentType,
  BorderStyle,
  Document,
  DocumentGridType,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  VerticalAlign,
  WidthType,
} from 'docx';
import { A4, cardCellOrder, computeGrid, DEFAULT_GRID, type GridOptions } from './grid';
import type { Sheet } from './pdf';

export interface BuildDocxOptions {
  title?: string;
  grid?: GridOptions;
  /** Number of identical 8-up A4 sheets per side (1–50, default 1). */
  copies?: number;
}

const TWIPS_PER_PT = 20;
const PX_PER_PT = 96 / 72;

const PAGE_W_TW = Math.round(A4.widthPt * TWIPS_PER_PT); // 11906
const PAGE_H_TW = Math.round(A4.heightPt * TWIPS_PER_PT); // 16838

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};
const CUT = { style: BorderStyle.DASHED, size: 6, color: '000000' };

/**
 * Reproduces the original sheet (2x4 true-size ID cards) as a DOCX that fits
 * on exactly one A4 page per section. Card cells keep the exact physical CR80
 * size; everything else (gutters, margins, trailing paragraph) is computed so
 * the whole table plus the required trailing paragraph always sum to the page
 * content box, and exact line/row rules disable Word's grid snapping so rows
 * can never inflate and push a card onto page 2.
 */
export async function buildDocx(
  sheets: Sheet[],
  opts: BuildDocxOptions = {},
): Promise<Buffer> {
  if (sheets.length === 0) throw new Error('No sheets to render.');

  const grid = opts.grid ?? DEFAULT_GRID;
  const layout = computeGrid(A4, grid);

  const cellWTw = Math.round(layout.cellWidth * TWIPS_PER_PT); // 4860
  const cellHTw = Math.round(layout.cellHeight * TWIPS_PER_PT); // 3060
  const innerMarginTw = Math.round(((grid.pitchX - layout.cellWidth) / 2) * TWIPS_PER_PT); // 546
  const colWidthTw = cellWTw + innerMarginTw; // 5406

  const leftTw = Math.round(grid.originX * TWIPS_PER_PT); // 546
  const rightTw = PAGE_W_TW - (leftTw + colWidthTw * grid.columns); // 548
  const topTw = Math.round(((grid.pitchY - layout.cellHeight) / 2) * TWIPS_PER_PT); // 575
  const bottomTw = topTw;
  const contentHTw = PAGE_H_TW - topTw - bottomTw; // 15688

  // Everything below the card rows must fit: 3 gutters + a tiny trailing
  // paragraph (Word keeps a paragraph after the final table).
  const trailingTw = 90;
  const cardRowsTw = cellHTw * grid.rows;
  const gutterTwUsed = Math.floor((contentHTw - cardRowsTw - trailingTw) / (grid.rows - 1));
  const leftoverTw = contentHTw - cardRowsTw - gutterTwUsed * (grid.rows - 1);

  // Inline Word images sit on the text baseline, so an image filling the exact
  // cell height leaves zero room for baseline/descent and gets clipped at the
  // top. Inset slightly (keeps the card within the CR80 cell) and use a tiny
  // default font + atLeast line rule so the whole image is always visible.
  const IMAGE_INSET = 0.96;
  const pxW = Math.max(1, Math.round(layout.cellWidth * PX_PER_PT * IMAGE_INSET));
  const pxH = Math.max(1, Math.round(layout.cellHeight * PX_PER_PT * IMAGE_INSET));

  const copies = Math.min(50, Math.max(1, Math.round(opts.copies ?? 1) || 1));
  const perPage = grid.columns * grid.rows;
  const totalPages = Math.ceil(copies / perPage);

  // Duplex order: for each page, emit front side then back side. Each side
  // fills only `count` cells in column-first order (mirrored for back), so
  // one copy lands on the left of the front page and the right of the back page.
  interface PageSpec { sheet: Sheet; count: number }
  const specs: PageSpec[] = [];
  for (let p = 0; p < totalPages; p += 1) {
    const count = Math.min(perPage, copies - p * perPage);
    for (const sheet of sheets) specs.push({ sheet, count });
  }

  const sections = specs.map(({ sheet, count }) => {
    const isBack = sheet.label === 'Back';
    const order = cardCellOrder(grid.columns, grid.rows, isBack);
    const filled = new Set(order.slice(0, count));
    const rows: TableRow[] = [];
    for (let r = 0; r < grid.rows; r += 1) {
      const cardCells = Array.from({ length: grid.columns }, (_, c) => {
        const borders = c === 0
          ? { ...NO_BORDERS, bottom: r < grid.rows - 1 ? CUT : NO_BORDER, right: c < grid.columns - 1 ? CUT : NO_BORDER }
          : { ...NO_BORDERS, bottom: r < grid.rows - 1 ? CUT : NO_BORDER };
        const hasImage = filled.has(r * grid.columns + c);
        return new TableCell({
          width: { size: colWidthTw, type: WidthType.DXA },
          margins: {
            top: 0,
            bottom: 0,
            left: c === 0 ? 0 : innerMarginTw,
            right: c === grid.columns - 1 ? 0 : innerMarginTw,
          },
          borders,
          verticalAlign: VerticalAlign.CENTER,
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 0, line: cellHTw, lineRule: 'atLeast' },
              children: hasImage
                ? [
                    new ImageRun({ data: sheet.image, type: 'jpg', transformation: { width: pxW, height: pxH } }),
                  ]
                : [],
            }),
          ],
        });
      });
      rows.push(new TableRow({ children: cardCells, height: { value: cellHTw, rule: 'exact' }, cantSplit: true }));

      if (r < grid.rows - 1) {
        const spacerCells = Array.from({ length: grid.columns }, () =>
          new TableCell({
            width: { size: colWidthTw, type: WidthType.DXA },
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            borders: { ...NO_BORDERS, top: CUT },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0, line: gutterTwUsed, lineRule: 'exact' },
                children: [],
              }),
            ],
          }),
        );
        rows.push(new TableRow({ children: spacerCells, height: { value: gutterTwUsed, rule: 'exact' }, cantSplit: true }));
      }
    }

    return {
      properties: {
        page: {
          size: {
            width: PAGE_W_TW,
            height: PAGE_H_TW,
            orientation: 'portrait' as const,
          },
          margin: {
            top: topTw,
            bottom: bottomTw,
            left: leftTw,
            right: rightTw,
            header: 0,
            footer: 0,
            gutter: 0,
          },
        },
        grid: { type: DocumentGridType.DEFAULT, linePitch: 0 },
      },
      children: [
        new Table({
          rows,
          width: { size: colWidthTw * grid.columns, type: WidthType.DXA },
          columnWidths: Array.from({ length: grid.columns }, () => colWidthTw),
          borders: NO_BORDERS,
          alignment: AlignmentType.LEFT,
        }),
        // Required trailing paragraph absorbing the remaining space exactly.
        new Paragraph({
          children: [],
          spacing: { before: 0, after: 0, line: leftoverTw, lineRule: 'exact' },
        }),
      ],
    };
  });

  const doc = new Document({
    title: opts.title ?? '8Up',
    creator: '8Up',
    description: 'ID card print sheet - 2x4 grid on A4',
    features: { updateFields: true },
    styles: {
      default: {
        document: { run: { size: 2 } }, // 1pt — minimal baseline descent under inline images
      },
    },
    sections,
  });

  return Packer.toBuffer(doc);
}