#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-krn-crash.mjs — Exact Solids in PartCraft with the SMLib engine made as the app makes it (krn-worker.js: spare: true), when
 * the engine traps or cannot be loaded (krn-build.js buildExact; the style of tools/kernel-smlib/test-crash.mjs: the module is
 * wrapped and one of its calls is made to throw a WebAssembly.RuntimeError):
 *   a trap in one step       the build is refused with the cause `engine_crash` (never an exception, never a half-made part), the
 *                            worker's fall-back builds the part on the mesh kernel, and the add-on has words for it
 *   the rebuild after it     works, on the spare instance, with the checkpoints of the instance that is gone left behind
 *   a second trap            is taken the same way (the next spare was loaded behind the build)
 *   the engine file missing  cause `load`: worded as "could not be loaded"; a sweep (which the mesh kernel leaves out) is then a
 *                            rebuild that is short of a step, which the page keeps off the screen (krn-host.js krnLoadLost)
 *   node tools/partcraft-test/test-krn-crash.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEVDIR = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const DEV = pathToFileURL(DEVDIR).href;
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, failN = 0;
const ok = (c, m, note = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { failN++; console.log('  FAIL ' + m + (note ? '   ' + note : '')); } };

await import('./fixtures.mjs');
process.env.SMLIB_MODULE ||= path.join(REPO, 'public_html/assets/vendor/smlib/1.0.2-heal8/smlib.mjs');
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact, freeBuild, Fallback, Refuse } = await import(DEV + 'krn-build.js');
const { regenerate } = await import(DEV + 'kernel.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const factory = (await import(pathToFileURL(modulePath).href)).default;
const manifold = await (async () => { const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')); const m = await Module(); m.setup(); return m; })();

// ---- the engine as krn-worker.js makes it, over a module whose calls can be made to trap, or that does not load
let trapOn = null, trapStays = false, traps = 0, loads = 0, failLoad = false;
const load = () => (failLoad ? Promise.reject(new TypeError('Failed to fetch dynamically imported module')) : factory().then((M) => { loads++; return new Proxy(M, { get(t, k) {
  const v = t[k];
  if (typeof v !== 'function') return v;
  return (...a) => { if (k === trapOn) { if (!trapStays) trapOn = null; traps++; throw new WebAssembly.RuntimeError('unreachable'); } return v.apply(t, a); };
} }); }));
function kit() {
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  let smlib = null;
  return { N, reg, manifold, async smlib() {
    if (!smlib) smlib = reg.register(createSmlibEngine({ nurbs: N, spare: true, load }));
    if (!smlib.loaded) await smlib.ready(); else smlib.ready().catch(() => {});
    return smlib;
  }, engine: () => smlib };
}
/** krn-worker.js regen in short: the exact build, else the mesh kernel with the reason (the same reading of the error). */
async function regen(K, part) {
  try { const r = await buildExact(part, K, { checkpoints: true }); return { exact: true, r }; }
  catch (e) {
    const v = (e && e.vars) || {};
    const why = e instanceof Fallback || e instanceof Refuse ? e.why : e && typeof e.why === 'string' && !e.code ? e.why : e && typeof e.code === 'string' ? (v.why || String(v.cause || e.code.replace(/^krn\.err\./, '')).replace(/^nurbs\.err\./, '')) : null;
    if (why === null) throw e;
    const r = regenerate(part, manifold, { checkpoints: false });
    return { exact: false, why, feature: e instanceof Fallback ? e.feature : null, r, skipped: [...r.results.values()].filter((x) => x.status === 'skipped').length };
  }
}

const base = (name) => ({ kind: 'base', name });
const sketchOn = (part, plane, draw) => { const sk = S.newSketch(); const r = draw(sk); const f = P.addFeature(part, 'sketch', { plane, sketch: sk }); return { id: f.id, sk, r }; };
function filletBox() {
  const part = P.newPart('Fil'), s = sketchOn(part, base('top'), (sk) => S.addRect(sk, [0, 0], [50, 50]));
  const lines = s.r.lines.map((l) => (typeof l === 'string' ? l : l.id));
  const ex = P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 30 });
  const fil = P.addFeature(part, 'fillet', { edges: [{ faces: [`${ex.id}.end`, `${ex.id}.side:${lines[0]}`].sort() }], r: 3 });
  return { part, fil };
}
function sweepPart() {
  const part = P.newPart('Sweep'), pr = sketchOn(part, base('top'), (sk) => S.addCircle(sk, [0, 0], 3));
  const pa = sketchOn(part, base('front'), (sk) => { S.addLine(sk, [0, 0], [0, 20]); S.addArc(sk, [10, 20], [10, 30], [0, 20]); S.addLine(sk, [10, 30], [30, 30]); });
  const sw = P.addFeature(part, 'sweep', { sketch: pr.id, path: [{ sketch: pa.id }], op: 'add', orient: 'corrected', binormal: null, guide: null, twist: 0, twistUnit: 'deg', scale: 1, merge: true });
  return { part, sw };
}
const WANT = 75000 - (9 - 9 * Math.PI / 4) * 50;   // the block less one rounded edge, r 3 over 50 mm
const lang = JSON.parse(fs.readFileSync(path.join(DEVDIR, 'addons/exact-solids/lang/en.json'), 'utf8'));
const main = fs.readFileSync(path.join(DEVDIR, 'addons/exact-solids/main.js'), 'utf8');
const worded = (code) => typeof lang['why.' + code] === 'string' && new RegExp(`'${code}'`).test(main);

{ // ---- a trap inside a step
  const K = kit(), { part } = filletBox();
  const first = await regen(K, part);
  ok(first.exact && Math.abs(first.r.stats.volume - WANT) < 1e-6, 'the part builds exactly (a round from the SMLib engine)', first.exact ? String(first.r.stats.volume) : first.why);
  ok(loads === 2, 'the engine was made with a spare instance (two loaded)', String(loads));
  const fil = part.features.find((f) => f.type === 'fillet');
  const want = (r) => 75000 - (r * r - r * r * Math.PI / 4) * 50;
  // a change to the round; the rebuild's SMLib call traps ONCE: the build takes the step again on the spare, and the part is exact
  fil.r = 4;
  trapOn = 'fillet'; trapStays = false;
  const t0 = traps, once = await regen(K, part);
  ok(traps === t0 + 1, 'a module call trapped during the rebuild', String(traps - t0));
  ok(once.exact && Math.abs(once.r.stats.volume - want(4)) < 1e-6, 'a trap that does not come again: the step is built on the spare instance, the part is exact', once.exact ? String(once.r.stats.volume) : once.why);
  await K.engine().ready();
  ok(loads >= 3, 'the next spare was loaded', String(loads));
  // the call traps EVERY time (what a real fault does): refused in words, the mesh kernel builds the part, nothing is thrown
  fil.r = 5;
  trapOn = 'fillet'; trapStays = true;
  const t1 = traps, hit = await regen(K, part);
  trapOn = null; trapStays = false;
  ok(traps > t1, 'the call trapped at every try (' + (traps - t1) + ')');
  ok(hit.exact === false && hit.why === 'engine_crash', 'the build is refused as an engine crash, not an exception', hit.exact ? 'built exactly' : hit.why);
  ok(!hit.exact && !!hit.r.mesh && hit.skipped === 0 && Math.abs(hit.r.stats.volume - want(5)) < 0.01 * want(5), 'the mesh kernel builds the whole part instead (nothing left out, nothing empty)', hit.exact ? '' : String(hit.r.stats && hit.r.stats.volume));
  ok(worded('engine_crash') && /started again/.test(lang['why.engine_crash']), 'the add-on has words for it', lang['why.engine_crash']);
  // the very next rebuild works: a fresh instance, nothing of the ones that are gone
  fil.r = 2;
  const next = await regen(K, part);
  ok(next.exact && Math.abs(next.r.stats.volume - want(2)) < 1e-6, 'the next rebuild works', next.exact ? String(next.r.stats.volume) : next.why);
  ok(next.exact && next.r.stats.measured.verified === true, 'and its measure says verified');
  // and the part that trapped builds once the fault is gone (the checkpoints of the dead instances are not used)
  fil.r = 5;
  const after = await regen(K, part);
  ok(after.exact && Math.abs(after.r.stats.volume - want(5)) < 1e-6, 'the step that trapped builds when the call works again', after.exact ? String(after.r.stats.volume) : after.why);
}
{ // ---- the engine file does not download
  failLoad = true;
  const K = kit(), { part } = filletBox();
  const r = await regen(K, part);
  ok(r.exact === false && r.why === 'load', 'a round with no engine: the reason is `load`', r.exact ? 'exact' : r.why);
  ok(!r.exact && r.r.mesh && r.skipped === 0, 'the mesh kernel builds the round (shown, with the reason in words)');
  ok(worded('load') && /could not be loaded/.test(lang['why.load']), 'the words say the engine could not be loaded', lang['why.load']);
  const K2 = kit(), sp = sweepPart();
  const s = await regen(K2, sp.part);
  ok(s.exact === false && s.why === 'load', 'a sweep with no engine: the reason is `load`', s.exact ? 'exact' : s.why);
  // what the page is given, and what krnLoadLost reads from it
  const { krnLoadLost } = await import(DEV + 'krn-host.js').catch(() => ({ krnLoadLost: null }));
  const regenShape = { mesh: s.r && s.r.mesh, results: s.r && s.r.results, krn: { fallback: { feature: s.feature, why: s.why, vars: {} } } };
  if (krnLoadLost) ok(!!krnLoadLost(regenShape), 'the page reads that rebuild as short of a step (it keeps the part it had, with Retry)');
  else ok(!s.r.mesh || s.skipped > 0, 'the mesh rebuild is short of the sweep (the page keeps the part it had, with Retry)');
  ok(typeof lang['status.load_kept'] === 'string' && /\{why\}/.test(lang['status.load_kept']), 'and the status line carries the reason');
  // the file is there again: the same engine object loads on the next rebuild
  failLoad = false;
  const back = await regen(K2, sp.part);
  ok(back.exact, 'when the file downloads again the same rebuild is exact', back.exact ? '' : back.why);
}
console.log(`\nkrn-crash: ${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
