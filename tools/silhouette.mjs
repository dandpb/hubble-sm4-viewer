// Prints the vertical silhouette profile of an object photographed on a black background.
// usage: node tools/silhouette.mjs <image> [x0] [x1] [step] [threshold]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [inp, x0 = '0', x1 = '', step = '20', thr = '14'] = process.argv.slice(2);
const exe = process.env.CHROMIUM_PATH || path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1254', 'chrome-win64', 'chrome.exe');
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
const html = '<!doctype html><html><body style="margin:0"><img id="i" src="' + pathToFileURL(path.resolve(inp)).href + '"></body></html>';
const tmp = path.resolve(inp) + '.sil.tmp.html';
fs.writeFileSync(tmp, html, 'utf8');
await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
await page.waitForFunction(() => document.getElementById('i').complete && document.getElementById('i').naturalWidth > 0, null, { timeout: 60000 });
const rows = await page.evaluate(({ x0, x1, step, thr }) => {
  const img = document.getElementById('i');
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const W = c.width, H = c.height;
  const end = x1 || W;
  const out = [];
  for (let x = x0; x < end; x += step) {
    let top = -1, bot = -1, lum = 0;
    for (let y = 0; y < H; y++) {
      let m = 0;
      for (let dx = -3; dx <= 3; dx++) {
        const xx = Math.min(W - 1, Math.max(0, x + dx));
        const k = (y * W + xx) * 4;
        const v = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
        if (v > m) m = v;
      }
      if (m > thr) { if (top < 0) top = y; bot = y; }
      if (m > lum) lum = m;
    }
    out.push([x, top, bot, bot - top + 1, Math.round(lum)]);
  }
  return { W, H, out };
}, { x0: Number(x0), x1: x1 ? Number(x1) : 0, step: Number(step), thr: Number(thr) });
await browser.close();
fs.rmSync(tmp, { force: true });
console.log('image ' + rows.W + 'x' + rows.H);
console.log('x top bottom height maxLum');
for (const r of rows.out) console.log(r.join(' '));
