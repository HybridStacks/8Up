// Reports which job thumbnails fail to load and why. Read-only.
const base = process.argv[2] || 'http://127.0.0.1:3100';

const login = await fetch(`${base}/api/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'admin123',
  }),
});
const jar = (login.headers.get('set-cookie') || '').split(';')[0];
if (!jar) throw new Error('login failed');

const html = await (await fetch(`${base}/jobs`, { headers: { Cookie: jar } })).text();
const ids = [...new Set([...html.matchAll(/\/jobs\/([A-Za-z0-9_-]{16,})/g)].map((m) => m[1]))];

console.log(`jobs on /jobs: ${ids.length}\n`);
let broken = 0;
for (const id of ids) {
  const t = await fetch(`${base}/api/thumb/${id}/front`, { headers: { Cookie: jar } });
  const img = await fetch(`${base}/api/image/${id}/front`, { headers: { Cookie: jar } });
  const prev = await fetch(`${base}/api/preview/${id}`, { headers: { Cookie: jar } });
  const flag = t.ok ? 'ok ' : 'BROKEN';
  if (!t.ok) broken++;
  console.log(`  ${flag} ${id}  thumb=${t.status} source=${img.status} preview=${prev.status}`);
}
console.log(`\nbroken thumbnails: ${broken}/${ids.length}`);

// What does a broken thumb actually return?
if (broken) {
  for (const id of ids) {
    const t = await fetch(`${base}/api/thumb/${id}/front`, { headers: { Cookie: jar } });
    if (!t.ok) {
      const body = await t.text();
      console.log(`\nfirst broken response for ${id}:`);
      console.log(`  status=${t.status} type=${t.headers.get('content-type')}`);
      console.log(`  body=${body.slice(0, 300)}`);
      break;
    }
  }
}
