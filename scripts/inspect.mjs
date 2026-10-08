// Prints what each page actually rendered, so a blank shell is obvious.
import puppeteer from 'puppeteer-core';

const base = process.argv[2] || 'http://127.0.0.1:3100';
const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox'],
  defaultViewport: { width: 1440, height: 940 },
});

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(`${base}/login`, { waitUntil: 'networkidle0' });
  await page.type('#username', process.env.ADMIN_USERNAME || 'admin');
  await page.type('#password', process.env.ADMIN_PASSWORD || 'admin123');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 60000 }),
    page.click('button[type="submit"]'),
  ]);
  console.log(`signed in -> ${new URL(page.url()).pathname}\n`);

  for (const url of ['/', '/login', '/dashboard', '/jobs', '/converter', '/settings', '/users']) {
    await page.goto(`${base}${url}`, { waitUntil: 'networkidle0', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 400));

    const info = await page.evaluate(() => {
      const text = (sel, n) =>
        [...document.querySelectorAll(sel)].map((e) => e.textContent.trim()).filter(Boolean).slice(0, n);
      const body = document.body.innerText || '';
      return {
        title: document.title,
        h: text('h1,h2,h3', 3),
        stats: document.querySelectorAll('.stat-card').length,
        rows: document.querySelectorAll('tbody tr').length,
        inputs: document.querySelectorAll('input,textarea,select').length,
        buttons: document.querySelectorAll('button, a.btn').length,
        imgs: document.querySelectorAll('img').length,
        brokenImgs: [...document.querySelectorAll('img')].filter((i) => !i.complete || i.naturalWidth === 0).length,
        crash: /Application error|Unhandled Runtime|This page could not/i.test(body),
        chars: body.length,
      };
    });

    console.log(url.padEnd(12), JSON.stringify(info.title));
    console.log(''.padEnd(12), 'headings:', JSON.stringify(info.h));
    console.log(
      ''.padEnd(12),
      `stats=${info.stats} rows=${info.rows} inputs=${info.inputs} buttons=${info.buttons}`,
      `imgs=${info.imgs} broken=${info.brokenImgs} crash=${info.crash} chars=${info.chars}`,
    );
  }

  console.log('\npage JS errors:', errors.length ? errors : 'none');
} finally {
  await browser.close();
}
