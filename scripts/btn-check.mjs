// Measure the twelve converter cells: size uniformity, row alignment, text clipping.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import sharp from 'sharp';

const base = 'http://127.0.0.1:3100';
const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';

fs.mkdirSync('preview/options', { recursive: true });
await sharp({
  create: { width: 860, height: 540, channels: 3, background: { r: 238, g: 240, b: 245 } },
})
  .composite([
    {
      input: Buffer.from(
        `<svg width="860" height="540"><rect x="60" y="50" width="740" height="440" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/><text x="430" y="280" font-family="sans-serif" font-size="42" fill="#94a3b8" text-anchor="middle">SAMPLE ID</text></svg>`
      ),
      top: 0,
      left: 0,
    },
  ])
  .jpeg()
  .toFile('preview/sample-id.jpg');

const sample = fs.readFileSync('preview/sample-id.jpg').toString('base64');
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox'],
});

async function upload(page) {
  await page.evaluate((b64) => {
    const input = document.querySelector('input[type="file"]');
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bin], 'front.jpg', { type: 'image/jpeg' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, sample);
  await new Promise((r) => setTimeout(r, 900));
}

const probe = () => {
  const grab = (root) =>
    [...root.children]
      .filter((c) => c.offsetParent !== null)
      .map((c) => {
        const r = c.getBoundingClientRect();
        return {
          label: (c.querySelector('.opt-label')?.textContent || c.textContent).trim().slice(0, 22),
          w: Math.round(r.width),
          h: Math.round(r.height),
          t: Math.round(r.top),
          l: Math.round(r.left),
          clipped:
            c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1,
        };
      });
  const left = grab(document.querySelector('.opt-bar'));
  const right = grab(document.querySelector('.opt-actions'));
  const sizes = (a) => [...new Set(a.map((b) => `${b.w}x${b.h}`))];
  const cells = [...left, ...right];
  return {
    left,
    right,
    leftSizes: sizes(left),
    rightSizes: sizes(right),
    allSizes: sizes(cells),
    rowsAligned: left.map((b) => b.t).join(',') === right.map((b) => b.t).join(','),
    anyClipped: cells.some((b) => b.clipped),
    clippedNames: cells.filter((b) => b.clipped).map((b) => b.label),
    docOverflow: document.documentElement.scrollWidth - window.innerWidth,
  };
};

const page = await browser.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

await page.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: 'networkidle0', timeout: 60000 });
await upload(page);

const d = await page.evaluate(probe);
console.log('=== DESKTOP 1280 ===');
console.table(d.left);
console.table(d.right);
console.log('unique sizes (all 12):', d.allSizes.join(' | '));
console.log('left  sizes:', d.leftSizes.join(' | '));
console.log('right sizes:', d.rightSizes.join(' | '));
console.log('rows aligned :', d.rowsAligned);
console.log('text clipped :', d.anyClipped, d.clippedNames.length ? d.clippedNames : '');
console.log('doc overflow :', d.docOverflow);
await page.screenshot({ path: 'preview/options/btn-desktop.png', fullPage: true });

const m = await browser.newPage();
await m.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await m.goto(`${base}/`, { waitUntil: 'networkidle0', timeout: 60000 });
await upload(m);
const mb = await m.evaluate(probe);
console.log('\n=== MOBILE 390 ===');
console.table(mb.left);
console.table(mb.right);
console.log('unique sizes (all 12):', mb.allSizes.join(' | '));
console.log('rows aligned :', mb.rowsAligned);
console.log('text clipped :', mb.anyClipped, mb.clippedNames.length ? mb.clippedNames : '');
console.log('doc overflow :', mb.docOverflow);
await m.screenshot({ path: 'preview/options/btn-mobile.png', fullPage: true });

console.log('\nconsole errors:', errors.length ? errors.slice(0, 5) : 'none');
await browser.close();