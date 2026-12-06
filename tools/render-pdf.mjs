// Render PDF pages to PNG with pdf.js inside headless Chromium.
// usage: node tools/render-pdf.mjs <pdf> <pages,comma> <outDir> [scale]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [, , pdfPath, pagesArg = '1', outDir = root, scaleArg = '2'] = process.argv;
const exe = process.env.CHROMIUM_PATH || path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium-1254', 'chrome-win64', 'chrome.exe');
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await page.setContent('<!doctype html><html><body style="margin:0;background:#fff"></body></html>');
const pdfjsDir = path.join(root, 'node_modules', 'pdfjs-dist', 'build');
await page.addScriptTag({ path: path.join(pdfjsDir, 'pdf.min.js') });
const workerCode = fs.readFileSync(path.join(pdfjsDir, 'pdf.worker.min.js'), 'utf8');
await page.evaluate((code) => {
  const blob = new Blob([code], { type: 'text/javascript' });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
}, workerCode);
const data = fs.readFileSync(pdfPath).toString('base64');
const pages = pagesArg.split(',').map((s) => parseInt(s, 10));
for (const p of pages) {
  const b64 = await page.evaluate(async ({ data, p, scale }) => {
    const bin = atob(data);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const doc = await window.pdfjsLib.getDocument({ data: u8 }).promise;
    const pg = await doc.getPage(p);
    const vp = pg.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    document.body.innerHTML = '';
    document.body.appendChild(c);
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return c.toDataURL('image/png').split(',')[1];
  }, { data, p, scale: parseFloat(scaleArg) });
  const out = path.join(outDir, 'pdf-page-' + String(p).padStart(2, '0') + '.png');
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log('wrote', out);
}
await browser.close();
