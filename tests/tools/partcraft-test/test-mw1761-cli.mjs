#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1761: the --objects choice of the command lines and see-through in the 3MF they write. node tools/partcraft-test/test-mw1761-cli.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(ROOT, 'public_html/assets/apps/partcraft/dev');
(await import(path.join(DEV, 'i18n.js'))).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(path.join(DEV, 'part.js')), S = await import(path.join(DEV, 'sketch.js')), MI = await import(path.join(DEV, 'meshimport.js'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1761-'));
const at = (f) => path.join(TMP, f);
let n = 0;
const ok = (what) => console.log('ok', ++n, what);
const run = (tool, ...args) => { const r = spawnSync(process.execPath, [path.join(ROOT, tool), ...args], { encoding: 'utf8', cwd: TMP, timeout: 90000 }); return { code: r.status, out: r.stdout + r.stderr }; };

/** Three boxes apart, one sketch: three bodies. */
export function threeBoxes() {
  const part = P.newPart('Three'), sk = S.newSketch();
  for (const x of [0, 30, 60]) S.addRect(sk, [x, 0], [x + 10, 10]);
  P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }).id, depth: 10 });
  return part;
}
const model = (f) => { const t = fs.readFileSync(at(f)).toString('latin1'); return t.slice(t.indexOf('<?xml', t.indexOf('3D/3dmodel.model'))).split('</model>')[0]; };
const counts = (f) => { const x = model(f); return [(x.match(/<mesh>/g) || []).length, (x.match(/<item /g) || []).length, (x.match(/<component /g) || []).length]; };
const same = (a, b) => fs.readFileSync(at(a)).equals(fs.readFileSync(at(b)));

fs.writeFileSync(at('three.partcraft.json'), P.toJSON(threeBoxes()));
for (const [name, tool, lead] of [['partcraft', 'tools/partcraft-cli/partcraft.mjs', ['convert', 'three.partcraft.json']], ['cadcraft', 'tools/cli/cadcraft.mjs', ['convert', 'three.partcraft.json']]]) {
  const go = (out, ...flags) => { const r = run(tool, ...lead, out, ...flags); assert.equal(r.code, 0, r.out); return counts(out); };
  go(name + '-plain.3mf'); go(name + '-setup.3mf', '--objects', 'setup');
  assert.ok(same(name + '-plain.3mf', name + '-setup.3mf')); ok(name + ': setup is the file as before, byte for byte');
  assert.deepEqual(go(name + '-each.3mf', '--objects', 'each'), [3, 3, 0]); ok(name + ': each body its own object');
  assert.deepEqual(go(name + '-one.3mf', '--objects', 'one'), [3, 1, 3]); ok(name + ': one object of three components');
  assert.notEqual(run(tool, ...lead, name + '.stl', '--objects', 'one').code, 0);
  assert.notEqual(run(tool, ...lead, name + '-x.3mf', '--objects', 'two').code, 0); ok(name + ': --objects only for 3MF, only the three words');
}
// see-through bodies and the choice kept in the part, with no flag
const part = threeBoxes(), id = part.features.at(-1).id;
part.bodyInfo = { [id]: { opacity: 0.5 } }; part.printObjects = { one: true };
fs.writeFileSync(at('glass.partcraft.json'), P.toJSON(part));
for (const [name, tool] of [['partcraft', 'tools/partcraft-cli/partcraft.mjs'], ['cadcraft', 'tools/cli/cadcraft.mjs']]) {
  const r = run(tool, 'convert', 'glass.partcraft.json', name + '-glass.3mf');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(counts(name + '-glass.3mf'), [3, 1, 3]);
  const read = await MI.read3mf(new Uint8Array(fs.readFileSync(at(name + '-glass.3mf'))));
  // the mesh kernel of `cadcraft convert` does not say which shell is which body: only the whole part's see-through is written there
  if (name === 'partcraft') assert.deepEqual(read.see.map((s) => s.alpha).sort(), [0.5, 1, 1]);
  ok(name + ': the kept choice is followed');
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(n + ' checks passed');
