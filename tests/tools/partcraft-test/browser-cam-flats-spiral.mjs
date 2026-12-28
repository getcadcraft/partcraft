#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cam-flats-spiral.mjs — 0.16 MW.1768 at /lab/partcraft, by clicks: Radial, Spiral and Flat floors finishing on a
 * dome on a plate, a bowl and a stepped block with two pockets, an open side and a boss; a floor under a bridge is named as
 * left out; a picked centre; save and reopen gives the same toolpaths.
 *   tools/gpu-remote/run.sh --local --lab --session mw1768 -- tools/partcraft-test/browser-cam-flats-spiral.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js');
const P = await import(DEV + 'part.js');

const front = { kind: 'base', name: 'front' }, top = { kind: 'base', name: 'top' };
function turned(name, lines) {
  const part = P.newPart(name), sk = S.newSketch();
  const ax = S.addLine(sk, [0, -10], [0, 60], { construction: true });
  lines(sk);
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  P.addFeature(part, 'revolve', { sketch: s.id, axis: ax.id, op: 'add', angle: 360 });
  return part;
}
/** A plate Ø60 × 4 with a dome on it: a cap of a 29 mm sphere, Ø40 across and 8 high (under 45°, no upright flank). */
const dome = () => turned('Dome', (sk) => {
  const a = S.addLine(sk, [0, 0], [30, 0]), b = S.addLine(sk, a.p2, [30, 4]), c = S.addLine(sk, b.p2, [20, 4]);
  const arc = S.addArc(sk, [0, -17], c.p2, [0, 12]);
  S.addLine(sk, arc.e, a.p1);
});
/** A Ø60 × 25 block with a bowl Ø40 across and 8 deep in its top. */
const bowl = () => turned('Bowl', (sk) => {
  const a = S.addLine(sk, [0, 0], [30, 0]), b = S.addLine(sk, a.p2, [30, 25]), c = S.addLine(sk, b.p2, [20, 25]);
  const arc = S.addArc(sk, [0, 46], [0, 17], c.p2);
  S.addLine(sk, arc.s, a.p1);
});
/** 80 × 50: a 4 mm plate; walls to 10 round two pockets (floors 4 and 6), a boss to 8 in the first, a ledge on the open side. */
function block(bridge) {
  const part = P.newPart('Stepped');
  const add = (plane, draw, depth, extra = {}) => { const sk = S.newSketch(); draw(sk); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth, op: 'add', ...extra }); };
  add(top, (sk) => S.addRect(sk, [0, 0], [80, 50]), 4);
  add(top, (sk) => { S.addRect(sk, [0, 0], [70, 50]); S.addRect(sk, [5, 5], [33, 45]); S.addRect(sk, [38, 5], [65, 45]); }, 10);
  add(top, (sk) => S.addRect(sk, [38, 5], [65, 45]), 6);
  add(top, (sk) => S.addCircle(sk, [19, 25], 5), 8);
  // a roof over the whole second pocket, on two posts that are the pocket's walls (drawn on the front plane, run back over the block)
  if (bridge) add(front, (sk) => S.addRect(sk, [34, 10], [69, 13]), 50, { reverse: true });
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
  const waitResult = async () => { await page.waitForTimeout(1200); for (let k = 0; k < 340; k++) { if (await ready()) { await page.waitForTimeout(400); if (await ready()) return; } await page.waitForTimeout(500); } throw new Error('no toolpaths after 170 s: ' + await h.statusText()); };
  const paths = () => page.evaluate(async () => { const m = await import('/assets/apps/partcraft/dev/ws-manufacture.js'); return m._state.result.paths.map((p) => ({ type: window.partcraft.part.studies.manufacture.ops.find((o) => o.id === p.op.id || o.id === p.op)?.type, error: p.error, warnings: p.warnings, info: p.info, moves: p.moves.length, rapids: p.moves.filter((x) => x.k === 'rapid').length, gouges: p.sim?.gouges, deepest: p.sim?.deepest, at: p.sim?.at?.slice(0, 4), first: p.moves.find((x) => x.k === 'feed')?.p, last: p.moves.filter((x) => x.k === 'feed').at(-1)?.p, sum: p.moves.reduce((s, x) => s + x.p[0] + 3 * x.p[1] + 7 * x.p[2], 0) })); });
  const add = async (type) => { const n = await pc(() => window.partcraft.part.studies.manufacture.ops.length); await tool('manufacture-' + type); await page.waitForFunction((n) => window.partcraft.part.studies.manufacture.ops.length === n + 1, n); };
  const lastOp = () => pc(() => window.partcraft.part.studies.manufacture.ops.at(-1));
  const param = async (k, v) => { await page.fill(`[data-mparam="${k}"]`, String(v)); await page.press(`[data-mparam="${k}"]`, 'Tab'); await page.waitForTimeout(250); };
  const useTool = async (id) => { await page.locator(`select:has(option[value="${id}"])`).first().selectOption(id); await page.waitForTimeout(250); };
  const text = () => page.evaluate(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); const r = P.toJSON(window.partcraft.part); return typeof r === 'string' ? r : JSON.stringify(r); });

  await pc(() => window.partcraft.exactReady());
  const half = process.argv.find((a) => a.startsWith('part='))?.slice(5) || '';
  let st;
  if (half !== '2') {
  console.log('\n== MW.1768: a dome on a plate');
  await open(dome());
  await job();
  const oneRow = await pc(() => { const b = ['radial', 'spiral', 'flats', 'face'].map((k) => document.querySelector(`.pc-tools [data-cmd="manufacture-${k}"]`)); return b.every(Boolean) ? b.map((x) => Math.round(x.getBoundingClientRect().top)) : null; });
  ok(!!oneRow, 'the toolbar has Radial, Spiral and Flat floors: ' + JSON.stringify(oneRow));
  await add('spiral');
  ok((await lastOp()).tool === 'bm6', 'Spiral added with the ball end mill chosen for it');
  await param('stepover', 0.15);
  await add('radial');
  await param('spokeAngle', 4);
  ok(await page.isVisible('[data-mpickcentre]'), 'Radial offers Pick center');
  await tool('manufacture-simulate');
  await waitResult();
  st = await paths();
  ok(!st[0].error && st[0].info.pieces === 1 && st[0].rapids <= 4, `Spiral with the ball: one unbroken path, ${st[0].info.turns.toFixed(1)} turns, ${st[0].moves} moves, ${st[0].rapids} rapids ${st[0].error || ''}`);
  ok(st[0].first[2] > st[0].last[2] + 7, `it starts on the top and runs out and down (Z ${st[0].first[2].toFixed(2)} → ${st[0].last[2].toFixed(2)})`);
  ok(st[0].gouges === 0 && st[1].gouges === 0, `the simulation shows no gouge (${st[0].gouges}, ${st[1].gouges})`);
  ok(!st[1].error && st[1].info.spokes === 90, `Radial: ${st[1].info?.spokes} spokes ${st[1].error || ''}`);
  ok(await page.isVisible('[data-mroundnote]'), 'the panel says what the spokes come to');
  await shot('mw1768-1-dome-ball');
  // a picked centre, then back to the middle
  await pc(() => { const v = window.partcraft.view; v.view('top'); v.fit(); });
  await page.waitForTimeout(700);
  await page.click('[data-mpickcentre]');
  const box = await pc(() => { const r = window.partcraft.view.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  await page.mouse.click(box.x + box.width / 2 + 40, box.y + box.height / 2);
  await page.waitForTimeout(600);
  let p = (await lastOp()).params;
  // the work origin is the stock's corner (32, 32 from the middle of the plate); the click was 40 px right of the screen middle
  ok(p.centerX > 33 && p.centerX < 50 && Math.abs(p.centerY - 32) < 2, `a click on the model sets the center (X ${p.centerX}, Y ${p.centerY})`);
  await page.click('[data-mmiddle]');
  await page.waitForTimeout(300);
  p = (await lastOp()).params;
  ok(p.centerX === null && p.centerY === null, 'Use the middle of the model clears it');
  await useTool('bn8');
  await param('spokeAngle', 8);
  await page.click('[data-mop] >> nth=0');
  await page.waitForTimeout(300);
  await useTool('bn8');
  await param('stepover', 0.25);
  await tool('manufacture-simulate');
  await waitResult();
  st = await paths();
  ok(st.every((x) => !x.error) && st[0].gouges === 0 && (st[1].deepest || 0) < 0.04 && st[0].info.pieces === 1, `with the bull-nose both are made, the spiral with no gouge and the radial none deeper than 0.04 mm (${st.map((x) => x.error || x.gouges).join(', ')})${st.some((x) => x.gouges) ? JSON.stringify(st.map((x) => [x.deepest, x.at])) : ''}`);
  await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); });
  await page.waitForTimeout(500);
  await shot('mw1768-2-dome-bull');
  const saved = await text(), before = st;
  ok(JSON.parse(saved).version === 262, `the saved file is version ${JSON.parse(saved).version}`);

  console.log('\n== MW.1768: save and reopen');
  await open(dome());
  await open(saved);
  await job();
  await tool('manufacture-simulate');
  await waitResult();
  st = await paths();
  ok(st.length === 2 && st.every((x, i) => !x.error && x.moves === before[i].moves && Math.abs(x.sum - before[i].sum) < 0.01), `reopened: the same toolpaths (${st.map((x) => x.moves).join(', ')} moves)`);
  const newer = { ...JSON.parse(saved), version: 999 };
  const said = await pc(async (t) => { const P = await import('/assets/apps/partcraft/dev/part.js'); try { P.readPart(JSON.parse(t)); return ''; } catch (e) { return e.message; } }, JSON.stringify(newer));
  ok(/newer/i.test(said), 'a file with a later version than the reader is refused: ' + said);

  }
  if (half !== '1') {
  console.log('\n== MW.1768: a bowl, spiral from outside in');
  await open(bowl());
  await job();
  await add('spiral');
  await page.selectOption('[data-mparam="spiralDir"]', 'in');
  await param('radiusOut', 19.8);
  await param('stepover', 0.15);
  await tool('manufacture-simulate');
  await waitResult();
  st = await paths();
  ok(!st[0].error && st[0].info.pieces === 1 && st[0].gouges === 0 && st[0].first[2] > st[0].last[2] + 6, `in the bowl: one path from the rim down (Z ${st[0].first?.[2].toFixed(2)} → ${st[0].last?.[2].toFixed(2)}), ${st[0].gouges} gouges ${st[0].error || ''}`);
  await shot('mw1768-3-bowl');

  console.log('\n== MW.1768: flat floors');
  await open(block(false));
  await job();
  await add('flats');
  ok((await lastOp()).tool === 'em6', 'Flat floors added with a flat end mill chosen for it');
  ok(!(await page.isVisible('[data-mpick]')) && await page.isVisible('[data-mflatsnote]'), 'nothing to pick, and the panel says what it does');
  await tool('manufacture-simulate');
  await waitResult();
  st = await paths();
  ok(!st[0].error && st[0].info.floors === 5 && st[0].info.leftOut === 0, `${st[0].info?.floors} floors, ${st[0].info?.leftOut} left out ${st[0].error || ''} ${st[0].warnings.join(' | ')}`);
  ok(st[0].gouges === 0, `the walls and the boss are untouched: ${st[0].gouges} gouges`);
  await page.check('[data-mshowstock]');
  await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); });
  await page.waitForTimeout(800);
  await shot('mw1768-4-floors');
  await useTool('bm6').catch(() => {});
  const ball = await pc(() => window.partcraft.part.studies.manufacture.ops[0].tool);
  if (ball === 'bm6') { await waitResult(); st = await paths(); ok(/ridges/.test(st[0].error || ''), 'a ball end mill is refused: ' + st[0].error); }
  else ok(true, 'a ball end mill is not offered for Flat floors');

  console.log('\n== MW.1768: a floor under a bridge');
  await open(block(true));
  const bb = await pc(() => window.partcraft.regen.stats.bbox);
  await job();
  await add('flats');
  await tool('manufacture-simulate');
  await waitResult();
  st = await paths();
  ok(!st[0].error && st[0].warnings.some((w) => /covered from above: the floor at Z/.test(w)), `left out and named (bbox ${JSON.stringify(bb)}): ${st[0].warnings.join(' | ')}`);
  ok(st[0].gouges === 0, `no gouge (${st[0].gouges})`);
  await shot('mw1768-5-bridge');
  }
  await page.selectOption('[data-workspace]', 'design');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
