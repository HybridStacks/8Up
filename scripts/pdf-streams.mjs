// Dump the actual content streams of the PDF verbatim (inflated).
import { inflateSync } from 'node:zlib';
import fs from 'node:fs';

const file = process.argv[2];
const buf = fs.readFileSync(file);
const latin = buf.toString('latin1');

let si = 0;
for (const seg of latin.matchAll(/stream\r?\n(.*?)endstream/gs)) {
  si++;
  let dec;
  try { dec = inflateSync(Buffer.from(seg[1], 'latin1')).toString('latin1'); }
  catch { console.log(`\n[stream ${si}: not deflate]`); continue; }
  // Content streams are the small ones; skip the multi-MB image streams.
  if (dec.length > 20000) { console.log(`\n[stream ${si}: ${dec.length} chars - image data, skipped]`); continue; }
  console.log(`\n===== content stream ${si} =====`);
  console.log(dec);
}