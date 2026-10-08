// Verify our rebuilt PDF against the measured original-TCPDF geometry.
import fs from 'node:fs';
import zlib from 'node:zlib';

const buf = fs.readFileSync('preview/pdf-compare/our_new_output.pdf');
let s = buf.toString('latin1');

// ---- pages & media boxes ----
const pageObjs = [...s.matchAll(/\/Type\s*\/Page\b/g)];
const media = [...s.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1].trim());
console.log(`pages: ${pageObjs.length}   mediaBoxes: ${media.join(' | ')}`);

// ---- per-page content streams (we need the ones between object map /Contents) ----
const contentRefs = [...s.matchAll(/\/Contents\s+\[\s*(\d+)\s+0\s+R\s*\]/g)].map((m) => Number(m[1])).slice(0, pageObjs.length);

function objectBody(num) {
  const re = new RegExp(`(?:^|[^\\d])${num} 0 obj\\b`);
  const start = s.search(re);
  if (start < 0) return null;
  const seg = s.slice(start);
  const end = seg.search(/endobj/);
  return seg.slice(0, end);
}

const expectedCells = [
  [243.015307, 153.009638, 27.311244, 660.148961],
  [243.015307, 153.009638, 324.949039, 660.148961],
  [243.015307, 153.009638, 27.311244, 449.676520],
  [243.015307, 153.009638, 324.949039, 449.676520],
  [243.015307, 153.009638, 27.311244, 239.204079],
  [243.015307, 153.009638, 324.949039, 239.204079],
  [243.015307, 153.009638, 27.311244, 28.731638],
  [243.015307, 153.009638, 324.949039, 28.731638],
];
const fmt = (n) => (Math.round(n * 1e3) / 1e3).toFixed(3);
const leftPad = (s, n) => s.padStart(n);

let checks = 0, fails = 0;
for (const num of contentRefs) {
  const obj = objectBody(num);
  if (!obj) { console.log(`content stream ${num}: NOT FOUND`); fails++; continue; }
  // stream may be flate-compressed
  const sm = obj.match(/\/Filter\s*\/FlateDecode/);
  let stream = obj.match(/stream\r?\n([\s\S]*?)endstream/)?.[1] ?? '';
  if (sm) {
    stream = zlib.inflateSync(Buffer.from(stream, 'latin1')).toString('latin1');
  }
  // image draws: pdf-lib emits translate then scale: `1 0 0 1 tx ty cm` + `w 0 0 h 0 0 cm`
  const cms = [...stream.matchAll(/1\s+0\s+0\s+1\s+([0-9.]+)\s+([0-9.]+)\s+cm\s*\n?1\s+0\s+0\s+1\s+0\s+0\s+cm\s*\n?([0-9.]+)\s+0\s+0\s+([0-9.]+)\s+0\s+0\s+cm\s*\n?1\s+0\s+0\s+1\s+0\s+0\s+cm\s*\/Image-\d+\s+Do/g)]
    .map((m) => [m[3], m[4], m[1], m[2]]);
  console.log(`content ${num}: ${cms.length} card draws`);
  for (const [i, c] of cms.entries()) {
    const exp = expectedCells[i];
    const ok = exp && fmt(+c[0]) === fmt(exp[0]) && fmt(+c[1]) === fmt(exp[1]) && fmt(+c[2]) === fmt(exp[2]) && fmt(+c[3]) === fmt(exp[3]);
    checks++;
    if (!ok) { fails++; console.log(`  MISMATCH #${i}: got ${c.join(' ')}  want ${exp.map(fmt).join(' ')}`); }
  }
  if (cms.length > expectedCells.length) { fails++; console.log(`  too many draws (${cms.length}); expected ${expectedCells.length}`); }
  // cut guides: dashed lines 7.0 same color; count line ops
  const dashes = [...stream.matchAll(/\[(\d+)\s+(\d+)\]\s+0\s+d/g)];
  const w = [...stream.matchAll(/([0-9.]+)\s+w\b/g)];
  const lines = [...stream.matchAll(/\d+\.?\d*\s+\d+\.?\d*\s+m\s+[0-9-.]+\s+[0-9.]+\s+l\s+S/g)];
  console.log(`  dashes=${dashes.map(d => d[0]).join(',')}   widths=${w.map(k=>k[1]).join(',')}   guidedLines=${lines.length} (want 4)`);
  // verify guide coordinates present
  for (const gy of ['841.89','631.417559','420.945118','210.472677','297.637795']) {
    if (!stream.includes(gy)) { fails++; console.log(`  MISSING guide coordinate ${gy}`); }
  }
}
console.log(`checks=${checks} fails=${fails}`);