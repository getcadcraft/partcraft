#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-rough-even.mjs — 3D roughing with an even tool load (MW.1804: cam-adaptive regionPasses, cam-rough3d clearing 'even').
 *   Rows unchanged (stored result); curved passes; helix into a pocket; a slot narrower than the tool; never under the exact
 *   drop cutter; no gouge or rapid through stock; the engagement on a deep level; the stair left on a slope; a second roughing;
 *   the file version; the settings kept and copied.
 *   node tools/partcraft-test/test-rough-even.mjs [--time]   (--time also times a 100 mm and a 200 mm part)
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { domeBlock, pocketBlock, solidOf } from './rough-even-shapes.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.join(HERE, '../../public_html/assets/apps/partcraft/dev/');
const hyp = Math.hypot;
let failed = 0, passed = 0;
const ok = (c, what) => { if (c) passed++; else failed++; console.log((c ? 'ok   ' : 'FAIL ') + what); };

(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const C = await import(DEV + 'cam.js'), CP = await import(DEV + 'cam-paths.js'), CS = await import(DEV + 'cam-sim.js'), T = await import(DEV + 'cam-tools.js');
const CF = await import(DEV + 'cam-finish.js'), P = await import(DEV + 'part.js'), CO = await import(DEV + 'cam-copy.js'), PO = await import(DEV + 'cam-post.js');

const tool = T.newTool('flat', { id: 'em6', number: 1, d: 6, flutes: 3, fluteLen: 20 });
const setup = C.newSetup(); setup.axis = '+z'; setup.origin = 'model-origin'; Object.assign(setup.stock, { side: 2, top: 1, bottom: 0 });
const studyOf = (ops, tl = tool) => C.readStudy(JSON.parse(JSON.stringify({ version: 1, setup, tools: [tl], ops, posts: [] })));
const rough = (params, id = 'r1') => C.newOp('rough3d', { id, tool: 'em6', params: { stepdown: 4, ...params } });
const run = (regen, ops, tl = tool) => {
  const study = studyOf(ops, tl), model = C.machineModel(regen, study.setup), sim = new CS.Sim(model, { cell: 0.25 });
  const t0 = Date.now(), prog = CP.generateProgram(study, regen, { sim, model });
  return { study, model, sim, prog, ph: prog.paths[0], ms: Date.now() - t0 };
};
const hash = (moves) => crypto.createHash('sha256').update(JSON.stringify(moves)).digest('hex');
const feeds = (ph) => { const out = []; let prev = null; for (const m of ph.moves) { if (m.k === 'feed' && prev) out.push([prev, m]); prev = m; } return out; };
const EVEN = { clearing: 'even' };

// ---- Rows: the program of the build before MW.1804
for (const [name, regen, was] of [['dome', domeBlock(), 'd0fbf0e1b8301ac32f473550c9e68aedf313511093b6ca1ded88bf780c33556b'], ['pocket', pocketBlock(), '98b2854d9a34a1142ee0876519958123bffedb47ccbf8357e05e15202b72a447']]) {
  ok(hash(run(regen, [rough({})]).ph.moves) === was && hash(run(regen, [rough({ clearing: 'rows' })]).ph.moves) === was, `${name}: with Rows the program is the stored one`);
}

/** Never under the exact drop cutter of the real tool + leave, along every feed. */
function lowest(model, ph, tl = tool) {
  const dr = new CF.Dropper(model, tl, { leave: 0.5 });
  let worst = Infinity;
  for (const [a, b] of feeds(ph)) {
    const m = Math.max(1, Math.ceil(hyp(b.p[0] - a.p[0], b.p[1] - a.p[1]) / 0.4));
    for (let k = 0; k <= m; k++) {
      const x = a.p[0] + ((b.p[0] - a.p[0]) * k) / m, y = a.p[1] + ((b.p[1] - a.p[1]) * k) / m, z = a.p[2] + ((b.p[2] - a.p[2]) * k) / m;
      const tip = dr.tip(x, y);
      if (tip > -Infinity) worst = Math.min(worst, z - tip);
    }
  }
  return worst;
}

// ---- the dome
const D = run(domeBlock(), [rough(EVEN)]);
{
  const { ph, model, sim } = D, i = ph.info;
  ok(!ph.error && ph.moves.length > 200 && i.levels >= 2 && i.fineLevels >= 2, `dome: ${ph.error || `${ph.moves.length} moves, ${i.levels} deep levels of ${i.deepStep} mm, ${i.fineLevels} small levels of ${i.fineStep} mm, width ${i.evenWidth.toFixed(2)} mm`} in ${D.ms} ms; warnings: ${ph.warnings.join(' | ')}`);
  ok(Math.abs(i.deepStep - 12) < 1e-9 && Math.abs(i.fineStep - 3) < 1e-9 && Math.abs(i.evenWidth - 0.9) < 1e-9, 'the defaults: deep step 2 × D = 12, fine step a quarter, width 0.15 × D');
  const w = lowest(model, ph);
  ok(w > -1e-6, `dome: no cutting point under the exact drop cutter + 0.5 (closest ${w.toFixed(4)} mm above)`);
  ok(ph.sim.gouges === 0 && ph.sim.rapidCuts === 0, `dome: no gouge, no rapid through stock (${ph.sim.gouges}, ${ph.sim.rapidCuts})`);
  // what is left on the slope of the dome, against the part (only where the slope is 45° or less)
  const dev = sim.deviation();
  let worst = 0, n = 0;
  for (let j = 0; j < sim.ny; j++) for (let ii = 0; ii < sim.nx; ii++) {
    const [x, y] = sim.centre(ii, j), r = hyp(x - 20, y - 20);
    if (r > 16 * Math.SQRT1_2 - 0.5 || r < 0.5) continue;
    worst = Math.max(worst, dev[j * sim.nx + ii]); n++;
  }
  const bound = i.fineStep + 0.5 + 2 * ph.info.wallExtra;
  ok(n > 1000 && worst <= bound, `dome: stock left on the slope at most ${worst.toFixed(2)} mm (fine step ${i.fineStep} + leave 0.5 + grid ${(2 * ph.info.wallExtra).toFixed(2)} = ${bound.toFixed(2)})`);
  const curved = feeds(ph).filter(([a, b]) => Math.abs(a.p[2] - b.p[2]) < 1e-9 && Math.abs(a.p[0] - b.p[0]) > 1e-6 && Math.abs(a.p[1] - b.p[1]) > 1e-6).length;
  ok(curved > 0.6 * feeds(ph).length, `dome: curved passes (${curved} of ${feeds(ph).length} feeds run across both axes)`);
  const code = PO.post(D.prog, { post: 'grbl', name: 'Dome' });
  const text = typeof code === 'string' ? code : code.text;
  ok(/G1/.test(text) && !/NaN|undefined/.test(text), `dome: posted as G-code (${text.split('\n').length} lines)`);
  const again = run(domeBlock(), [rough(EVEN)]);
  ok(hash(again.ph.moves) === hash(ph.moves), 'dome: the same job gives the same program');
}

// ---- the engagement on the deepest level
{
  const { ph, model } = D, R = 3, w = ph.info.evenWidth, st = model.stock;
  const z = Math.min(...feeds(ph).map(([, b]) => +b.p[2].toFixed(6)));
  const zDeep = st.max[2] - (st.max[2] - z) / ph.info.levels;   // the first deep level
  const h = R / 20, x0 = st.min[0] - 2 * R, y0 = st.min[1] - 2 * R, nx = Math.ceil((st.max[0] + 2 * R - x0) / h), ny = Math.ceil((st.max[1] + 2 * R - y0) / h);
  const mat = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * h, y = y0 + j * h; mat[j * nx + i] = x >= st.min[0] && x <= st.max[0] && y >= st.min[1] && y <= st.max[1] ? 1 : 0; }
  const clear = (px, py) => { for (let j = Math.max(0, Math.floor((py - R - y0) / h)); j <= Math.min(ny - 1, Math.ceil((py + R - y0) / h)); j++) for (let i = Math.max(0, Math.floor((px - R - x0) / h)); i <= Math.min(nx - 1, Math.ceil((px + R - x0) / h)); i++) if ((x0 + i * h - px) ** 2 + (y0 + j * h - py) ** 2 <= R * R) mat[j * nx + i] = 0; };
  const rim = Array.from({ length: 180 }, (_, k) => [Math.cos((k * Math.PI) / 90) * (R - 0.05 * h), Math.sin((k * Math.PI) / 90) * (R - 0.05 * h)]);
  const angles = [];
  for (const [a, b] of feeds(ph)) {
    if (Math.abs(a.p[2] - zDeep) > 1e-6 || Math.abs(b.p[2] - zDeep) > 1e-6) continue;
    const L = hyp(b.p[0] - a.p[0], b.p[1] - a.p[1]), n = Math.max(1, Math.ceil(L / h));
    for (let k = 1; k <= n; k++) {
      const x = a.p[0] + ((b.p[0] - a.p[0]) * k) / n, y = a.p[1] + ((b.p[1] - a.p[1]) * k) / n;
      let m = 0;
      for (const [cx, cy] of rim) { const i = Math.round((x + cx - x0) / h), j = Math.round((y + cy - y0) / h); if (i >= 0 && j >= 0 && i < nx && j < ny && mat[j * nx + i]) m++; }
      if (m) angles.push(2 * m);
      clear(x, y);
    }
  }
  angles.sort((p, q) => p - q);
  const widthOf = (deg) => R * (1 - Math.cos((Math.min(180, deg) * Math.PI) / 180));
  const at = (f) => widthOf(angles[Math.floor(f * (angles.length - 1))]);
  ok(angles.length > 500 && at(0.5) <= 1.3 * w && at(0.98) <= 2 * w, `dome, deep level ${zDeep}: ${angles.length} cutting steps; width cut: half ≤ ${at(0.5).toFixed(2)}, 98 % ≤ ${at(0.98).toFixed(2)}, largest ${at(1).toFixed(2)} mm (asked ${w.toFixed(2)})`);
}

