// Builds a labelled contact sheet from image files so many photos can be reviewed in one image.
// usage: node tools/contact.mjs <out.png> <cols> <cellW> <cellH> <img...>
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [out, colsArg, cwArg, chArg, ...imgs] = process.argv.slice(2);
if (!out || !imgs.length) { console.error('usage: contact.mjs out.png cols cellW cellH img...'); process.exit(2); }
const cols = Number(colsArg), cw = Number(cwArg), ch = Number(chArg), bar = 18;
const rows = Math.ceil(imgs.length / cols);
const W = cols * cw, H = rows * (ch + bar);
const cells = imgs.map((p, i) => {
  const url = pathToFileURL(path.resolve(p)).href;
  const label = (i + 1) + '. ' + path.basename(p);
  return '<div style="position:absolute;left:' + ((i % cols) * cw) + 'px;top:' + (Math.floor(i / cols) * (ch + bar)) + 'px;width:' + cw + 'px">' +
    '<div style="height:' + bar + 'px;line-height:' + bar + 'px;padding-left:4px;white-space:nowrap;overflow:hidden">' + label + '</div>' +
    '<img src="' + url + '" style="width:' + cw + 'px;height:' + ch + 'px;object-fit:contain;display:block;background:#000">' +
    '</div>';
}).join('');
const html = '<!doctype html><html><body style="margin:0;background:#15171a;color:#d8dde3;font:12px sans-serif;overflow:hidden">' + cells + '</body></html>';
const exe = process.env.CHROMIUM_PATH || path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1254', 'chrome-win64', 'chrome.exe');
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const tmp = path.resolve(out) + '.tmp.html';
await fs.writeFileSync(tmp, html, 'utf8');
await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 60000 });
await page.screenshot({ path: path.resolve(out) });
console.log('wrote ' + out + ' (' + W + 'x' + H + ', ' + imgs.length + ' images)');
await browser.close();
fs.rmSync(tmp, { force: true });
