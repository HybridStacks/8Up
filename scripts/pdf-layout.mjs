// Ground truth extraction from the original app's PDF:
// page sizes and every image placement (cm transform + Do), in PDF points.
import { inflateSync } from 'node:zlib';
import fs from 'node:fs';

const file = process.argv[2];
const buf = fs.readFileSync(file);
const latin = buf.toString('latin1');

// --- object-level info: page MediaBox + Resources per page ---
const media = [];
for (const m of latin.matchAll(/\/MediaBox\s*\[\s*([\d\s.]+?)\s*\]/g)) media.push(m[1].trim().split(/\s+/).map(Number));
console.log('MediaBoxes:', JSON.stringify(media));

// --- find content stream references per page object ---
const pages = [];
// crude but effective: split file into objects
const objects = latin.split(/(?=\d+\s+\d+\s+obj\b)/);
for (const obj of objects) {
  const head = obj.match(/^(\d+)\s+(\d+)\s+obj/);
  if (!head) continue;
  const oid = Number(head[1]);
  if (/\/Type\s*\/Page\b/.test(obj) && !/\/Type\s*\/Pages\b/.test(obj)) {
    const kids = obj.match(/\/Kids\s*\[/);
    const mb = obj.match(/\/MediaBox\s*\[\s*([\d\s.]+?)\s*\]/);
    const resId = obj.match(/\/Resources\s+(\d+)\s+\d+\s+R/);
    const contentId = obj.match(/\/Contents\s+(\d+)\s+\d+\s+R/) || obj.match(/\/Contents\s+\[\s*(\d+)\s+\d+\s+R/);
    const inc = obj.match(/\/InheritedItem?/);
    console.log(`page obj ${oid}: mediabox=${mb?.[1] || 'inherit'} resourcesRef=${resId?.[1] ?? 'inherit'} contentsRef=${contentId?.[1] ?? '(array?)'}`);
  }
}

// --- decode the largest deflate streams as content streams, list operators ---
console.log('\ncontent streams:');
let si = 0;
for (const seg of latin.matchAll(/stream\r?\n(.*?)endstream/gs)) {
  si++;
  let dec;
  try { dec = inflateSync(Buffer.from(seg[1], 'latin1')).toString('latin1'); }
  catch { continue; }
  if (!/BT|Do|cm|re f/.test(dec)) continue;
  console.log(`\n-- stream ${si} (${dec.length} chars) --`);
  const ops = [];
  for (const op of dec.matchAll(/\/(Im\d+|X\d+|Fm\d+)\s+Do|([\d.\-]+)\s+([\d.\-]+)\s+([\d.\-]+)\s+([\d.\-]+)\s+cm|\(([^()\\]*)\)\s+Tj|([\d.-]+)\s+([\d.-]+)\s+Td/g)) {
    if (op[1]) ops.push(`Do ${op[1]}`);
    else if (op[2] !== undefined && op[6] === undefined) ops.push(`cm ${op[2]} ${op[3]} ${op[4]} ${op[5]}`);
    else if (op[6] !== undefined) ops.push(`Td ${op[6]} ${op[7]}`);
    else if (op[8] !== undefined) ops.push(`Tj ${op[8]}`);
  }
  console.log(ops.join('\n'));
}