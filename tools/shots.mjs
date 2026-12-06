// Renders verification screenshots of dist/hubble-sm4.html with headless Chromium.
// usage: node tools/shots.mjs <outDir> [shots.json]
// Each shot: { name, view?, camera?: {pos, target}, panels?: {id: deg}, cutaway?, ghost?, fwdGhost?, sun?: [az, el], stars?, labels?, array?, gimbal? }
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'shots'));
const shotsArg = process.argv[3];
const DEFAULT = [
  { name: 'overview' },
  { name: 'optics', view: 'optics' },
  { name: 'aft', view: 'aft' },
  { name: 'cutaway', view: 'cutaway', cutaway: true },
];
const shots = shotsArg ? JSON.parse(fs.readFileSync(shotsArg, 'utf8')) : DEFAULT;
const exe = process.env.CHROMIUM_PATH || path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1254', 'chrome-win64', 'chrome.exe');
const W = Number(process.env.SHOT_W || 1400), H = Number(process.env.SHOT_H || 900);
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: exe,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push('[' + m.type() + '] ' + m.text()));
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
const url = pathToFileURL(path.join(root, 'dist/hubble-sm4.html')).href + '?test=1&ui=0&smap=' + (process.env.SMAP || '2048');
await page.goto(url);
await page.waitForFunction(() => window.hubble && window.hubble.ready, null, { timeout: 180000 });
for (const s of shots) {
  await page.evaluate((s) => {
    const h = window.hubble;
    h.setStars(s.stars === undefined ? false : s.stars);
    h.setLabels(!!s.labels);
    h.setCutaway(!!s.cutaway);
    h.setGhost(s.ghost === undefined ? 1 : s.ghost, s.fwdGhost === undefined ? 1 : s.fwdGhost);
    if (s.sun) h.setSun(s.sun[0], s.sun[1]);
    for (const p of h.panels()) h.setPanel(p.id, 0, true);
    if (s.view) h.setView(s.view, true);
    if (s.panels) for (const [id, deg] of Object.entries(s.panels)) h.setPanel(id, deg, true);
    if (s.camera) h.setCamera(s.camera.pos, s.camera.target);
    if (s.array !== undefined) { h.spec.solarArrays.rotation = s.array; h.model.setArrayRotation(s.array); }
    if (s.gimbal) h.model.setGimbal(s.gimbal[0], s.gimbal[1]);
    h.render();
  }, s);
  await page.screenshot({ path: path.join(outDir, s.name + '.png') });
  console.log('shot ' + s.name);
}
const info = await page.evaluate(() => window.hubble.info());
console.log('info ' + JSON.stringify(info));
for (const l of logs) console.log(l);
await browser.close();
