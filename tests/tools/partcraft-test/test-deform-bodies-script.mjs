#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: node
/**
 * test-deform-bodies-script.mjs — 0.16 MW.1625: part.add('deform', …, bodies by name) in TypeScript and in Python gathers a
 * feature_add, and that call, through the tool's own exec, builds the wrap with the named bodies.
 *   node tools/partcraft-test/test-deform-bodies-script.mjs
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
await import('./fixtures.mjs');
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), MK = await import(DEV + 'kernel.js'), FE = await import(DEV + 'feature-edit.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('not used'); } };
const mesher = async () => (p) => MK.regenerate(p, M, { checkpoints: false });

const rect = (a, b) => { const sk = S.newSketch(); S.addRect(sk, a, b); return sk; };
const fresh = () => {
  const p = P.newPart('Wrap');
  const ex = (sk, depth, more = {}) => { const s = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); return P.addFeature(p, 'extrude', { sketch: s.id, depth, ...more }); };
  const a = ex(rect([-60, -20], [60, 20]), 2), b = ex(rect([-60, 25], [60, 30]), 6, { op: 'new' });
  p.bodyInfo = { [a.id]: { name: 'Plate' }, [b.id]: { name: 'Frame strip' } };
  return { p, ids: [a.id, b.id] };
};
const add = FE.TOOL_DEFS.find((d) => d.name === 'feature_add');
async function apply(part, args) {
  let regen = await buildExact(part, K, { checkpoints: false, mesher });
  const ctx = { prefix: '', check() {}, built: async () => { regen = await buildExact(part, K, { checkpoints: false, mesher }); }, part: () => part, regen: () => regen, commit: (l, fn) => fn(), revert: async () => {} };
  const out = await add.exec(ctx, args);
  return { out, regen };
}

const { makeRuntime } = await import(DEV + 'cs-all.js');
const rt = makeRuntime({ budget: 2e9, onPrint: () => {}, onDisplay: () => {}, library: () => null });
/** The add-on's own Python part module (lib/pyhost/addon/partpy.js), run by this machine's Python with a stand-in that notes the tool call. */
const { PART_PY } = await import(pathToFileURL(path.join(REPO, 'lib/pyhost/addon/partpy.js')).href);
const pythonCall = (code) => {
  const driver = `import sys, types, json\ncc = types.ModuleType('cadcraft')\ncalls = []\ncc.feature_add = lambda **a: (calls.append(a), {})[1]\nsys.modules['cadcraft'] = cc\nenv = {'__name__': 'partpy', 'cadcraft': cc}\nexec(sys.stdin.read(), env)\nexec(${JSON.stringify(code)}, {'cadcraft': cc})\nprint(json.dumps(calls))\n`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', driver], { input: PART_PY, encoding: 'utf8' }));
};
const SCRIPTS = {
  ts: "part.add('deform', { kind: 'bend', dir: { kind: 'world', axis: 'x' }, lo: 0, hi: 120, amount: 90, turn: -90, bodies: ['Plate', 'Frame strip'] });\n",
  python: "cadcraft.part.add('deform', kind='bend', dir={'kind': 'world', 'axis': 'x'}, lo=0, hi=120, amount=90, turn=-90, bodies=['Plate', 'Frame strip'])\n",
};
for (const [lang, src] of Object.entries(SCRIPTS)) {
  try {
    let args, said;
    if (lang === 'python') args = pythonCall(src)[0];
    else { const r = await rt.run(src, { lang, partApplies: true, file: 'a.ts' }); args = (r.partSteps || [])[0]?.args; said = r.error || r.diagnostics; }
    ok(args?.kind === 'deform' && JSON.stringify(args.inputs.bodies) === '["Plate","Frame strip"]', lang + ': the call: ' + JSON.stringify(args || said));
    if (!args) continue;
    const { p, ids } = fresh(), got = await apply(p, args);
    const f = p.features.at(-1), res = got.regen.results.get(f.id);
    ok(JSON.stringify(f.bodies) === JSON.stringify(ids) && res?.status === 'ok' && got.regen.bodies.length === 2, lang + ': builds with the named bodies: ' + JSON.stringify([f.bodies, res?.status, res?.message]));
  } catch (e) { ok(false, lang + ': ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
