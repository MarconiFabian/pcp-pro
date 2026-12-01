import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(base, '..');
await build({
  entryPoints: [path.join(app, 'cloud/main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2022'],
  platform: 'browser',
  minify: true,
  legalComments: 'eof',
  nodePaths: [path.join(app, 'node_modules')],
  outfile: path.join(app, 'cloud/cloud.js')
});

const file = path.join(app, 'index.html');
let html = await fs.readFile(file, 'utf8');
const oldInit = 'this.update({data:t,ready:!0}),this.repository.save(t),e.warning&&this.notify(e.warning,`error`)';
const newInit = 'this.update({data:t,ready:!0}),this.repository.save(t),globalThis.__PCP_CLOUD_BRIDGE__={getState:()=>structuredClone(this.snapshot.data),subscribe:e=>this.subscribe(e),replaceState:e=>this.import(e),flush:()=>this.repository.flush()},window.dispatchEvent(new Event("pcp:ready")),e.warning&&this.notify(e.warning,`error`)';
if (html.includes(oldInit)) {
  if (html.split(oldInit).length !== 2) throw new Error('Unexpected PCP PRO initialization structure.');
  html = html.replace(oldInit, newInit);
} else if (!html.includes(newInit)) throw new Error('PCP PRO 4.5 initialization hook not found.');
// The bundled spreadsheet exporter contains its own HTML templates. Only inject
// into the document's final closing tags, never into a string inside its script.
const stylesheet = '<link rel="stylesheet" href="./cloud/cloud.css">';
const script = '<script defer src="./cloud/cloud.js"></script>';
html = html.replaceAll(stylesheet, '').replaceAll(script, '');
const headEnd = html.lastIndexOf('</head>');
if (headEnd < 0) throw new Error('Document head not found.');
html = html.slice(0, headEnd) + stylesheet + html.slice(headEnd);
const bodyEnd = html.lastIndexOf('</body>');
if (bodyEnd < 0) throw new Error('Document body not found.');
html = html.slice(0, bodyEnd) + script + html.slice(bodyEnd);
await fs.writeFile(file, html, 'utf8');
console.log('PCP PRO cloud bundle built; planning initialization bridge verified.');
