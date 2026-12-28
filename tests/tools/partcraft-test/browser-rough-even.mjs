#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-rough-even.mjs — 0.16 MW.1804 at /lab/partcraft, by clicks: 3D roughing with Clearing "Even load" on a plate with a
 * dome, a pocket and a narrow slot: curved passes, a helix into the pocket, the slot said, the stock left, a second roughing,
 * Rows back to the same program, the posted G-code, save and reopen.
 *   tools/gpu-remote/run.sh --lab --session mw1804 -- tools/partcraft-test/browser-rough-even.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js');
const P = await import(DEV + 'part.js');

const front = { kind: 'base', name: 'front' }, top = { kind: 'base', name: 'top' };
/** A plate 72 × 40 × 6, a dome (radius 16, 10 high) on the left, a block 36 wide beside it with a pocket 16 × 18 and a slot 4 wide, 6 deep. */
function model() {
  const part = P.newPart('Dome');
  const add2 = (plane, draw, depth) => { const sk = S.newSketch(); draw(sk); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, op: 'add' }); };
  add2(top, (sk) => S.addRect(sk, [-36, -20], [36, 20]), 6);
  // the block with the pocket and the slot: walls left round them
  add2(top, (sk) => { S.addRect(sk, [2, -16], [34, 16]); S.addRect(sk, [6, -9], [22, 9]); S.addRect(sk, [26, -9], [30, 9]); }, 14);
  const sk = S.newSketch();
  const ax = S.addLine(sk, [-18, -10], [-18, 40], { construction: true });
  const c = [-18, 0];   // centre of the sphere, on the axis at z = 0 of the front plane
  const a = S.addLine(sk, [-18, 6], [-18 + Math.sqrt(16 * 16 - 6 * 6), 6]);
  const arc = S.addArc(sk, c, a.p2, [-18, 16]);
  S.addLine(sk, arc.e, a.p1);
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  P.addFeature(part, 'revolve', { sketch: s.id, axis: ax.id, op: 'add', angle: 360 });
  return part;
}

