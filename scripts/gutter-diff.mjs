// Layout-only verification: compare the gutter/cut-guide skeleton,
// which is independent of the (different) card content between orig & ours.
import sharp from 'sharp';

const PTS = 20; // px per profile bin
async function profiles(png) {
  const img = sharp(png);
  const meta = await img.metadata();
  const W = meta.width, H = meta.height;
  const g = await img.greyscale().raw().toBuffer(); // 0 dark .. 255 white
  const bw = Math.ceil(W / PTS), bh = Math.ceil(H / PTS);
  const rowDark = new Array(H).fill(0), colDark = new Array(W).fill(0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (g[y * W + x] < 128) { rowDark[y]++; colDark[x]++; }
    }
  }
  // coarse bins
  const rows = new Array(bh).fill(0), cols = new Array(bw).fill(0);
  for (let y = 0; y < H; y++) rows[Math.floor(y / PTS)] += rowDark[y];
  for (let x = 0; x < W; x++) cols[Math.floor(x / PTS)] += colDark[x];
  return { W, H, rows, cols, rowDark, colDark };
}

function gutters(profile, bin) {
  // bins with almost no dark pixels = paper-only gutters
  const ones = [];
  for (let i = 0; i < profile.length; i++) if (profile[i] < bin) ones.push(i);
  return ones;
}

const orig = await profiles('preview/pdf-compare/grid/IDMatrix_20261006_062716_page1.png');
const ours = await profiles('preview/pdf-compare/grid/our_new_output_page1.png');
console.log(`orig ${orig.W}x${orig.H} (${orig.rows.length} rows, ${orig.cols.length} cols)  ours ${ours.W}x${ours.H}`);

const go = gutters(orig.rows, 400), gu = gutters(ours.rows, 400);
const gco = gutters(orig.cols, 400), gcu = gutters(ours.cols, 400);
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
console.log(`row gutter bins  orig=${JSON.stringify(go)}  ours=${JSON.stringify(gu)}  same=${same(go, gu)}`);
console.log(`col gutter bins  orig=${JSON.stringify(gco)}  ours=${JSON.stringify(gcu)}  same=${same(gco, gcu)}`);

// guide dash marks: within the page-center gutter band, find dark rows where the
// horizontal cut guides are drawn (orig & ours should match positions+period)
function guideMarks(profile, binFrom, binTo) {
  const marks = [];
  for (let b = binFrom; b < binTo; b++) {
    const start = b * PTS, end = Math.min((b + 1) * PTS, profile.length - 1);
    const total = profile.slice(start, end + 1).reduce((a, c) => a + c, 0);
    if (total > 30) marks.push(b);
  }
  return marks;
}
// vertical gutters are at coarse cols; pick each gutter bin and scan full-height rows
// Horizontal guides cross the vertical gutter x-position -> detect at col of guide.
const vGuideColBin = Math.round(297.637795 / 595.28 * ours.W / PTS);
console.log(`vGuide at ~col bin ${vGuideColBin}`);
const origMarks = guideMarks(orig.colDark, vGuideColBin, vGuideColBin + 1);
const oursMarks = guideMarks(ours.colDark, vGuideColBin, vGuideColBin + 1);
const norm = (a) => [...new Set(a.map((p) => Math.round(p / PTS)))].sort((x, y) => x - y);
console.log(`h-guide dash y-bins  orig=${norm(origMarks).join(',')}  ours=${norm(oursMarks).join(',')}`);