// Convert embedded raw image streams into real PNGs via sharp raw input.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';

const file = process.argv[2];
const outDir = process.argv[3] || path.join(path.dirname(file), 'embedded');

fs.mkdirSync(outDir, { recursive: true });
const latin = fs.readFileSync(file).toString('latin1');

let count = 0;
for (const objMatch of latin.matchAll(/(\d+)\s+\d+\s+obj([\s\S]*?)endstream/g)) {
  const objId = objMatch[1];
  const body = objMatch[2];
  if (!/\/Subtype\s*\/Image\b/.test(body)) continue;

  const width = Number(body.match(/\/Width\s+(\d+)/)?.[1]);
  const height = Number(body.match(/\/Height\s+(\d+)/)?.[1]);
  const bpc = Number(body.match(/\/BitsPerComponent\s+(\d+)/)?.[1] ?? 8);
  const filter = body.match(/\/Filter\s*\/(\w+)/)?.[1];
  const cs = body.match(/\/ColorSpace\s*\/(\w+)/)?.[1];
  const isMask = /\/ImageMask\s+true/.test(body);
  const smaskRef = body.match(/\/SMask\s+(\d+)/)?.[1];

  const streamStart = body.indexOf('stream') + 6;
  const raw = Buffer.from(body.slice(streamStart, body.lastIndexOf('endstream')).trim(), 'latin1');

  let data = raw;
  if (filter === 'FlateDecode') {
    try { data = inflateSync(raw); } catch { continue; }
  }

  // skip raw JPEG (already a valid image we could copy); we only re-encode flate here
  if (filter === 'FlateDecode') {
    const channels = isMask ? 1 : cs === 'DeviceCMYK' ? 4 : cs === 'DeviceGray' ? 1 : cs === 'DeviceRGB' ? 3 : 0;
    if (!channels) { console.log(`obj ${objId}: unsupported colorspace ${cs}, skipping`); continue; }
    try {
      const png = await sharp(data, { raw: { width, height, channels } })
        .flatten({ background: { r: 255, g: 255, b: 255 } })
        .png()
        .toBuffer();
      const out = path.join(outDir, `img_${objId}_${width}x${height}_${cs}${smaskRef ? '_smask' : ''}.png`);
      fs.writeFileSync(out, png);
      console.log(`obj ${objId}: ${width}x${height} ${cs}${smaskRef ? ` (smask of obj ${smaskRef})` : ''} -> ${path.basename(out)}`);
      count++;
    } catch (e) {
      console.log(`obj ${objId}: decode failed: ${e.message}`);
    }
  }
}
console.log(count ? `\nconverted ${count} images` : 'nothing converted');