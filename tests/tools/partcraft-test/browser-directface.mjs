#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-directface.mjs — ORS4.27: Offset face and Merge faces on the page as it ships: https://getcadcraft.com/lab/partcraft (mesh kernel).
 *  1. Box: Offset face on the top by 5 and by -3, volume, Undo, the distance edited from the history; the arrow; the right-click entry.
 *  2. A wedge: offsetting the top keeps the walls' slope.   3. Two faces of a box at once, corners stay sharp.
 *  4. An opened STEP plate with holes: offset a flat face, delete a hole with Defeature.
 *  5. A part with a seam on a flat side: Merge faces, the line is gone, a sketch on the face covers all of it, save and reopen.
 *  6. MW.921: opened STEP files with a split hole wall and a split bend (step-split-fixture.mjs): Merge faces on round faces.
// gpu-with: fixtures/step/plate.step public_html/assets/apps/partcraft/dev
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw921 --lab --with public_html/assets/apps/partcraft/dev -- tools/partcraft-test/browser-directface.mjs
 *   PC_EXACT=0 node tools/partcraft-test/browser-directface.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/ors427/shots'), exact: false });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const near = (a, b, t) => Math.abs(a - b) <= t;
const settle = async () => { await built(); await page.waitForTimeout(250); await built(); };
const state1 = () => page.evaluate(() => {
  const p = window.partcraft, s = p.regen.stats, I = p.regen.mesh?.indices, P = p.regen.mesh?.positions;
  let closed = !!I; const e = new Map();
  if (I) { for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); } for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) { closed = false; break; } } }
  let lo = 1e9, hi = -1e9; if (P) for (let i = 1; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); }
  return { vol: s?.volume, closed, high: hi - lo, ymax: hi, bad: [...p.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ':' + r.status + ':' + (r.message || '')), faces: p.regen.faces.map((f) => ({ name: f.name, type: f.type, n: f.n, at: f.at })) };
});
const idAt = (n) => pc((n) => window.partcraft.part.features[n < 0 ? window.partcraft.part.features.length + n : n]?.id, n);
const feat = (id) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === i) || null)), id);
const menu = async (cmd) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-features-menu] [data-cmd="${cmd}"]`); await settle(); };
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
const newPart = async () => { await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json')); await settle(); };
const setField = async (key, v) => { const i = page.locator(`input[data-param-key="${key}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const faceAt = (name) => pc((n) => { const fc = window.partcraft.regen.faces.find((x) => x.name === n); return fc ? { at: fc.at, n: fc.n } : null; }, name);
const click = async (w) => { const [px, py] = await toPage(w); await page.mouse.move(px, py); await page.waitForTimeout(150); await page.mouse.click(px, py); await page.waitForTimeout(250); };
const iso = async () => { await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300); };
const props = async () => (await page.textContent('[data-props]')).replace(/\s+/g, ' ');
const addShape = (p) => pc(async (q) => { const P = await import('/assets/apps/partcraft/dev/part.js'); let f; window.partcraft.host.commit('Shape', () => { f = P.addFeature(window.partcraft.part, 'shape', q); }); return f.id; }, p);
const addBox = async () => { const id = await addShape({ kind: 'box', length: 40, width: 30, height: 20 }); await settle(); await iso(); return id; };
const undo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle(); };
const pick = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await settle(); };
const redo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+y'); await settle(); };
const seen = () => page.evaluate(() => window.partcraft.regen.faces.map((f, i) => ({ i, name: f.name, type: f.type, n: f.n, at: f.at, area: f.area })));
const topOf = async () => (await seen()).filter((f) => f.type === 'plane' && f.n[1] > 0.999).sort((a, b) => b.at[1] - a.at[1] || b.area - a.area);
const shiftClick = async (w) => { await page.keyboard.down('Shift'); await click(w); await page.keyboard.up('Shift'); };
const last = () => idAt(-1);
/** A pixel whose pick is the given face, searched round its middle (or round `near`). */
const pixelOf = (face, near) => pc(({ face, near }) => {
  const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...near).project(v.camera);
  const cx = r.left + (p.x + 1) / 2 * r.width, cy = r.top + (1 - p.y) / 2 * r.height;
  for (let d = 0; d <= 60; d += 3) for (let a = 0; a < 2 * Math.PI; a += d ? 3 / d : 7) { const x = cx + d * Math.cos(a), y = cy + d * Math.sin(a), h = v.pickAt(x, y, { planes: false }); if (h && h.kind === 'face' && h.face === face) return [x, y]; }
  return null;
}, { face, near });
const clickFace = async (f, { shift = false, right = false, near = f.at } = {}) => {
  const px = await pixelOf(f.i, near);
  if (!px) { ok(false, 'a pixel on face ' + f.name); return false; }
  await page.mouse.move(px[0], px[1]); await page.waitForTimeout(150);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.click(px[0], px[1], right ? { button: 'right' } : {});
  if (shift) await page.keyboard.up('Shift');
  await page.waitForTimeout(400);
  return true;
};
/** The side faces the camera can see. */
const visibleSide = async () => { const fs_ = await seen(); const cam = await pc(() => window.partcraft.view.camera.position.toArray()); return fs_.filter((f) => f.type === 'plane' && Math.abs(f.n[1]) < 0.9 && f.n[0] * (cam[0] - f.at[0]) + f.n[1] * (cam[1] - f.at[1]) + f.n[2] * (cam[2] - f.at[2]) > 0); };
const offsetOn = async (face) => { await clickFace(face); await menu('offsetface'); return last(); };
const addAt = async (p) => { const id = await addShape(p); await settle(); return id; };

