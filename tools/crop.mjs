// Crops and scales a region of an image file (for close photo comparisons).
// usage: node tools/crop.mjs <in> <out> <x> <y> <w> <h> [scale]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [inp, out, x = '0', y = '0', w = '400', h = '300', sc = '1'] = process.argv.slice(2);
if (!inp || !out) { console.error('usage: crop.mjs in out x y w h [scale]'); process.exit(2); }
const s = Number(sc), W = Math.round(Number(w) * s), H = Math.round(Number(h) * s);
const html = '<!doctype html><html><body style="margin:0;background:#000;overflow:hidden">' +
  '<div style="width:' + W + 'px;height:' + H + 'px;overflow:hidden;position:relative">' +
  '<img src="' + pathToFileURL(path.resolve(inp)).href + '" style="position:absolute;left:' + (-Number(x) * s) + 'px;top:' + (-Number(y) * s) + 'px;transform-origin:0 0;transform:scale(' + s + ');max-width:none">' +
  '</div></body></html>';
const tmp = path.resolve(out) + '.tmp.html';
fs.writeFileSync(tmp, html, 'utf8');
const exe = process.env.CHROMIUM_PATH || path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1254', 'chrome-win64', 'chrome.exe');
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
await page.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth > 0, null, { timeout: 60000 });
await page.screenshot({ path: path.resolve(out) });
await browser.close();
fs.rmSync(tmp, { force: true });
console.log('wrote ' + out + ' (' + W + 'x' + H + ')');
