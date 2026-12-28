#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pack.mjs — build @getcadcraft/partcraft (MW.1613) in a folder and `npm pack` it. Publishing it is the owner's: this never
 * runs npm publish.
 *
 *   node tools/partcraft-cli/package/pack.mjs [--out tmp/partcraft-package] [--build dev]
 *
 * Layout: package.json · README.md · LICENSE · THIRD_PARTY.md · index.d.ts · part-api.d.ts (written from the script types) ·
 * lib/ (this folder's) · assets/ (PartCraft's modules the API imports, its English words, and the two kernels: the same places
 * as on the site, so the modules find each other).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const OUT = path.resolve(opt('--out', path.join(ROOT, 'tmp/partcraft-package')));
const BUILD = opt('--build', 'dev');
const APP = path.join(ROOT, 'public_html/assets/apps/partcraft', BUILD);
const appOut = 'assets/apps/partcraft/dev';   // the library's imports name this folder

fs.rmSync(OUT, { recursive: true, force: true });
const cp = (src, dst) => { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); };
for (const f of ['package.json', 'README.md', 'index.d.ts']) cp(path.join(HERE, f), path.join(OUT, f));
for (const f of fs.readdirSync(path.join(HERE, 'lib'))) cp(path.join(HERE, 'lib', f), path.join(OUT, 'lib', f));

// the modules: everything the library's imports reach (static and dynamic imports of './…')
const IMPORT = /(?:\bfrom\s*|\bimport\(\s*|^\s*import\s+)['"](\.{1,2}\/[^'"]+\.m?js)['"]/gm;
const seen = new Set(), todo = [];
for (const f of fs.readdirSync(path.join(HERE, 'lib'))) for (const m of fs.readFileSync(path.join(HERE, 'lib', f), 'utf8').matchAll(IMPORT)) if (m[1].startsWith('../assets/apps/partcraft/dev/')) todo.push(m[1].slice('../assets/apps/partcraft/dev/'.length));
const missing = [];
while (todo.length) {
  const f = path.normalize(todo.pop());
  if (seen.has(f) || /(^|\/)addons\/[^/]+\//.test(f)) continue;
  const from = path.join(APP, f);
  if (!fs.existsSync(from)) { missing.push(f); continue; }
  seen.add(f);
  const text = fs.readFileSync(from, 'utf8');
  for (const m of text.matchAll(IMPORT)) todo.push(path.join(path.dirname(f), m[1]));
}
for (const f of seen) cp(path.join(APP, f), path.join(OUT, appOut, f));
cp(path.join(APP, 'lang/en.json'), path.join(OUT, appOut, 'lang/en.json'));
const craftlib = path.join(APP, 'craftlib');
for (const f of fs.readdirSync(craftlib)) if (/\.(craft|m|lua|json)$/.test(f)) cp(path.join(craftlib, f), path.join(OUT, appOut, 'craftlib', f));

// the kernels
const vendor = (lib, files) => {
  const real = fs.realpathSync(path.join(ROOT, 'public_html/assets/vendor', lib, 'current'));
  for (const f of files) if (fs.existsSync(path.join(real, f))) cp(path.join(real, f), path.join(OUT, 'assets/vendor', lib, 'current', f));
  return { dir: real, version: path.basename(real) };
};
const man = vendor('manifold-3d', ['manifold.js', 'manifold.wasm', 'LICENSE', 'SOURCE.txt']);
const sm = vendor('smlib', ['smlib.mjs', 'smlib.wasm', 'LICENSE', 'SOURCE.txt', 'THIRD_PARTY_NOTICES.txt']);

// the types of `part`, from the same text the scripts are checked against
const { PART_DTS } = await import(pathToFileURL(path.join(APP, 'cs-ts-types.js')).href);
const api = "// Written by pack.mjs from PartCraft's script types (cs-ts-types.js).\ntype Point2 = [number, number] | number[];\n"
  + PART_DTS.replace(/^declare const part: PartApi;\n/m, '').replace(/^(interface|type) /gm, 'export $1 ');
fs.writeFileSync(path.join(OUT, 'part-api.d.ts'), api);

const lic = ['/var/www/CADCRAFT/repos/cadcraft/LICENSE', path.join(ROOT, 'LICENSE')].find((p) => fs.existsSync(p));
if (!lic) { console.error('No Apache-2.0 LICENSE found to ship.'); process.exit(1); }
cp(lic, path.join(OUT, 'LICENSE'));
fs.writeFileSync(path.join(OUT, 'THIRD_PARTY.md'), '# Third-party code in @getcadcraft/partcraft\n\n'
  + `## manifold-3d ${man.version} (Apache-2.0): the mesh kernel\n\nassets/vendor/manifold-3d/current/LICENSE\n\n`
  + `## SMLib (smlib ${sm.version}, Apache-2.0): the exact kernel\n\nassets/vendor/smlib/current/LICENSE and THIRD_PARTY_NOTICES.txt\n`);
if (missing.length) console.log('Imports with no file (not used by this package):', missing.join(', '));

const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
const unpacked = size(OUT);
const tgz = execFileSync('npm', ['pack', '--pack-destination', path.dirname(OUT)], { cwd: OUT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n').pop();
const file = path.join(path.dirname(OUT), tgz);
console.log(`${seen.size} modules · unpacked ${(unpacked / 1048576).toFixed(1)} MB · ${file} ${(fs.statSync(file).size / 1048576).toFixed(1)} MB`);
