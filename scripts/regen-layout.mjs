// Re-run a job through the new layout/crossing so we can verify the PDF structure.
import fs from 'node:fs';

const base = process.argv[2] || 'http://127.0.0.1:3100';
const front = process.argv[3];
const back = process.argv[4];

const b64 = (p) => fs.readFileSync(p).toString('base64');

const login = await fetch(`${base}/api/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'admin', password: 'admin123' }),
});
const jar = (login.headers.get('set-cookie') || '').split(';')[0];

const body = {
  job_title: 'Layout QA — both sides',
  front_image: `data:image/jpeg;base64,${b64(front)}`,
  back_image: back ? `data:image/jpeg;base64,${b64(back)}` : null,
  generate: 'both',
  auto_crop: true,
  enhance: true,
  crossing_enabled: true,
  crossing_text: 'FOR VERIFICATION ONLY',
  crossing_size: 140,
  crossing_opacity: 70,
  crossing_bold: true,
};

const up = await fetch(`${base}/api/upload`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Cookie: jar },
  body: JSON.stringify(body),
});
const result = await up.json();
console.log(JSON.stringify(result, null, 2).slice(0, 600));
if (result.pdf_url) {
  const pdf = await fetch(`${base}${result.pdf_url}`, { headers: { Cookie: jar } });
  if (pdf.ok) {
    fs.writeFileSync('preview/pdf-compare/our_new_output.pdf', Buffer.from(await pdf.arrayBuffer()));
    console.log('saved preview/pdf-compare/our_new_output.pdf');
  }
}