#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/vendor/manifold-3d
/**
 * browser-moveface-copy.mjs — MW.1583 on the page as it ships (https://getcadcraft.com/lab/partcraft): Move face with Copy.
 * A STEP plate (made here by our own exact export) with one counterbored hole is opened through File > Open; Move face, Copy, the
 * three faces clicked in the view, the X arrow dragged, a value typed, refusals, a slot turned, Copy off, save/open, Undo/redo.
 *   [MW_PART=1|2|3] node tools/partcraft-test/browser-moveface-copy.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const TMP = path.join(REPO, 'tmp/mw1583');
fs.mkdirSync(TMP, { recursive: true });
const load = (f) => import(new URL('file://' + DEV + f));
const I18N = await load('i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await load('kernel.js'), P = await load('part.js'), S = await load('sketch.js'), SE = await load('step-exact.js');
const { default: Module } = await import(new URL('file://' + path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')));
const M = await Module(); M.setup();
const front = { kind: 'base', name: 'front' };
const sk = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
const step = (name, draw) => {
  const part = P.newPart(name);
  draw(part);
  const r = K.regenerate(part, M);
  if (![...r.results.values()].every((x) => x.status === 'ok')) throw new Error(name + ': the fixture did not build');
  const file = path.join(TMP, name + '.step');
  fs.writeFileSync(file, SE.stepExact(r, name, { segments: 64 }).text);
  return file;
};
const plateOf = (part, d) => P.addFeature(part, 'extrude', { sketch: sk(part, front, (s) => S.addRect(s, [-50, -30], [50, 30])).id, depth: d });
const top = { kind: 'fixed', o: [0, 0, 12], n: [0, 0, 1] };
const CB = step('plate-cbore', (p) => {
  plateOf(p, 12);
  P.addFeature(p, 'hole', { sketch: sk(p, top, (s) => S.addPoint(s, -30, -10)).id, kind: 'cbore', d: 6, through: true, cboreD: 11, cboreDepth: 4 });
});
const SLOT = step('plate-slot', (p) => {
  plateOf(p, 12);
  P.addFeature(p, 'extrude', { sketch: sk(p, top, (s) => S.addRect(s, [-40, -15], [-20, -9])).id, depth: 4, op: 'cut' });
});

const { state } = cliArgs();
let h = null;
for (let n = 1; !h; n++) {
  try { h = await startHarness({ state, out: path.join(TMP, 'shots'), exact: false }); }
  catch (e) { if (n >= 4) throw e; console.log('  (the page did not load, trying again: ' + String(e.message).split('\n')[0] + ')'); }
}
const { page, ctx, ok, pc, built, shot } = h;
page.setDefaultTimeout(60000);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const near = (a, b, t) => Math.abs(a - b) <= t;
const settle = async () => { await built(); await page.waitForTimeout(400); await built(); };
const read = () => pc(() => {
  const p = window.partcraft, f = p.part.features.filter((x) => x.type === 'moveface').pop(), r = p.regen;
  const res = f && r.results.get(f.id), I = r.mesh?.indices, e = new Map();
  let closed = !!I;
  if (I) { for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); } for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) { closed = false; break; } } }
  const cyl = (r.faces || []).filter((x) => x.type === 'cylinder').map((x) => ({ at: x.axis.o.map((v) => +v.toFixed(2) + 0), r: +x.r.toFixed(3) }));
  const ghost = p.view.overlays.get('mw1583-ghost'), ring = p.handles?.items?.find((i) => i.h.kind === 'copyturn');
  return { f: f ? JSON.parse(JSON.stringify(f)) : null, status: res?.status, message: res?.message || res?.warning || '', vol: r.stats?.volume, cyl, closed, mode: p.mode ?? null,
    ghost: ghost ? { id: ghost.userData.copyGhost.id, x: ghost.userData.copyGhost.matrix[12], y: ghost.userData.copyGhost.matrix[13] } : null,
    arrows: (p.handles?.items || []).map((i) => ({ kind: i.h.kind, key: i.h.key, grey: !!i.h.grey, value: i.h.value })), ring: ring ? ring.h : null, k: p.handles?.size(),
    status_: document.querySelector('[data-status]')?.textContent || '', props: (document.querySelector('[data-props]')?.textContent || '').replace(/\s+/g, ' ') };
});
const openFile = async (file) => {
  await page.setInputFiles('[data-file]', file);
  await page.waitForSelector('.pc-dialog');
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await settle();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(500);
};
const screen = (q) => pc((q) => { const v = window.partcraft.view; const w = new v.camera.position.constructor(q[0], q[1], q[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (w.x + 1) / 2 * r.width, r.top + (1 - w.y) / 2 * r.height]; }, q);
const clickWorld = async (q) => { const [x, y] = await screen(q); await page.mouse.move(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(350); };
const tilt = async () => { await pc(() => { const v = window.partcraft.view, t = v.controls.target, d = v.camera.position.distanceTo(t); v.camera.up.set(0, 1, 0); v.camera.position.set(t.x + d * 0.32, t.y - d * 0.32, t.z + d * 0.89); v.camera.lookAt(t); v.controls.update(); v.render(); }); await page.waitForTimeout(600); };
const nFaces = () => pc(() => window.partcraft.part.features.filter((x) => x.type === 'moveface').pop()?.faces?.length ?? 0);
const pickOne = async (points, wanted, label) => {
  for (const q of points) {
    const before = await nFaces();
    await clickWorld(q);
    if (await nFaces() > before) {
      const got = await pc(() => { const p = window.partcraft, f = p.part.features.filter((x) => x.type === 'moveface').pop(), ref = f.faces.at(-1), rec = p.regen.faces.find((x) => x.name === ref.name); return rec ? { type: rec.type, r: rec.r, area: rec.area } : null; });
      if (got && wanted(got)) return true;
      await clickWorld(q);
    }
  }
  throw new Error('no candidate point picked ' + label + ' (' + (await nFaces()) + ' picked)');
};
const camDir = () => pc(() => { const v = window.partcraft.view, c = v.camera.position, t = v.controls.target; const d = [c.x - t.x, c.y - t.y, c.z - t.z], l = Math.hypot(...d); return d.map((x) => x / l); });
const wallPoints = async (cx, cy, r, zs) => {
  const d = await camDir(), a0 = Math.atan2(-d[1], -d[0]);
  return [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3].flatMap((a) => zs.map((z) => [cx + r * Math.cos(a0 + a), cy + r * Math.sin(a0 + a), z]));
};
const menu = async (cmd) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-features-menu] [data-cmd="${cmd}"]`); await settle(); };
const copyBox = () => page.locator('[data-props] label').filter({ hasText: /^Copy$/ }).first();
const setField = async (key, v) => { const i = page.locator(`[data-props] input[data-param-key$=".${key}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const done = async () => { await page.getByRole('button', { name: /Done picking/ }).first().click(); await settle(); };
const undo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle(); };
const redo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+y'); await settle(); };
const holes = (s) => [...new Set(s.cyl.map((c) => c.at[0] + ' ' + c.at[1]))].sort();

let s = null;
const PART = process.env.MW_PART || '';   // 1 = a, b, d, f; 2 = c; 3 = e (a loaded server: each half inside five minutes)
try {
  if (PART !== '2') {
  console.log('\n== a) a STEP plate with one counterbored hole: Move face, Copy, wall + counterbore + floor, the X arrow');
  await openFile(CB);
  s = await read();
  const base = s.vol, cut = 72000 - base, two = 72000 - 2 * cut;
  ok(near(cut, Math.PI * (9 * 8 + 30.25 * 4), cut * 0.01) && s.cyl.length === 2, `the plate opens with one counterbored hole (${cut.toFixed(1)} mm3 cut)`);
  await menu('moveface');
  await copyBox().click(); await settle();
  s = await read();
  ok(s.f?.copy === true && s.f.x === 0 && s.f.angle === 0 && s.f.dir === undefined, 'the Copy switch turns the step into a copy: ' + JSON.stringify(s.f));
  if (!(await page.getByRole('button', { name: /Done picking/ }).count())) { await page.getByRole('button', { name: /Pick faces/ }).first().click(); await settle(); }
  await tilt();
  await pickOne([0, 1, 2, 3, 4, 5].map((k) => [-30 + 4.3 * Math.cos(k), -10 + 4.3 * Math.sin(k), 8]), (g) => g.type === 'plane' && g.area < 200, 'the counterbore floor');
  await pickOne(await wallPoints(-30, -10, 5.5, [10, 11, 9]), (g) => g.type === 'cylinder' && g.r > 5, 'the counterbore wall');
  await pickOne(await wallPoints(-30, -10, 3, [7, 6, 5, 4]), (g) => g.type === 'cylinder' && g.r < 4, 'the hole wall (Copy on takes a round wall)');
  await done();
  s = await read();
  ok(s.f.faces.length === 3 && s.status === 'ok' && /still on the original/.test(s.message) && near(s.vol, base, 1e-3), `three faces, nothing changed yet ("${s.message}")`);
  ok(s.arrows.map((a) => a.kind + ':' + a.key).join(' ') === 'copy:x copy:y copy:z copyturn:angle' && s.arrows[2].grey && !s.arrows[0].grey, 'three arrows and the ring; the arrow out of the face is grey: ' + JSON.stringify(s.arrows));
  ok(/grey Z arrow/.test(s.props) && /Designer is responsible for confirming values/.test(s.props) && s.ghost?.x === 0, 'the panel says why, and the see-through shape is drawn');
  await shot('mw1583-handles');
  const x = await pc(() => { const it = window.partcraft.handles.items[0]; return { base: it.h.base, k: window.partcraft.handles.size() }; });
  const grab = [x.base[0] + x.k * 1.1, x.base[1], x.base[2]];
  const [x0, y0] = await screen(grab), [x1, y1] = await screen([grab[0] + 25, grab[1], grab[2]]);
  await page.mouse.move(x0, y0); await page.waitForTimeout(250);
  await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 5 }); await page.mouse.move(x1, y1, { steps: 5 }); await page.waitForTimeout(300);
  s = await read();
  ok(near(s.ghost?.x, 25, 1.01) && near(s.vol, base, 1e-3), `while dragging the preview follows (${s.ghost?.x}) and nothing is rebuilt`);
  const typed = await page.locator('[data-props] input[data-param-key$=".x"]').first().inputValue();
  ok(near(parseFloat(typed), 25, 1.01), 'and the Move X field shows it: ' + typed);
  await shot('mw1583-dragging');
  await page.mouse.up(); await settle();
  s = await read();
  ok(near(s.f.x, 25, 1.01) && s.status === 'ok', `released: Move X ${s.f.x}`);
  await setField('x', 25);
  s = await read();
  ok(s.f.x === 25 && s.status === 'ok' && near(s.vol, two, two * 1e-3) && s.closed, `two holes (${s.status} ${s.message} ${s.vol.toFixed(1)} = ${two.toFixed(1)})`);
  ok(JSON.stringify(s.cyl.map((c) => c.r).sort()) === '[3,3,5.5,5.5]' && JSON.stringify(holes(s)) === JSON.stringify(['-30 -10', '-5 -10']), 'the same sizes, 25 mm apart: ' + JSON.stringify(s.cyl));
  await shot('mw1583-two-holes');

  console.log('\n== b) edit: Move Y 10');
  await setField('y', 10);
  s = await read();
  ok(s.status === 'ok' && JSON.stringify(holes(s)) === JSON.stringify(['-30 -10', '-5 0']), 'the copy moved, the original stayed: ' + holes(s));
  await setField('x', '1in');
  s = await read();
  ok(near(s.f.x, 25.4, 1e-9), 'a value with a unit is taken: ' + s.f.x);
  await setField('x', '10+15');
  s = await read();
  ok(s.f.x === 25, 'a sum is taken: ' + s.f.x);

  console.log('\n== d) off the plate');
  await setField('x', 200);
  s = await read();
  ok(s.status === 'error' && /off the body/.test(s.message) && near(s.vol, base, 1e-3) && s.ghost?.x === 200 && s.arrows.length === 4, `refused in words, nothing changed, preview and arrows stay ("${s.message}")`);
  await shot('mw1583-refused');
  await setField('x', 3); await setField('y', 0);
  s = await read();
  ok(s.status === 'error' && /merge/.test(s.message) && near(s.vol, base, 1e-3), `over the original: "${s.message}"`);

  console.log('\n== f) undo, redo, save and open');
  await undo(); await undo(); await undo();
  s = await read();
  ok(s.f.x === 25 && s.f.y === 10 && s.status === 'ok' && near(s.vol, two, two * 1e-3), `Undo: ${s.f.x}, ${s.f.y}`);
  await redo();
  s = await read();
  ok(s.f.x === 200 && s.status === 'error', 'Redo: ' + s.f.x);
  await undo();
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  await pc((j) => window.partcraft.openText(j, 'again.partcraft.json'), saved); await settle();
  s = await read();
  ok(s.f?.copy === true && s.f.x === 25 && s.f.y === 10 && near(s.vol, two, two * 1e-3), `saved and opened again (version ${JSON.parse(saved).version})`);

  }
  if (PART !== '1' && PART !== '3') {
  console.log('\n== c) a slot turned 90 degrees');
  await openFile(SLOT);
  s = await read();
  const sv = s.vol;
  await menu('moveface'); await copyBox().click(); await settle();
  if (!(await page.getByRole('button', { name: /Done picking/ }).count())) { await page.getByRole('button', { name: /Pick faces/ }).first().click(); await settle(); }
  await tilt();
  await pickOne([[-30, -12, 8], [-33, -12, 8], [-27, -12, 8]], (g) => g.type === 'plane' && g.area < 200, 'the slot floor');
  await done();
  await setField('x', 40); await setField('y', 15);
  s = await read();
  ok(s.status === 'ok' && near(s.vol, sv - 480, 1), `a second slot (${(sv - s.vol).toFixed(1)} mm3 more)`);
  const ring = s.ring, R = s.k * 2.4;
  const at = (deg) => [ring.base[0] + R * Math.cos(deg * Math.PI / 180), ring.base[1] + R * Math.sin(deg * Math.PI / 180), ring.base[2]];
  const [rx0, ry0] = await screen(at(200)); await page.mouse.move(rx0, ry0); await page.waitForTimeout(250); await page.mouse.down();
  for (const a of [215, 230, 245, 260, 275, 290]) { const [px, py] = await screen(at(a)); await page.mouse.move(px, py, { steps: 3 }); }
  await page.mouse.up(); await settle();
  s = await read();
  ok(s.f.angle === 90 && s.status === 'ok', `the ring dragged a quarter turn, in 15 degree steps: ${s.f.angle} ${s.message}`);
  await setField('angle', 90);
  const span = () => pc(() => { const r = window.partcraft.regen; return r.faces.map((f, i) => [f, i]).filter(([f]) => f.type === 'plane' && Math.abs(f.o[2] - 8) < 1e-4 && f.n[2] > 0.9).map(([, i]) => { const lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (let t = 0; t < r.mesh.triFace.length; t++) if (r.mesh.triFace[t] === i) for (let k = 0; k < 3; k++) for (let a = 0; a < 2; a++) { const v = r.mesh.positions[r.mesh.indices[t * 3 + k] * 3 + a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } return (hi[0] - lo[0]).toFixed(1) + 'x' + (hi[1] - lo[1]).toFixed(1); }).sort(); });
  const got = await span();
  ok(JSON.stringify(got) === '["20.0x6.0","6.0x20.0"]', 'the copy lies across: ' + got);
  await shot('mw1583-slot');

  }
  if (PART !== '1' && PART !== '2') {
  console.log('\n== e) Copy off');
  await openFile(CB);
  const base = (await read()).vol;
  await menu('moveface');
  if (!(await page.getByRole('button', { name: /Done picking/ }).count())) { await page.getByRole('button', { name: /Pick faces/ }).first().click(); await settle(); }
  await tilt();
  // MW.1672: without Copy a hole's wall is taken too (it moves); it is dropped again by a second click
  let taken = null;
  for (const q of await wallPoints(-30, -10, 3, [6, 5])) { await clickWorld(q); s = await read(); if (s.f.faces.length) { taken = q; break; } }
  ok(!!taken && s.f.dir?.v?.join() === '0,0,0' && /By X, Y, Z/.test(s.status_), `a hole's wall is taken without Copy and Direction becomes By X, Y, Z ("${s.status_}")`);
  await clickWorld(taken); s = await read();
  ok(s.f.faces.length === 0, 'a second click drops it');
  await page.selectOption('[data-moveface-dir]', 'normal'); await settle();
  await clickWorld([20, 10, 12]); await done();
  await setField('distance', 3);
  s = await read();
  ok(!s.f.copy && s.f.faces.length === 1 && s.status === 'ok' && near(s.vol, base + (6000 - Math.PI * 30.25) * 3, 3) && s.arrows.map((a) => a.key).join() === 'distance' && !s.ghost, `Move face on a flat face works as before: ${s.vol.toFixed(1)}, ${s.message}`);
  }
  ok(!h.problems.length, 'no errors on the page: ' + h.problems.join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
