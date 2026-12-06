// Evaluates a JavaScript expression inside the viewer page (test mode) and prints the JSON result.
// usage: node tools/eval.mjs "<expression>" [width] [height]
// The expression runs in the page and may use `h` (window.hubble). Return a JSON-serialisable value.
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const expr = process.argv[2] || 'h.info()';
const W = Number(process.argv[3] || 1200), H = Number(process.argv[4] || 760);
const exe = process.env.CHROMIUM_PATH || path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1254', 'chrome-win64', 'chrome.exe');
const browser = await chromium.launch({
  executablePath: exe, headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('[pageerror] ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error] ' + m.text()); });
await page.goto(pathToFileURL(path.join(root, 'dist/hubble-sm4.html')).href + '?test=1&ui=0&smap=2048');
await page.waitForFunction(() => window.hubble && window.hubble.ready, null, { timeout: 180000 });
const result = await page.evaluate((src) => { const h = window.hubble; return new Function('h', 'return (' + src + ');')(h); }, expr);
console.log(JSON.stringify(result, null, 1));
await browser.close();