try {
  console.log('\n== ORS4.27 offset face and merge faces');
  ok(await pc(() => !window.partcraft.useExact), 'the page runs the default (mesh) kernel');
  await newPart();
  await page.click('.pc-tools [data-features-menu] summary');
  const items = await page.$$eval('.pc-tools [data-features-menu] [data-cmd]', (b) => b.map((x) => x.textContent.trim()));
  ok(items.includes('Offset face') && items.includes('Merge faces'), 'the Features > More menu lists Offset face and Merge faces');
  await page.keyboard.press('Escape'); await page.evaluate(() => document.querySelectorAll('.pc-tools details[open]').forEach((d) => { d.open = false; }));

  let s;
  // MW.1392: the round wall of a hole or a boss, alone and with flat faces
  console.log('\n== MW.1392 round walls');
  await newPart();
  const BK = await addAt({ kind: 'box', length: 60, width: 40, height: 10 });
  const top0 = { kind: 'face', feature: BK, face: 'end' };
  const BS = await addAt({ kind: 'cylinder', diameter: 20, height: 8, op: 'add', plane: top0, at: [14, 0] });
  const HL = await addAt({ kind: 'cylinder', diameter: 10, height: 10, op: 'cut', plane: top0, at: [-15, 0] });
  await iso();
  const byName = async (n) => (await seen()).find((q) => q.name === n);
  const radius = (n) => pc((n) => window.partcraft.regen.faces.find((f) => f.name === n)?.r, n);
  const statusText = () => pc(() => window.partcraft.host.status?.textContent || document.querySelector('[data-status]')?.textContent || document.body.innerText.slice(-600));
  const wallPixel = async (n) => { const f = await byName(n); const pts = await pc((i) => { const m = window.partcraft.regen.mesh, out = []; for (let t = 0; t < m.triFace.length; t += 3) if (m.triFace[t] === i) out.push([0, 1, 2].map((k) => (m.positions[m.indices[t * 3] * 3 + k] + m.positions[m.indices[t * 3 + 1] * 3 + k] + m.positions[m.indices[t * 3 + 2] * 3 + k]) / 3)); return out; }, f.i);
    for (const w of pts) { const px = await pixelOf(f.i, w); if (px) return px; } return null; };
  const rightOffset = async (n) => { await page.keyboard.press('Escape'); await page.waitForTimeout(200); const px = await wallPixel(n); if (!px) { ok(false, 'a pixel on ' + n); return; }
    await page.mouse.move(...px); await page.waitForTimeout(150); await page.mouse.click(px[0], px[1], { button: 'right' }); await page.waitForTimeout(500);
    await page.locator('[data-face-menu]').getByText('Offset face', { exact: true }).first().click(); await settle(); };
  const before = (await state1()).vol, nSteps = await pc(() => window.partcraft.part.features.length);
  await rightOffset(BS + '.side');
  const OB = await last(); await setField(OB + '.distance', 2); s = await state1();
  ok(!s.bad.length && s.closed && near(await radius(BS + '.side'), 12, 1e-6), 'right click on the boss wall, Offset face, 2: the boss is ' + 2 * await radius(BS + '.side') + ' mm (24) ' + s.bad.join());
  const card = () => pc(() => [...document.querySelectorAll('[data-offsetface-diameter]')].map((e) => e.dataset.offsetfaceDiameter + ' | ' + e.textContent));
  let cd = await card(); ok(cd.length === 1 && cd[0].startsWith('24 |') && /was 20/.test(cd[0]), 'the card shows the new diameter beside the distance: ' + cd);
  await shot('mw1392-1-boss');
  // drag the arrow on the boss wall outward
  const hd0 = await pc(() => { const hh = window.partcraft.handles.items[0]?.h; return hh ? { base: hh.base, dir: hh.dir, value: hh.value, key: hh.key } : null; });
  ok(hd0 && hd0.key === 'distance' && Math.abs(hd0.dir[1]) < 1e-9 && near(hd0.value, 2, 1e-9) && near(Math.hypot(hd0.base[0] - 14, hd0.base[2] - 0), 10, 2.5), 'the arrow stands on the wall, square to the axis: ' + JSON.stringify(hd0));
  if (hd0) {
    const k = await pc(() => { const b = window.partcraft.view.box; return Math.max(2, Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) * 0.07); });
    const face12 = hd0.base.map((v, i) => v + hd0.dir[i] * hd0.value);
    let dragged = false;
    for (const origin of [hd0.base, face12]) {
      const at = (d) => origin.map((v, i) => v + hd0.dir[i] * d);
      const [x0, y0] = await toPage(at(k * 0.7)), [x1, y1] = await toPage(at(k * 0.7 + 2));
      await page.mouse.move(x0, y0); await page.waitForTimeout(250); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await page.mouse.move(x1, y1, { steps: 6 }); await page.mouse.up();
      await page.waitForTimeout(700); await settle();
      if ((await feat(OB)).distance !== 2) { dragged = true; break; }
    }
    const d = (await feat(OB)).distance, r = await radius(BS + '.side'); cd = await card();
    ok(dragged && d > 2.5 && d < 6 && near(r, 10 + d, 1e-6) && cd[0]?.startsWith(String(+(2 * r).toFixed(4)) + ' |'), `drag the arrow outward: distance ${d}, the boss ${2 * r} mm, the card ${cd}`);
    await shot('mw1392-2-drag');
    await setField(OB + '.distance', 2);
  }
  await rightOffset(HL + '.side');
  const OH = await last(); await setField(OH + '.distance', 1); s = await state1();
  ok(!s.bad.length && s.closed && near(2 * await radius(HL + '.side'), 8, 1e-6), 'the hole wall, 1: the hole measures ' + 2 * await radius(HL + '.side') + ' mm (8) ' + s.bad.join());
  await shot('mw1392-3-hole');
  await setField(OH + '.distance', 6); s = await state1();
  ok(s.bad.some((b) => /nothing of the round wall/.test(b)) && near(2 * await radius(HL + '.side'), 10, 1e-6), 'a hole offset by more than its radius is refused and the hole stays 10: ' + s.bad.join());
  await setField(OH + '.distance', 1);
  let undone = 0; while (undone < 12 && (await pc(() => window.partcraft.part.features.length)) > nSteps) { await undo(); undone++; }
  ok((await pc(() => window.partcraft.part.features.length)) === nSteps && near((await state1()).vol, before, 1e-6) && near(await radius(BS + '.side'), 10, 1e-6) && near(await radius(HL + '.side'), 5, 1e-6), `Undo (${undone} times): both as before`);
  // the top and the boss wall together
  await page.keyboard.press('Escape'); await iso();
  const top2 = (await topOf()).filter((q) => q.name === BK + '.end');
  await clickFace(top2[0], { near: [2, 10, 12] });
  const bpx = await wallPixel(BS + '.side'); await page.keyboard.down('Shift'); await page.mouse.move(...bpx); await page.waitForTimeout(150); await page.mouse.click(...bpx); await page.keyboard.up('Shift'); await page.waitForTimeout(400);
  await menu('offsetface');
  const BOTH = await last(); let g = await feat(BOTH); await setField(BOTH + '.distance', 1); s = await state1();
  ok(g.faces.length === 2 && !s.bad.length && s.closed && near(await radius(BS + '.side'), 11, 1e-6) && near((await topOf()).find((q) => q.name === BK + '.end').at[1], 11, 1e-5), `top and boss wall in one step: boss ${2 * await radius(BS + '.side')} mm, top at 11 ${s.bad.join()}`);
  await shot('mw1392-4-both');
  await undo(); ok(g.distance === 1 && (await pc(() => window.partcraft.part.features.length)) === nSteps && near((await state1()).vol, before, 1e-6), 'it started at 1 mm, and one Undo takes the step back');
  // a rounded edge is refused in words
  await newPart(); const RB = await addBox();
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'), B = await import('/assets/apps/partcraft/dev/brep.js'); window.partcraft.host.commit('Fillet', () => { const r = window.partcraft.regen; const e = r.edges.find((x) => x.faces.every((n) => n.endsWith('.end') || n.includes('.side'))); P.addFeature(window.partcraft.part, 'fillet', { edges: [B.edgeRef(e)], r: 6, radius: 6 }); }); });
  await settle(); await iso();
  const rounded = (await seen()).find((q) => q.type === 'cylinder');
  ok(!!rounded, 'a box with one rounded edge: ' + (await state1()).bad.join());
  if (rounded) {
    const n0 = await pc(() => window.partcraft.part.features.length);
    const px = await wallPixel(rounded.name);
    if (px) {
      await page.mouse.move(...px); await page.waitForTimeout(150); await page.mouse.click(px[0], px[1], { button: 'right' }); await page.waitForTimeout(500);
      const entries = await page.$$eval('[data-face-menu] button, [data-face-menu] a, [data-face-menu] li', (l) => l.map((x) => x.textContent.trim()));
      ok(!entries.includes('Offset face'), 'the rounded edge has no Offset face on its right-click menu');
      await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.mouse.click(px[0], px[1]); await page.waitForTimeout(300);
      await menu('offsetface');
      const txt = await statusText();
      ok(/goes all the way round/.test(txt) && (await pc(() => window.partcraft.part.features.length)) === n0, 'Offset face on it is refused in words, no step: ' + txt.slice(0, 200));
      await shot('mw1392-5-rounded');
    } else ok(false, 'a pixel on the rounded edge');
  }
  // an opened STEP solid with plain holes: a hole wall offsets; save, reload, edit
  await newPart();
  await page.setInputFiles('[data-file]', path.join(REPO, 'fixtures/step/plate.step'));
  await page.waitForSelector('.pc-dialog'); await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1); await settle(); await iso();
  const hw = (await seen()).filter((q) => q.type === 'cylinder');
  let target = null; for (const q of hw) if (await wallPixel(q.name)) { target = q; break; }
  ok(!!target, `the STEP plate has ${hw.length} hole walls, one is in view`);
  if (target) {
    const r0 = await radius(target.name);
    await rightOffset(target.name);
    const SO = await last(); await setField(SO + '.distance', 1); s = await state1();
    ok(!s.bad.length && s.closed && near(await radius(target.name), r0 - 1, 1e-4), `STEP hole wall offset 1: ${2 * r0} → ${2 * await radius(target.name)} mm ${s.bad.join()}`);
    await shot('mw1392-6-step');
    const text = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
    await newPart(); await pc((t) => window.partcraft.openText(t, 'hole.partcraft.json'), text); await settle();
    s = await state1(); g = await feat(SO);
    ok(g?.type === 'offsetface' && !s.bad.length && near(await radius(target.name), r0 - 1, 1e-4), 'saved and reopened: the step is there, the hole the same');
    await pick(SO); await setField(SO + '.distance', 1.5);
    ok(near(await radius(target.name), r0 - 1.5, 1e-4), `and it can be edited: 1.5 gives ${2 * await radius(target.name)} mm`);
  }

  // 1. box
  await newPart(); const B = await addBox();
  s = await state1();
  ok(near(s.vol, 24000, 1e-6), 'the box is 40 x 30 x 20: 24000 mm³');
  const O = await offsetOn((await topOf())[0]);
  let f = await feat(O);
  ok(f?.type === 'offsetface' && f.faces.length === 1 && f.faces[0].name === B + '.end', 'Offset face takes the picked top face: ' + JSON.stringify(f?.faces));
  await setField(O + '.distance', 5); s = await state1();
  ok(!s.bad.length && s.closed && near(s.vol, 30000, 0.01) && near(s.high, 25, 1e-4), `distance 5: ${s.high.toFixed(3)} high, ${s.vol.toFixed(3)} (25, 30000)`);
  await setField(O + '.distance', -3); s = await state1();
  ok(!s.bad.length && near(s.vol, 20400, 0.01), `distance -3: ${s.vol.toFixed(3)} (20400)`);
  await undo(); ok((await feat(O)).distance === 5 && near((await state1()).vol, 30000, 0.01), 'Ctrl+Z: distance 5 again, 30000');
  await pick(B); await pick(O);
  await setField(O + '.distance', 8); ok(near((await state1()).vol, 33600, 0.01), 'picked again in the history, distance 8: 33600');
  const pr = await props();
  ok(/Distance/.test(pr) && /33600/.test(pr), 'Properties show the distance and the volume read-out');
  const hd = await pc(() => { const hh = window.partcraft.handles?.items?.[0]; return hh ? { key: hh.h.key, id: hh.h.id, value: hh.h.value, dir: hh.h.dir } : null; });
  ok(hd && hd.key === 'distance' && hd.id === O && near(hd.value, 8, 1e-9) && near(hd.dir[1], 1, 1e-6), 'the drag arrow stands on the moved face: ' + JSON.stringify(hd));
  const hbox = page.locator('[data-handle-box="distance"]');
  await hbox.fill('6'); await hbox.press('Enter'); await settle();
  ok((await feat(O)).distance === 6 && near((await state1()).vol, 31200, 0.01), 'typing 6 in the arrow\'s box: 31200');
  await shot('ors427-1-offset');
  await setField(O + '.distance', -25); s = await state1();
  ok(s.bad.some((b) => /inside out|cut through/.test(b)) && near(s.vol, 24000, 0.01), 'through the bottom is refused in words: ' + s.bad.join(' | '));

  // the right-click entry
  await newPart(); await addBox();
  await clickFace((await topOf())[0], { right: true });
  const entries = await page.$$eval('[data-face-menu] button, [data-face-menu] a, [data-face-menu] li', (l) => l.map((x) => x.textContent.trim()));
  ok(entries.some((x) => x === 'Offset face') && entries.some((x) => x === 'Merge faces'), 'right click on a flat face lists Offset face and Merge faces: ' + entries.join(', '));
  await page.locator('[data-face-menu]').getByText('Offset face', { exact: true }).first().click(); await settle();
  f = await feat(await last());
  ok(f?.type === 'offsetface' && f.faces.length === 1 && near((await state1()).vol, 30000, 0.01), 'and it offsets the face clicked (5 to start): 30000');

  // 2. wedge
  await newPart();
  await addAt({ kind: 'wedge', length: 40, width: 30, height: 20, topLength: 20, topWidth: 30 }); await iso();
  const slopes = async () => (await seen()).filter((q) => q.type === 'plane' && Math.abs(q.n[1]) > 0.1 && Math.abs(q.n[1]) < 0.9).map((q) => +q.n[1].toFixed(9));
  const s0 = await slopes(); ok(s0.length === 2 && near((await state1()).vol, 18000, 0.01), 'a wedge with two slanted walls: 18000, ' + s0);
  const W = await offsetOn((await topOf())[0]); await setField(W + '.distance', 5); s = await state1();
  const s1 = await slopes();
  ok(!s.bad.length && s.closed && near(s.vol, 20625, 0.01) && JSON.stringify(s0) === JSON.stringify(s1), `top up 5: ${s.vol.toFixed(3)} (20625), slopes ${s1} (unchanged)`);
  await shot('ors427-2-wedge');

  // 3. two faces
  await newPart(); await addBox();
  const side = (await visibleSide())[0];
  await clickFace((await topOf())[0]); await clickFace(side, { shift: true });
  await menu('offsetface');
  const T2 = await last(); f = await feat(T2);
  ok(f.faces.length === 2, 'two Shift-picked faces go into one step: ' + JSON.stringify(f.faces.map((x) => x.name)));
  await setField(T2 + '.distance', 5); s = await state1();
  const want = Math.abs(side.n[0]) > 0.9 ? 45 * 25 * 30 : 40 * 25 * 35;
  ok(!s.bad.length && s.closed && near(s.vol, want, 0.01) && s.faces.length === 6, `both move: ${s.vol.toFixed(3)} (${want}), ${s.faces.length} faces, corners sharp`);
  await shot('ors427-3-two');

  // 4. STEP plate with four holes
  await newPart();
  await page.setInputFiles('[data-file]', path.join(REPO, 'fixtures/step/plate.step'));
  await page.waitForSelector('.pc-dialog');
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await settle(); await iso();
  s = await state1();
  const v0 = s.vol, h0 = s.high;
  ok(!s.bad.length && near(v0, 57989.3807, 57989 * 5e-3), `the STEP plate opened: ${v0.toFixed(1)} mm³`);
  const big = (await seen()).filter((q) => q.type === 'plane').sort((a, b) => b.area - a.area || b.at[1] - a.at[1]).slice(0, 2).sort((a, b) => b.n[1] - a.n[1] || b.n[2] - a.n[2] || b.n[0] - a.n[0])[0];
  const camSees = await pc((q) => { const c = window.partcraft.view.camera.position.toArray(); return q.n[0] * (c[0] - q.at[0]) + q.n[1] * (c[1] - q.at[1]) + q.n[2] * (c[2] - q.at[2]) > 0; }, big);
  ok(camSees, 'its large flat face is in view: ' + big.name + ' ' + JSON.stringify(big.n));
  const near0 = [big.at[0], big.at[1], big.at[2]];
  await clickFace(big, { near: near0 }); await menu('offsetface');
  const P4 = await last(); f = await feat(P4);
  ok(f.faces[0]?.name === big.name, 'Offset face took the STEP face: ' + JSON.stringify(f.faces));
  await setField(P4 + '.distance', 3); s = await state1();
  const want4 = v0 + big.area * 3;
  ok(!s.bad.length && s.closed && near(s.vol, want4, want4 * 1e-4), `the plate 3 thicker, holes carried along: ${s.vol.toFixed(1)} (${want4.toFixed(1)})`);
  await shot('ors427-4-step-offset');
  await setField(P4 + '.distance', -3); s = await state1();
  ok(!s.bad.length && s.closed && near(s.vol, v0 - big.area * 3, v0 * 1e-4), `and 3 thinner: ${s.vol.toFixed(1)} (${(v0 - big.area * 3).toFixed(1)}) ${s.bad.join()}`);
  await setField(P4 + '.distance', 3); s = await state1();
  const before4 = s.vol;
  const holes = (await seen()).filter((q) => q.type !== 'plane');
  let done = false;
  for (const hole of holes) {
    const px = await pixelOf(hole.i, hole.at);
    if (!px) continue;
    await page.keyboard.press('Escape'); await page.mouse.move(px[0], px[1]); await page.waitForTimeout(150); await page.mouse.click(px[0], px[1]); await page.waitForTimeout(300);
    await h.tool('defeature'); await settle();
    const D = await last(); const g = await feat(D); s = await state1();
    ok(g.type === 'defeature' && g.faces.length === 1 && !s.bad.length && s.vol > before4 + 100 && s.closed, `Defeature removes the clicked hole: ${before4.toFixed(1)} → ${s.vol.toFixed(1)} mm³`);
    done = true; break;
  }
  ok(done, `a hole wall could be clicked (${holes.length} curved faces)`);
  await shot('ors427-4-defeature');

  // 5. a seam
  await newPart();
  const A5 = await addAt({ kind: 'box', length: 30, width: 30, height: 20, centred: false, at: [0, 0] });
  const C5 = await addAt({ kind: 'box', length: 10, width: 30, height: 20, centred: false, at: [30, 0] });
  await iso();
  let tops = await topOf();
  const seamEdges = () => pc(() => window.partcraft.regen.edges.filter((e) => Math.abs(e.a[1] - 20) < 1e-6 && Math.abs(e.b[1] - 20) < 1e-6 && Math.abs(e.a[0] - e.b[0]) < 1e-6 && Math.abs(e.len - 30) < 1e-6).map((e) => e.a[0]));
  const lines0 = await seamEdges();
  ok(tops.length === 2 && lines0.length === 3, `a top with a seam: ${tops.length} faces, ${lines0.length} lines across (two ends and the seam)`);
  await shot('ors427-5-seam');
  await clickFace(tops[0]); await clickFace(tops[1], { shift: true }); await menu('mergefaces');
  const M5 = await last(); f = await feat(M5);
  tops = await topOf();
  ok(f.type === 'mergefaces' && !f.all && f.faces.length === 2 && tops.length === 1 && near(tops[0].area, 1200, 1e-3), `Merge faces: one top of ${tops[0]?.area} mm²`);
  ok((await seamEdges()).length === 2 && near((await state1()).vol, 24000, 1e-6), 'the seam line is gone, the solid is unchanged');
  await shot('ors427-5-merged');
  await undo(); ok((await topOf()).length === 2, 'one Undo: the seam is back');
  await redo(); ok((await topOf()).length === 1, 'Redo: merged');
  tops = await topOf();
  await page.keyboard.press('Escape'); await clickFace(tops[0]);
  await page.click('[data-face-action="extrude"]'); await settle();
  s = await state1();
  ok(!s.bad.length && near(s.vol, 36000, 0.01), `a sketch on the merged face covers all of it: extruded 10 it adds 12000 → ${s.vol.toFixed(3)} (36000)`);
  await shot('ors427-5-sketch');
  const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  ok(JSON.parse(saved).version === 114, 'saved as file version ' + JSON.parse(saved).version);
  await newPart();
  await pc((t) => window.partcraft.openText(t, 'mg.partcraft.json'), saved); await settle();
  s = await state1();
  ok(!s.bad.length && near(s.vol, 36000, 0.01) && (await seamEdges()).filter((x) => near(x, 30, 1e-6)).length === 0, `reopened: ${s.vol.toFixed(3)}, no seam`);

  // every flat seam with nothing picked, from the menu
  await newPart();
  await addAt({ kind: 'box', length: 30, width: 30, height: 20, centred: false, at: [0, 0] });
  await addAt({ kind: 'box', length: 10, width: 30, height: 20, centred: false, at: [30, 0] });
  await page.keyboard.press('Escape'); await menu('mergefaces');
  f = await feat(await last()); s = await state1();
  ok(f.all === true && s.faces.length === 6, `nothing picked: every seam of the part merged, ${s.faces.length} faces`);

  // 6. MW.921: an opened STEP file whose hole wall is two half cylinders, and a bracket whose bend is in two strips
  const { splitHoleStep, splitBendStep } = await import('./step-split-fixture.mjs');
  const openStep = async (name, text) => {
    await newPart();
    fs.writeFileSync(path.join(h.OUT, name), text);
    await page.setInputFiles('[data-file]', path.join(h.OUT, name));
    await page.waitForSelector('.pc-dialog');
    await page.click('.pc-dialog button[data-key="new"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 1);
    await settle(); await iso();
  };
  const walls = async () => (await seen()).filter((q) => q.type === 'cylinder');
  await openStep('mw921-hole.step', splitHoleStep({}));
  let w = await walls(); const v6 = (await state1()).vol;
  ok(w.length === 2 && (await topOf()).length === 1, `split hole opened: ${w.length} half walls, ${(await topOf()).length} top face`);
  await shot('mw921-1-split');
  // the two halves picked and merged from the right-click menu
  await pc(() => window.partcraft.view.view('top')); await page.waitForTimeout(400);
  const halves = await walls();
  const onHalf = async (f) => { await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300); return pixelOf(f.i, [f.at[0], 19, f.at[2]]); };   // the far wall shows through the hole, near its top
  let px = (await onHalf(halves[0])) || (await onHalf(halves[1]));
  ok(!!px, 'a half wall can be picked in the view');
  if (px) {
    await page.mouse.move(px[0], px[1]); await page.waitForTimeout(150);
    await page.mouse.click(px[0], px[1], { button: 'right' });
    await page.waitForTimeout(400);
    const menuItems = await page.$$eval('[data-face-menu] button, [data-face-menu] a, [data-face-menu] li', (l) => l.map((x) => x.textContent.trim()));
    ok(menuItems.includes('Merge faces') && menuItems.includes('Offset face'), 'half of a split hole wall offers Merge faces and Offset face (the two halves are one full wall): ' + menuItems.join(', '));
    await shot('mw921-2-menu');
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('Escape');
  await menu('mergefaces');
  f = await feat(await last()); w = await walls(); s = await state1();
  ok(f.type === 'mergefaces' && f.all === true && w.length === 1 && near(s.vol, v6, 1e-6) && s.closed && !s.bad.length, `all faces: one wall, volume ${s.vol.toFixed(2)}`);
  const note = await page.locator('[data-merged-faces]').first();
  ok((await note.getAttribute('data-merged-faces')) === '2' && (await note.getAttribute('data-merged-groups')) === '1', 'the step says: ' + (await note.textContent()));
  ok(/All faces of the body picked/.test(await props()), 'the checkbox says all faces of the body');
  await shot('mw921-3-merged');
  await undo(); ok((await walls()).length === 2, 'Undo: two halves again');
  await redo(); ok((await walls()).length === 1, 'Redo: one wall');
  // a later step that pointed at a half finds the merged wall
  const gone = halves.map((q) => q.name);
  const found = await pc(async (names) => { const B = await import('/assets/apps/partcraft/dev/brep.js'), fs_ = window.partcraft.regen.faces; return names.map((n) => B.findFace(fs_, { name: n })); }, gone);
  ok(found.every((j) => j >= 0) && found[0] === found[1], `references to ${gone.join(' and ')} resolve to the merged face (${found.join()})`);
  const t6 = (await topOf())[0];
  await page.keyboard.press('Escape'); await clickFace(t6, { near: [t6.at[0] - 14, t6.at[1], t6.at[2]] });
  await page.click('[data-face-action="extrude"]'); await settle();
  s = await state1();
  ok(!s.bad.length && near(s.vol - v6, t6.area * 10, 3), `a sketch on the top sees one face: extruded 10 adds ${(s.vol - v6).toFixed(2)} (${(t6.area * 10).toFixed(2)})`);
  await shot('mw921-4-sketch');

  // the bracket: converted and laid flat without and with the merge
  const flatArea = async (merged) => {
    await openStep('mw921-bend.step', splitBendStep({}));
    if (merged) { await page.keyboard.press('Escape'); await menu('mergefaces'); }
    const big = (await seen()).filter((q) => q.type === 'plane').sort((a, b) => b.area - a.area)[0];
    const made = await pc(async (i) => {
      const P = await import('/assets/apps/partcraft/dev/part.js'), B = await import('/assets/apps/partcraft/dev/brep.js'), app = window.partcraft;
      app.host.commit('Convert', () => { P.addFeature(app.part, 'sheetconvert', { face: B.faceRef(app.regen.faces[i]), r: 3, k: 0.44 }); });
      await app.built();
      const U = await import('/assets/apps/partcraft/dev/sheet-unfold.js'), flat = U.flatFromRegen(app.part, app.regen);
      return { area: flat?.area ?? null, bends: flat?.bends.length ?? 0, faces: app.regen.faces.length };
    }, big.i);
    await settle();
    return made;
  };
  const flat0 = await flatArea(false), flat1 = await flatArea(true);
  const want6 = (40 + Math.PI / 2 * 3.88) * 30;
  ok(flat1.bends === 1 && near(flat1.area, want6, 0.05) && flat0.area < want6 - 50, `bracket flat: ${flat0.area?.toFixed(1)} as opened, ${flat1.area?.toFixed(1)} after Merge faces (${want6.toFixed(1)}); faces ${flat0.faces} -> ${flat1.faces}`);
  await shot('mw921-5-bracket');

  // 7. MW.1352: faces picked on two bodies move in one step
  const tops7 = async () => { const all = await seen(); return { a: all.filter((q) => q.type === 'plane' && q.n[1] > 0.999).sort((p, q) => q.area - p.area)[0], b: all.filter((q) => q.type === 'plane' && q.n[0] > 0.999).sort((p, q) => q.at[0] - p.at[0])[0] }; };
  const bodies7 = () => pc(async () => { const BS = await import('/assets/apps/partcraft/dev/body-shells.js'), app = window.partcraft; return BS.listBodies(app.part, app.regen).map((b) => ({ id: b.id, name: b.name, vol: b.volume })); });
  const line7 = () => pc(() => { const p = document.querySelector('[data-offsetface-bodies]'); return p ? { text: p.textContent, v: p.dataset.offsetfaceBodies } : null; });
  await h.open();   // a fresh page: the sections above leave the most files open that the app takes, and a further New would be refused
  await page.waitForFunction(() => window.partcraft, null, { timeout: 60000 });
  await newPart();
  const A7 = await addAt({ kind: 'box', length: 40, width: 30, height: 20, centred: false, at: [0, 0] });
  const B7 = await addAt({ kind: 'box', length: 30, width: 20, height: 10, centred: false, at: [60, 0] });
  await iso();
  ok((await bodies7()).length === 2, 'two separate shapes: two bodies, 24000 and 6000');
  const two7 = await tops7();
  await clickFace(two7.a); await clickFace(two7.b, { shift: true }); await menu('offsetface');
  const O7 = await last(); let f7 = await feat(O7);
  ok(f7.type === 'offsetface' && f7.faces.length === 2 && new Set(f7.faces.map((x) => x.name.split('.')[0])).size === 2, 'Offset face takes a face clicked on each body: ' + JSON.stringify(f7.faces.map((x) => x.name)));
  await undo(); ok((await feat(O7)) === null && near((await state1()).vol, 30000, 0.01), 'one Ctrl+Z takes the step back');
  await redo();
  await pick(O7); await setField(O7 + '.distance', 5); s = await state1();
  let b7 = await bodies7(), l7 = await line7();
  ok(!s.bad.length && s.closed && b7.length === 2 && near(b7[0].vol, 30000, 0.01) && near(b7[1].vol, 7000, 0.01), `5 out: ${b7.map((x) => x.name + ' ' + x.vol.toFixed(1)).join(', ')} (30000, 7000)`);
  ok(l7 && l7.v === '30000 7000' && /on 2 bodies/.test(l7.text), 'the result line: ' + l7?.text);
  await shot('mw1352-1-out');
  await setField(O7 + '.distance', -5); b7 = await bodies7(); s = await state1();
  ok(!s.bad.length && near(b7[0].vol, 18000, 0.01) && near(b7[1].vol, 5000, 0.01), `edited to -5 both go in: ${b7.map((x) => x.vol.toFixed(1)).join(', ')}`);
  await setField(O7 + '.distance', -25); s = await state1();
  ok(s.bad.some((x) => /Refused at .+, on the body .+\./.test(x)) && near(s.vol, 30000, 0.01), 'a fold is refused naming face and body, nothing changes: ' + s.bad.join(' | '));
  await shot('mw1352-2-refused');

  // two bodies with names and colors, listed in the Bodies section
  await newPart();
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), BS = await import('/assets/apps/partcraft/dev/body-shells.js'), FB = await import('/assets/apps/partcraft/dev/fixedbody.js'), app = window.partcraft;
    app.host.commit('Shapes', () => { P.addFeature(app.part, 'shape', { kind: 'box', length: 40, width: 30, height: 20, centred: false, at: [0, 0] }); P.addFeature(app.part, 'shape', { kind: 'box', length: 30, width: 20, height: 10, centred: false, at: [60, 0] }); });
    await app.built();
    const src = app.part, rs = app.regen, fixed = P.newPart('Fixed');
    for (const [i, body] of BS.listBodies(src, rs).entries()) { const cap = FB.captureBody(src, rs, { ...body, name: ['Lid', 'Base'][i] }); cap.solids[0].colour = ['#c0392b', '#2471a3'][i]; FB.addFixedBody(fixed, cap); }
    await app.openText(P.toJSON(fixed), 'Fixed.partcraft.json');
  });
  await settle(); await iso();
  const list7 = () => page.evaluate(() => [...document.querySelectorAll('[data-body-list]')].slice(0, 1).flatMap((ul) => [...ul.querySelectorAll('[data-body-row]')].map((li) => [li.dataset.bodyRow, li.querySelector('[data-body-name]')?.value, li.querySelector('[data-body-colour]')?.dataset.colour].join(' '))));
  const before7 = await list7();
  ok(before7.length === 2 && /Lid #c0392b/.test(before7[0]) && /Base #2471a3/.test(before7[1]), 'the Bodies list: ' + before7.join(' | '));
  const two8 = await tops7();
  await clickFace(two8.a); await clickFace(two8.b, { shift: true }); await menu('offsetface');
  const O8 = await last(); await setField(O8 + '.distance', 5); b7 = await bodies7(); l7 = await line7();
  ok(near(b7[0].vol, 30000, 0.01) && near(b7[1].vol, 7000, 0.01) && /Lid: 30000/.test(l7?.text || '') && /Base: 7000/.test(l7?.text || ''), 'both bodies move; the line names them: ' + l7?.text);
  await shot('mw1352-3-named');
  await page.keyboard.press('Escape'); await settle();
  const after7 = await list7();
  ok(after7.join() === before7.join(), 'the Bodies list still shows both with names and colors: ' + after7.join(' | '));
  await shot('mw1352-4-list');
  // a later hole on the second body keeps its face through an edit of the distance
  const H7 = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js'), app = window.partcraft;
    const top = app.regen.faces.filter((q) => q.type === 'plane' && q.n[1] > 0.999).sort((p, q) => p.area - q.area)[0];
    const fid = top.name.slice(0, top.name.indexOf('.'));
    const c = S.newSketch(); S.addCircle(c, [70, 10], 3); let id;
    app.host.commit('Hole', () => { const sk = P.addFeature(app.part, 'sketch', { plane: { kind: 'face', face: 'named', feature: fid, name: top.name }, sketch: c }); id = P.addFeature(app.part, 'extrude', { sketch: sk.id, op: 'cut', end: 'through' }).id; });
    return id;
  });
  await settle(); s = await state1(); const v7 = (await bodies7())[1].vol;
  await pick(O8); await setField(O8 + '.distance', 3); s = await state1(); const w7 = await bodies7();
  ok(!s.bad.length && s.closed && v7 < 6900 && w7.length === 2 && w7[1].vol < v7 + 1e-6 && (await feat(H7)) !== null, `a later hole on the second body still builds: ${v7.toFixed(1)} at 5, ${w7[1].vol.toFixed(1)} at 3 ${s.bad.join()}`);

  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ` (${h.problems.length} rate-limit 429 lines set aside)`));

  // Exact Solids on: the default kernel builds the part and the page says why
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await page.waitForFunction(() => window.partcraft, null, { timeout: 60000 });
  await pc((t) => window.partcraft.openText(t, 'mg.partcraft.json'), saved);
  await page.waitForFunction(() => window.partcraft.regen?.krn, null, { timeout: 90000 }).catch(() => {});
  await settle();
  const r7 = await pc(() => { const g = window.partcraft.regen; return { why: g.krn?.fallback?.why || null, vol: g.stats?.volume, warn: [...g.results].map(([, x]) => x.warning || '').filter(Boolean), said: document.querySelector('[data-status]')?.textContent }; });
  ok(r7.why === 'feature_type' && near(r7.vol, 36000, 0.01) && /exact kernel did not build this/i.test(r7.warn.join(' ') + r7.said), 'Exact Solids on: built by the default kernel and says so: ' + (r7.warn[0] || r7.said));
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); delete p.on?.['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
} catch (e) { await h.failed(e); }
await h.finish();
