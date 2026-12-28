#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-cam-keep.mjs — a pocket that keeps its middle (cam-paths.js keepMiddle): one groove along the walls of a through
 * opening, tabs that are never cut, the middle left standing, and the fall-back to ordinary clearing.
 *   node tools/partcraft-test/test-cam-keep.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
await import('./fixtures.mjs');
const C = await import(DEV + 'cam.js');
let passed = 0, failed = 0;
const ok = (c, m) => { if (c) passed++; else { failed++; console.log('  FAIL ' + m); } };
const T = await import(DEV + 'cam-tools.js'), CP = await import(DEV + 'cam-paths.js'), CS = await import(DEV + 'cam-sim.js');
const S = await import(DEV + 'sketch.js'), D = await import(DEV + 'cam-2d.js');
ok(C.defaultParams('pocket').middle === 'chips', 'a new pocket clears as before');

// an 80 × 50 window in a 6 thick sheet, cut with a 6 mm flat mill
const sk = S.newSketch(); S.addRect(sk, [0, 0], [80, 50]);
const id = D.loopsOf(sk).loops[0].id;
const sheet = { sketches: [{ id: 'f1', sketch: sk, frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, -1], n: [0, 1, 0] } }] };
const run = (params, depth = null) => {
  const st = C.newStudy();
  st.tools.push(T.newTool('flat', { id: 't6', number: 1, d: 6, flutes: 2, fluteLen: 20 }));
  st.ops = [C.newOp('pocket', { id: 'p', tool: 't6', geo: { faces: [], edges: [], sketch: { id: 'f1', loops: [id], side: {}, use: {}, depth } }, params: { stepdown: 2, ...params } })];
  const model = C.machineModel(sheet, st.setup), sim = new CS.Sim(model, { cell: 0.25 });
  const path = CP.generateProgram(st, sheet, { model, sim }).paths[0];
  return { model, sim, path, moves: CP.segments([path]).filter((x) => x.k !== 'rapid') };
};
const all = run({}), keep = run({ middle: 'keep' });
ok(!all.path.error && !keep.path.error, 'both build: ' + (keep.path.error || all.path.error || 'ok'));
const [x0, y0] = [keep.model.stock.min[0] + 10, keep.model.stock.min[1] + 10];
const inset = (q) => Math.min(q[0] - x0, x0 + 80 - q[0], q[1] - y0, y0 + 50 - q[1]);   // distance in from the window's walls
const cutting = keep.moves.filter((m) => m.b[2] < -1e-6);
ok(cutting.length > 0 && cutting.every((m) => Math.abs(inset(m.b) - 3) < 0.01), 'the tool centre stays one radius from the walls: a single groove');
const low = Math.min(...cutting.map((m) => m.b[2]));
ok(Math.abs(low - -7) < 1e-9, 'through the sheet by the breakthrough: ' + low);
// 3 tabs, 1 mm thick above the underside (Z -6): the bottom pass rises to -5 three times
const rises = cutting.filter((m) => m.k !== 'rapid' && Math.abs(m.a[2] - -5) < 1e-9 && Math.abs(m.b[2] - -5) < 1e-9);
ok(rises.length >= 3, 'tabs are left: ' + rises.length);
ok(Math.abs(keep.path.info.kept - (80 - 12) * (50 - 12) * 6) < 1, 'volume kept: ' + keep.path.info.kept);
const removed = (r) => r.path.sim.removed;
// 0.16 MW.1753: triangular tabs on a kept middle: the typed width at the underside, the typed height at the ridge
{
  const tri = run({ middle: 'keep', tabShape: 'triangle' });
  const cut = tri.moves.filter((m) => m.b[2] < -1e-6 || m.a[2] < -1e-6);
  const slopes = cut.filter((m) => Math.abs(m.a[2] - m.b[2]) > 1e-6 && Math.max(m.a[2], m.b[2]) <= -5 + 1e-9);
  const tops = cut.filter((m) => Math.abs(m.a[2] - -5) < 1e-9 || Math.abs(m.b[2] - -5) < 1e-9);
  ok(!tri.path.error && !tri.path.warnings.length && slopes.length >= 6 && tops.length >= 6 && tri.path.info.kept === keep.path.info.kept, 'triangular tabs on a kept middle: ' + slopes.length + ' sloped moves, ' + tops.length + ' at the ridge ' + (tri.path.error || tri.path.warnings.join(' | ')));
  ok(!tri.path.sim.rapidCuts, 'no rapid into stock with triangular tabs');
}
ok(removed(keep) < 0.45 * removed(all), `far fewer chips: ${(removed(keep) / 1000).toFixed(1)} cm³ against ${(removed(all) / 1000).toFixed(1)} cm³`);
ok(!keep.path.warnings.length, 'no warning: ' + keep.path.warnings.join(' | '));

