// Pure-bytes analysis of a generated PDF (no pdf-lib object gymnastics):
//  - inflate every flate stream
//  - list image XObjects (Width/Height) from stream headers
//  - list every text string painted (Tj/TJ) across content streams
import { inflateSync } from 'node:zlib';
import fs from 'node:fs';

const file = process.argv[2];
const buf = fs.readFileSync(file);
const latin = buf.toString('latin1');

function unescape(s) {
  return s
    .replace(/\\([0-7]{1,3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)))
    .replace(/\\([()\\])/g, '$1');
}

// 1) Image XObject headers live in the literal (uncompressed) object text.
const images = [];
const imgRe = /\/Subtype\s*\/Image\b[\s\S]*?\/Width\s+(\d+)[\s\S]*?\/Height\s+(\d+)/g;
let m;
while ((m = imgRe.exec(latin))) images.push(`${m[1]}x${m[2]}`);

// 2) Content streams are flate-compressed; inflate and pull text operators.
const texts = new Set();
for (const seg of latin.matchAll(/stream\r?\n(.*?)endstream/gs)) {
  try {
    const dec = inflateSync(Buffer.from(seg[1], 'latin1')).toString('latin1');
    for (const t of dec.matchAll(/\(((?:[^()\\]|\\.)*)\)\s*Tj/g)) texts.add(unescape(t[1]));
    for (const t of dec.matchAll(/\[((?:[^\[\]\\]|\\.)*)\]\s*TJ/g)) {
      for (const u of t[1].matchAll(/\(((?:[^()\\]|\\.)*)\)/g)) texts.add(unescape(u[1]));
    }
  } catch {
    /* not a deflate stream */
  }
}

let pages = 1;
const pageRe = /\/Type\s*\/Page\b|^\/Type\s*\/Page\s*$/gm;
pages = Math.max(pages, (latin.match(/\/Type\s*\/Page(?:\b|\s)/g) || []).length);

console.log(`file: ${file}`);
console.log(`size: ${(buf.length / 1024).toFixed(1)} KB  pages(approx): ${pages}`);
console.log(`\nembedded images: ${images.join(', ') || '(none found)'}`);
const sorted = [...texts].sort();
console.log(`\ntext painted (${sorted.length} unique):`);
for (const t of sorted.slice(0, 100)) console.log(`  ${JSON.stringify(t.slice(0, 140))}`);