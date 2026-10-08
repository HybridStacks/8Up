// Characterize the red crossing overlay in the original card image:
// bounding box, row band(s), column spread, and per-region density.
import sharp from 'sharp';

const file = process.argv[2];
const img = sharp(file);
const meta = await img.metadata();
const { width: W, height: H } = meta;
const data = await img.raw().toBuffer();

const rows = new Array(H).fill(0);
const columns = new Array(W).fill(0);
let total = 0;
let minX = W, maxX = -1, minY = H, maxY = -1;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const isRed = r > 110 && g < 90 && b < 90 && r - g > 60;
    if (isRed) {
      total++;
      rows[y]++; columns[x]++;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
}

console.log(`image ${W}x${H}: red pixels = ${total} (${((total / (W * H)) * 100).toFixed(2)}%)`);
console.log(`bbox: x ${minX}..${maxX} (${maxX - minX + 1}px), y ${minY}..${maxY} (${maxY - minY + 1}px)`);

// compress rows into bands
const bandStarts = [];
let inBand = false;
for (let y = 0; y < H; y++) {
  if (rows[y] > 4 && !inBand) { bandStarts.push(y); inBand = true; }
  else if (rows[y] <= 4 && inBand) inBand = false;
}
console.log('red row-bands starting at:', bandStarts.join(', '));

// sample density at a few heights
for (const y of [0, Math.floor(H * 0.1), Math.floor(H * 0.25), Math.floor(H / 2), Math.floor(H * 0.75), Math.floor(H * 0.9), H - 1]) {
  console.log(`  row ${y}: red=${rows[y]}`);
}