export async function run(h) {
  const { page, ok, pc, built, tool, shot } = h;
  const open = async (part) => {
    await pc((t) => window.partcraft.openText(t, 'T.partcraft.json'), typeof part === 'string' ? part : JSON.stringify(part));
    await built();
    const errs = await pc(() => [...window.partcraft.regen.results.values()].filter((r) => r.status === 'error').map((r) => r.message));
    if (errs.length) ok(false, 'the part builds: ' + errs.join(' '));
  };
  const job = async () => {
    await page.selectOption('[data-workspace]', 'manufacture');
    if (!(await pc(() => !!window.partcraft.part.studies?.manufacture))) { await page.click('[data-mnew]'); await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture); }
    await page.click('[data-mtab="ops"]');
    await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); });
  };
  const ready = () => page.evaluate(async () => { const m = await import('/assets/apps/partcraft/dev/ws-manufacture.js'); const s = m._state; return !s.busy && !!s.result && s.result.paths.length === window.partcraft.part.studies.manufacture.ops.length; });
  const waitResult = async () => { await page.waitForTimeout(1500); for (let k = 0; k < 200; k++) { if (await ready()) { await page.waitForTimeout(600); if (await ready()) return; } await page.waitForTimeout(500); } throw new Error('no toolpaths'); };
  const simulate = async () => { const t0 = Date.now(); await tool('manufacture-simulate'); await waitResult(); console.log(`       (worked out in ${((Date.now() - t0) / 1000).toFixed(1)} s)`); };
  const paths = () => page.evaluate(async () => {
    const m = await import('/assets/apps/partcraft/dev/ws-manufacture.js');
    return m._state.result.paths.map((p) => {
      let prev = null, curved = 0, feeds = 0, sum = 0, minZ = Infinity;
      for (const mv of p.moves) {
        if (mv.k === 'feed' && prev) { feeds++; if (Math.abs(mv.p[0] - prev[0]) > 1e-6 && Math.abs(mv.p[1] - prev[1]) > 1e-6 && Math.abs(mv.p[2] - prev[2]) < 1e-9) curved++; }
        if (mv.k !== 'rapid') minZ = Math.min(minZ, mv.p[2]);
        prev = mv.p; sum += mv.p[0] + mv.p[1] + mv.p[2];
      }
      return { error: p.error, moves: p.moves.length, feeds, curved, sum, minZ, info: p.info, warnings: p.warnings, sim: p.sim, arcs: p.moves.filter((x) => x.k === 'arc').length };
    });
  });
  const param = async (k, v) => { await page.fill(`[data-mparam="${k}"]`, String(v)); await page.press(`[data-mparam="${k}"]`, 'Tab'); await page.waitForTimeout(250); };
  const choice = async (k, v) => { await page.selectOption(`[data-mparam="${k}"]`, v); await page.waitForTimeout(250); };
  const useTool = async (id) => { await page.locator(`select:has(option[value="${id}"])`).first().selectOption(id); await page.waitForTimeout(250); };
  const addOp = async () => { const n = await pc(() => window.partcraft.part.studies.manufacture.ops.length); if (!(await page.isVisible('[data-madding]'))) await tool('manufacture-more'); await page.click('[data-madd="rough3d"]'); await page.waitForFunction((n) => window.partcraft.part.studies.manufacture.ops.length === n + 1, n); };
  const lastOp = () => pc(() => window.partcraft.part.studies.manufacture.ops.at(-1));
  const text = () => page.evaluate(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  const version = () => page.evaluate(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return [P.fileVersion(window.partcraft.part), P.VERSION]; });
  const look = async (name, view = 'iso') => { await page.check('[data-mshowstock]').catch(() => {}); await pc((v0) => { const v = window.partcraft.view; v.view(v0); v.fit(); }, view); await page.waitForTimeout(900); await shot(name); };

  await pc(() => window.partcraft.exactReady());
  console.log('\n== MW.1804: Rows first');
  await open(model());
  await job();
  await addOp();
  await useTool('em6');
  ok(await page.isVisible('[data-mparam="clearing"]') && !(await page.isVisible('[data-mparam="deepStep"]')), '3D rough has Clearing; Rows shows no Deep step');
  await simulate();
  const rows = (await paths())[0];
  const rowsV = (await version())[0];
  ok(!rows.error && rows.moves > 50 && !('clearing' in (await lastOp()).params), `Rows: ${rows.moves} moves, ${rows.curved} of ${rows.feeds} feeds curved, file version ${rowsV}`);

  console.log('\n== Even load');
  await choice('clearing', 'even');
  ok(await page.isVisible('[data-mparam="evenWidth"]') && await page.isVisible('[data-mparam="deepStep"]') && await page.isVisible('[data-mparam="fineStep"]') && !(await page.isVisible('[data-mparam="stepdown"]')), 'Cutting width, Deep step and Fine step are shown, Step-down is not');
  ok((await page.textContent('body')).includes('Each deep step is cleared in curved passes'), 'the note says what Even load does');
  await param('deepStep', 8);
  await param('fineStep', 2);
  await simulate();
  let st = (await paths())[0];
  ok(!st.error && st.info.levels >= 2 && st.info.fineLevels >= 3 && st.curved > 0.5 * st.feeds, `Even load: ${st.moves} moves, ${st.info?.levels} deep and ${st.info?.fineLevels} fine levels, ${st.curved} of ${st.feeds} feeds curved ${st.error || ''}`);
  ok(st.arcs > 0, `a helix goes down into the pocket (${st.arcs} arcs)`);
  ok(st.sim && st.sim.gouges === 0 && st.sim.rapidCuts === 0, `the simulation: ${st.sim?.gouges} gouges, ${st.sim?.rapidCuts} rapids through stock`);
  ok(st.warnings.some((w) => /narrower than the tool/.test(w)) && (await page.textContent('body')).includes('narrower than the tool'), 'the 4 mm slot is said: ' + st.warnings.join(' | '));
  ok((await version())[0] === (await version())[1] && (await version())[0] > rowsV, `the file is saved as version ${(await version())[0]} with Even load`);
  await look('mw1804-1-even');
  await look('mw1804-2-even-top', 'top');

  console.log('\n== the stock left (Sim.deviation) and the posted G-code, from the same job');
  const more = await page.evaluate(async () => {
    const base = '/assets/apps/partcraft/dev/';
    const [C, CP, CS, PO] = await Promise.all(['cam.js', 'cam-paths.js', 'cam-sim.js', 'cam-post.js'].map((f) => import(base + f)));
    const study = C.readStudy(JSON.parse(JSON.stringify(window.partcraft.part.studies.manufacture)));
    const model = C.machineModel(window.partcraft.regen, study.setup), sim = new CS.Sim(model, { cell: 0.25 });
    const prog = CP.generateProgram(study, window.partcraft.regen, { sim, model });
    const dev = sim.deviation(), st = model.stock, cx = st.min[0] + study.setup.stock.side + 18, cy = (st.min[1] + st.max[1]) / 2;
    let worst = 0, n = 0;
    for (let j = 0; j < sim.ny; j++) for (let i = 0; i < sim.nx; i++) {
      const [x, y] = sim.centre(i, j), r = Math.hypot(x - cx, y - cy);
      if (r > 1 && r < 11) { worst = Math.max(worst, dev[j * sim.nx + i]); n++; }
    }
    const code = PO.post(prog, { post: 'grbl', name: 'Dome' }), text = typeof code === 'string' ? code : code.text;
    const zs = [...text.matchAll(/^G[123][^\n(]*?Z(-?[\d.]+)/gm)].map((m) => +m[1]);
    const cut = prog.paths[0].moves.filter((m) => m.k !== 'rapid').map((m) => m.p[2]);
    return { worst, n, bound: 2 + 0.5 + 2 * prog.paths[0].info.wallExtra, lines: text.split('\n').length, bad: /NaN|undefined/.test(text), lowG: Math.min(...zs), lowPath: Math.min(...cut) };
  });
  ok(more.n > 1000 && more.worst <= more.bound, `stair left on the dome: at most ${more.worst.toFixed(2)} mm (fine step 2 + leave 0.5 + grid = ${more.bound.toFixed(2)})`);
  ok(more.lines > 100 && !more.bad && more.lowG >= more.lowPath - 1e-3, `G-code: ${more.lines} lines, lowest feed Z ${more.lowG} (path ${more.lowPath.toFixed(3)})`);

  console.log('\n== save and reopen');
  const saved = await text(), before = st;
  await open(P.toJSON(P.newPart('Other')));
  await open(saved);
  await job();
  await simulate();
  st = (await paths())[0];
  ok(!st.error && st.moves === before.moves && Math.abs(st.sum - before.sum) < 0.01, `reopened: the same program (${st.moves} moves, was ${before.moves})`);

  console.log('\n== a second roughing cuts only the rest');
  await addOp();
  await useTool('em6');
  await choice('clearing', 'even');
  await param('deepStep', 8);
  await param('fineStep', 2);
  await simulate();
  const two = await paths();
  ok(!two[1].error && (two[1].info.cutLength || 0) < 0.15 * two[0].info.cutLength && two[1].sim.rapidCuts === 0 && two[1].sim.gouges === 0, `the second cuts ${(two[1].info.cutLength || 0).toFixed(0)} mm against ${two[0].info.cutLength.toFixed(0)} mm ${two[1].error || ''}`);

  console.log('\n== back to Rows');
  await open(model());
  await open(saved);
  await job();
  await page.locator('[data-mop]').first().click();
  await choice('clearing', 'rows');
  await simulate();
  st = (await paths())[0];
  ok(!st.error && st.moves === rows.moves && Math.abs(st.sum - rows.sum) < 0.01 && !('clearing' in (await lastOp()).params) && !('deepStep' in (await lastOp()).params), `Rows again: the first program (${st.moves} moves, was ${rows.moves}, sum ${(st.sum - rows.sum).toFixed(3)} apart); nothing of Even load kept: ${JSON.stringify((await lastOp()).params)}`);

  await page.selectOption('[data-workspace]', 'design');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
