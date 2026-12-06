#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sync.mjs — lib/pyhost/ (the Python host, PY.1) is canonical; each consumer carries byte-identical copies. Run it after every change
 * to lib/pyhost (nobody edits a copy). Same idea as tools/paramblock/sync.mjs.
 *
 *   node tools/pyhost/sync.mjs [--check] [app …]      (no app = every app below)
 *   lib/pyhost/*.js        → <app>/dev/addons/python/lib/        (the engine: runner, worker, client, bridge, prelude, schema, wasi)
 *   lib/pyhost/addon/**    → <app>/dev/addons/python/            (addon.json, main.js, panel.js, keep.js, lang/); help/ is the source of tools/pyhost/make-help.mjs, never copied
 *   lib/pyhost/wasi.js     → partcraft/dev/wasi.js               (PartCraft's Script workspace runs on the same file; it is the canonical one now)
 *   lib/python/cadcraft.py → <app>/dev/addons/python/package/cadcraft.py.txt   (PY.5: the file the panel offers as "Download cadcraft.py")
 *   --check   change nothing; exit 1 and list what differs
 * Adding the add-on to an app's addons/index.json is a separate, one-line edit by hand (never done here).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LIB = path.join(ROOT, 'lib/pyhost');
const APPS = path.join(ROOT, 'public_html/assets/apps');
export const TARGETS = ['cadcraft', 'bimcraft', 'modelcraft', 'markupcraft', 'takeoffcraft', 'civilcraft', 'detailcraft', 'partcraft'];
const walk = (d, rel = '') => fs.readdirSync(path.join(d, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d, path.join(rel, e.name)) : [path.join(rel, e.name)]));

export function plan(app) {
  const dev = path.join(APPS, app, 'dev'), base = path.join(dev, 'addons/python');
  const out = [];
  for (const n of fs.readdirSync(LIB).filter((x) => x.endsWith('.js')).sort()) out.push([path.join(LIB, n), path.join(base, 'lib', n)]);
  const add = path.join(LIB, 'addon');
  if (fs.existsSync(add)) for (const rel of walk(add).sort().filter((r) => !r.startsWith('help' + path.sep))) out.push([path.join(add, rel), path.join(base, rel)]);
  out.push([path.join(ROOT, 'lib/python/cadcraft.py'), path.join(base, 'package/cadcraft.py.txt')]);   // PY.5: rides with the add-on as text (a package takes no .py file); the panel saves it as cadcraft.py
  if (app === 'partcraft') out.push([path.join(LIB, 'wasi.js'), path.join(dev, 'wasi.js')]);
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), check = args.includes('--check'), names = args.filter((a) => !a.startsWith('--'));
  let diff = 0;
  for (const app of names.length ? names : TARGETS) {
    if (!TARGETS.includes(app)) { console.error(app + ': not a host (' + TARGETS.join(', ') + ')'); diff++; continue; }
    const changed = [];
    const list = plan(app);
    for (const [src, dst] of list) {
      const a = fs.readFileSync(src);
      if (fs.existsSync(dst) && Buffer.compare(a, fs.readFileSync(dst)) === 0) continue;
      changed.push(path.relative(path.join(APPS, app, 'dev'), dst));
      if (!check) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, a); }
    }
    if (changed.length) { diff++; console.log(app + ': ' + (check ? 'differs' : 'updated') + ' — ' + changed.join(', ')); } else console.log(app + ': ok (' + list.length + ' files)');
  }
  if (check && diff) process.exit(1);
}