const part = run({ middle: 'keep' }, 3), partAll = run({}, 3);
ok(JSON.stringify(part.path.moves) === JSON.stringify(partAll.path.moves) && part.path.warnings.length === partAll.path.warnings.length + 1, 'a cut that stops part way is cleared as before, and says so');
const many = run({ middle: 'keep', tabs: 32, tabWidth: 20 });
ok(!many.path.error && many.path.info.kept > 0 && many.path.warnings.length === 1, 'tabs that do not fit are made smaller, and the middle is still kept');
// a 13 mm square opening: a 1 mm blank is still worth keeping
const small = S.newSketch(); S.addRect(small, [0, 0], [13, 13]);
const smallSheet = { sketches: [{ id: 'f1', sketch: small, frame: sheet.sketches[0].frame }] };
const st2 = C.newStudy();
st2.tools.push(T.newTool('flat', { id: 't6', number: 1, d: 6, flutes: 2, fluteLen: 20 }));
st2.ops = [C.newOp('pocket', { id: 'p', tool: 't6', geo: { faces: [], edges: [], sketch: { id: 'f1', loops: [D.loopsOf(small).loops[0].id], side: {}, use: {}, depth: null } }, params: { middle: 'keep', grooveWidth: 1.5, minMiddle: 0.5 } })];
const m2 = C.machineModel(smallSheet, st2.setup);
const tp = CP.generateProgram(st2, smallSheet, { model: m2, sim: new CS.Sim(m2, { cell: 0.25 }) }).paths[0];
ok(!tp.error && Math.abs(tp.info.kept - 1 * 1 * 6) < 0.5, 'tiny blank kept: ' + tp.info.kept);
ok(tp.warnings.length === 1 && /smaller tabs/.test(tp.warnings[0]), 'and says the tabs were made smaller: ' + tp.warnings.join(' | '));
// by material, the 1 mm blank is too small in aluminium (2 mm); a typed figure overrides the material's
st2.ops[0].params.minMiddle = 0;
const byMat = (material) => { st2.setup.material = material; const m = C.machineModel(smallSheet, st2.setup); return CP.generateProgram(st2, smallSheet, { model: m, sim: null }).paths[0]; };
const al = byMat('aluminum');
ok(!al.info.kept && al.warnings.some((w) => /narrower than 2 mm/.test(w)), 'aluminium clears a 1 mm middle: ' + al.warnings.join(' | '));
ok(CP.MIN_MIDDLE.wood > CP.MIN_MIDDLE.steel, 'wood wants a wider middle than steel');
const wide13 = run({ middle: 'keep' });
ok(wide13.path.info.kept > 0, 'a large middle is kept whatever the material');
st2.setup.material = 'aluminum';
const loose = run({ middle: 'keep', tabs: 0 });
ok(!loose.path.error && loose.path.warnings.length === 1, 'no tabs: cut, with a warning that the middle comes loose');
const skin = run({ middle: 'keep', leave: 0.3, finish: true });
const last = skin.moves.filter((m) => Math.abs(m.b[2] - -7) < 1e-9);
ok(!skin.path.error && last.some((m) => Math.abs(inset(m.b) - 3) < 0.01) && last.every((m) => inset(m.b) > 2.99 && inset(m.b) < 3.31), 'finishing: a second pass on the walls, with the tabs still left');
// a groove 1.5 tools wide with its own step-down: two passes, tabs still left by both
const wide = run({ middle: 'keep', grooveWidth: 1.5, grooveStep: 1 });
const wc = wide.moves.filter((m) => m.b[2] < -1e-6);
ok(!wide.path.error && wc.every((m) => inset(m.b) > 2.99 && inset(m.b) < 6.01) && wc.some((m) => Math.abs(inset(m.b) - 6) < 0.01), 'wide groove: centres between r and r + half the tool');
ok(wide.path.info.kept < keep.path.info.kept && wide.path.info.levels > keep.path.info.levels, 'wide groove: smaller middle, more levels');
const tabRises = wc.filter((m) => Math.abs(m.a[2] - -5) < 1e-9 && Math.abs(m.b[2] - -5) < 1e-9);
ok([3, 6].every((d) => tabRises.some((m) => Math.abs(inset(m.b) - d) < 0.01)), 'wide groove: both passes lift over the tabs');

