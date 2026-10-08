// Drives the system Chrome to capture preview screenshots of the running app.
// Run with: node scripts/preview.mjs <baseUrl> <outDir>
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';

const base = process.argv[2] || 'http://127.0.0.1:3100';
const outDir = path.resolve(process.argv[3] || 'preview');
const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';

fs.mkdirSync(outDir, { recursive: true });

/** A plausible ID card stand-in so job lists and previews are not empty. */
async function makeCard() {
  const svg = `
    <svg width="1400" height="1000" xmlns="http://www.w3.org/2000/svg">
      <rect width="1400" height="1000" fill="#e9edf5"/>
      <rect x="150" y="120" width="1100" height="760" rx="26" fill="#ffffff" stroke="#1e293b" stroke-width="6"/>
      <rect x="150" y="120" width="1100" height="150" rx="26" fill="#2563eb"/>
      <text x="200" y="220" font-family="Arial" font-size="62" font-weight="bold" fill="#ffffff">STUDENT IDENTITY CARD</text>
      <rect x="210" y="330" width="300" height="380" rx="16" fill="#cbd5e1"/>
      <circle cx="360" cy="470" r="86" fill="#94a3b8"/>
      <path d="M250 690 a110 96 0 0 1 220 0 z" fill="#94a3b8"/>
      <text x="560" y="380" font-family="Arial" font-size="30" fill="#64748b">Name</text>
      <text x="560" y="440" font-family="Arial" font-size="52" font-weight="bold" fill="#0f172a">Ayesha Khan</text>
      <text x="560" y="530" font-family="Arial" font-size="30" fill="#64748b">Roll No.</text>
      <text x="560" y="585" font-family="Arial" font-size="44" fill="#0f172a">GC-2026-4471</text>
      <text x="560" y="665" font-family="Arial" font-size="30" fill="#64748b">Department</text>
      <text x="560" y="720" font-family="Arial" font-size="44" fill="#0f172a">Computer Science</text>
      <text x="210" y="815" font-family="Arial" font-size="34" fill="#0f172a">Valid 2026 - 2030</text>
    </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

const shots = [];
async function snap(page, name, url) {
  await page.goto(`${base}${url}`, { waitUntil: 'networkidle0', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 450)); // let fonts/icons settle
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  shots.push(file);
  console.log(`  captured ${name.padEnd(16)} ${url}`);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
  defaultViewport: { width: 1440, height: 940, deviceScaleFactor: 1 },
});

try {
  const page = await browser.newPage();

  // 1. Reset branding so the preview shows stock settings, not e2e leftovers.
  const login = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: process.env.ADMIN_USERNAME || 'admin', password: process.env.ADMIN_PASSWORD || 'admin123' }),
  });
  const cookie = login.headers.get('set-cookie') || '';
  await fetch(`${base}/api/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ site_title: 'Snapgrid', site_tagline: 'ID Card Print System - ID Card Converter' }),
  });

  // 2. Seed one job so /jobs and the job detail page have content.
  const card = await makeCard();
  const up = await fetch(`${base}/api/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      job_title: 'Spring 2026 - BSCS Section A',
      front_image: `data:image/png;base64,${card.toString('base64')}`,
      generate: 'both',
      auto_crop: true,
      enhance: true,
      crossing_enabled: true,
      crossing_text: 'FOR VERIFICATION ONLY',
      crossing_size: 150,
      crossing_opacity: 72,
      crossing_bold: true,
    }),
  });
  const job = await up.json();
  console.log(
    up.ok && job.success
      ? `  seeded job ${job.job_id}`
      : `  job seed failed: ${JSON.stringify(job)}`,
  );

  // 3. Public pages.
  console.log('\npublic:');
  await snap(page, '01-home', '/');
  await snap(page, '02-login', '/login');

  // 4. Sign in through the real form so the flow is exercised end to end.
  await page.goto(`${base}/login`, { waitUntil: 'networkidle0' });
  await page.type('input[name="username"], #username, input[type="text"]', process.env.ADMIN_USERNAME || 'admin');
  await page.type('input[name="password"], #password, input[type="password"]', process.env.ADMIN_PASSWORD || 'admin123');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 60000 }),
    page.click('button[type="submit"]'),
  ]);
  console.log(`\nsigned in -> ${new URL(page.url()).pathname}`);

  console.log('\nadmin:');
  await snap(page, '03-dashboard', '/dashboard');
  await snap(page, '04-jobs', '/jobs');
  await snap(page, '05-converter', '/converter');
  await snap(page, '06-settings', '/settings');
  await snap(page, '07-users', '/users');
  if (job.success && job.job_id) await snap(page, '08-job-detail', `/jobs/${job.job_id}`);

  // 5. A dark-theme capture, since the app mirrors the original's theme toggle.
  await page.evaluate(() => {
    const btn = document.querySelector('[data-theme-toggle], .theme-toggle, button[aria-label*="heme" i]');
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 600));
  const darkFile = path.join(outDir, '09-dashboard-dark.png');
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 450));
  await page.screenshot({ path: darkFile, fullPage: true });
  shots.push(darkFile);
  console.log('  captured 09-dashboard-dark (theme toggle)');
} finally {
  await browser.close();
}

console.log(`\n${shots.length} screenshots in ${outDir}`);
