/**
 * Grid geometry for the print sheet, in PostScript points (1pt = 1/72in).
 *
 * Reconstructed exactly from the output the original app produces: a true-CR80
 * card (85.6 x 53.98mm = 243.015 x 153.010pt) tiled 2-across and 4-down on A4,
 * eight copies per side, with dashed cut guides between rows/columns.
 *
 * Measurements taken from a real original PDF (595.276 x 841.89pt media box):
 *   cell           243.015307 x 153.009638 pt
 *   column x       27.311244, 324.949039            (pitch 297.637795 = page/2)
 *   row bottom y   660.148961, 449.676520, 239.204079, 28.731638
 *                  (pitch 210.472441 = page/4, top-down origin 28.731401)
 *   cut guides     vertical x = 297.637795 (full height);
 *                  horizontal y = 631.417559, 420.945118, 210.472677 (full width)
 *                  dashed 3/3, line width 0.850394 (= 0.3mm)
 */

export const A4 = { widthPt: 595.28, heightPt: 841.89 } as const;

export interface CutGuide {
  lineWidthPt: number;
  dash: [number, number];
  /** Vertical guide x at full page height (PDF bottom-up coordinates). */
  verticalX: number;
  /** Horizontal guide y positions, full page width (PDF bottom-up). */
  horizontalY: number[];
}

export interface GridOptions {
  columns: number;
  rows: number;
  /** Exact card cell size in points. */
  cellWidthPt: number;
  cellHeightPt: number;
  /** Top-left of the first (topmost, leftmost) cell, top-down origin. */
  originX: number;
  originY: number;
  /** Offset from one cell to the next, top-down. */
  pitchX: number;
  pitchY: number;
  /** Dashed cut guides, drawn in PDF bottom-up coordinates. */
  guide: CutGuide;
}

/** The original app's exact print sheet. */
export const DEFAULT_GRID: GridOptions = {
  columns: 2,
  rows: 4,
  cellWidthPt: 243.015307,
  cellHeightPt: 153.009638,
  originX: 27.311244,
  originY: 28.731401,
  pitchX: 297.637795,
  pitchY: 210.472441,
  guide: {
    lineWidthPt: 0.850394,
    dash: [3, 3],
    verticalX: 297.637795,
    horizontalY: [631.417559, 420.945118, 210.472677],
  },
};

export interface Cell {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GridLayout {
  cellWidth: number;
  cellHeight: number;
  gridWidth: number;
  gridHeight: number;
  cells: Cell[];
}

/**
 * Order in which card slots are filled across one sheet, row by row
 * (left to right across the columns, then down to the next row).
 * Back sheets mirror the columns (right to left) so that under a duplex flip
 * each front card lines up with its back card.
 * Examples on a 2x4 grid:
 *   1 copy -> front at top-left (col 1), back at top-right (col 2)
 *   2 copies -> front cards side by side in row 1 (col 1 + col 2),
 *               back cards mirrored in row 1 (col 2 + col 1)
 */
export function cardCellOrder(columns: number, rows: number, mirror: boolean): number[] {
  const order: number[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let c = 0; c < columns; c += 1) {
      const col = mirror ? columns - 1 - c : c;
      order.push(row * columns + col);
    }
  }
  return order;
}

export function computeGrid(
  sheet: { widthPt: number; heightPt: number },
  opts: GridOptions = DEFAULT_GRID,
): GridLayout {
  const { columns, rows, cellWidthPt, cellHeightPt, originX, originY, pitchX, pitchY } = opts;

  const cells: Cell[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      cells.push({
        x: originX + col * pitchX,
        y: originY + row * pitchY,
        width: cellWidthPt,
        height: cellHeightPt,
      });
    }
  }

  const gridWidth = cellWidthPt + (columns - 1) * pitchX;
  const gridHeight = cellHeightPt + (rows - 1) * pitchY;

  return {
    cellWidth: cellWidthPt,
    cellHeight: cellHeightPt,
    gridWidth,
    gridHeight,
    cells,
  };
}