// ---- a second roughing cuts only the rest
{
  const two = run(domeBlock(), [rough(EVEN), rough(EVEN, 'r2')]).prog.paths;
  ok((two[1].info.cutLength || 0) < 0.1 * two[0].info.cutLength && two[1].sim.gouges === 0 && two[1].sim.rapidCuts === 0, `a second even-load roughing cuts ${(two[1].info.cutLength || 0).toFixed(0)} mm against ${two[0].info.cutLength.toFixed(0)} mm`);
  const after = run(domeBlock(), [rough({ stepdown: 6 }), rough(EVEN, 'r2')]).prog.paths;
  ok(after[1].sim.removed < 0.35 * two[0].sim.removed && after[1].sim.rapidCuts === 0, `after Rows, even load cuts only the rest (removes ${after[1].sim.removed.toFixed(0)} against ${two[0].sim.removed.toFixed(0)} mm³ on full stock)`);
}

// ---- a pocket (closed in: a helix) and a slot narrower than the tool
{
  const E = run(pocketBlock(), [rough({ ...EVEN, deepStep: 4 })]);
  const { ph } = E;
  ok(!ph.error && ph.moves.some((m) => m.k === 'arc'), `pocket: a helix goes down into it (${ph.moves.filter((m) => m.k === 'arc').length} arcs) ${ph.error || ''}`);
  ok(ph.warnings.some((s) => /narrower than the tool/i.test(s)), `slot 4 mm wide, tool 6 mm: said (${ph.warnings.join(' | ')})`);
  const w = lowest(E.model, ph);
  ok(w > -1e-6 && ph.sim.gouges === 0 && ph.sim.rapidCuts === 0, `pocket: never under the drop cutter (${w.toFixed(4)}), gouges ${ph.sim.gouges}, rapids in stock ${ph.sim.rapidCuts}`);
  let left = 0;
  for (let j = 0; j < E.sim.ny; j++) for (let i = 0; i < E.sim.nx; i++) { const [x, y] = E.sim.centre(i, j); if (x > 11 && x < 21 && y > 12 && y < 18) left = Math.max(left, E.sim.deviation()[j * E.sim.nx + i]); if (left > 3) break; }
  ok(left <= 0.5 + ph.info.fineStep + 0.01, `pocket floor: within the fine step of the leave (${left.toFixed(3)} mm left; no flat faces to add a level at)`);
  // a slot a little wider than the tool and its leave: rows, and said
  const N = run(solidOf((x, y) => (x > 16 && x < 24.8 && y > 5 && y < 25 ? 4 : 12), 40, 30, 200, 60), [rough({ ...EVEN, deepStep: 4 })]);
  ok(!N.ph.error && N.ph.sim.gouges === 0 && N.ph.sim.rapidCuts === 0, `a slot just wider than the tool: ${N.ph.error || N.ph.warnings.join(' | ') || 'cut in curved passes'}`);
}

