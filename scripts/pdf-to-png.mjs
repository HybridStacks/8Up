// Render a PDF to PNGs using headless Chrome's built-in PDF viewer, so both
// documents can be compared visually (and pixel-diffed numerically).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const pdf = path.resolve(process.argv[2]);

const outDir = process.argv[3] ? path.resolve(process.argv[3]) : path.dirname(pdf);
fs.mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  defaultViewport: { width: 1000, height: 1400 },
  args: ['--no-sandbox', '--disable-gpu'],
});

try {
  const page = await browser.newPage();
  await page.goto(`file:///${pdf.replace(/\\/g, '/')}`, { waitUntil: 'networkidle0', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 3000));

  // The PDF viewer scrolls pages vertically; capture full height.
  const { height, width } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  console.log(`canvas: ${width}x${height}`);

  await page.screenshot({ path: path.join(outDir, `${path.parse(pdf).name}.full.png`), fullPage: true });
  console.log('saved full-page capture');
} finally {
  await browser.close();
}