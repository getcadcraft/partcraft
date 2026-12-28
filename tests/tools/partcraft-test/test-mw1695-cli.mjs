#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1695: USD from the command lines (partcraft build, convert, run; an assembly; cadcraft convert), Y up or Z up. node tools/partcraft-test/test-mw1695-cli.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(ROOT, 'public_html/assets/apps/partcraft/dev');
(await import(path.join(DEV, 'i18n.js'))).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const U = await import(path.join(ROOT, 'lib/usd/index.js'));
const P = await import(path.join(DEV, 'part.js')), A = await import(path.join(DEV, 'assembly.js')), Vx = await import(path.join(DEV, 'vec.js'));
const F = await import(path.join(ROOT, 'tools/partcraft-test/fixtures.mjs'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1695-'));
const at = (f) => path.join(TMP, f);
let n = 0;
const ok = (what) => console.log('ok', ++n, what);
const run = (tool, ...args) => { const r = spawnSync(process.execPath, [path.join(ROOT, tool), ...args], { encoding: 'utf8', cwd: TMP, timeout: 90000 }); return { code: r.status, out: r.stdout + r.stderr }; };
const pc = (...a) => run('tools/partcraft-cli/partcraft.mjs', ...a);
/** → { up, box (mm, in the file's own axes), meshes } */
const read = (f) => {
  const bytes = fs.readFileSync(at(f));
  const stage = U.openStage(f, { read: (x) => (x === f ? bytes : null) });
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  let meshes = 0;
  const walk = (prim) => {
    if (prim.typeName === 'Mesh') { meshes++; const m = U.meshOf(prim), W = U.worldMatrix(prim); for (let k = 0; k < m.points.length; k += 3) for (let r = 0; r < 3; r++) { const v = (W[r] * m.points[k] + W[4 + r] * m.points[k + 1] + W[8 + r] * m.points[k + 2] + W[12 + r]) * 1000; lo[r] = Math.min(lo[r], v); hi[r] = Math.max(hi[r], v); } }
    for (const c of prim.children) walk(c);
  };
  for (const c of stage.root.children) if (c.specifier !== 'class') walk(c);
  return { up: stage.meta.upAxis, size: hi.map((v, k) => Math.round((v - lo[k]) * 1000) / 1000), meshes };
};

const br = F.lBracket();
fs.writeFileSync(at('bracket.partcraft.json'), P.toJSON(br));
for (const [cmd, out] of [['convert', 'c.usdz'], ['build', 'b.usdz']]) {
  const r = cmd === 'convert' ? pc('convert', 'bracket.partcraft.json', out) : pc('build', 'bracket.partcraft.json', '--out', out);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(read(out), { up: 'Y', size: [20, 40, 10], meshes: 1 });
  ok(cmd + ' writes a .usdz, Y up, the tall side along Y');
}
assert.equal(pc('convert', 'bracket.partcraft.json', 'z.usdz', '--up', 'z').code, 0);
assert.deepEqual(read('z.usdz'), { up: 'Z', size: [20, 10, 40], meshes: 1 });
assert.equal(pc('build', 'bracket.partcraft.json', '--out', 'a.usda').code, 0);
assert.equal(read('a.usda').up, 'Z');
assert.equal(pc('build', 'bracket.partcraft.json', '--out', 'k.usdc', '--up', 'y').code, 0);
assert.equal(read('k.usdc').up, 'Y');
ok('--up z and --up y; .usda and .usdc are Z up by default');
for (const bad of [['convert', 'bracket.partcraft.json', 'x.step', '--up', 'y'], ['build', 'bracket.partcraft.json', '--out', 'x.usdz', '--up', 'x'], ['convert', 'bracket.partcraft.json', 'x.usd']]) assert.equal(pc(...bad).code, 2, bad.join(' '));
ok('--up without a USD output, a wrong axis and .usd are refused');
fs.writeFileSync(at('add.ts'), 'console.log(part.name);\n');
const py = pc('run', 'add.ts', '--part', 'bracket.partcraft.json', '--out', 'r.usdz', '--no-check');
assert.equal(py.code, 0, py.out);
assert.deepEqual(read('r.usdz'), { up: 'Y', size: [20, 40, 10], meshes: 1 });
ok('run writes a .usdz');

const asm = A.newAssembly('Two');
const a1 = A.insertPart(asm, br);
A.insertPart(asm, null, { pid: a1.part, place: Vx.translation([100, 0, 0]) });
fs.writeFileSync(at('two.partcraft-asm.json'), A.toJSON(asm));
let r = pc('convert', 'two.partcraft-asm.json', 'two.usdz');
assert.equal(r.code, 0, r.out);
assert.deepEqual(read('two.usdz').size, [120, 40, 10]);
assert.equal(read('two.usdz').up, 'Y');
assert.equal(pc('convert', 'two.partcraft-asm.json', 'two.step').code, 2);
ok('an assembly converts to USD with its parts placed');

r = run('tools/cli/cadcraft.mjs', 'convert', 'bracket.partcraft.json', 'cc.usdz');
assert.equal(r.code, 0, r.out);
assert.deepEqual(read('cc.usdz'), { up: 'Y', size: [20, 40, 10], meshes: 1 });
r = run('tools/cli/cadcraft.mjs', 'convert', 'bracket.partcraft.json', 'cz.usdz', '--up', 'z');
assert.equal(r.code, 0, r.out);
assert.equal(read('cz.usdz').up, 'Z');
assert.equal(run('tools/cli/cadcraft.mjs', 'convert', 'bracket.partcraft.json', 'cc.step', '--up', 'y').code, 2);
ok('cadcraft convert: Y up by default, --up z');
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${n} checks passed`);
