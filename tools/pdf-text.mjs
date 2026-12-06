import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjsNs from 'pdfjs-dist/legacy/build/pdf.js';
const pdfjsLib = pdfjsNs.default && pdfjsNs.default.getDocument ? pdfjsNs.default : pdfjsNs;
const here = path.dirname(fileURLToPath(import.meta.url));
const pdfPath = process.argv[2];
const outPath = process.argv[3];
const data = new Uint8Array(fs.readFileSync(pdfPath));
const doc = await pdfjsLib.getDocument({ data, useSystemFonts: true }).promise;
let out = '';
for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const tc = await page.getTextContent();
  const rows = new Map();
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const y = Math.round(it.transform[5] / 2) * 2;
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({ x: it.transform[4], s: it.str });
  }
  const ys = [...rows.keys()].sort((a, b) => b - a);
  out += '\n===== PAGE ' + p + ' =====\n';
  for (const y of ys) {
    const items = rows.get(y).sort((a, b) => a.x - b.x);
    out += items.map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim() + '\n';
  }
}
fs.writeFileSync(outPath, out, 'utf8');
console.log('pages', doc.numPages, 'chars', out.length);