// ---- keep-beyond, ball and bull-nose tools, flute length
{
  const k = run(domeBlock(), [rough({ ...EVEN, keepBeyond: 9 })]);
  ok(!k.ph.error && k.ph.sim.gouges === 0 && k.ph.sim.rapidCuts === 0 && k.ph.info.kept !== 0, `keep beyond 9 mm with even load: no gouge, no rapid in stock ${k.ph.error || ''}`);
  const ball = T.newTool('ball', { id: 'em6', number: 1, d: 6, flutes: 2, fluteLen: 18 });
  const b = run(domeBlock(), [rough(EVEN)], ball);
  ok(!b.ph.error && lowest(b.model, b.ph, ball) > -1e-6 && b.ph.sim.gouges === 0 && b.ph.sim.rapidCuts === 0, `ball end mill: no gouge, no rapid in stock ${b.ph.error || ''} ${b.ph.sim?.gouges} ${b.ph.sim?.rapidCuts} ${b.ph.error ? '' : lowest(b.model, b.ph, ball)}`);
  const short = T.newTool('flat', { id: 'em6', number: 1, d: 6, flutes: 3, fluteLen: 5 });
  const s = run(domeBlock(), [rough({ ...EVEN, deepStep: 12 })], short);
  ok(s.ph.warnings.some((m) => /flute/i.test(m) && /12|9/.test(m)), `a flute shorter than the step is said (${s.ph.warnings.join(' | ')})`);
}

