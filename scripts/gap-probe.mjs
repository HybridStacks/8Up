// Locate the empty vertical band between the last button row and the footer.
import puppeteer from 'puppeteer-core';

const base = 'http://127.0.0.1:3100';
const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox'],
});

const probe = () => {
  const px = (el, p) => parseFloat(getComputedStyle(el)[p]) || 0;
  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      sel,
      top: Math.round(r.top + window.scrollY),
      bottom: Math.round(r.bottom + window.scrollY),
      h: Math.round(r.height),
      mb: px(el, 'marginBottom'),
      padB: px(el, 'paddingBottom'),
      display: getComputedStyle(el).display,
    };
  };

  // deepest last-row cell on each side
  const lastCell = (root) => {
    const cells = [...root.children].filter((c) => c.offsetParent !== null);
    return cells[Math.max(0, cells.length - 1)].getBoundingClientRect();
  };
  const lr = lastCell(document.querySelector('.opt-bar'));
  const rr = lastCell(document.querySelector('.opt-actions'));

  const sels = ['.opt-bar', '.opt-actions', '.controls-row', 'form', '.public-main', '.public-footer'];
  const info = sels.map(box).filter(Boolean);

  return {
    leftBottom: Math.round(lr.bottom + window.scrollY),
    rightBottom: Math.round(rr.bottom + window.scrollY),
    gridRows_bar: getComputedStyle(document.querySelector('.opt-bar')).gridTemplateRows,
    gridRows_actions: getComputedStyle(document.querySelector('.opt-actions')).gridTemplateRows,
    visibleChildren_bar: [...document.querySelector('.opt-bar').children].filter((c) => c.offsetParent !== null).length,
    totalChildren_bar: document.querySelector('.opt-bar').children.length,
    info,
  };
};

for (const [name, vp] of [
  ['DESKTOP 1280', { width: 1280, height: 1000 }],
  ['MOBILE 390', { width: 390, height: 844, isMobile: true, hasTouch: true }],
]) {
  const page = await browser.newPage();
  await page.setViewport({ ...vp, deviceScaleFactor: 1 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle0', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 400));
  const d = await page.evaluate(probe);
  console.log(`\n===== ${name} =====`);
  console.log(`last left cell bottom : ${d.leftBottom}`);
  console.log(`last right cell bottom: ${d.rightBottom}`);
  console.log(`.opt-bar    grid-template-rows: ${d.gridRows_bar}   (visible children ${d.visibleChildren_bar} / ${d.totalChildren_bar})`);
  console.log(`.opt-actions grid-template-rows: ${d.gridRows_actions}`);
  console.table(d.info);
  const gapToFooter = d.info.find((i) => i.sel === '.public-footer').top - Math.max(d.leftBottom, d.rightBottom);
  console.log(`GAP from buttons to footer top: ${gapToFooter}px`);
  await page.close();
}
await browser.close();