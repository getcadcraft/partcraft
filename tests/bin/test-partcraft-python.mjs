#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-python.mjs — PY.2 (0.13): real CPython (WASI) runs `import cadcraft` against PartCraft's feature tools on a real part built
 * by the mesh kernel: the help topic's five feature examples as they are written, and the comfort layer (cadcraft.part) refusals.
 *   node bin/test-partcraft-python.mjs      (re-runs itself with --experimental-wasm-jspi when Node needs the flag)
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (typeof WebAssembly.Suspending !== 'function') process.exit(spawnSync(process.execPath, ['--experimental-wasm-jspi', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1);
const { partModules, PartSession } = await import(pathToFileURL(path.join(ROOT, 'tools/cli/headless/part.mjs')).href);
const m = await partModules();
const D = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
const FE = await D('public_html/assets/apps/partcraft/dev/feature-edit.js');
const { makeToolHost } = await D('lib/pyhost/bridge.js');
const { runScript } = await D('lib/pyhost/runner.js');
const { PART_PY } = await D('lib/pyhost/addon/partpy.js');
const { helpFor, blocks } = await D('tools/pyhost/make-help.mjs');
const RT = path.join(ROOT, 'public_html/assets/vendor/cpython-wasi/current/');
const runtime = { wasm: RT + 'python.wasm', stdlib: RT + 'python-stdlib.zip' };
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) pass++; else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };
const section = (s) => console.log('\n== ' + s);

function session() {
  const s = new PartSession(m.P.newPart('T'), m);
  const exports = [];
  const ctx = { prefix: 'Assistant: ', part: () => s.part, regen: () => s.regen(), built: async () => {}, commit: (l, fn) => { s.hist.push(s.part, l); return fn(); }, revert: async () => { s.undo(1, { any: true }); s.hist.redoStack.length = 0; } };
  const other = [
    { name: 'params_list', group: 'read', description: 'The parameters.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, run: async () => m.A.paramRows(s.part) },
    { name: 'param_set', group: 'edit', description: 'Set a parameter.', inputSchema: m.A.PARAM_SET_SCHEMA, run: async (a) => { const t = JSON.parse(JSON.stringify(s.part)); const x = m.A.setParameter(t, a.name, a.value); if (!x.ok) throw new Error(x.error); s.hist.push(s.part, 'Assistant: set'); return m.A.setParameter(s.part, a.name, a.value); } },
    { name: 'part_export', group: 'export', description: 'Export.', inputSchema: { type: 'object', properties: { format: { type: 'string' }, path: { type: 'string' } }, required: ['format'] }, run: async (a) => { exports.push(a.format); return { downloaded: 'x.' + a.format }; } },
  ];
  const defs = [...FE.TOOL_DEFS.map((d) => ({ ...d, run: (a) => d.exec(ctx, a) })), ...other];
  const host = makeToolHost({ app: 'PartCraft', list: () => defs, call: (n, a) => defs.find((d) => d.name === n).run(a), extras: [PART_PY], step: (l, fn) => fn() });
  return { s, host, exports };
}
async function run(S, source) {
  let out = '', err = '';
  const r = await runScript({ source, file: 'script.py', ...S.host.job() }, { runtime, out: (st, t) => { if (st === 'out') out += t; else err += t; }, call: (n, a) => S.host.handler(n, a) });
  return { ...r, out, err };
}
const nums = (s) => (s.match(/-?\d+(\.\d+)?/g) || []).map(Number);

section('the help examples (4 to 8) run as written, in a new part each');
const md = helpFor('partcraft');
const ex = blocks(md).filter((b) => /= cc\.part\s/.test(b));
ok(ex.length === 5, 'five feature examples in the PartCraft help', ex.length);
const expect = [
  (S, r) => { const v = [...r.out.matchAll(/volume ([\d.]+)/g)].map((x) => +x[1]); ok(Math.abs(v[0] - (24000 - 2 * Math.PI * 25 * 6)) < 0.006 * 24000 && Math.abs(v[1] - (30000 - 2 * Math.PI * 25 * 6)) < 0.006 * 30000, 'plate: volume before and after plate_w 100', r.out); ok(S.s.part.features.length === 4, 'plate: sketch, extrude, sketch, cut', S.s.part.features.map((f) => f.name)); },
  (S, r) => { ok(/Inside round ok/.test(r.out) && /Both sides ok/.test(r.out), 'bracket: fillet and mirror build', r.out); const v = [...r.out.matchAll(/volume ([\d.]+)/g)].map((x) => +x[1]); ok(Math.abs(v[0] - 2 * (475 * 30 + (1 - Math.PI / 4) * 16 * 30)) < 0.02 * 28500, 'bracket: about two L brackets with the round filled', r.out); },
  (S, r) => { ok(/^8000(\.0)? to 12000(\.0)?/m.test(r.out), 'parameter: volume 8000 to 12000', r.out); },
  (S, r) => { const v = nums(r.out); ok(Math.abs(v[0] - (8000 - Math.PI * 36 * 10) * 7.85e-3) < 0.4 && Math.abs(v[1] - 62.8) < 0.05, 'suppress: 53.9 g with the hole, 62.8 g without', r.out); ok(!S.s.part.features.find((f) => f.name === 'Extrude2').suppressed, 'suppress: switched back on'); },
  (S, r) => { ok(/20 mm: 2000/.test(r.out) && /30 mm: 6750/.test(r.out) && /40 mm: 16000/.test(r.out), 'family: 20, 30, 40 mm cubes of depth size/4', r.out); ok(S.exports.length === 3, 'family: three exports', S.exports); },
];
for (let i = 0; i < ex.length; i++) {
  const S = session();
  const r = await run(S, ex[i]);
  ok(r.ok, 'example ' + (i + 4) + ' runs', r.error || r.err);
  if (r.ok) expect[i](S, r);
}

section('cadcraft.part helpers refuse in the tool\'s words');
{
  const S = session();
  const t = async (src, re, msg) => { const r = await run(S, src); ok(!r.ok && re.test(JSON.stringify(r.error) + r.err), msg + ' (' + (r.error ? r.error.message : 'no error') + ')'); };
  await t("import cadcraft as cc\ncc.part.add('extrude', sketch='Nope', depth=3)", /no feature|There is no/i, 'an unknown sketch');
  await t("import cadcraft as cc\ncc.part.param('nothing')", /no parameter/i, 'an unknown parameter');
  await t("import cadcraft as cc\ns = cc.part.sketch('front'); s.circle([0,0], 5, name='c'); s.dim('radius', 'zzz', value=3); s.finish()", /not an entity/, 'a dimension on an unknown name');
  ok(S.s.part.features.length === 0, 'refused runs leave the part empty');
  const r = await run(S, "import cadcraft as cc\nprint(cc.part.__doc__.splitlines()[0])\nprint(all(f.__doc__ for f in (cc.part.add, cc.part.sketch, cc.part.param, cc.part.rebuild, cc.part.features, cc.part.Sketch.finish)))\nhelp(cc.part.add)");
  ok(r.ok && /feature history/.test(r.out) && /True/.test(r.out) && /Help on add/.test(r.out), 'docstrings and help()', r.out);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed.');
process.exit(fail ? 1 : 0);