// the smallest of the blocks on the shelf
const box = { min: [0, 0, 0], max: [60, 40, 10] }, stock = { side: 2, top: 1, bottom: 0 };
ok(JSON.stringify(C.smallestBlock(box, stock, '200x100x30\n70 x 50 x 12, 45 x 65 x 11; rubbish').size) === '[65,45,11]', 'smallest block that holds it, laid the other way round');
ok(C.smallestBlock(box, stock, '50x50x50').size === null && C.smallestBlock(box, stock, 'abc').read === 0, 'none fits / none read');

// 3D roughing: a boss on a base, stock with 3 mm under it
const R3 = await import(DEV + 'cam-rough3d.js');
const boxMesh = (x0a, y0a, z0a, x1, y1, z1) => { const p = [[x0a, y0a, z0a], [x1, y0a, z0a], [x1, y1, z0a], [x0a, y1, z0a], [x0a, y0a, z1], [x1, y0a, z1], [x1, y1, z1], [x0a, y1, z1]]; const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]; return { positions: Float32Array.from(p.flat()), indices: Uint32Array.from(f.flat()), triFace: f.map(() => 0) }; };
const model = { stock: { kind: 'box', min: [-40, -40, -3], max: [60, 60, 11] }, mesh: boxMesh(0, 0, 0, 20, 20, 10), faces: [], isFloor: () => false };
const tool = T.newTool('flat', { id: 't6', d: 6, fluteLen: 20 });
const free = new R3.RoughGrid(model, tool, { cell: 0.5, bottom: 0 }), banded = new R3.RoughGrid(model, tool, { cell: 0.5, bottom: 0, keep: 12 });
ok(free.allowed(free.ix(-35), free.iy(-35), 0) && !banded.allowed(banded.ix(-35), banded.iy(-35), 0), 'the far corner is left alone');
ok(banded.allowed(banded.ix(-6), banded.iy(10), 0) && !banded.allowed(banded.ix(-12), banded.iy(10), 0), 'the tool centre stays within keep - R of the part');
ok(banded.keptArea > 6000 && banded.keptArea < 100 * 100 - 20 * 20, 'kept area: ' + banded.keptArea);
// after the program the middle must still hang on the sheet by full-height tabs: flood fill the simulated stock from the middle
const held = (sim, model) => {
  const { nx, ny, z } = sim, solid = (k) => z[k] > model.stock.min[2] + 0.9;
  const [ox, oy] = sim.centre(0, 0);
  const s0 = Math.round(((model.stock.min[1] + model.stock.max[1]) / 2 - oy) / sim.cell) * nx + Math.round(((model.stock.min[0] + model.stock.max[0]) / 2 - ox) / sim.cell);
  if (!solid(s0)) return false;
  const seen = new Set([s0]), q = [s0];
  while (q.length) {
    const k = q.pop(), i = k % nx, j = (k / nx) | 0;
    if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) return true;
    for (const m of [k - 1, k + 1, k - nx, k + nx]) if (!seen.has(m) && solid(m)) { seen.add(m); q.push(m); }
  }
  return false;
};
for (const params of [{}, { leave: 0.4, finish: true }, { stepdown: 0.8, rampAngle: 1 }, { grooveWidth: 1.5 }, { tabs: 1 }, { breakthrough: 0 }, { breakthrough: 3, leave: 0.5 }]) {
  const r = run({ middle: 'keep', ...params });
  ok(held(r.sim, r.model), 'the middle is still held: ' + JSON.stringify(params));
}
const saved = C.newStudy();
saved.ops = [C.newOp('pocket', { id: 'p', params: { middle: 'keep', tabs: 5 } })];
const back = C.readStudy(JSON.parse(JSON.stringify(saved))).ops[0].params;
ok(back.middle === 'keep' && back.tabs === 5, 'the setting is kept in the part file');
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
