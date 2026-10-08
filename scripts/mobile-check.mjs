// Mobile layout check v2: isolated sessions, table-scroll-container detection,
// and a tap-the-hamburger interaction test.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const base = process.argv[2] || 'http://127.0.0.1:3100';
const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const V = [
  { name: 'iphone', width: 390, height: 844 },
  { name: 'small', width: 360, height: 740 },
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });

const probe = () => {
  const iw = window.innerWidth;
  const doc = document.documentElement;
  const tables = [];
  for (const t of document.querySelectorAll('table')) {
    const r = t.getBoundingClientRect();
    if (r.width === 0) continue;
    let anc = t.parentElement;
    let box = 'card';
    while (anc && anc !== document.body) {
      const cs = getComputedStyle(anc);
      if (['auto', 'scroll', 'hidden', 'clip', 'visible'].includes(cs.overflowX)) {
        if (cs.overflowX !== 'visible') { box = `parent <${anc.tagName.toLowerCase()}.${String(anc.className).slice(0, 40)}> overflow-x=${cs.overflowX}`; break; }
      }
      anc = anc.parentElement;
    }
    tables.push({
      right: Math.round(r.right),
      width: Math.round(r.width),
      container: box,
      fits: r.right <= iw + 1,
    });
  }
  return {
    innerWidth: iw,
    scrollWidth: doc.scrollWidth,
    documentOverflows: doc.scrollWidth - iw,
    tables,
  };
};

try {
  for (const v of V) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: v.width, height: v.height, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const dir = `preview/mobile/${v.name}`;
    fs.mkdirSync(dir, { recursive: true });

    await page.goto(`${base}/login`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#username', { timeout: 30000 });
    await page.type('#username', 'admin');
    await page.type('#password', 'admin123');
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 60000 }), page.click('button[type="submit"]')]);

    const routes = ['/', '/dashboard', '/converter', '/jobs', '/settings', '/users'];
    for (const url of routes) {
      await page.goto(`${base}${url}`, { waitUntil: 'networkidle0', timeout: 60000 });
      await new Promise((r) => setTimeout(r, 400));
      const p = await page.evaluate(probe);
      await page.screenshot({ path: `${dir}/${url.slice(1) || 'public'}.png`, fullPage: true });
      console.log(`── ${v.name} /${url.slice(1)}  (${p.innerWidth}px)`);
      console.log(`   doc scrollWidth=${p.scrollWidth} overflowsPage=${p.documentOverflows > 0 ? 'YES +' + p.documentOverflows + 'px' : 'no'}`);
      for (const t of p.tables) {
        const status = t.fits ? 'fits' : `right=${t.right}px width=${t.width}px -> ${t.container}`;
        console.log(`   <table> ${status}`);
      }
    }

    // Interaction: hamburger opens the drawer, overlay appears, links reachable.
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('.sidebar-toggle', { timeout: 30000 });
    await page.click('.sidebar-toggle');
    await new Promise((r) => setTimeout(r, 400));
    const drawer = await page.evaluate(() => {
      const s = document.querySelector('.sidebar');
      const o = document.querySelector('.sidebar-overlay');
      return {
        sidebarClass: s?.className,
        transform: s ? getComputedStyle(s).transform : '',
        overlayDisplay: o ? getComputedStyle(o).display : '',
        navVisible: !!document.querySelector('.sidebar.show .nav-link-item'),
      };
    });
    console.log(`   drawer tap: class="${drawer.sidebarClass}" transform=${drawer.transform} overlay=${drawer.overlayDisplay} navVisible=${drawer.navVisible}`);
    await ctx.close();
  }
} finally {
  await browser.close();
}