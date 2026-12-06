// Bundles src/viewer.js (with three.js) and inlines it into one standalone HTML file.
// usage: node tools/build.mjs [--dev]
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const result = await build({
  entryPoints: [path.join(root, 'src/viewer.js')],
  bundle: true,
  format: 'iife',
  minify: !dev,
  write: false,
  target: ['es2020'],
  legalComments: 'none',
  logLevel: 'warning',
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const tpl = fs.readFileSync(path.join(root, 'src/index.template.html'), 'utf8');
const html = tpl.replace('/*__BUNDLE__*/', () => js);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist/hubble-sm4.html');
fs.writeFileSync(out, html, 'utf8');
console.log('wrote ' + out + ' (' + (html.length / 1024).toFixed(0) + ' kB)');
