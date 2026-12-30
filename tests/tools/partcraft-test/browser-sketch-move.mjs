#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sketch-move.mjs — 0.16 MW.1584 on /lab/partcraft: Move sketch from the model view. A plate with a boss sketched on its
 * top face: the face menu's Move its sketch, a real drag of the X arrow (15), the ring, the square, W typed on a base plane,
 * Esc / Cancel / OK / undo / redo / Reset, save and reopen, a projected line (Cancel, then Keep as plain lines), a wrapped sketch
 * refused, M with a sketch selected and with nothing, a click on a drawn sketch line, the history menu.
 *   node tools/partcraft-test/browser-sketch-move.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, shot } = h;
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
try {
  await h.open();
  const status = () => page.textContent('[data-status]');
  const tool = () => pc(() => window.partcraft.tool);
  const depth = () => pc(() => window.partcraft.undoDepth);
  const settle = async () => { await page.waitForTimeout(500); await h.built(); await page.waitForTimeout(150); };

  // the part: a plate on the top plane, a boss sketched on its top face, a loose sketch on the front plane, and a cylinder with a wrapped sketch
  const text = await pc(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('move');
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' } });
    S.addRect(s1.sketch, [-30, -20], [30, 20]);
    const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 8, end: 'blind', op: 'add' });
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' } });
    const r = S.addRect(s2.sketch, [-12, -5], [0, 5]);
    S.addConstraint(s2.sketch, 'distance', [s2.sketch.entities.find((x) => x.type === 'line').id], 12);
    P.addFeature(part, 'extrude', { sketch: s2.id, depth: 6, end: 'blind', op: 'add' });
    const s3 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' } });
    S.addRect(s3.sketch, [50, 10], [70, 30]);
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'move.partcraft.json'), text);
  await settle();
  await pc(() => window.partcraft.run('view-iso'));
  await pc(() => window.partcraft.run('view-fit'));
  await page.waitForTimeout(500);
  const ids = await pc(() => window.partcraft.part.features.map((f) => f.id));
  const [sPlate, ePlate, sBoss, eBoss, sLoose] = ids;
  ok(ids.length === 5 && await pc(() => [...window.partcraft.regen.results.values()].every((r) => r.status === 'ok')), 'the part builds (' + ids.join(' ') + ')');

  /** World point → page pixels. */
  const sp = (p) => pc((p) => { const v3 = window.partcraft.view3d, c = v3.canvas.getBoundingClientRect(), v = v3.camera.position.clone().set(p[0], p[1], p[2]).project(v3.camera); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }, p);
  const world = (id, a, b) => pc(([id, a, b]) => { const f = window.partcraft.regen.frames.get(id); return window.partcraft.V.toWorld(f, a, b); }, [id, a, b]);
  const frame = (id) => pc((id) => { const f = window.partcraft.regen.frames.get(id); return { o: f.o, x: f.x, y: f.y, n: f.n }; }, id);
  const place = (id) => pc((id) => window.partcraft.part.features.find((f) => f.id === id).place || null, id);
  const skJson = (id) => pc((id) => JSON.stringify(window.partcraft.part.features.find((f) => f.id === id).sketch), id);
  const box = () => pc(() => window.partcraft.regen.stats.bbox);
  const volume = () => pc(() => window.partcraft.regen.stats.volume);
  const panel = () => page.$('[data-sk-place-panel]');
  const field = (k) => page.locator(`[data-sk-place="${k}"]`);
  const type = async (k, v) => { await field(k).fill(String(v)); await field(k).press('Tab'); await settle(); };
  const act = async (w) => { await page.click(`[data-sk-place-do="${w}"]`); await settle(); };
  const handleAt = (name) => pc((name) => { const g = document.querySelector(`[data-handle="${name}"]`); if (!g) return null; const el = g.querySelector('.head') || g.querySelector('.face') || g.querySelector('.hit'); const r = el.getBoundingClientRect(); if (name !== 'turn') return [r.x + r.width / 2, r.y + r.height / 2]; const p = el.points.getItem(20), m = el.getScreenCTM(); return [p.x * m.a + m.e, p.y * m.d + m.f]; }, name);
  const drag = async (from, dxy, steps = 10) => {
    await page.mouse.move(from[0], from[1]); await page.mouse.down();
    for (let i = 1; i <= steps; i++) { await page.mouse.move(from[0] + dxy[0] * i / steps, from[1] + dxy[1] * i / steps); await page.waitForTimeout(20); }
    await page.mouse.up(); await settle();
  };

  const PART = process.env.MV_PART || '';   // a busy server: MV_PART=a (handles, M, Esc, Reset) and MV_PART=b (the rest) as two runs
  const skBoss = await skJson(sBoss), o0 = await frame(sBoss), v0 = await volume();
  if (PART !== 'b') {
  console.log('\n== the face menu: Move its sketch, a drag of the X arrow');
  const topAt = await sp(await world(sBoss, -6, 0).then((p) => [p[0] + o0.n[0] * 6, p[1] + o0.n[1] * 6, p[2] + o0.n[2] * 6]));
  await page.mouse.click(topAt[0], topAt[1], { button: 'right' });
  await page.waitForTimeout(400);
  const item = page.getByRole('menuitem', { name: 'Move its sketch' });
  ok(await item.count() === 1, 'the boss face menu offers Move its sketch');
  await item.click(); await settle();
  ok(!!(await panel()) && await pc(() => window.partcraft.sel?.id) === sBoss, 'the handles and the panel appear, the sketch is selected');
  for (const n of ['u', 'v', 'w', 'turn', 'free']) ok(!!(await handleAt(n)), `handle ${n} is shown`);
  await shot('mw1584-1-handles');
  const d0 = await depth();
  const O = o0.o, a0 = await sp(O), a1 = await sp([O[0] + o0.x[0], O[1] + o0.x[1], O[2] + o0.x[2]]);
  const hu = await handleAt('u');
  await drag(hu, [(a1[0] - a0[0]) * 15, (a1[1] - a0[1]) * 15]);
  const p1 = await place(sBoss);
  ok(p1 && near(p1.u, 15, 1.01) && p1.v === 0 && p1.w === 0 && p1.turn === 0, 'the drag moved along X only: ' + JSON.stringify(p1));
  await type('u', 15);
  ok((await place(sBoss)).u === 15 && await depth() === d0, 'U typed 15; nothing on the undo list yet');
  const moved = await frame(sBoss);
  ok(near(moved.o[0], o0.o[0] + 15 * o0.x[0]) && near(moved.o[1], o0.o[1] + 15 * o0.x[1]) && near(moved.o[2], o0.o[2] + 15 * o0.x[2]), 'the sketch frame moved 15');
  ok(near(await volume(), v0, 1e-3 * v0), 'the same volume: the boss moved with its sketch');
  await shot('mw1584-2-moved');
  await act('ok');
  ok(!(await panel()) && await depth() === d0 + 1 && (await place(sBoss)).u === 15, 'OK: one undo step');
  ok(/U 15/.test(await status()), 'said: ' + await status());
  await page.click('[data-cmd="undo"]'); await settle();
  ok(!(await place(sBoss)) && near((await frame(sBoss)).o[0], o0.o[0]), 'undo puts it back');
  await page.click('[data-cmd="redo"]'); await settle();
  ok((await place(sBoss))?.u === 15, 'redo moves it again');

  console.log('\n== M, the ring, the square, Esc, Reset');
  await pc((id) => window.partcraft.selectFeature(id), sBoss); await settle();
  await page.locator('canvas.pc-gl, .pc-gl').first().focus().catch(() => {});
  await page.keyboard.press('m'); await settle();
  ok(!!(await panel()) && await tool() !== 'measure', 'M with a sketch selected starts Move sketch');
  const ht = await handleAt('turn'), c = await sp((await frame(sBoss)).o);
  const vx = ht[0] - c[0], vy = ht[1] - c[1], cs = Math.cos(0.8), sn = Math.sin(0.8);
  await drag(ht, [c[0] + cs * vx - sn * vy - ht[0], c[1] + sn * vx + cs * vy - ht[1]], 14);
  const tr = (await place(sBoss)).turn;
  ok(tr !== 0 && near(tr % 5, 0, 1e-6), 'the ring turns in 5° steps: ' + tr);
  await type('turn', 45);
  ok((await place(sBoss)).turn === 45 && near((await frame(sBoss)).x[0] * o0.x[0] + (await frame(sBoss)).x[1] * o0.x[1] + (await frame(sBoss)).x[2] * o0.x[2], Math.SQRT1_2, 1e-6), 'turned 45: the frame is turned');
  await shot('mw1584-3-turned');
  ok(near(await volume(), v0, 1e-3 * v0) && await pc(() => [...window.partcraft.regen.results.values()].every((r) => r.status === 'ok')), 'turned: the boss is still there, same volume ' + await volume());
  await pc(() => window.partcraft.run('view-top')); await page.waitForTimeout(700);
  await shot('mw1584-3b-turned-top');
  await pc(() => window.partcraft.run('view-iso')); await pc(() => window.partcraft.run('view-fit')); await page.waitForTimeout(700);
  const hf = await handleAt('free');
  await drag(hf, [40, 25]);
  const pf = await place(sBoss);
  ok(pf.u !== 15 && pf.v !== 0 && pf.turn === 45, 'the square drags both: ' + JSON.stringify(pf));
  await page.keyboard.press('Escape'); await settle();
  ok(!(await panel()) && JSON.stringify(await place(sBoss)) === JSON.stringify({ u: 15, v: 0, w: 0, turn: 0 }), 'Esc puts it back');
  await pc((id) => window.partcraft.selectFeature(id), sBoss); await settle();
  await page.getByRole('button', { name: 'Move sketch' }).first().click(); await settle();
  ok(!!(await panel()), 'the properties button starts it');
  await type('turn', 45); await field('turn').press('Enter'); await settle();
  ok(!(await panel()) && (await place(sBoss)).turn === 45, 'Enter is OK');
  ok(await skJson(sBoss) === skBoss, 'the sketch itself and its dimensions are unchanged');
  ok(!!(await page.$('[data-sk-place-rows]')), 'the properties show the placement numbers');
  await page.keyboard.press('m'); await settle();
  await act('reset');
  ok(JSON.stringify(await place(sBoss)) === JSON.stringify({ u: 0, v: 0, w: 0, turn: 0 }), 'Reset sets the placement to zero');
  await act('cancel');
  ok((await place(sBoss))?.turn === 45, 'Cancel puts it back');
  await page.keyboard.press('m'); await settle(); await act('reset'); await act('ok');
  ok((await place(sBoss)) === null && near((await frame(sBoss)).o[0], o0.o[0]), 'Reset then OK: no placement left');
  await page.click('[data-cmd="undo"]'); await settle();

  } else await pc((id) => window.partcraft.commit('test', () => { window.partcraft.part.features.find((f) => f.id === id).place = { u: 15, v: 0, w: 0, turn: 45 }; }), sBoss);
  if (PART !== 'a') {
  await settle();
  console.log('\n== save and reopen; W on a base plane');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await pc((t) => window.partcraft.openText(t, 'move2.partcraft.json'), saved);
  await page.waitForTimeout(300);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle();
  ok((await place(sBoss))?.u === 15 && (await place(sBoss))?.turn === 45, 'saved and reopened with the placement');
  const b0 = await box(), n = (await frame(sPlate)).n, f8 = await frame(sBoss);
  await pc((id) => window.partcraft.selectFeature(id), sPlate); await settle();
  await page.keyboard.press('m'); await settle();
  await type('w', 3); await act('ok');
  const b1 = await box(), f9 = await frame(sBoss);
  ok([0, 1, 2].every((k) => near(b1.min[k], b0.min[k] + 3 * n[k], 1e-3) && near(b1.max[k], b0.max[k] + 3 * n[k], 1e-3)), 'W 3 on the plate sketch: the whole part starts 3 higher');
  ok([0, 1, 2].every((k) => near(f9.o[k], f8.o[k] + 3 * n[k], 1e-3)), 'the sketch on its face followed');

  console.log('\n== a drawn sketch line, the history menu, M with nothing selected');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await pc(() => window.partcraft.run('view-fit')); await page.waitForTimeout(400);
  const lp = await sp(await world(sLoose, 60, 30));
  await page.mouse.click(lp[0], lp[1]); await settle();
  ok(await pc(() => window.partcraft.sel?.id) === sLoose, 'a click on the drawn sketch line selects the sketch');
  await pc(() => { window.partcraft.selectFeature(window.partcraft.part.features[0].id); }); await settle();
  const ins = await sp(await world(sLoose, 60, 20));
  await page.mouse.click(ins[0], ins[1]); await settle();
  ok(await pc(() => window.partcraft.sel?.id) === sLoose, 'a click inside its outline, with no face there, selects it too');
  await page.click(`[role="treeitem"][data-id="${sLoose}"]`, { button: 'right' }); await page.waitForTimeout(400);
  const hm = page.getByRole('menuitem', { name: 'Move sketch' });
  ok(await hm.count() >= 1, 'the history menu offers Move sketch');
  await hm.first().click(); await settle();
  ok(!!(await panel()), 'and starts it');
  await act('cancel');
  await pc(() => { const c = window.partcraft.view3d.canvas; c.focus(); });
  const far = await pc(() => { const r = window.partcraft.view3d.canvas.getBoundingClientRect(); return [r.right - 40, r.top + 120]; });
  await page.mouse.click(far[0], far[1]); await page.waitForTimeout(300);
  ok(await pc(() => !window.partcraft.sel), 'nothing selected');
  await page.keyboard.press('m'); await page.waitForTimeout(300);
  ok(await tool() === 'measure' && !(await panel()), 'M with nothing selected starts Measure');
  await page.keyboard.press('m'); await page.waitForTimeout(200);

  console.log('\n== a projected line: Cancel, then Keep them as plain lines');
  await pc((id) => {
    const { S } = window.partcraft, f = window.partcraft.part.features.find((x) => x.id === id);
    window.partcraft.commit('test', () => { const l = S.addLine(f.sketch, [50, 40], [70, 40]); S.byId(f.sketch, l.id).proj = { faces: ['f2.end', 'f2.side:l1'], at: [0, 0, 0] }; S.addConstraint(f.sketch, 'fix', [l.id]); });
  }, sLoose);
  await settle();
  const before = await skJson(sLoose), d1 = await depth();
  await pc((id) => window.partcraft.selectFeature(id), sLoose); await settle();
  await page.keyboard.press('m'); await page.waitForTimeout(500);
  const dlg = await page.textContent('dialog[open]').catch(() => '');
  ok(/: 1 from the model, 0 from other/.test(dlg), 'the question counts the lines: ' + dlg.slice(0, 120));
  await shot('mw1584-4-question');
  await page.click('dialog[open] button[data-key="cancel"]'); await settle();
  ok(!(await panel()) && await skJson(sLoose) === before && await depth() === d1, 'Cancel changes nothing');
  await page.keyboard.press('m'); await page.waitForTimeout(500);
  await page.click('dialog[open] button[data-key="keep"]'); await settle();
  ok(!!(await panel()), 'Keep them as plain lines: the handles come');
  await type('u', 7); await act('ok');
  const after = await skJson(sLoose);
  ok((await place(sLoose))?.u === 7 && !/"proj"/.test(after) && await depth() === d1 + 1, 'moved, the link dropped, one undo step');
  await page.click('[data-cmd="undo"]'); await settle();
  ok(await skJson(sLoose) === before && !(await place(sLoose)), 'undo brings the link back');

  console.log('\n== a sketch wrapped on a round face');
  const round = await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('round');
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' } });
    S.addCircle(s1.sketch, [0, 0], 20);
    const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 40, end: 'blind', op: 'add' });
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'round', feature: e1.id, face: { name: e1.id + '.side:' + s1.sketch.entities.find((x) => x.type === 'circle').id }, angle: 0, shift: 0, flip: false } });
    S.addRect(s2.sketch, [-5, -5], [5, 5]);
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'round.partcraft.json'), round);
  await page.waitForTimeout(300);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle();
  const rid = await pc(() => window.partcraft.part.features[2].id);
  await pc((id) => window.partcraft.selectFeature(id), rid); await settle();
  await page.keyboard.press('m'); await page.waitForTimeout(400);
  ok(!(await panel()) && /round face/.test(await status()), 'refused: ' + await status());

  }
  const bad = h.problems.filter((p) => !/favicon/.test(p));
  ok(bad.length === 0, 'no page errors: ' + bad.slice(0, 3).join(' | '));
} catch (e) { ok(false, 'stopped: ' + e.message.split('\n').slice(0, 4).join(' ')); }
await h.finish();
