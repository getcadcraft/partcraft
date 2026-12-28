#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cam-waterline.mjs — 0.16 MW.1769 at /lab/partcraft, by clicks: Waterline finishing on a block with a drafted boss and
 * a pocket with upright walls (Step, then Ramp), on a dome with a 30° slope limit, on two bosses that become one lower down
 * (the note counts the fallback), and save and reopen.
 *   tools/gpu-remote/run.sh --lab --session mw1769 -- tools/partcraft-test/browser-cam-waterline.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js');
const P = await import(DEV + 'part.js');

const front = { kind: 'base', name: 'front' }, top = { kind: 'base', name: 'top' };
const add2 = (part, plane, draw, depth) => { const sk = S.newSketch(); draw(sk); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth, op: 'add' }); };
/** A plate 80 × 50 × 4, a tapered boss (radius 9 → 6, to height 14) on the left and a frame round a pocket with upright walls on the right. */
function block() {
  const part = P.newPart('Walls');
  add2(part, top, (sk) => S.addRect(sk, [-40, -25], [40, 25]), 4);
  add2(part, top, (sk) => { S.addRect(sk, [4, -17], [32, 17]); S.addRect(sk, [8, -13], [28, 13]); }, 12);
  const sk = S.newSketch();
  const ax = S.addLine(sk, [-18, -10], [-18, 40], { construction: true });
  const a = S.addLine(sk, [-18, 4], [-9, 4]), b = S.addLine(sk, a.p2, [-12, 14]), c = S.addLine(sk, b.p2, [-18, 14]);
  S.addLine(sk, c.p2, a.p1);
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  P.addFeature(part, 'revolve', { sketch: s.id, axis: ax.id, op: 'add', angle: 360 });
  return part;
}
/** A plate Ø60 × 4 with a dome of radius 20 on it. */
function dome() {
  const part = P.newPart('Dome'), sk = S.newSketch();
  const ax = S.addLine(sk, [0, -10], [0, 60], { construction: true });
  const a = S.addLine(sk, [0, 0], [30, 0]), b = S.addLine(sk, a.p2, [30, 4]), c = S.addLine(sk, b.p2, [20, 4]);
  const arc = S.addArc(sk, [0, 4], c.p2, [0, 24]);
  S.addLine(sk, arc.e, a.p1);
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  P.addFeature(part, 'revolve', { sketch: s.id, axis: ax.id, op: 'add', angle: 360 });
  return part;
}
/** Two bosses of height 12 with a lower web of height 6 between them: two walls above it, one below. */
function two() {
  const part = P.newPart('TwoBosses');
  add2(part, top, (sk) => S.addRect(sk, [-30, -18], [30, 18]), 4);
  add2(part, top, (sk) => S.addRect(sk, [-16, -5], [-6, 5]), 12);
  add2(part, top, (sk) => S.addRect(sk, [6, -5], [16, 5]), 12);
  add2(part, top, (sk) => S.addRect(sk, [-6, -5], [6, 5]), 8);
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
      let chains = 0, cur = false, pos = null, sum = 0;
      for (const mv of p.moves) {
        const plunge = mv.k === 'feed' && pos && Math.hypot(mv.p[0] - pos[0], mv.p[1] - pos[1]) < 1e-9 && mv.p[2] < pos[2];
        if (mv.k === 'rapid' || plunge) cur = false; else { if (!cur) chains++; cur = true; }
        pos = mv.p; sum += mv.p[0] + mv.p[1] + mv.p[2];
      }
      return { error: p.error, moves: p.moves.length, chains, sum, info: p.info, warnings: p.warnings, gouges: p.sim ? p.sim.gouges : null, arcs: p.moves.filter((x) => x.k === 'arc').length, zmax: Math.max(...p.moves.filter((x) => x.k !== 'rapid' && x.k !== 'cycle').map((x) => x.p[2])) };
    });
  });
  const param = async (k, v) => { await page.fill(`[data-mparam="${k}"]`, String(v)); await page.press(`[data-mparam="${k}"]`, 'Tab'); await page.waitForTimeout(250); };
  const choice = async (k, v) => { await page.selectOption(`[data-mparam="${k}"]`, v); await page.waitForTimeout(250); };
  const useTool = async (id) => { await page.locator(`select:has(option[value="${id}"])`).first().selectOption(id); await page.waitForTimeout(250); };
  const addOp = async () => { const n = await pc(() => window.partcraft.part.studies.manufacture.ops.length); await tool('manufacture-waterline'); await page.waitForFunction((n) => window.partcraft.part.studies.manufacture.ops.length === n + 1, n); };
  const lastOp = () => pc(() => window.partcraft.part.studies.manufacture.ops.at(-1));
  const text = () => page.evaluate(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });   // toJSON gives the file's text
  const look = async (name, view = 'iso') => { await page.check('[data-mshowstock]').catch(() => {}); await pc((v0) => { const v = window.partcraft.view; v.view(v0); v.fit(); }, view); await page.waitForTimeout(900); await shot(name); };

  await pc(() => window.partcraft.exactReady());
  console.log('\n== MW.1769 (a): drafted boss and upright pocket, Step');
  await open(block());
  await job();
  ok(await page.isVisible('.pc-tools [data-cmd="manufacture-waterline"]'), 'the toolbar has Waterline');
  await addOp();
  ok((await lastOp()).tool === 'bm6', 'Waterline added with the ball end mill chosen for it');
  ok(!(await page.isVisible('[data-mpick]')), 'nothing to pick');
  await useTool('em6');
  await param('stepdown', 2);
  await simulate();
  let st = await paths();
  ok(!st[0].error && st[0].info.walls >= 3 && st[0].info.fallbacks === 0 && st[0].arcs > 4, `Step: ${st[0].info?.walls} walls, ${st[0].info?.loops} loops at ${st[0].info?.levels} heights, ${st[0].moves} moves, ${st[0].arcs} arcs ${st[0].error || ''}`);
  ok(st[0].gouges === 0, `the simulation shows no gouge (${st[0].gouges})`);
  await look('mw1769-1-step');
  await look('mw1769-1-step-top', 'top');
  const stepChains = st[0].chains;

  console.log('\n== MW.1769 (b): Ramp');
  await choice('between', 'ramp');
  await simulate();
  st = await paths();
  ok(!st[0].error && st[0].chains < stepChains && st[0].gouges === 0, `Ramp: ${st[0].chains} unbroken paths (Step had ${stepChains}) for ${st[0].info?.walls} walls, ${st[0].info?.fallbacks} pair(s) as steps, ${st[0].gouges} gouges ${st[0].error || ''}`);
  await look('mw1769-2-ramp');
  const saved = await text(), before = st;
  const ver = await page.evaluate(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.fileVersion(window.partcraft.part); });
  ok(ver === 263, `the file is saved as version ${ver}`);

  console.log('\n== MW.1769 (e): save and reopen');
  await open(dome());
  await open(saved);
  await job();
  await simulate();
  st = await paths();
  ok(st.length === 1 && !st[0].error && st[0].moves === before[0].moves && Math.abs(st[0].sum - before[0].sum) < 0.01, `reopened: the same toolpath (${st[0].moves} moves, was ${before[0].moves})`);

  console.log('\n== MW.1769 (c): a dome, slope limit 30');
  await open(dome());
  await job();
  await addOp();
  await param('stepdown', 1);
  await simulate();
  st = await paths();
  const steep = st[0];
  ok(!st[0].error && st[0].gouges === 0 && st[0].info.walls >= 1, `limit 30: ${st[0].info?.loops} loops, highest cut Z ${st[0].zmax.toFixed(2)}, ${st[0].gouges} gouges ${st[0].error || ''}`);
  await look('mw1769-3-dome-30', 'front');
  await param('slopeLimit', 0);
  await simulate();
  st = await paths();
  ok(st[0].info.loops > steep.info.loops && st[0].zmax > steep.zmax + 2, `limit 0 goes higher: ${st[0].info.loops} loops up to Z ${st[0].zmax.toFixed(2)} (limit 30: ${steep.zmax.toFixed(2)})`);

  console.log('\n== MW.1769 (d): two bosses that become one lower down');
  await open(two());
  await job();
  await addOp();
  await useTool('em6');
  await param('stepdown', 1);
  await choice('between', 'ramp');
  await simulate();
  st = await paths();
  ok(!st[0].error && st[0].info.fallbacks >= 1 && st[0].warnings.some((w) => /cut as steps/.test(w)) && st[0].gouges === 0, `${st[0].info?.fallbacks} pair(s) fall back, ${st[0].gouges} gouges: ${st[0].warnings.join(' | ')}`);
  ok((await page.textContent('body')).includes('cut as steps'), 'the panel shows the note');
  await look('mw1769-4-two');

  await page.selectOption('[data-workspace]', 'design');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