// ---- a tilted operation and a two-sided job: the same work frames as with rows
{
  const clean = (paths) => paths.every((q) => !q.error && q.moves.length > 20 && (!q.sim || (q.sim.gouges === 0 && q.sim.rapidCuts === 0)));
  const t1 = run(domeBlock(), [C.newOp('rough3d', { id: 'r1', tool: 'em6', orient: { tilt: 25, turn: 0 }, params: { ...EVEN } })]).prog.paths;
  ok(clean(t1), `a tilted operation with even load: ${t1[0].error || `${t1[0].moves.length} moves, ${t1[0].sim ? t1[0].sim.gouges + ' gouges' : 'no simulation for a leaning tool'}`}`);
  const two = C.readStudy(JSON.parse(JSON.stringify({ version: 1, setup: { ...setup, sides: { about: 'x', split: null, overlap: 1 } }, tools: [tool], ops: [rough(EVEN), { ...rough(EVEN, 'r2'), side: 'b' }], posts: [] })));
  const regen = domeBlock(), model = C.machineModel(regen, two.setup);
  const paths = CP.generateProgram(two, regen, { sim: new CS.Sim(model, { cell: 0.25 }), model }).paths;
  ok(paths.length === 2 && paths.every((q) => !q.error && (!q.sim || (q.sim.gouges === 0 && q.sim.rapidCuts === 0))) && paths[0].moves.length > 20, `two sides with even load: ${paths.map((q) => q.error || `${q.moves.length} moves, ${q.sim ? q.sim.gouges + ' gouges, ' + q.sim.rapidCuts + ' rapids' : 'no simulation'}`).join(' / ')}`);
}

// ---- kept with the part, copied, and the file version
{
  const s = studyOf([rough({ ...EVEN, evenWidth: 0.2, deepStep: 8, fineStep: 2 }), rough({ deepStep: 8 }, 'r2')]);
  const [a, b] = s.ops;
  ok(a.params.clearing === 'even' && a.params.evenWidth === 0.2 && a.params.deepStep === 8 && a.params.fineStep === 2 && !('clearing' in b.params) && !('deepStep' in b.params), 'the settings are kept, and written only for Even load');
  ok(JSON.stringify(C.readStudy(JSON.parse(JSON.stringify(s))).ops) === JSON.stringify(s.ops), 'read again: the same operations');
  const part = P.newPart('x');
  const v0 = P.fileVersion({ ...part, studies: { manufacture: { ops: [b] } } }), v1 = P.fileVersion({ ...part, studies: { manufacture: { ops: [a] } } });
  ok(v1 === P.VERSION && v0 < v1, `file version ${v1} with Even load, ${v0} without`);
  const to = rough({}, 'r3');
  CO.copySettings(a, to, {});
  ok(to.params.clearing === 'even' && to.params.fineStep === 2, 'Copy settings takes them');
}

if (process.argv.includes('--time')) {
  for (const [size, n] of [[100, 100], [200, 160]]) {
    const R0 = size * 0.36, H = 14;
    const m = solidOf((x, y) => { const r2 = (x - size / 2) ** 2 + (y - size / 2) ** 2; return 8 + Math.max(0, Math.sqrt(Math.max(0, R0 * R0 - r2)) - (R0 - H)); }, size, size, n);
    const r = run(m, [rough(EVEN)]);
    console.log(`time ${size} mm: ${r.ms} ms, ${r.ph.moves.length} moves, cell ${r.ph.info.cell?.toFixed(3)}, gouges ${r.ph.sim?.gouges}, rapids in stock ${r.ph.sim?.rapidCuts}, ${r.ph.error || ''}`);
  }
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
