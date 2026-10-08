// Inspect the generated DOCX: image count, table rows/cells.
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
const imgs = (xml.match(/<w:drawing>/g) || []).length;
const rows = (xml.match(/<w:tr\b/g) || []).length;
const cells = (xml.match(/<w:tc\b/g) || []).length;
console.log(`docx images=${imgs} tableRows=${rows} tableCells=${cells}`);