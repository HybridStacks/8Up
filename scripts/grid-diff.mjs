// Structural diff: do our cells/gutters/cut guides occupy the same pixels as the original?
import sharp from 'sharp';

const PTS = 6; // coarse resolution (page = ~248x350 px)
async function binaryMask(png) {
  const img = sharp(png);
  const meta = await img.metadata();
  const w = Math.round(meta.width / PTS), h = Math.round(meta.height / PTS);
  const g = await img.resize(w, h).greyscale().raw().toBuffer();
  const mask = Buffer.alloc(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = g[i] < 128 ? 1 : 0;
  return { w, h, mask };
}

const [orig, ours] = await Promise.all(
  ['grid/IDMatrix_20261006_062716_page1.png', 'grid/our_new_output_page1.png']
    .map((f) => binaryMask(`preview/pdf-compare/${f}`)),
);
console.log(`orig ${orig.w}x${orig.h}  ours ${ours.w}x${ours.h}`);
if (orig.w !== ours.w || orig.h !== ours.h) throw new Error('size mismatch');

let darkBoth = 0, whiteBoth = 0, diff = 0;
const mismatches = [];
for (let i = 0; i < orig.mask.length; i++) {
  const a = orig.mask[i], b = ours.mask[i];
  if (a === b) (a === 1 ? darkBoth++ : whiteBoth++);
  else { diff++; mismatches.push([i % orig.w, Math.floor(i / orig.w)]); }
}
const total = orig.mask.length;
const agree = ((darkBoth + whiteBoth) / total * 100).toFixed(1);
console.log(`agreement ${agree}%  (darkBoth=${darkBoth} whiteBoth=${whiteBoth} diffCells=${diff} of ${total})`);

// Report regions of disagreement (should be inside cards only — content differs)
const ys = [...new Set(mismatches.map(([, y]) => y))].sort((a, b) => a - b);
const xs = [...new Set(mismatches.map(([x]) => x))].sort((a, b) => a - b);
if (ys.length) {
  const spans = (arr) => {
    const out = []; let s = arr[0], p = arr[0];
    for (const v of arr.slice(1)) { if (v === p + 1) p = v; else { out.push([s, p]); s = p = v; } }
    out.push([s, p]); return out;
  };
  console.log('mismatch y-spans (coarse rows):', spans(ys).map(([a, b]) => `${a}-${b}`).join(', '));
  console.log('mismatch x-spans (coarse cols):', spans(xs).map(([a, b]) => `${a}-${b}`).join(', '));
}