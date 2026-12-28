#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-joint-origin.mjs — MW.1274 joints on a corner, an edge middle and a circle center at https://getcadcraft.com/lab/partcraft, by real clicks.
 *   tools/gpu-remote/run.sh --session mw1483 --lab --timeout 600 -- tools/partcraft-test/browser-joint-origin.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1483/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, e = 1e-3) => !!a && a.every((v, i) => Math.abs(v - b[i]) < e);
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); localStorage.setItem('cc-workspace', 'standard'); } catch { /* private */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const problems = [];
let limited = 0;
page.on('console', (m) => { if (m.type() === 'error' && /429|Too Many/.test(m.text())) limited++; if (m.type() === 'error' && !/\/api\/(library|account)\//.test(m.location()?.url || '') && !/429|Too Many/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const settle = async () => { await pc(() => window.partcraft.built()); await page.waitForTimeout(300); await pc(() => window.partcraft.built()); };
const noRecover = async () => { await page.waitForTimeout(600); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close()); };
const shot = async (n) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await settle(); await noRecover();
  console.log('machine: ' + await machine(page));
  const text = await pc(async () => {
    const { P, S } = window.partcraft;
    const A = await import('/assets/apps/partcraft/dev/assembly.js'), V = await import('/assets/apps/partcraft/dev/vec.js');
    const make = (name, w, d, hole) => {
      const p = P.newPart(name), a = S.newSketch(); S.addRect(a, [0, 0], [w, d]);
      const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
      const e1 = P.addFeature(p, 'extrude', { sketch: s1.id, depth: 10 });
      const b = S.newSketch(); S.addPoint(b, hole[0], hole[1]);
      const s2 = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: b });
      P.addFeature(p, 'hole', { sketch: s2.id, kind: 'simple', d: 8, depth: 10, through: true });
      return p;
    };
    const asm = A.newAssembly('Origins');
    A.insertPart(asm, make('Plate', 100, 60, [20, 20]));
    A.insertPart(asm, make('Bracket', 30, 20, [15, 10]), { place: V.translation([150, 0, 0]) });
    return A.toJSON(asm);
  });
  const wait = async () => { await page.waitForTimeout(700); await settle(); await page.waitForTimeout(300); };
  const openAsm = async (t) => {
    await pc((t) => window.partcraft.openText(t, 'Origins.partcraft-asm.json'), t);
    if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForTimeout(500); await settle(); await noRecover();
    await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
    await page.waitForTimeout(600);
  };
  await openAsm(text);
  const screen3d = (p) => pc((p) => { const v = new window.partcraft.host.THREE.Vector3(...p).project(window.partcraft.view.camera), r = window.partcraft.view.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, p);
  /** A point of instance k's own coordinates, in the world as drawn. */
  const world = (k, p) => pc(async ([k, p]) => { const V = await import('/assets/apps/partcraft/dev/vec.js'); const i = window.partcraft.asm.instances[k]; return V.applyMat(window.partcraft.view.instances.find((x) => x.id === i.id).matrix, p); }, [k, p]);
  const dir = (k, d) => pc(async ([k, d]) => { const V = await import('/assets/apps/partcraft/dev/vec.js'); const i = window.partcraft.asm.instances[k]; return V.applyDir(window.partcraft.view.instances.find((x) => x.id === i.id).matrix, d); }, [k, d]);
  const hoverAt = async (k, local) => {
    const [x, y] = await screen3d(await world(k, local));
    await page.mouse.move(x - 3, y - 3); await page.mouse.move(x, y); await page.waitForTimeout(350);
    return { x, y, kind: await pc(() => window.partcraft.view.canvas.parentElement.dataset.jointOrigin || '') };
  };
  const clickAt = async (k, local) => { const h = await hoverAt(k, local); await page.mouse.click(h.x, h.y); await page.waitForTimeout(400); return h.kind; };
  const joints = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.asm.joints)));
  const startJoint = async () => { await page.click('.pc-tools [data-cmd="asm-joint"]'); await page.waitForTimeout(300); };
  const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]'); await wait(); };
  const meet = async (a, b) => { const p = await world(0, a), q = await world(1, b); return { ok: near(p, q, 1e-4), words: p.map((v) => v.toFixed(3)) + ' / ' + q.map((v) => v.toFixed(3)) }; };

  // corner, edge middle, hole rim: a mark on hover, and the two origins meet
  const cases = [
    ['corner', [98.5, 59, 10], [100, 60, 10], [1, 1, 10], [0, 0, 10]],
    ['middle', [51, 1, 10], [50, 0, 10], [16, 19, 10], [15, 20, 10]],
    ['center', [24.3, 20, 10], [20, 20, 10], [19.3, 10, 10], [15, 10, 10]],
  ];
  for (const [kind, ha, a, hb, b] of cases) {
    await startJoint();
    const first = await hoverAt(0, ha);
    ok(first.kind === kind, kind + ': the plate shows its mark on hover (' + first.kind + ')');
    await shot('joint-mark-' + kind);
    await clickAt(0, ha);
    const second = await clickAt(1, hb); await wait();
    const j = (await joints())[0];
    ok(j && j.a.origin && j.b.origin && j.type === 'rigid', kind + ': a rigid joint that keeps both origins (' + second + ')');
    const m = await meet(a, b);
    ok(m.ok, kind + ': the two origins meet (' + m.words + ')');
    const za = await dir(0, [0, 0, 1]), zb = await dir(1, [0, 0, 1]);
    ok(near(za, zb.map((v) => -v), 1e-6), kind + ': the two faces face each other');
    await shot('joint-' + kind);
    if (kind !== 'center') await undo();
  }
  // offsets in the joint's panel
  const panel = () => pc(() => document.querySelector('[data-joint-value="offset"]')?.closest('div')?.parentElement?.textContent || '');
  ok((await panel()).includes('Offset Z (mm)') && (await panel()).includes('Offset X (mm)') && (await panel()).includes('the center of a circle'), 'the panel has Offset X, Y and Z and names the origin');
  const p0 = await world(1, [15, 10, 10]);
  const x = page.locator('[data-joint-value="ox"]').first();
  await x.fill('10'); await x.press('Enter'); await wait();
  const p1 = await world(1, [15, 10, 10]), ax = await dir(0, [1, 0, 0]);
  ok(near(p1, p0.map((v, i) => v + 10 * ax[i]), 1e-4), 'Offset X 10 moves the bracket 10 mm along the plate face\'s first edge (' + p1.map((v, i) => (v - p0[i]).toFixed(3)) + ')');
  await x.fill('0'); await x.press('Enter'); await wait();
  // the panel's "Center on" says what the end sits on, and the face's own origin can be chosen instead
  const center = page.locator('[data-props] select').nth(1);
  const said = await center.evaluate((el) => el.options[el.selectedIndex].textContent);
  ok(said === 'the center of a circle', 'Center on shows the circle center (' + said + ')');
  await center.selectOption(''); await wait();
  ok(!(await joints())[0].a.origin && (await joints())[0].b.origin, "choosing the face's own origin drops that end's origin");
  await undo();
  ok((await joints())[0].a.origin, 'one Undo brings it back');
  // a click well inside the faces is a face joint as before
  await undo(); await undo(); await undo();
  while ((await joints()).length) await undo();
  await startJoint();
  const inside = await clickAt(0, [70, 40, 10]);
  await clickAt(1, [6, 15, 10]); await wait();
  let j = (await joints())[0];
  ok(!inside && j && !j.a.origin && !j.b.origin, 'a click in the middle of a face makes a face joint, no origin');
  await undo();
  // save, edit the plate so the corner moves, open
  await startJoint();
  await clickAt(0, [98.5, 59, 10]); await clickAt(1, [1, 1, 10]); await wait();
  ok((await meet([100, 60, 10], [0, 0, 10])).ok, 'corner joint again');
  const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/assembly.js')).toJSON(window.partcraft.asm));
  await openAsm(saved);
  ok((await meet([100, 60, 10], [0, 0, 10])).ok && (await joints())[0].a.origin, 'saved and opened: the same');
  const id = await pc(() => window.partcraft.asm.instances[0].id);
  await page.click(`[data-inst="${id}"]`);
  await page.click('.pc-tools [data-cmd="asm-edit"]'); await wait();
  await pc(() => { const p = window.partcraft; p.commit('widen', () => { for (const e of p.part.features[0].sketch.entities) if (e.type === 'point' && Math.abs(e.x - 100) < 1e-6) e.x = 130; }); });
  await wait();
  await page.click('.pc-tools [data-cmd="asm-back"]'); await wait();
  const m = await meet([130, 60, 10], [0, 0, 10]);
  ok(m.ok, 'the plate edited 30 mm wider: the joint follows its corner (' + m.words + ')');
  await shot('joint-follows');

  // ---------------------------------------------------------------- MW.1483: the mark dragged with catches; offsets measured from faces
  console.log('MW.1483');
  const text2 = await pc(async () => {
    const { P, S } = window.partcraft;
    const A = await import('/assets/apps/partcraft/dev/assembly.js'), V = await import('/assets/apps/partcraft/dev/vec.js');
    const plate = P.newPart('Plate'), a = S.newSketch(); S.addRect(a, [0, 0], [80, 50]);
    const s1 = P.addFeature(plate, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    const e1 = P.addFeature(plate, 'extrude', { sketch: s1.id, depth: 10 });
    const b = S.newSketch(); S.addPoint(b, 20, 20);
    const s2 = P.addFeature(plate, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: b });
    P.addFeature(plate, 'hole', { sketch: s2.id, kind: 'simple', d: 8, depth: 10, through: true });
    const c = S.newSketch(); S.addRect(c, [40, 30], [60, 40]);
    const s3 = P.addFeature(plate, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: c });
    P.addFeature(plate, 'extrude', { sketch: s3.id, op: 'cut', depth: 4 });
    const pin = P.newPart('Pin'), r = S.newSketch(); S.addRect(r, [-8, -8], [8, 8]);
    const p1 = P.addFeature(pin, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: r });
    P.addFeature(pin, 'extrude', { sketch: p1.id, depth: 20 });
    const asm = A.newAssembly('Mark');
    A.insertPart(asm, plate); A.insertPart(asm, pin, { place: V.translation([130, 0, 0]) });
    return A.toJSON(asm);
  });
  await openAsm(text2);
  const scr = async (k, local) => screen3d(await world(k, local));
  const pinAt = () => world(1, [0, 0, 20]);
  const on = async (p) => near(await pinAt(), await world(0, p), 1e-4);
  const where = async () => (await pinAt()).map((v) => v.toFixed(3)).join(' ');
  const markAt = () => pc(() => (window.partcraft.view.canvas.parentElement.dataset.jointMark || '').split(',').map(Number));
  const tag = () => pc(() => { const e = document.querySelector('[data-joint-mark-tag]'); return e ? { what: e.dataset.markCatch, at: e.dataset.markAt.split(',').map(Number), text: e.textContent } : null; });
  const problemsNow = () => pc(() => document.querySelector('[data-props] .is-error')?.textContent || '');
  await startJoint();
  await clickAt(0, [78.8, 49.2, 10]); await clickAt(1, [1.5, 1, 20]); await wait();
  let j2 = (await joints())[0];
  ok(j2 && j2.a.origin && (await on([80, 50, 10])), 'the pin sits on the plate\'s top corner (' + await where() + ')');
  const dragFromMark = async (to, { shift = false, release = true } = {}) => {
    const m0 = await markAt(), [x, y] = await scr(0, to);
    await page.mouse.move(m0[0], m0[1]); if (shift) await page.keyboard.down('Shift'); await page.mouse.down();
    await page.mouse.move((m0[0] + x) / 2, (m0[1] + y) / 2, { steps: 4 }); await page.mouse.move(x, y, { steps: 6 }); await page.waitForTimeout(350);
    const t = await tag();
    if (release) { await page.mouse.up(); if (shift) await page.keyboard.up('Shift'); await wait(); }
    return t;
  };
  let tg = await dragFromMark([20.5, 20.3, 10], { release: false });
  ok(tg?.what === 'center' && /Circle center · X .* mm · Y .* mm/.test(tg.text), 'dragging the mark: the hole center is caught and named with X and Y (' + tg?.text + ')');
  await shot('mark-catch');
  await page.mouse.up(); await wait();
  j2 = (await joints())[0];
  ok((await on([20, 20, 10])) && [Math.abs(j2.ox || 0), Math.abs(j2.oy || 0)].sort().join() === '30,60', 'released: the pin sits on the hole, X and Y read its place (' + j2.ox + ', ' + j2.oy + ')');
  ok(j2.a.origin && (await pc((id) => !!document.querySelector('[data-joint-value="ox"]'), 0)), 'the origin stays on the corner (the tick is off) and the panel is still open');
  await undo();
  ok((await on([80, 50, 10])) && !(await joints())[0].ox, 'one Undo puts it back');
  tg = await dragFromMark([31.3, 12.7, 10], { shift: true });
  const atFree = await pinAt(), want = await world(0, [31.3, 12.7, 10]);
  ok(tg?.what === 'free' && near(atFree, want, 0.3), 'with Shift it lands at the pointer, off the catches (' + tg?.text + ')');
  await undo();
  const before = JSON.stringify((await joints())[0]);
  await dragFromMark([45, 12, 10], { release: false });
  await page.keyboard.press('Escape'); await page.mouse.up(); await wait();
  ok(JSON.stringify((await joints())[0]) === before && (await on([80, 50, 10])), 'Esc during the drag puts it back, and the joint stays open (' + !!(await page.$('[data-joint-value="ox"]')) + ')');
  tg = await dragFromMark([45.3, 12.2, 10], { release: false });
  const s0 = tg.at;
  await page.mouse.wheel(0, -100); await page.waitForTimeout(400);
  const t1 = await tag(), moved = Math.hypot(t1.at[0] - s0[0], t1.at[1] - s0[1]);
  const stepSize = await pc(async () => (await import('/assets/apps/partcraft/dev/drag-wheel.js')).dragStep({ size: 80 }));
  ok(tg.what === 'step' && Math.abs(moved - stepSize) < 1e-4, 'a wheel notch moves one Length step (' + moved + ' of ' + stepSize + ')');
  await page.mouse.up(); await wait();
  await undo();
  // the tick: the origin moves to what is caught
  await page.click('[data-joint-move-origin] input');
  await dragFromMark([20.5, 20.3, 10]);
  j2 = (await joints())[0];
  ok((await on([20, 20, 10])) && !j2.ox && !j2.oy && j2.a.origin?.at === 'edge', 'Move the origin to what I catch: the origin goes to the circle, no X or Y offset');
  await page.click('[data-joint-move-origin] input');
  await undo();
  // measured from the right side face
  const keyX = await (async () => { const b4 = await pinAt(); await page.locator('[data-joint-value="ox"]').first().fill('1'); await page.locator('[data-joint-value="ox"]').first().press('Enter'); await wait(); const af = await pinAt(); await undo(); return Math.abs(af[0] - b4[0]) > 0.5 ? 'ox' : 'oy'; })();
  const keyY = keyX === 'ox' ? 'oy' : 'ox';
  const fieldOf = (k) => page.locator('[data-joint-value="' + k + '"]').first();
  const pickFrom = async (k, local) => { await page.click('[data-joint-from="' + k + '"]'); await page.waitForTimeout(300); const [x, y] = await scr(0, local); await page.mouse.click(x, y); await wait(); };
  await pickFrom(keyX, [80, 25, 5]);
  j2 = (await joints())[0];
  ok(j2.from?.[keyX]?.from.at === 'face' && (await on([80, 50, 10])), 'From the right side face: the joint stays where it is (' + JSON.stringify(j2.from?.[keyX]?.d) + ')');
  await fieldOf(keyX).fill('12'); await fieldOf(keyX).press('Enter'); await wait();
  ok(await on([68, 50, 10]), '12 typed: the pin is 12 from that side (' + await where() + ')');
  const editPlate = async (label, fn) => {
    const id = await pc(() => window.partcraft.asm.instances[0].id);
    await page.click(`[data-inst="${id}"]`);
    await page.click('.pc-tools [data-cmd="asm-edit"]'); await wait();
    await pc(([label, src]) => { const p = window.partcraft; p.commit(label, () => { (0, eval)(src)(p.part); }); }, [label, fn.toString()]);
    await wait();
    await page.click('.pc-tools [data-cmd="asm-back"]'); await wait();
    const jid = (await joints())[0].id;
    await page.click(`[data-joint="${jid}"]`).catch(async () => { await page.getByText((await joints())[0].name, { exact: false }).first().click(); }); await page.waitForTimeout(400);
  };
  await editPlate('widen', (part) => { for (const e of part.features[0].sketch.entities) if (e.type === 'point' && Math.abs(e.x - 80) < 1e-6) e.x = 110; });
  ok(await on([98, 50, 10]), 'the plate 30 wider: still 12 from that side (' + await where() + ')');
  await shot('from-widened');
  await pickFrom(keyY, [50, 30, 8]);
  j2 = (await joints())[0];
  ok(j2.from?.[keyY]?.from.at === 'face' && (await on([98, 50, 10])), 'the other offset measured from a face of the pocket (' + j2.from?.[keyY]?.name + ', ' + j2.from?.[keyY]?.d + ')');
  const cutName = j2.from?.[keyY]?.name;
  await editPlate('no pocket', (part) => { part.features.splice(part.features.length - 2, 2); });
  const warn = await problemsNow();
  ok((await on([98, 50, 10])) && cutName && warn.includes(cutName) && /gone/.test(warn), 'the pocket deleted: the joint keeps its place and the warning names what was lost (' + warn + ')');
  await shot('from-lost');
  await page.click('[data-joint-from-clear="' + keyY + '"]'); await wait();
  ok(!(await problemsNow()) && !(await joints())[0].from?.[keyY] && (await on([98, 50, 10])), 'Clear: a plain offset again, no warning, same place');
  await dragFromMark([20.5, 20.3, 10]);
  const saved2 = await pc(async () => (await import('/assets/apps/partcraft/dev/assembly.js')).toJSON(window.partcraft.asm));
  await openAsm(saved2);
  j2 = (await joints())[0];
  ok(/"version": 37/.test(saved2) && j2.from?.[keyX] && (await on([20, 20, 10])), 'saved and opened: the drag and the From pick are kept (' + await where() + ')');
  // the mark dragged before the second side is picked
  await openAsm(text2);
  await startJoint();
  await clickAt(0, [78.8, 49.2, 10]);
  await dragFromMark([20.5, 20.3, 10]);
  await clickAt(1, [1.5, 1, 20]); await wait();
  ok(await on([20, 20, 10]), 'dragged while the joint was being made: the pin arrives on the hole (' + await where() + ')');
  // a joint on a cylinder (Tangent): the mark goes along the axis and round it
  const text3 = await pc(async () => {
    const { P, S } = window.partcraft;
    const A = await import('/assets/apps/partcraft/dev/assembly.js'), V = await import('/assets/apps/partcraft/dev/vec.js');
    const roller = (name, r) => {
      const p = P.newPart(name), sk = S.newSketch(); S.addCircle(sk, [0, 0], r);
      const f = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
      P.addFeature(p, 'extrude', { sketch: f.id, op: 'add', depth: 60 });
      return p;
    };
    const asm = A.newAssembly('Rollers');
    A.insertPart(asm, roller('Big', 20)); A.insertPart(asm, roller('Small', 8), { place: V.translation([60, 0, 0]) });
    return A.toJSON(asm);
  });
  await openAsm(text3);
  const roundAt = async (k) => { const [x, y] = await screen3d(await world(k, k ? [0, 30, 8] : [0, 30, 20])); return [x, y]; };
  await startJoint();
  await page.click('[data-joint-tangent]');
  await page.waitForTimeout(400);
  for (const k of [1, 0]) { const [x, y] = await roundAt(k); await page.mouse.click(x, y); await page.waitForTimeout(500); }
  await wait();
  const ok3 = await page.$('[data-props] [data-tangent-add], [data-props] [data-tangent-make]');
  if (ok3) { await ok3.click(); await wait(); }
  let j3 = (await joints())[0];
  ok(j3 && j3.type === 'tangent' && j3.pair === 'cc', 'a Tangent joint of a roller on a roller (' + (j3 && j3.pair) + ')');
  if (j3) {
    const before3 = [j3.along, j3.around];
    const m0 = await markAt(), [x, y] = await screen3d(await world(0, [0, 45, 20]));
    await page.mouse.move(m0[0], m0[1]); await page.mouse.down(); await page.mouse.move(x, y, { steps: 8 }); await page.waitForTimeout(350);
    const t3 = await tag();
    await page.mouse.wheel(0, -100); await page.waitForTimeout(350);
    const t4 = await tag();
    await page.mouse.up(); await wait();
    j3 = (await joints())[0];
    ok(t3 && /along .* mm · around .*°/.test(t3.text) && (j3.along !== before3[0] || j3.around !== before3[1]), 'the mark dragged on the cylinder: ' + t3?.text + ' → along ' + j3.along + ', around ' + j3.around);
    ok(t4 && Math.abs(t4.at[0] - t3.at[0]) > 0.1 && Math.abs(j3.along - t4.at[0]) < 1e-4, 'a wheel notch steps it along the axis (' + t3?.at[0] + ' → ' + t4?.at[0] + ')');
    await shot('mark-cylinder');
    await undo();
    j3 = (await joints())[0];
    ok(Math.abs(j3.along - before3[0]) < 1e-9 && Math.abs(j3.around - before3[1]) < 1e-9, 'one Undo puts the roller back');
  }

} catch (e) { fail++; console.log('  FAIL ' + e.stack); await shot('error').catch(() => {}); }
ok(!problems.length, 'no console errors (' + problems.slice(0, 4).join(' / ') + ')');
if (limited) console.log('note: ' + limited + ' rate-limited requests');
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
