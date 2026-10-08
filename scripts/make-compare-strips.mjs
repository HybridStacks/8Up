// Side-by-side strips for human eyes: original vs our rebuilt output.
import sharp from 'sharp';

for (const p of [1, 2]) {
  const a = `preview/pdf-compare/grid/IDMatrix_20261006_062716_page${p}.png`;
  const b = `preview/pdf-compare/grid/our_new_output_page${p}.png`;
  const [ca, cb] = await Promise.all([sharp(a).resize(1240, 1754).toBuffer(), sharp(b).resize(1240, 1754).toBuffer()]);
  const w = 1240 * 2 + 8, h = 1754;
  await sharp({
    create: { width: w, height: h, channels: 3, background: { r: 240, g: 240, b: 240 } },
  })
    .composite([
      { input: ca, left: 0, top: 0 },
      { input: cb, left: 1240 + 8, top: 0 },
    ])
    .png()
    .toFile(`preview/pdf-compare/grid/sidebyside_page${p}.png`);
  console.log(`wrote sidebyside_page${p}.png (${w}x${h})`);
}