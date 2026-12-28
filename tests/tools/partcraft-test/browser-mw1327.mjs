#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1327.mjs — MW.1327 by real pointer input on https://getcadcraft.com/lab/partcraft (headless Chromium): Move body's
 * snap marks and tip, From and To clicked on marks with the body following the pointer, the step reopened and rebuilt, Esc,
 * a mark dragged onto a face (a copy, the faces touching) and a pin's round end dragged onto a hole's rim. browser-bodies.mjs
 * runs run(h) too (reference kernel); on its own, --addon runs it on the Exact Solids add-on, as the page ships (an argument,
 * not PC_EXACT: the workstation runner does not pass environment variables on):
 *   node tools/partcraft-test/browser-mw1327.mjs [--addon] [--state <file>] [--out <dir>]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, built, shot } = h;
  const wait = (ms = 150) => page.waitForTimeout(ms);
  const near = (a, b, t = 1e-6) => !!a && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= t);
  const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await built(); };
  const last = () => pc(() => window.partcraft.part.features.at(-1));
  const bodies = () => pc(() => (window.partcraft.regen.bodies || []).map((b) => ({ id: b.id, volume: b.volume, box: [...b.bbox.min, ...b.bbox.max] })));
  const box = async (id) => (await bodies()).find((b) => b.id === id)?.box;
  const results = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok' || r.warning).map(([k, r]) => k + ': ' + (r.message || r.warning)).join('; '));
  const control = (label) => page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
  const moveType = async (v) => { await control('Move').selectOption(v); await built(); await wait(); };
  const screenOf = (p) => pc((p) => { const v = window.partcraft.view, cam = v.camera; const q = cam.position.clone().set(p[0], p[1], p[2]).project(cam); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
  const hover = async (p) => { const [x, y] = await screenOf(p); await page.mouse.move(x - 40, y - 30); await page.mouse.move(x, y, { steps: 4 }); await wait(); };
  const clickWorld = async (p) => { await hover(p); await page.mouse.down(); await page.mouse.up(); await built(); await wait(); };
  const drag = async (a, b, { hold = false } = {}) => {
    await hover(a); await page.mouse.down();
    const [x, y] = await screenOf(b); await page.mouse.move(x, y, { steps: 12 }); await wait();
    if (!hold) { await page.mouse.up(); await built(); await wait(); }
  };
  const tip = () => pc(() => { const t = document.querySelector('[data-snap-tip]'); return t && !t.hidden ? t.textContent : ''; });
  const marks = () => pc(() => window.partcraft.view.overlays.get('movebody-snap')?.userData.marks || []);
  const ghost = () => pc(() => window.partcraft.view.overlays.get('movebody-snap-preview')?.userData.matrix || null);
  const slotOn = (key) => page.locator(`[data-props] [data-bslot="${key}"].is-primary`).count();
  const panelText = () => page.textContent('[data-props]');
  const openPart = async (build, arg) => {
    const json = await pc(build, arg);
    const load = async () => { await pc((t) => window.partcraft.openText(t, 'Marks.partcraft.json'), json); await built(); return pc(() => window.partcraft.part.features.length); };
    if (!(await load())) { console.log('    (the part did not open: "' + await h.statusText() + '" ' + h.problems.join(' | ') + '; trying once more)'); await wait(3000); await load(); }
    await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
    await wait(400);
  };
  const twoBoxes = () => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Marks');
    const a = S.newSketch(); S.addRect(a, [0, 0], [20, 10]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 8 });
    const b = S.newSketch(); S.addRect(b, [40, 30], [70, 60]);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: b });
    P.addFeature(part, 'extrude', { sketch: s2.id, depth: 15, op: 'new' });
    return JSON.stringify(part);
  };
  /** The body ids of the part on screen, in the order they were made (new ids are not always f2, f4: live editing numbers them its own way). */
  let ids = [];
  /** More › Move body with the first body alone ticked. */
  const moveBody = async () => {
    ids = (await bodies()).map((b) => b.id);
    const id = ids[0];
    await page.keyboard.press('Escape');
    await menu('movebody');
    const f = await last();
    if (f.bodies.join() !== id) {
      for (const b of f.bodies) { await page.click(`[data-props] [data-bodies="bodies"] label[data-body="${b}"]`); await built(); }
      await page.click(`[data-props] [data-bodies="bodies"] label[data-body="${id}"]`); await built();
    }
    await wait();
  };

  console.log('\n== MW.1327: snap marks, From and To by clicks');
  await h.open?.();   // a fresh page: run after the other body checks, their last part and its open tabs stay otherwise
  await page.waitForTimeout(800);
  if (h.addon) await page.waitForFunction(() => window.ccExactSolids, null, { timeout: 30000 });
  else await pc(() => window.partcraft.exactReady());
  const offered = page.locator('[data-autosave-discard-all]');   // the parts the earlier checks left unsaved, offered back
  if (await offered.count()) { await offered.click(); await wait(400); }
  await openPart(twoBoxes);
  await moveBody();
  let ms = await marks();
  ok(ms.length === 27 && ms.filter((m) => m.mark === 'corner').length === 8 && ms.filter((m) => m.mark === 'mid').length === 12 && ms.filter((m) => m.mark === 'face').length === 6 && ms.filter((m) => m.mark === 'body').length === 1, `the ticked box shows 8 corners, 12 edge middles, 6 face centers and its middle (${ms.length})`);
  await moveType('points');
  await page.click('[data-props] [data-bslot="from"]'); await wait();
  await hover([10, 0, 8]);
  ok((await tip()) === 'middle of edge', `the pointer near a dot names it (${await tip()})`);
  await shot('mw1327-marks');
  await page.mouse.down(); await page.mouse.up(); await built(); await wait();
  let f = await last();
  ok(f.from?.kind === 'mark' && f.from.mark === 'mid' && near(f.from.p, [10, 0, 8]) && (await slotOn('to')) === 1, `a click saves the edge's middle and To waits (${f.from?.mark} ${f.from?.p})`);
  ms = await marks();
  ok(ms.length === 27 + 26, `while To is picked every body has its dots (${ms.length})`);
  await hover([55, 45, 15]);
  let G = await ghost();
  ok(G && near([G[12], G[13], G[14]], [45, 45, 7], 1e-4), `the body follows the pointer onto the dot under it: shifted by (45, 45, 7) (${G && [G[12], G[13], G[14]].map((v) => +v.toFixed(4))})`);
  await hover([70, 45, 15]);
  G = await ghost();
  ok(G && near([G[12], G[13], G[14]], [60, 45, 7], 1e-4) && (await tip()) === 'middle of edge', 'and on to the next dot');
  await shot('mw1327-follow');
  await clickWorld([55, 45, 15]);
  f = await last();
  ok(f.to?.kind === 'mark' && f.to.mark === 'face' && near(await box(ids[0]), [45, 45, 7, 65, 55, 15]), `To on the face center of B's top: A's edge middle is on it to 1e-6 (${await box(ids[0])}) ${await results()}`);
  ok((await ghost()) === null, 'the preview goes when the pick is done');
  await page.keyboard.press('Escape'); await wait();
  await pc((id) => window.partcraft.selectFeature(id), f.id); await wait();
  const words = await panelText();
  ok(/middle of edge/.test(words) && /center of face/.test(words), 'the step reopens with both picks named');
  await pc((id) => window.partcraft.selectFeature(id), ids[1]); await wait();
  await control('Depth').fill('25'); await control('Depth').press('Enter'); await built(); await wait();
  ok(near(await box(ids[0]), [45, 45, 17, 65, 55, 25]), `B made 25 deep: A follows onto the face's center (${await box(ids[0])}) ${await results()}`);
  await pc((id) => window.partcraft.selectFeature(id), f.id); await wait();
  const before = JSON.stringify(await last());
  await page.click('[data-props] [data-bslot="to"]'); await wait();
  await hover([70, 45, 25]);
  ok((await ghost()) !== null, 'picking To again draws the preview');
  await page.keyboard.press('Escape'); await wait(300);
  ok((await ghost()) === null && JSON.stringify(await last()) === before, 'Esc gives up with nothing changed');

  console.log('\n== MW.1327: a mark dragged onto a face, with Copy');
  await openPart(twoBoxes);
  await moveBody();
  await page.click('[data-props] label:has-text("Copy (keep the original too)")'); await built(); await wait();
  await drag([10, 5, 0], [55, 45, 15], { hold: true });
  ok((await ghost()) !== null && /Let go/.test(await page.textContent('[data-status]')), 'the preview and the status line show where it would go');
  await shot('mw1327-drag');
  await page.mouse.up(); await built(); await wait();
  f = await last();
  const cp = await box(`${ids[0]}@${f.id}#1`);
  ok(f.mode === 'align' && f.slide === true && f.copy === true && near(cp, [45, 40, 15, 65, 50, 23]), `one Align step: the copy stands on B, faces touching (${cp}) ${await results()}`);
  ok(/center of face/.test(await panelText()), 'the two marks are named in the step');
  await shot('mw1327-dropped');
  // the union of B and the copy: one body whose volume is the two added
  await openPart(([id, a, b]) => { const { P } = window.partcraft; const part = P.readPart(P.toJSON(window.partcraft.part)); P.addFeature(part, 'combine', { op: 'join', target: b, tools: [a + '@' + id + '#1'] }); return P.toJSON(part); }, [f.id, ...ids]);
  const joined = (await bodies()).find((b) => b.id === ids[1]);
  ok((await bodies()).length === 2 && joined && Math.abs(joined.volume - (13500 + 1600)) < 1e-6, `joined: one body of 15100 (${joined?.volume}) ${await results()}`);
  await openPart(twoBoxes);
  await moveBody();
  const was = JSON.stringify(await last());
  await drag([10, 0, 8], [55, 45, 15]);
  ok((await last()).mode === 'points' && near(await box(ids[0]), [45, 45, 7, 65, 55, 15]), `an edge middle let go on a face's center: Point to point (${await box(ids[0])})`);
  await page.keyboard.press('Control+z'); await built(); await wait();
  ok(JSON.stringify(await last()) === was && near(await box(ids[0]), [0, 0, 0, 20, 10, 8]), 'one Undo takes the drag back');

  console.log('\n== MW.1327: a pin onto a hole');
  await openPart(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Pin');
    const a = S.newSketch(); S.addCircle(a, [0, 0], 4);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    const b = S.newSketch(); S.addRect(b, [30, 0], [60, 30]); S.addCircle(b, [45, 15], 4);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: b });
    P.addFeature(part, 'extrude', { sketch: s2.id, depth: 6, op: 'new' });
    return JSON.stringify(part);
  });
  await moveBody();
  await hover([0, 0, 20]);
  ok((await tip()) === 'center of round end', `a round end's mark is named (${await tip()})`);
  await drag([0, 0, 0], [45, 15, 6]);
  f = await last();
  ok(f.mode === 'align' && f.align === 'line' && near(await box(ids[0]), [41, 11, 6, 49, 19, 26]), `the pin's end on the rim, the axes one line (${await box(ids[0])}) ${await results()}`);
  await shot('mw1327-pin');
  // an edge's middle let go on another box's upright edge: the edge turns to lie along it
  await openPart(twoBoxes);
  await moveBody();
  await drag([10, 0, 8], [70, 30, 7.5]);
  f = await last();
  const along = await box(ids[0]);
  ok(f.mode === 'align' && f.align === 'line' && f.slide === true && Math.abs(along[5] - along[2] - 20) < 1e-6 && Math.abs((along[2] + along[5]) / 2 - 7.5) < 1e-6, `an edge's middle on an upright edge: the 20 mm edge lies along it (${along}) ${await results()}`);

  console.log('\n== MW.1327: a round end dragged onto the side of a round body');
  await openPart(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Round');
    const a = S.newSketch(); S.addCircle(a, [0, 0], 4);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    const b = S.newSketch(); S.addCircle(b, [30, 0], 8);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: b });
    P.addFeature(part, 'extrude', { sketch: s2.id, depth: 30, op: 'new' });
    return JSON.stringify(part);
  });
  await moveBody();
  // a spot on B's side that faces the viewer, away from every dot
  const side = await pc(() => { const c = window.partcraft.view.camera, d = c.position.clone().set(0, 0, 1).applyQuaternion(c.quaternion); const l = Math.hypot(d.x, d.y); return [30 + 8 * d.x / l, 8 * d.y / l, 9]; });
  await drag([0, 0, 0], side);
  f = await last();
  const ax = await box(ids[0]);
  ok(f.mode === 'align' && f.align === 'line' && !!ax && Math.abs((ax[0] + ax[3]) / 2 - 30) < 1e-6 && Math.abs((ax[1] + ax[4]) / 2) < 1e-6 && Math.abs(ax[5] - ax[2] - 20) < 1e-6, `a round end let go on a round face: the two axes are one line (${ax}) ${await results()}`);
  await shot('mw1327-round');

  console.log('\n== MW.1327: a part with many edges');
  await openPart(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Many');
    const a = S.newSketch(); const n = 150, at = (i) => [40 * Math.cos(2 * Math.PI * i / n), 40 * Math.sin(2 * Math.PI * i / n)];
    let first = null, end = null;
    for (let i = 0; i < n; i++) { const l = S.addLine(a, end ?? at(0), i === n - 1 ? first : at(i + 1)); first ??= l.p1; end = l.p2; }
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
    return JSON.stringify(part);
  });
  await page.keyboard.press('Escape');
  await menu('movebody'); await wait(600);
  const shown = (await marks()).length;
  ok(await page.locator('[data-props] [data-snap-many]').count() === 1 && shown > 100 && shown < 903, `450 edges: the panel says only part of the dots are drawn (${shown} of 903)`);
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const addon = process.argv.includes('--addon');
  const h = await startHarness({ ...cliArgs(), ...(addon ? { exact: false } : {}) });
  try {
    if (addon) {
      h.addon = true;
      await h.pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
    }
    await run(h);
    if (addon) {
      const krn = await h.pc(() => ({ krn: window.partcraft.regen.krn?.engine || null, occt: !!window.partcraft.regen.exact }));
      h.ok(!!krn.krn && !krn.occt, `built by the Exact Solids add-on (${krn.krn}), not the reference kernel`);
    }
  } catch (err) { await h.failed(err); }
  await h.finish();
}
