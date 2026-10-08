// Verify each section's DOCX layout fits one A4 page: sum of row heights
// + trailing paragraph must equal the content box, rows/paragraphs exact-rule.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';

const url = process.argv[2];
const out = path.join(os.tmpdir(), 'idm-docx-check.zip');
const dir = path.join(os.tmpdir(), 'idm-docx-x');
cp.execSync(`curl.exe -s -o "${out}" "${url}"`);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
cp.execSync(`tar -xf "${out}" -C "${dir}"`);
const xml = fs.readFileSync(path.join(dir, 'word', 'document.xml'), 'latin1');

const sectPrs = [...xml.matchAll(/<w:sectPr[^>]*>([\s\S]*?)<\/w:sectPr>/g)].map((m) => m[0]);
console.log(`sections: ${sectPrs.length}`);

for (const sect of sectPrs) {
  const sz = sect.match(/<w:pgSz w:w="(\d+)" w:h="(\d+)"/);
  const mar = sect.match(/<w:pgMar[^>]*w:top="(\d+)"[^>]*w:right="(\d+)"[^>]*w:bottom="(\d+)"[^>]*w:left="(\d+)"/);
  const grid = sect.match(/<w:docGrid[^>]*\/>/)[0];
  const pageH = sz ? +sz[2] : 0;
  const top = mar ? +mar[1] : -1, bottom = mar ? +mar[3] : -1, left = mar ? +mar[4] : -1, right = mar ? +mar[2] : -1;
  const contentH = pageH - top - bottom;
  console.log(`page ${sz?.[1]}x${sz?.[2]} margins L=${left} R=${right} T=${top} B=${bottom} contentH=${contentH}`);
  console.log(`  docGrid: ${grid}`);
}

// rows and their rules (document-wide)
const rows = [...xml.matchAll(/<w:trHeight w:val="(\d+)" w:hRule="(\w+)"/g)].map((m) => ({ v: +m[1], r: m[2] }));
console.log(`rows total: ${rows.length}  exact=${rows.filter((r) => r.r === 'exact').length}/${rows.length}`);
const rowSum = rows.reduce((a, r) => a + r.v, 0);
console.log(`row heights sum (both sections) = ${rowSum}  => per section ${rowSum / 2}`);

const paras = [...xml.matchAll(/<w:spacing[^>]*w:line="(\d+)" w:lineRule="(\w+)"/g)].map((m) => ({ v: +m[1], r: m[2] }));
const exactParas = paras.filter((p) => p.r === 'exact');
console.log(`line-spacing entries: ${paras.length} (all exact: ${exactParas.length === paras.length})`);

// table widths vs content width
const tblW = xml.match(/<w:tblW w:w="(\d+)"/g);
const widths = tblW ? [...new Set(tblW.map((v) => v.match(/\d+/)[0]))] : [];
console.log(`table widths (twips): ${widths.join(', ')}`);