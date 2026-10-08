// Extract one card image from our rebuilt PDF and measure the red-crossing pixels.
import fs from 'node:fs';
import sharp from 'sharp';

const buf = fs.readFileSync('preview/pdf-compare/our_new_output.pdf');
const s = buf.toString('latin1');

// The first page draws /Image-7098480789 first; find that XObject.
const m = s.match(/\/Image-7098480789\s+(\d+)\s+0\s+R/);
if (!m) { console.log('XObject not found'); process.exit(1); }
const num = m[1];
const start = buf.indexOf(Buffer.from(`${num} 0 obj`));
const header = s.slice(start, start + 400);
const dim = header.match(/\/Width\s+(\d+)\s*\/Height\s+(\d+)/);
const w = +dim[1], h = +dim[2];
const segStart = start;
const streamTag = buf.indexOf(Buffer.from('stream\n'), segStart) + 7;
const endTag = buf.indexOf(Buffer.from('endstream'), streamTag);
fs.writeFileSync('preview/pdf-compare/extracted-front-ours.jpg', buf.subarray(streamTag, endTag));
console.log(`front image ${w}x${h} extracted`);

const img = sharp('preview/pdf-compare/extracted-front-ours.jpg').raw();
const data = await img.toBuffer();
let red = 0, total = w * h;
for (let i = 0; i < data.length; i += 3) {
  const r = data[i], g = data[i + 1], b = data[i + 2];
  if (r > 110 && g < 90 && b < 90 && r - g > 60) red++;
}
console.log(`red crossing pixels: ${red} of ${total} (${(red / total * 100).toFixed(2)}%)`);
// Original front card (1011x638) measured: 16349 red px = 2.53%
// Our card must realistically differ (different input/geometry), but should be > 0.
console.log(red > 0 ? 'RED CROSSING PRESENT' : 'NO RED PIXELS');