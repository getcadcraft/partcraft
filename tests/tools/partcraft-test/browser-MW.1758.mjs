#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 280
/**
 * browser-MW.1758.mjs — on /lab/partcraft: Finish or Cancel on a right-click while drawing (2D and 3D sketch), Copy to at
 * several places in one run, and the typed Move and Turn of a 3D sketch.
 *   tools/gpu-remote/run.sh --session mw1758 --lab --timeout 280 -- tools/partcraft-test/browser-MW.1758.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1758/shots'), exact: false });
const { page, ok, pc } = h;
const wait = (ms = 120) => page.waitForTimeout(ms);
const settle = async () => { await h.built(); await wait(250); };
const status = async () => (await page.textContent('[data-status]')).trim();
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;

// ---------------- 2D
const sk2page = (p) => pc((q) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(q); return [r.left + x, r.top + y]; }, p);
const move = async (p) => { const [x, y] = await sk2page(p); await page.mouse.move(x - 2, y - 2); await page.mouse.move(x, y); };
const click = async (p) => { await move(p); const [x, y] = await sk2page(p); await page.mouse.click(x, y); await wait(); };
const right = async (p) => { const [x, y] = await sk2page(p); await page.mouse.move(x, y); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await wait(); };
const sk = () => pc(() => { const w = window.partcraft; const f = w.part.features.find((x) => x.id === w.editing) || w.part.features.filter((x) => x.type === 'sketch').at(-1); return JSON.parse(JSON.stringify(f.sketch)); });
const count = async (type) => (await sk()).entities.filter((e) => e.type === type).length;
const ed = () => pc(() => { const e = window.partcraft.editor; return { tool: e.tool, step: !!e.step, sel: [...e.sel], view: { ...e.view } }; });
const menuOpen = () => page.$$eval('[data-step-menu] button', (n) => n.map((b) => b.textContent.trim()));
const tool = (name) => pc((n) => window.partcraft.editor.setTool(n), name);
const fresh = async () => {
  if (await pc(() => window.partcraft.mode === 'sketch')) { await h.tool('exit-sketch'); await h.built(); }
  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await page.click('[data-plane="top"]');
  await h.tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => window.partcraft.editor.setView({ cx: 30, cy: 20, s: 6 }));
  await wait(400);
};

try {
  console.log('== (a) Finish or Cancel');
  await fresh();
  await tool('circle'); await click([10, 10]); await right([20, 10]);
  ok((await menuOpen()).join() === 'Finish,Cancel', 'a right-click with a half-drawn circle shows Finish and Cancel: ' + (await menuOpen()).join());
  await h.shot('a-menu');
  await page.click('[data-step-cancel]'); await wait();
  let e = await ed();
  ok(await count('circle') === 0 && !e.step && e.tool === 'circle' && !(await menuOpen()).length, 'Cancel: no circle, the Circle tool still on');
  await pc(() => window.partcraft.editor.setArcMethod('3P')); await tool('arc');
  await click([0, 0]); await click([10, 8]); await right([20, 4]);
  ok((await menuOpen()).length === 2, 'three-point arc after two points: the popup');
  await page.click('[data-step-cancel]'); await wait();
  ok(await count('arc') === 0 && !(await ed()).step && (await ed()).tool === 'arc', 'Cancel drops the arc, the tool stays');
  await pc(() => window.partcraft.editor.setArcMethod('CSE'));
  await tool('spline');
  for (const p of [[0, 0], [10, 10], [20, 0]]) await click(p);
  await right([30, 10]); await page.click('[data-step-cancel]'); await wait();
  ok(await count('spline') === 0 && await count('point') === 0 && (await ed()).tool === 'spline', 'spline after three points: Cancel leaves nothing');
  for (const p of [[0, 0], [10, 10], [20, 0]]) await click(p);
  await page.keyboard.press('Escape'); await wait();
  ok(await count('spline') === 1, 'Esc still commits the spline as before');
  await tool('spline');
  for (const p of [[30, 20], [40, 30], [50, 20]]) await click(p);
  await right([55, 25]); await page.click('[data-step-finish]'); await wait();
  ok(await count('spline') === 2, 'Finish commits the spline');
  await fresh();
  await tool('line');
  for (const p of [[0, 0], [20, 5], [25, 25]]) await click(p);
  const before = await count('line');
  await right([40, 30]);
  ok((await menuOpen()).length === 2, 'line chain after two segments: the popup');
  await page.keyboard.press('Escape'); await wait();
  ok(!(await menuOpen()).length && (await ed()).step, 'Esc closes the popup and leaves the chain pending');
  await right([40, 30]); await page.click('[data-step-cancel]'); await wait();
  e = await ed();
  ok(before === 2 && await count('line') === 2 && !e.step && e.tool === 'line', 'Cancel keeps the two segments and drops the pending one');
  await click([0, 30]);
  const v0 = (await ed()).view;
  const [px, py] = await sk2page([40, 10]);
  await page.mouse.move(px, py); await page.mouse.down({ button: 'right' }); await page.mouse.move(px + 60, py + 30, { steps: 5 }); await page.mouse.up({ button: 'right' }); await wait(200);
  e = await ed();
  ok(!(await menuOpen()).length && (Math.abs(e.view.cx - v0.cx) > 1) && e.step, `a right-drag pans (cx ${v0.cx} → ${e.view.cx.toFixed(2)}) with no popup and the chain still pending`);
  // pen hold and touch send a long press: the same popup
  const [lx, ly] = await sk2page([10, 35]);
  await pc(([x, y]) => { const c = window.partcraft.editor.canvas, at = { bubbles: true, clientX: x, clientY: y, pointerId: 91, pointerType: 'touch', button: 0, buttons: 1, isPrimary: true };
    c.setPointerCapture = () => {}; c.dispatchEvent(new PointerEvent('pointerdown', at)); }, [lx, ly]);
  await wait(800);
  ok((await menuOpen()).length === 2, 'a long press (touch) opens the same popup');
  await pc(([x, y]) => { const c = window.partcraft.editor.canvas; c.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, pointerId: 91, pointerType: 'touch', button: 0, isPrimary: true })); delete c.setPointerCapture; }, [lx, ly]);
  ok((await menuOpen()).length === 2 && await count('line') === 2, 'lifting the finger keeps the popup and places no point');
  await page.click('[data-step-finish]'); await wait();
  ok(!(await ed()).step && await count('line') === 2, 'Finish ends the chain');

  console.log('\n== (b) Copy to at several places');
  await fresh();
  await tool('slot'); await click([0, 0]); await click([12, 0]); await click([6, 3]);
  await pc(() => { const w = window.partcraft; w.editor.host.commit('dim', (s) => { const arcs = s.entities.filter((x) => x.type === 'arc'); w.S.addConstraint(s, 'radius', [arcs[0].id], 3); }); w.editor.draw(); });
  await wait(300);
  const one = await sk();
  const dims = (s) => s.constraints.filter((k) => k.value !== undefined).length;
  const n0 = one.entities.length, d0 = dims(one);
  ok(d0 >= 1, `a slot with its dimension: ${d0} dimension(s), ${n0} entities`);
  await tool('select');
  await pc(() => { const e2 = window.partcraft.editor; e2.sel = new Set(e2.sk.entities.map((x) => x.id)); e2.setTool('ecopy'); });
  await click([6, 0]);
  await click([6, 15]); await click([36, 0]); await click([36, 15]);
  e = await ed();
  ok(e.tool === 'ecopy' && e.step, 'Copy to stays armed after each place: ' + (await status()));
  await page.keyboard.type('@'); await page.waitForSelector('[data-dim-input]:not([hidden])'); await page.fill('[data-dim-input]', '@40,0'); await page.press('[data-dim-input]', 'Enter'); await wait(200);
  await h.shot('b-run');
  await page.keyboard.press('Enter'); await wait(300);
  const all = await sk();
  e = await ed();
  ok(all.entities.length === 5 * n0 && dims(all) === 5 * d0 && e.tool === 'select' && e.sel.length, `three clicks and @40,0, Enter: four copies (${all.entities.length} entities), each with its dimension (${dims(all)}); Select with the last picked (${e.sel.length})`);
  ok(/4 copies made/.test(await status()), 'the result line counts them: ' + await status());
  const xs = await pc(() => { const e2 = window.partcraft.editor; const pts = e2.sk.entities.filter((x) => x.type === 'point' && e2.sel.has(x.id)).map((x) => x.x);
    const all2 = [...e2.sel].map((id) => e2.sk.entities.find((x) => x.id === id)).flatMap((x) => (x.c ? [e2.sk.entities.find((p) => p.id === x.c).x] : [])); return [...pts, ...all2]; });
  ok(xs.length && near((Math.min(...xs) + Math.max(...xs)) / 2, 46, 1e-6), `the typed copy is 40 from the base point (its middle at x = ${(Math.min(...xs) + Math.max(...xs)) / 2}, the slot's was 6)`);
  const seen = [all.entities.length];
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Control+z'); await wait(250); seen.push((await sk()).entities.length); }
  ok(seen.join() === [5, 4, 3, 2, 1].map((k) => k * n0).join(), 'four Undo steps remove them one by one: ' + seen.join(' → '));
  // outside relations are counted, and Esc ends a run too
  await fresh();
  await tool('line'); await click([0, 0]); await click([20, 5]); await right([20, 5]); await page.click('[data-step-finish]');
  await click([0, 12]); await click([20, 20]); await right([20, 20]); await page.click('[data-step-finish]');
  await pc(() => { const w = window.partcraft; w.editor.host.commit('par', (s) => { const l = s.entities.filter((x) => x.type === 'line'); w.S.addConstraint(s, 'parallel', [l[0].id, l[1].id]); }); w.editor.setTool('select'); w.editor.sel = new Set([w.editor.sk.entities.find((x) => x.type === 'line').id]); w.editor.setTool('ecopy'); });
  await click([0, 0]); await click([30, 0]); await click([30, 30]);
  const said = await status();   // each copy leaves out two: the Parallel to the other line and the tie to the origin
  ok(/2 copies/.test(said) && /4 relations to outside geometry were left out/.test(said), 'relations to outside geometry are counted: ' + said);
  await page.keyboard.press('Escape'); await wait(200);
  e = await ed();
  ok(e.tool === 'select' && !e.step && await count('line') === 4, 'Esc ends the run, the copies stay');
  // a handle drag still makes one copy and ends
  await pc(() => { const e2 = window.partcraft.editor; e2.sel = new Set([e2.sk.entities.find((x) => x.type === 'line').id]); e2.setTool('ecopy'); });
  await click([2, 30]); await right([10, 30]); await page.click('[data-step-finish]'); await wait();
  ok((await ed()).tool === 'select' || !(await ed()).step, 'a base point alone: Finish drops it');

  console.log('\n== (c) 3D sketch');
  await fresh();
  await h.tool('exit-sketch'); await h.built();
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch3d.js');
    const part = P.newPart('Move turn'), s = S.newSketch3d();
    const [a, b, c, d, e3, o] = [[0, 0, 0], [30, 0, 0], [30, 20, 0], [0, 40, 0], [30, 40, 0], [50, 0, 0]].map((p) => S.addPoint(s, p));
    const l1 = S.addLine(s, a, b); S.addLine(s, b, c); const other = S.addLine(s, d, e3); S.addCircle(s, o, 8, [1, 0, 0]);
    S.addConstraint(s, 'parallel', [l1, other]);
    S.addPoint(s, [0, 0, 0], { kind: 'origin' });   // held by the model: it loads at the origin
    P.addFeature(part, 'sketch3d', { sketch3d: s });
    await window.partcraft.openText(P.toJSON(part), 'MoveTurn.partcraft.json');
  });
  await settle();
  const s3 = () => pc(() => { const s = window.partcraft.sketch3d.sketch || window.partcraft.part.features.find((f) => f.type === 'sketch3d').sketch3d; return JSON.parse(JSON.stringify(s)); });
  const at = async (p) => { const [x, y] = await pc((q) => window.partcraft.sketch3d.screen(q), p); const box = await page.locator('[data-s3d-layer]').boundingBox(); return [box.x + x, box.y + y]; };
  const click3 = async (p, shift = false) => { const [x, y] = await at(p); await page.mouse.move(x, y, { steps: 2 }); if (shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (shift) await page.keyboard.up('Shift'); await wait(150); };
  const right3 = async (p) => { const [x, y] = await at(p); await page.mouse.move(x, y, { steps: 2 }); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await wait(250); };
  const edit = async () => {
    const id = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch3d').id);
    await page.dblclick(`.pc-tree [data-id="${id}"]`); await settle();
    await page.click('.pc-tools [data-cmd="view-iso"]').catch(() => {});
    await wait(600);
    for (let i = 0; i < 14; i++) {
      const box = await page.locator('[data-s3d-layer]').boundingBox(), ps = [];
      for (const p of [[-40, -30, 0], [70, 60, 30], [70, -30, 0], [-40, 60, 30]]) ps.push(await at(p));
      if (ps.every(([x, y]) => x > box.x + 340 && x < box.x + box.width - 20 && y > box.y + 20 && y < box.y + box.height - 20)) break;
      await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.5); await page.mouse.wheel(0, 120); await wait(180);
    }
  };
  await edit();
  const P0 = await s3();
  const pickAll = async (z = 0, turned = false) => {
    const t = (p) => (turned ? [-p[1], p[0], z] : [p[0], p[1], z]);
    await click3(t([12, 0, 0])); await click3(t([30, 12, 0]), true);
    await click3(t([50, 8, 0]), true);   // the circle stands in the plane square to X
  };
  await pickAll();
  await page.click('[data-s3d="move"]'); await page.fill('[data-s3d-field="dz"]', '10'); await wait(300);
  const note = (await page.textContent('[data-s3d-copy-note]')).trim();
  ok(/1 relation will be removed/.test(note) && await page.$('[data-s3d-layer] [data-preview]'), 'Move card: a preview and the note: ' + note);
  await h.shot('c-move-card');
  await page.click('[data-s3d="copy-ok"]'); await wait(300);
  let s = await s3();
  const z = (ids) => ids.map((i) => s.points[i].z);
  ok(z([0, 1, 2, 5]).every((v) => near(v, 10)) && z([3, 4]).every((v) => near(v, 0)), 'Move dZ 10: the picked lines and circle are 10 higher, the other line stays');
  ok(!s.constraints.some((k) => k.type === 'parallel') && /1 relation that no longer applies was removed/.test(await status()), 'the Parallel to the unselected line is removed and the line says so: ' + await status());
  await page.click('[data-s3d="turn"]'); await wait(200);
  await page.fill('[data-s3d-field="angle"]', '90'); await wait(200);
  await page.click('[data-s3d="copy-ok"]'); await wait(300);
  s = await s3();
  ok(near(s.points[2].x, -20) && near(s.points[2].y, 30) && near(s.points[2].z, 10) && s.circles[0].n.map((v) => v.toFixed(9)).join() === '0.000000000,1.000000000,0.000000000',
    `Turn 90 about Z through the origin: point ${s.points[2].x}, ${s.points[2].y}, ${s.points[2].z}; the circle's normal ${s.circles[0].n.join(', ')}`);
  await h.shot('c-turned');
  // a point held by the model in the selection
  await pickAll(10, true);
  await click3([0, 0, 0], true);
  await page.click('[data-s3d="move"]'); await page.fill('[data-s3d-field="dx"]', '5'); await wait(200);
  await page.click('[data-s3d="copy-ok"]'); await wait(300);
  const held = await status();
  ok(/held by the model/.test(held) && near((await s3()).points[2].x, -20), 'a held point in the selection is refused: ' + held);
  await page.click('[data-s3d="copy-cancel"]'); await wait();
  // undo takes back the turn, then the move; redo
  await page.click('[data-s3d="undo"]'); await wait(200);
  s = await s3(); ok(near(s.points[2].x, 30) && near(s.points[2].z, 10), 'one Undo takes back the turn');
  await page.click('[data-s3d="undo"]'); await wait(200);
  s = await s3(); ok(near(s.points[2].z, 0) && s.constraints.some((k) => k.type === 'parallel'), 'a second Undo takes back the move and brings the Parallel back');
  await page.click('[data-s3d="redo"]'); await page.click('[data-s3d="redo"]'); await wait(200);
  await page.click('[data-s3d="finish"]'); await settle();
  // save and reopen, then undo
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.__saved = P.toJSON(window.partcraft.part); });
  await page.keyboard.press('Control+z'); await settle();
  s = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch3d').sketch3d);
  ok(near(s.points[2].z, 0) && near(s.points[2].x, 30), 'Undo after Finish brings back the sketch as it was');
  await pc(() => window.partcraft.openText(window.__saved, 'MoveTurn2.partcraft.json')); await settle();
  s = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch3d').sketch3d);
  ok(near(s.points[2].x, -20) && near(s.points[2].y, 30) && near(s.points[2].z, 10) && s.circles[0].n[1] > 0.999999, 'saved and reopened: the moved and turned sketch is kept');

  console.log('\n== (c) 3D: Finish or Cancel');
  await edit();
  const counts = async () => { const q = await s3(); return [q.lines.length, (q.circles || []).length, (q.arcs || []).length, (q.splines || []).length, q.points.length].join(); };
  const c0 = await counts();
  await page.click('[data-s3d="line"]'); await click3([0, 50, 0]); await right3([30, 50, 0]);
  ok((await menuOpen()).join() === 'Finish,Cancel' && !(await page.$('.pc-dimmenu + ul.show, [data-edge-menu]')), '3D line chain pending: the popup: ' + (await menuOpen()).join());
  await h.shot('c-3d-menu');
  await page.click('[data-step-cancel]'); await wait();
  ok(await counts() === c0 && !(await pc(() => window.partcraft.sketch3d.pending())), 'Cancel drops the chain with its lone start point');
  await page.click('[data-s3d="circle"]'); await click3([0, 60, 0]); await right3([10, 60, 0]); await page.click('[data-step-cancel]'); await wait();
  ok(await counts() === c0, '3D circle: Cancel drops it');
  await page.click('[data-s3d="arc"]'); await click3([0, 60, 0]); await click3([20, 60, 0]); await right3([10, 70, 0]); await page.click('[data-step-cancel]'); await wait();
  ok(await counts() === c0, '3D arc after two points: Cancel drops it');
  await page.click('[data-s3d="spline"]'); for (const p of [[-30, 50, 0], [-20, 65, 0], [-10, 50, 0]]) await click3(p);
  await right3([0, 70, 0]); await page.click('[data-step-finish]'); await wait(300);
  ok((await s3()).splines?.length === 1, '3D spline after three points: Finish makes it');
  ok(!h.problems.length, 'no console errors' + (h.problems.length ? ': ' + h.problems.slice(0, 3).join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
