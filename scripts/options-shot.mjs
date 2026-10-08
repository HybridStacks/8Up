import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const base = 'http://127.0.0.1:3100';
const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const dir = 'preview/options';
fs.mkdirSync(dir, { recursive: true });

const sample = fs.readFileSync('storage/jobs/UdM8yv9R-UfMLmV5Jo0P0w/front-clean.jpg').toString('base64');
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

const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
await upload(page);

const boxes = await page.evaluate(() => {
  const grab = (root) => [...root.children].filter((c) => c.offsetParent !== null).map((c) => {
    const r = c.getBoundingClientRect();
    return {
      label: (c.querySelector('.opt-label')?.textContent || c.textContent).trim().slice(0, 22),
      w: Math.round(r.width), h: Math.round(r.height),
      t: Math.round(r.top), l: Math.round(r.left),
      clipped: c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1,
    };
  });
  const left = grab(document.querySelector('.opt-bar'));
  const right = grab(document.querySelector('.opt-actions'));
  const size = (arr) => [...new Set(arr.map((b) => `${b.w}x${b.h}`))];
  return {
    left, right,
    leftSizes: size(left), rightSizes: size(right),
    rowsAligned: left.map((b) => b.t).join(',') === right.map((b) => b.t).join(','),
    anyClipped: [...left, ...right].some((b) => b.clipped),
    docOverflow: document.documentElement.scrollWidth - window.innerWidth,
  };
});
console.log('LEFT (processing):'); console.table(boxes.left);
console.log('RIGHT (generate/download):'); console.table(boxes.right);
console.log('unique left sizes :', boxes.leftSizes.join(' | '));
console.log('unique right sizes:', boxes.rightSizes.join(' | '));
console.log('rows aligned:', boxes.rowsAligned, '| any text clipped:', boxes.anyClipped, '| overflow:', boxes.docOverflow);

await page.screenshot({ path: `${dir}/home-desktop.png`, fullPage: true });

await page.evaluate(() => {
  window.__clicked = [];
  const real = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function p() {
    if (this.href.includes('/api/download/')) { window.__clicked.push(this.href.split('/').pop()); return; }
    return real.call(this);
  };
  document.querySelector('#chkCrossing').click();
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => [...document.querySelectorAll('.opt-toggle')].pop().click());
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: `${dir}/home-crossing-open.png`, fullPage: true });

await page.evaluate(() => [...document.querySelectorAll('.opt-actions .btn')].find((b) => b.textContent.includes('Generate Both')).click());
await new Promise((r) => setTimeout(r, 8000));
console.log('after Generate Both -> auto-downloaded:', await page.evaluate(() => window.__clicked));
await page.screenshot({ path: `${dir}/home-generated.png`, fullPage: true });

const m = await browser.newPage();
await m.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await m.goto(`${base}/`, { waitUntil: 'networkidle0' });
await upload(m);
await m.screenshot({ path: `${dir}/home-mobile.png`, fullPage: true });
console.log('mobile overflow:', await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
await browser.close();