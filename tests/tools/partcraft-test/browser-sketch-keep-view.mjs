#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sketch-keep-view.mjs — MW.1429: a sketch drawn and edited in the view as it is (Settings › PartCraft, "When a sketch opens":
 * Keep the view), by real clicks and keys in the lab, and every drawing tool run turned and square on with the same places.
 *   tools/gpu-remote/run.sh --session mw1429 --lab -- tools/partcraft-test/browser-sketch-keep-view.mjs --remote   (the workstation)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, shot } = h;
  const say = (m) => console.log(m);
  const wait = (ms = 120) => page.waitForTimeout(ms);
  const status = () => h.statusText();
  const cam = () => pc(() => { const v = window.partcraft.view, c = v.saveCam(); return [...c.pos, ...c.quat, ...c.target, c.zoom, c.half]; });
  const same = (a, b, tol = 1e-6) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol * Math.max(1, Math.abs(v)));
  const at = (p) => pc((p) => { const e = window.partcraft.editor; e.syncMap(); const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(p); return [r.left + x, r.top + y]; }, p);
  const move = async (p) => { await page.mouse.move(...await at(p)); await wait(40); };
  const click = async (p) => { await move(p); await page.mouse.down(); await page.mouse.up(); await wait(80); };
  const sk = () => pc(() => { const w = window.partcraft; const f = w.editing ? w.part.features.find((q) => q.id === w.editing) : w.part.features.filter((q) => q.type === 'sketch').at(-1); return JSON.parse(JSON.stringify(f.sketch)); });
  const ed = (fn, a) => pc(fn, a);
  const tool = async (name) => { await ed((n) => { const e = window.partcraft.editor; e.setTool(n); }, name); await wait(60); };
  const typeBox = async (v) => { await page.waitForSelector('[data-dim-input]:not([hidden])', { timeout: 5000 }); await wait(80); await page.fill('[data-dim-input]', String(v)); await page.press('[data-dim-input]', 'Enter'); await wait(150); };
  const setting = async (v) => { await pc((v) => { const i = document.querySelector(`input[name="pcSketchOpen"][value="${v}"]`); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); }, v); await wait(); };
  const pt = (s, id) => { const e = s.entities.find((q) => q.id === id); return e ? [e.x, e.y] : [0, 0]; };
  const lines = (s) => s.entities.filter((e) => e.type === 'line').map((l) => [pt(s, l.p1), pt(s, l.p2)]);
  const count = (s, type) => s.entities.filter((e) => e.type === type).length;

  console.log('\n== the setting, then Sketch on Top in an isometric view');
  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  ok(await pc(() => !!document.querySelector('input[name="pcSketchOpen"][value="square"]')?.checked || !!document.querySelector('input[name="pcSketchOpen"]')), 'Settings has When a sketch opens');
  await setting('keep');
  ok(/as it is/.test(await status()), `choosing Keep the view says so (${await status()})`);
  await pc(() => window.partcraft.view.view('iso'));
  await wait(400);
  await page.click('[data-plane="top"]');
  const before = await cam();
  await h.tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await wait(400);
  ok(same(before, await cam(), 1e-12), 'the camera is as it was before the sketch opened');
  ok(await ed(() => window.partcraft.editor.kept && window.partcraft.editor.turned), 'the editor draws through the turned view');
  await shot('keep-1-opened');

  console.log('== a line by two clicks ends where the click rays meet the Top plane');
  const box = await ed(() => { const r = window.partcraft.editor.canvas.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  const mid = [Math.round(box[0] + box[2] / 2), Math.round(box[1] + box[3] / 2)];
  const clicks = [[mid[0] - 260, mid[1] + 40], [mid[0] - 90, mid[1] + 150]];
  for (const c of clicks) { await page.mouse.move(...c); await wait(40); await page.mouse.down(); await page.mouse.up(); await wait(80); }
  await page.keyboard.press('Escape');
  await wait();
  // the same rays from the app's own raycaster, met with the world's y = 0
  const rays = await pc((cs) => cs.map(([x, y]) => { const r = window.partcraft.view.ray(x, y).ray; const t = -r.origin.y / r.direction.y; return [r.origin.x + r.direction.x * t, r.origin.y + r.direction.y * t, r.origin.z + r.direction.z * t]; }), clicks);
  const world = await pc(() => { const w = window.partcraft, s = w.part.features.at(-1).sketch, P = (id) => s.entities.find((e) => e.id === id); const l = s.entities.find((e) => e.type === 'line'); const f = w.editor.host.frame(); return [l.p1, l.p2].map((id) => [0, 1, 2].map((k) => f.o[k] + f.x[k] * P(id).x + f.y[k] * P(id).y)); });
  const off = Math.max(...world.map((p, i) => Math.hypot(...p.map((v, k) => v - rays[i][k]))));
  ok(off < 1e-6, `the line's ends are where the rays meet the plane (off by ${off})`);
  let s = await sk();
  const sc = await ed(() => window.partcraft.editor.view.s);
  const U = 80 / sc;   // 80 px in sketch units
  await ed(() => window.partcraft.editor.host.commit('clear', (k) => { k.entities.length = 0; k.constraints.length = 0; }));

  console.log('== a rectangle takes its relations along the sketch\'s own axes');
  await tool('rect');
  await click([-1.5 * U, -U]); await click([0.5 * U, U]);
  s = await sk();
  ok(count(s, 'line') === 4 && s.constraints.filter((c) => c.type === 'horizontal').length === 2 && s.constraints.filter((c) => c.type === 'vertical').length === 2, 'four lines, two horizontal, two vertical');
  ok(lines(s).every(([a, b]) => Math.abs(a[0] - b[0]) < 1e-9 || Math.abs(a[1] - b[1]) < 1e-9), 'every side runs along a sketch axis');

  console.log('== a circle is an ellipse on screen and is picked on its far side');
  await tool('circle');
  await click([2 * U, 0]); await click([3 * U, 0]);
  s = await sk();
  const circ = s.entities.find((e) => e.type === 'circle');
  ok(!!circ, 'a circle');
  const cc = pt(s, circ.c), R = circ.r;
  const radii = [];
  for (const a of [0, 45, 90, 135]) { const p = await at([cc[0] + R * Math.cos(a * Math.PI / 180), cc[1] + R * Math.sin(a * Math.PI / 180)]), o = await at(cc); radii.push(Math.hypot(p[0] - o[0], p[1] - o[1])); }
  ok(Math.max(...radii) / Math.min(...radii) > 1.3, `it looks like an ellipse (radii on screen ${radii.map((v) => v.toFixed(0))})`);
  await tool('select');
  await ed(() => { window.partcraft.editor.sel.clear(); });
  await click([cc[0], cc[1] + R]);
  ok(await ed((id) => window.partcraft.editor.sel.has(id), circ.id), 'a click on its far side picks it');

  console.log('== drag a point: the relations hold');
  const corner = lines(s)[0][0];
  await move(corner); await page.mouse.down(); await move([corner[0] - 0.4 * U, corner[1] - 0.3 * U]); await page.mouse.up(); await wait(200);
  s = await sk();
  ok(Math.hypot(lines(s)[0][0][0] - corner[0], lines(s)[0][0][1] - corner[1]) > 0.2 * U, 'the corner moved');
  ok(lines(s).every(([a, b]) => Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6), 'and the sides still run along the axes');

  console.log('== add a dimension and type it');
  await tool('dimension');
  const low = lines(s).filter(([a, b]) => Math.abs(a[1] - b[1]) < 1e-6).sort((p, q) => p[0][1] - q[0][1])[0];
  const lm = [(low[0][0] + low[1][0]) / 2, low[0][1]];
  await click(lm); await click([lm[0], lm[1] - 0.7 * U]);
  await typeBox(Math.round(2.5 * U));
  s = await sk();
  const dim = s.constraints.find((c) => c.type === 'distance' && c.value !== undefined);
  ok(dim && dim.value === Math.round(2.5 * U), `a driving dimension of ${Math.round(2.5 * U)}`);
  ok(lines(s).some(([a, b]) => Math.abs(Math.abs(a[0] - b[0]) - Math.round(2.5 * U)) < 1e-6), 'the side took that length');
  await shot('keep-2-drawn');
  await tool('select');
  const dimBox = await ed((id) => { const e = window.partcraft.editor; e.draw(); const b = e.dimBoxes.find((k) => k.id === id); const r = e.canvas.getBoundingClientRect(); return b && [r.left + b.x + b.w / 2, r.top + b.y + b.h / 2]; }, dim.id);
  await page.mouse.dblclick(...dimBox);
  await typeBox(Math.round(2 * U));
  ok((await sk()).constraints.find((c) => c.id === dim.id)?.value === Math.round(2 * U), 'the dimension is typed again by a double click on its upright label');

  console.log('== turn, zoom and move in the middle of a line chain');
  await tool('line');
  const n0 = count(await sk(), 'line');
  await click([-3 * U, 1.5 * U]); await click([-2 * U, 2.5 * U]);
  const c0 = await cam();
  await page.mouse.move(mid[0] + 250, mid[1] + 200); await page.mouse.down({ button: 'middle' }); await page.mouse.move(mid[0] + 300, mid[1] + 215, { steps: 5 }); await page.mouse.up({ button: 'middle' }); await wait(200);
  const c1 = await cam();
  ok(!same(c0, c1, 1e-6), 'a middle drag turned the view');
  ok(await ed(() => !!window.partcraft.editor.step), 'and the chain is still going');
  await page.mouse.wheel(0, -100); await wait(150);
  const c2 = await cam();
  ok(Math.abs(c2[10] - c1[10]) > 1e-6, 'the wheel zoomed');
  await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await wait();
  await page.click('[data-step-finish]'); await wait();   // MW.1758: a right click asks Finish or Cancel
  ok(await ed(() => !window.partcraft.editor.step), 'a right click ends the chain');
  await click([-2 * U, 2.5 * U]); await click([-0.8 * U, 2.2 * U]);
  await page.keyboard.press('Escape');
  s = await sk();
  ok(count(s, 'line') === n0 + 2, `two segments, one before the turn and one after (${count(s, 'line') - n0})`);
  await tool('select');
  const c3 = await cam();
  await page.mouse.move(mid[0] + 250, mid[1] + 200); await page.mouse.down({ button: 'right' }); await page.mouse.move(mid[0] + 290, mid[1] + 230, { steps: 4 }); await page.mouse.up({ button: 'right' }); await wait(200);
  ok(!same(c3, await cam(), 1e-6), 'a right drag moved the view');
  const c4 = await cam();
  await page.focus('[data-sketch-canvas], canvas').catch(() => {});
  await page.keyboard.press('ArrowLeft'); await wait(200);
  ok(!same(c4, await cam(), 1e-9), 'an arrow key turns the view');
  await shot('keep-3-turned');

  console.log('== window select takes what is inside on screen');
  await ed(() => { window.partcraft.editor.sel.clear(); window.partcraft.editor.fit(); });
  await wait(300);
  await page.mouse.move(box[0] + 30, box[1] + 90); await page.mouse.down(); await page.mouse.move(box[0] + box[2] - 30, box[1] + box[3] - 30, { steps: 4 }); await page.mouse.up(); await wait(200);
  s = await sk();
  const nsel = await ed(() => window.partcraft.editor.sel.size);
  ok(nsel >= s.entities.length, `a window over everything selects everything (${nsel} of ${s.entities.length})`);

  console.log('== seen edge-on the drawing tools wait');
  await tool('line');
  await pc(() => window.partcraft.view.view('front'));
  await wait(400);
  ok(await ed(() => window.partcraft.editor.edgeOn), 'the front view looks along the Top plane');
  const ne = (await sk()).entities.length;
  await page.mouse.move(mid[0], mid[1] + 20); await page.mouse.down(); await page.mouse.up(); await wait(100);
  await page.mouse.move(mid[0] + 100, mid[1] - 40); await page.mouse.down(); await page.mouse.up(); await wait(100);
  ok((await sk()).entities.length === ne, 'nothing is placed');
  ok(/edge-on/.test(await status()), `the status line says why (${await status()})`);
  await shot('keep-4-edge-on');
  await page.keyboard.press('Escape');
  await pc(() => window.partcraft.view.view('iso'));
  await wait(400);
  ok(!await ed(() => window.partcraft.editor.edgeOn) && !/edge-on/.test(await status()), 'turned back, the message is gone');

  console.log('== Square to the sketch, and back');
  const kept = await cam();
  await page.click('[data-sketch-square]'); await wait(300);
  ok(await ed(() => !window.partcraft.editor.kept && !window.partcraft.editor.turned), 'the editor is the square one');
  ok(await pc(() => { const c = window.partcraft.view.camera; c.updateMatrixWorld(); const e = c.matrixWorld.elements; return Math.abs(e[9] - 1) < 1e-9; }), 'the camera looks straight down on the Top plane');
  ok(await page.getAttribute('[data-sketch-square]', 'aria-pressed') === 'true', 'the button shows pressed');
  await shot('keep-5-square');
  await page.click('[data-sketch-square]'); await wait(300);
  ok(same(kept, await cam(), 1e-9) && await ed(() => window.partcraft.editor.kept), 'again: back to the view it had');
  await page.keyboard.press('v'); await wait(300);
  ok(await ed(() => !window.partcraft.editor.kept), 'V turns square too');
  await page.keyboard.press('v'); await wait(300);
  ok(same(kept, await cam(), 1e-9), 'and V again goes back');

  console.log('== every tool, turned and square on, with the same places');
  // base geometry for the tools that need some: a rectangle, a line crossing it, a circle, a loose path
  const base = () => pc((U) => {
    const w = window.partcraft, S = w.S, e = w.editor;
    e.setTool('select');
    e.host.commit('base', (k) => {
      k.entities.length = 0; k.constraints.length = 0; k.texts = [];
      S.addRect(k, [-2 * U, -U], [0, U]);
      S.addLine(k, [-3 * U, 0.3 * U], [U, 0.3 * U]);
      S.addCircle(k, [2 * U, -U], 0.6 * U);
      S.addLine(k, [1.2 * U, U], [2.2 * U, 1.8 * U]);
    });
    e.sel.clear(); e.draw();
    return true;
  }, U);
  const byType = async (type, i = 0) => (await sk()).entities.filter((e) => e.type === type)[i].id;
  const select = (ids) => ed((ids) => { const e = window.partcraft.editor; e.sel = new Set(ids); }, ids);
  const P = (x, y) => [x * U, y * U];
  const TOOLS = {
    centerline: async () => { await click(P(-3, 2)); await click(P(-1, 2.6)); },
    arc: async () => { await click(P(1.5, 0.3)); await click(P(2.4, 0.3)); await click(P(1.5, 1.2)); },
    point: async () => { await click(P(-3, -2)); },
    fillet: async () => { await click(P(-2, -1)); await typeBox(Math.round(0.3 * U)); },
    spline: async () => { await click(P(-3, 1.6)); await click(P(-2, 2.4)); await click(P(-1, 1.7)); await click(P(0, 2.3)); await page.keyboard.press('Enter'); },
    cspline: async () => { await click(P(-3, -1.5)); await click(P(-2, -2.4)); await click(P(-1, -1.6)); await click(P(0, -2.2)); await page.keyboard.press('Enter'); },
    trim: async () => { await click(P(-2.6, 0.3)); },
    extend: async () => { await click(P(1.35, 1.12)); },
    offset: async () => { await click(P(2 - 0.6, -1)); await click(P(2 - 1.1, -1)); await typeBox(Math.round(0.3 * U)); },
    mirror: async () => { await select([await byType('circle')]); await tool('mirror'); await click(P(1.7, 1.4)); },
    polygon: async () => { await click(P(-3, -1.8)); await click(P(-2.3, -1.8)); await typeBox(5); },
    slot: async () => { await click(P(-3, 2)); await click(P(-1.5, 2)); await click(P(-2.2, 2.4)); },
    lpattern: async () => { await select([await byType('circle')]); await tool('lpattern'); await click(P(2, -1)); await click(P(3.4, -1)); await typeBox(3); },
    cpattern: async () => { await select([await byType('circle')]); await tool('cpattern'); await click(P(0.6, -1.6)); await typeBox(3); },
    ppattern: async () => { await select([await byType('circle')]); await tool('ppattern'); await click(P(1.7, 1.4)); await typeBox(3); },
    ellipse: async () => { await click(P(-2, 2)); await click(P(-1, 2.2)); await click(P(-2, 2.5)); },
    earc: async () => { await click(P(-2, -2)); await click(P(-1, -2)); await click(P(-2, -1.6)); await click(P(-1, -2)); await click(P(-3, -2)); },
    conic: async () => { await click(P(-3, 1.8)); await click(P(-1, 1.8)); await click(P(-2, 2.8)); await typeBox(0.5); },
    tarc: async () => { await click(P(2.2, 1.8)); await click(P(3, 1.4)); },
    paste: async () => { await select([await byType('circle')]); await page.keyboard.press('Control+c'); await wait(100); await page.keyboard.press('Control+v'); await wait(150); await click(P(-3, -2)); },
  };
  const shape = async () => { const k = await sk(); return { types: k.entities.map((e) => e.type).sort().join(), pts: k.entities.filter((e) => e.type === 'point').map((e) => [e.x, e.y]), r: k.entities.filter((e) => e.r !== undefined).map((e) => e.r).sort((a, b) => a - b), n: k.constraints.length }; };
  const runTool = async (name) => {
    await base(); const b = await shape();
    if (!['mirror', 'lpattern', 'cpattern', 'ppattern', 'paste'].includes(name)) await tool(name);
    let err = null;
    try { await TOOLS[name](); } catch (e) { err = e.message.split('\n')[0]; await page.keyboard.press('Escape'); }
    await wait(150);
    const a = await shape();
    await tool('select');
    return { b, a, err };
  };
  const tol = 3 / (await ed(() => { window.partcraft.editor.syncMap(); return window.partcraft.editor.view.s; }));
  await ed(() => window.partcraft.editor.fit());
  await wait(200);
  for (const name of Object.keys(TOOLS)) {
    await pc(() => window.partcraft.view.view('iso'));
    await ed((U) => { const e = window.partcraft.editor; e.host.keptFit({ x0: -3.4 * U, y0: -2.6 * U, x1: 3.8 * U, y1: 3 * U }); }, U);
    await wait(250);
    const turned = await runTool(name);
    await page.click('[data-sketch-square]'); await wait(250);
    await ed((U) => window.partcraft.editor.setView({ cx: 0, cy: 0, s: Math.min(1100 / (7 * U), 520 / (5.6 * U)) }), U);
    const square = await runTool(name);
    await page.click('[data-sketch-square]'); await wait(250);
    const changed = turned.a.types !== turned.b.types || JSON.stringify(turned.a.pts) !== JSON.stringify(turned.b.pts) || turned.a.n !== turned.b.n;
    const agree = turned.a.types === square.a.types && turned.a.n === square.a.n && turned.a.pts.length === square.a.pts.length
      && turned.a.pts.every((p) => square.a.pts.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.max(tol * 2, 0.06 * U)));
    ok(!turned.err && !square.err && changed && agree, `${name}: turned as square on${turned.err || square.err ? ' (' + (turned.err || square.err) + ')' : ''}${!changed ? ' (nothing changed)' : ''}${agree ? '' : ` (turned ${turned.a.types} n=${turned.a.n}; square ${square.a.types} n=${square.a.n})`}`);
    if (!agree) say(`turned ${JSON.stringify(turned.a.pts.map((p) => p.map((v) => +(v / U).toFixed(2))))}\nsquare ${JSON.stringify(square.a.pts.map((p) => p.map((v) => +(v / U).toFixed(2))))}`);
  }

  console.log('== typed sizes and coordinates, and the grid, turned');
  await pc(() => window.partcraft.view.view('iso'));
  await wait(200);
  await ed((U) => window.partcraft.editor.host.keptFit({ x0: -3 * U, y0: -2 * U, x1: 3 * U, y1: 2 * U }), U);
  await ed(() => window.partcraft.editor.host.commit('clear', (k) => { k.entities.length = 0; k.constraints.length = 0; }));
  await tool('line');
  await click([-U, -U]); await move([U, -0.4 * U]);
  await page.keyboard.type('40');
  await page.waitForSelector('[data-dim-input]:not([hidden])');
  const boxAt = await page.locator('[data-dim-input]').boundingBox(), ptr = await at([U, -0.4 * U]);
  ok(Math.hypot(boxAt.x - ptr[0], boxAt.y - ptr[1]) < 120, 'the size box is beside the pointer in the turned view');
  await page.press('[data-dim-input]', 'Enter'); await wait(250);
  s = await sk();
  ok(lines(s).length === 1 && Math.abs(Math.hypot(lines(s)[0][1][0] - lines(s)[0][0][0], lines(s)[0][1][1] - lines(s)[0][0][1]) - 40) < 1e-6 && s.constraints.some((c) => c.value === 40), 'a typed length draws the line that long, with its dimension');
  await page.keyboard.type('@0, 25'); await wait(100);
  await page.keyboard.press('Enter'); await wait(250);
  s = await sk();
  ok(lines(s).length === 2 && Math.abs(Math.hypot(lines(s)[1][1][0] - lines(s)[1][0][0], lines(s)[1][1][1] - lines(s)[1][0][1]) - 25) < 1e-6, 'a typed coordinate places the next point');
  await page.keyboard.press('Escape'); await tool('select');
  await page.click('[data-sketch-grid]'); await wait(300);
  await shot('keep-8-grid');
  await page.click('[data-sketch-grid]'); await wait(200);

  console.log('== finish the sketch and extrude it');
  await ed((U) => window.partcraft.editor.host.commit('rect', (k) => { const S = window.partcraft.S; k.entities.length = 0; k.constraints.length = 0; S.addRect(k, [-U, -U], [U, U]); }), U);
  await pc(() => window.partcraft.view.view('iso'));
  await wait(300);
  await tool('select');
  await ed(() => window.partcraft.editor.sel.clear());
  const c9 = await cam();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.partcraft.mode === 'model');
  await wait(500);
  ok(same(c9, await cam(), 1e-9), 'finishing the sketch leaves the camera where it is');
  await h.tool('extrude'); await wait(500);
  const okBtn = await page.$('[data-cmd="ok"]:visible, dialog[open] button[data-key="ok"]');
  if (okBtn) await okBtn.click(); else await page.keyboard.press('Enter');
  await wait(600); await h.built();
  ok(await pc(() => (window.partcraft.regen.mesh?.indices?.length || 0) > 0 && window.partcraft.part.features.some((f) => f.type === 'extrude')), 'it extrudes to a body');
  await shot('keep-6-extruded');

  console.log('== edit it again, and Project an edge of the body');
  await pc(() => window.partcraft.view.view('iso'));
  await wait(300);
  const c10 = await cam();
  await pc(() => window.partcraft.editSketch(window.partcraft.part.features.find((f) => f.type === 'sketch').id));
  await wait(500);
  ok(same(c10, await cam(), 1e-9) && await ed(() => window.partcraft.editor.turned), 'editing an existing sketch leaves the camera too');
  await page.keyboard.press('Escape'); await wait(400);
  await page.click('[data-plane="right"]').catch(() => {});
  await h.tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch', null, { timeout: 8000 });
  await wait(300);
  await tool('project');
  const edge = await pc(() => { const v = window.partcraft.view, r = window.partcraft.editor.canvas.getBoundingClientRect(); for (let y = r.top + 90; y < r.bottom - 60; y += 4) for (let x = r.left + 60; x < r.right - 60; x += 4) { const hit = v.pickAt(x, y, { planes: false }); if (hit && hit.kind === 'edge' && document.elementFromPoint(x, y) === window.partcraft.editor.canvas) return [x, y]; } return null; });
  if (edge) { const n1 = (await sk()).entities.length; await page.mouse.move(...edge); await wait(60); await page.mouse.down(); await page.mouse.up(); await wait(300); ok((await sk()).entities.length > n1, `project: an edge of the body is taken in the turned view (${await status()})`); }
  else ok(false, 'project: found no visible edge to click');
  await shot('keep-7-project');
  await page.keyboard.press('Escape'); await wait(100); await page.keyboard.press('Escape'); await wait(400);

  console.log('== the default setting: the view turns square, as before');
  await setting('square');
  await pc(() => window.partcraft.view.view('iso'));
  await wait(300);
  const c11 = await cam();
  await pc(() => window.partcraft.editSketch(window.partcraft.part.features.find((f) => f.type === 'sketch').id));
  await wait(500);
  ok(!same(c11, await cam(), 1e-6) && await ed(() => !window.partcraft.editor.kept), 'the view turned square to the sketch');
  await page.click('[data-sketch-square]'); await wait(300);
  ok(same(c11, await cam(), 1e-9) && await ed(() => window.partcraft.editor.kept), 'Square to the sketch goes back to the view it had');
  await page.click('[data-sketch-square]'); await wait(300);
  await tool('select'); await page.keyboard.press('Escape'); await wait(500);
  ok(await pc(() => window.partcraft.mode === 'model'), 'and the sketch closes');
  ok(!h.problems.length, `no console errors (${h.problems.slice(0, 4).join(' | ')})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fs = await import('node:fs');
  const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const { launch, labCookie, BASE, machine } = await import('../gpu-remote/browser.mjs');
  const { quietInit } = await import('./browser-harness.mjs');
  const OUT = path.join(REPO, 'tmp/shots/mw1429'); fs.mkdirSync(OUT, { recursive: true });
  let pass = 0, fail = 0;
  const say = (line) => { console.log(line); fs.appendFileSync(path.join(OUT, 'results.txt'), line + '\n'); };
  fs.rmSync(path.join(OUT, 'results.txt'), { force: true });
  const ok = (c, m) => { if (c) { pass++; say('  ok   ' + m); } else { fail++; say('  FAIL ' + m); } };
  const browser = await launch({ webgl: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies(labCookie());
  await ctx.addCookies([{ name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/' }]);   // the checks read English words
  await quietInit(ctx);
  await ctx.addInitScript(() => { try { localStorage.removeItem('partcraft.exactKernel'); } catch { /* no storage */ } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await page.evaluate(() => window.partcraft.built());
  const h = { page, ok, problems, pc: (fn, a) => page.evaluate(fn, a), built: () => page.evaluate(() => window.partcraft.built()),
    shot: async (n) => { await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, n + '.png') }); },
    tool: (c) => page.click(`.pc-tools [data-cmd="${c}"]`), statusText: () => page.textContent('[data-status]') };
  try { console.log('machine: ' + await machine(await browser.newPage())); await run(h); } catch (e) { fail++; say('  FAIL ' + (e.stack || e.message)); say('  ' + problems.slice(0, 8).join('\n  ')); await page.screenshot({ path: path.join(OUT, 'zz-failure.png') }).catch(() => {}); }
  await browser.close();
  say(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
}
