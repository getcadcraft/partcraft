#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/vendor/manifold-3d
/**
 * browser-mirror-faces.mjs — MW.1582 on the page as it ships (https://getcadcraft.com/lab/partcraft): Mirror of picked faces.
 * A STEP block (made here by our own exact export) is opened through File > Open, the faces of a counterbored hole are clicked in the
 * view, the preview, the plane field, OK, editing, refusal, save/open, Undo/redo, a part with history and the old Mirror are read back.
 *   node tools/partcraft-test/browser-mirror-faces.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const TMP = path.join(REPO, 'tmp/mw1582');
fs.mkdirSync(TMP, { recursive: true });
const I18N = await import(new URL('file://' + DEV + 'i18n.js'));
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const load = (f) => import(new URL('file://' + DEV + f));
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
const plateOf = (part, x0, y0, x1, y1, d) => P.addFeature(part, 'extrude', { sketch: sk(part, front, (s) => S.addRect(s, [x0, y0], [x1, y1])).id, depth: d });
const drill = (part, pt) => P.addFeature(part, 'hole', { sketch: sk(part, front, (s) => S.addPoint(s, pt[0], pt[1])).id, reverse: true, kind: 'simple', d: 6, through: true });
// a block 100 x 60 x 12 centred on the Right plane, one counterbored hole off center, drilled from the top
const top = { kind: 'fixed', o: [0, 0, 12], n: [0, 0, 1] };
const CB = step('block-cbore', (p) => {
  plateOf(p, -50, -30, 50, 30, 12);
  P.addFeature(p, 'hole', { sketch: sk(p, top, (s) => S.addPoint(s, -30, -10)).id, kind: 'cbore', d: 6, through: true, cboreD: 11, cboreDepth: 4 });
});

const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(TMP, 'shots'), exact: false });
const { page, ctx, ok, pc, built, shot } = h;
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const near = (a, b, t) => Math.abs(a - b) <= t;
const settle = async () => { await built(); await page.waitForTimeout(350); await built(); };
const read = () => pc(() => {
  const p = window.partcraft, f = p.part.features.filter((x) => x.type === 'mirror').pop(), r = p.regen;
  const res = f && r.results.get(f.id), I = r.mesh?.indices, e = new Map();
  let closed = !!I;
  if (I) { for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); } for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) { closed = false; break; } } }
  const cyl = (r.faces || []).filter((x) => x.type === 'cylinder').map((x) => x.axis.o.map((v) => +v.toFixed(3)));
  return { f: f ? JSON.parse(JSON.stringify(f)) : null, status: res?.status, message: res?.message || res?.warning || '', vol: r.stats?.volume, cyl, closed, features: p.part.features.length, tool: p.tool,
    what: document.querySelector('[data-mirror-what]')?.value, preview: document.querySelector('[data-mirror-preview]')?.dataset.mirrorPreview || '', refused: document.querySelector('[data-mirror-refused]')?.textContent || '',
    drawn: { ...(p.view.previewInfo?.kinds || {}) }, note: document.querySelector('[data-mirror-faces]')?.textContent || '' };
});
const openFile = async (file) => {
  await page.setInputFiles('[data-file]', file);
  await page.waitForSelector('.pc-dialog');
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await settle();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(400);
};
const clickWorld = async (q) => {
  const [x, y] = await pc((q) => { const v = window.partcraft.view; const w = new v.camera.position.constructor(q[0], q[1], q[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (w.x + 1) / 2 * r.width, r.top + (1 - w.y) / 2 * r.height]; }, q);
  await page.mouse.move(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(300);
};
/** Look down the holes, a little tilted, so the far side of each wall is in sight. */
const tilt = async () => { await pc(() => { const v = window.partcraft.view, t = v.controls.target, d = v.camera.position.distanceTo(t); v.camera.up.set(0, 1, 0); v.camera.position.set(t.x + d * 0.32, t.y + d * 0.32, t.z + d * 0.89); v.camera.lookAt(t); v.controls.update(); v.render(); }); await page.waitForTimeout(500); };
const nFaces = () => pc(() => window.partcraft.part.features.filter((x) => x.type === 'mirror').pop()?.faces?.length ?? 0);
/** Click candidate points until one adds a face the test wants (test: area of the newest face in the list). */
const pickOne = async (points, wanted, label) => {
  for (const q of points) {
    const before = await nFaces();
    await clickWorld(q);
    if (await nFaces() > before) {
      const got = await pc(() => { const p = window.partcraft, f = p.part.features.filter((x) => x.type === 'mirror').pop(), ref = f.faces.at(-1), rec = p.regen.faces.find((x) => x.name === ref.name); return rec ? { type: rec.type, r: rec.r, area: rec.area } : null; });
      if (got && wanted(got)) return true;
      await clickWorld(q);   // drop it again and try the next point
    }
  }
  throw new Error('no candidate point picked ' + label + ' ' + (await nFaces()));
};
const camDir = () => pc(() => { const v = window.partcraft.view, c = v.camera.position; const t = v.controls?.target || { x: 0, y: 0, z: 0 }; const d = [c.x - t.x, c.y - t.y, c.z - t.z], l = Math.hypot(...d); return d.map((x) => x / l); });
/** Points on a round wall along z, the side away from the camera first. */
const wallPoints = async (cx, cy, r, zs) => {
  const d = await camDir(), a0 = Math.atan2(-d[1], -d[0]);
  return [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3].flatMap((a) => zs.map((z) => [cx + r * Math.cos(a0 + a), cy + r * Math.sin(a0 + a), z]));
};
const planeSel = async (value) => { await page.locator('[data-props] select').filter({ has: page.locator('option[value="base:right"]') }).first().selectOption(value); await settle(); };
const axes = (s, k) => [...new Set(s.cyl.map((a) => a[k]))].sort((a, b) => a - b);
const okBtn = async () => { await page.getByRole('button', { name: 'OK', exact: true }).first().click(); await settle(); };

try {
  console.log('\n== a) a STEP block with one off-center counterbored hole');
  await openFile(CB);
  let s = await read();
  const base = s.vol, cut = 72000 - base;
  ok(near(cut, Math.PI * (9 * 8 + 30.25 * 4), cut * 0.01) && s.cyl.length === 2, `the block opens with one counterbored hole (${cut.toFixed(1)} mm3 cut)`);
  await h.tool('mirror'); await settle();
  s = await read();
  ok(s.what === 'body' || s.what === 'features', `the panel has the Mirror switch (${s.what})`);
  await page.locator('[data-mirror-what]').selectOption('faces'); await settle();
  s = await read();
  ok(s.what === 'faces' && s.tool === 'pick' && s.f.faces.length === 0, `Faces goes straight to picking (${s.tool})`);
  await tilt();
  await pickOne([0, 1, 2, 3, 4, 5].map((k) => [-30 + 4.3 * Math.cos(k), -10 + 4.3 * Math.sin(k), 8]), (g) => g.type === 'plane' && g.area < 200, 'the counterbore floor');
  await pickOne(await wallPoints(-30, -10, 5.5, [10, 11, 9]), (g) => g.type === 'cylinder' && g.r > 5, 'the counterbore wall');
  await pickOne(await wallPoints(-30, -10, 3, [7, 6, 5, 4]), (g) => g.type === 'cylinder' && g.r < 4, 'the hole wall');
  s = await read();
  ok(s.f.faces.length === 3, `wall, counterbore and floor picked (${s.f.faces.length})`);
  ok(s.preview === 'removed' && s.drawn.removed > 0 && near(s.vol, base, 1e-3), `preview drawn in red, part not rebuilt with the copy (${s.preview}, ${s.drawn.removed} triangles, ${s.vol.toFixed(1)})`);
  await shot('mw1582-preview');

  console.log('\n== the plane has its own pick field');
  await page.click('[data-mirror-plane-pick]'); await page.waitForTimeout(300);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(400);
  await clickWorld([50, 0, 6]);
  await settle();
  s = await read();
  ok(s.f.faces.length === 3 && s.f.plane.kind !== 'base', `a click with the plane field waiting sets the plane, not a face (${JSON.stringify(s.f.plane)}, ${s.f.faces.length} faces)`);
  ok(/misses the body/.test(s.refused) && s.drawn.removed > 0, `the preview follows and says why it would be refused ("${s.refused}")`);
  await planeSel('base:right');
  s = await read();
  ok(!s.refused && s.preview === 'removed', 'back to the Right plane: the preview fits');
  await okBtn();
  s = await read();
  const two = 72000 - 2 * cut;
  ok(s.tool !== 'pick' && s.status === 'ok' && near(s.vol, two, two * 1e-3) && s.closed, `OK: two holes (${s.status} ${s.message} ${s.vol.toFixed(1)} = ${two.toFixed(1)})`);
  const xs = axes(s, 0);
  ok(s.cyl.length === 4 && xs.length === 2 && near(xs[0] + xs[1], 0, 1e-3) && near(xs[1], 30, 1e-3), `measured centers at x = ${xs.join(' and ')}: equal about the plane`);
  ok(!s.drawn.removed && /3 faces mirrored/.test(s.note), `preview gone, the panel reports ("${s.note}")`);
  await shot('mw1582-two-holes');

  console.log('\n== b) edit the step: another plane');
  await planeSel('base:top');
  s = await read();
  const ys = axes(s, 1);
  ok(s.status === 'ok' && ys.length === 2 && near(ys[0], -10, 1e-3) && near(ys[1], 10, 1e-3) && axes(s, 0).length === 1, `the copy moved across the Top plane (y = ${ys.join(' and ')})`);

  console.log('\n== f) undo and redo');
  await page.keyboard.press('Control+z'); await settle();
  s = await read();
  ok(axes(s, 0).length === 2 && s.f.plane.name === 'right', 'Undo: back across the Right plane');
  await page.keyboard.press('Control+y'); await settle();
  s = await read();
  ok(axes(s, 1).length === 2 && s.f.plane.name === 'top', 'Redo: across the Top plane again');

  console.log('\n== e) save, reopen');
  const saved = await pc(() => window.partcraft.toJSON ? window.partcraft.toJSON() : window.partcraft.P.toJSON(window.partcraft.part));
  const vs = s.vol;
  await pc((t) => window.partcraft.openText(t, 'mw1582.partcraft.json'), saved); await settle();
  s = await read();
  ok(s.status === 'ok' && near(s.vol, vs, 1e-3) && s.f.faces.length === 3 && s.cyl.length === 4, `reopened the same (file version ${JSON.parse(saved).version}, ${s.status})`);

  console.log('\n== c) a part with history: mirror a boss; d) a plane that puts the copy off the part');
  const native = P.newPart('Native');
  plateOf(native, -50, -30, 50, 30, 8);
  P.addFeature(native, 'extrude', { sketch: sk(native, front, (s2) => S.addCircle(s2, [30, 5], 6)).id, depth: 14, op: 'add' });
  await pc((t) => window.partcraft.openText(t, 'native.partcraft.json'), P.toJSON(native)); await settle();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(400);
  const nb = (await read()).vol, boss = nb - 48000;
  await h.tool('mirror'); await settle();
  await page.locator('[data-mirror-what]').selectOption('faces'); await settle();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(400);
  await pickOne([[30, 5, 14], [28, 5, 14], [32, 7, 14]], (g) => g.type === 'plane', 'the boss top');
  s = await read();
  ok(s.preview === 'added' && s.drawn.added > 0, `preview of an added shape in green (${s.preview})`);
  await page.click('[data-mirror-plane-pick]'); await page.waitForTimeout(300);
  await clickWorld([50, 0, 4]); await settle();
  s = await read();
  ok(!!s.refused, `plane on the side face: refused in words before OK ("${s.refused}")`);
  await okBtn();
  s = await read();
  ok(s.status === 'error' && near(s.vol, nb, 1e-3), `OK with it: the step says why, nothing changed ("${s.message}")`);
  await planeSel('base:right');
  s = await read();
  const bx = axes(s, 0);
  ok(s.status === 'ok' && s.cyl.length === 2 && bx.length === 2 && near(bx[0] + bx[1], 0, 1e-3) && near(s.vol, nb + boss, 0.05) && s.closed, `two bosses equal about the plane (${s.status} ${s.message} x = ${bx.join(', ')})`);
  await shot('mw1582-bosses');

  console.log('\n== g) the old Mirror of features and of the body');
  const old = P.newPart('Old');
  plateOf(old, 0, 0, 100, 60, 8); const hf = drill(old, [10, 10]);
  await pc((t) => window.partcraft.openText(t, 'old.partcraft.json'), P.toJSON(old)); await settle();
  await pc((id) => { const p = window.partcraft; p.view.view('iso'); p.view.fit(); }, hf.id); await page.waitForTimeout(300);
  await h.tool('mirror'); await settle();
  s = await read();
  ok(s.status === 'ok' && s.what === 'body' && !s.f.faces, `a new Mirror with nothing selected starts on the body as before (${s.what}, ${s.status} ${s.message})`);
  await page.locator('[data-mirror-what]').selectOption('features'); await settle();
  s = await read();
  ok(s.status === 'ok' && Array.isArray(s.f.seeds) && s.f.seeds.length === 1, `Features: the last feature (${JSON.stringify(s.f.seeds)} ${s.message})`);
  await page.locator('[data-mirror-what]').selectOption('body'); await settle();
  s = await read();
  ok(s.status === 'ok' && s.f.seeds === 'body' && s.vol > 90000, `Body: the whole body mirrored (${s.vol?.toFixed(1)})`);
  await page.locator('[data-mirror-what]').selectOption('features'); await settle();
  s = await read();
  ok(Array.isArray(s.f.seeds) && s.f.seeds.length === 1 && s.status === 'ok', `back to Features (${JSON.stringify(s.f.seeds)})`);

  console.log('\n== Exact Solids on: the mesh kernel builds it and the panel says so');
  await pc(() => { const k = 'cc-addons:partcraft', q = JSON.parse(localStorage.getItem(k) || '{}'); q.on = { ...(q.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(q)); });
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'mw1582.partcraft.json'), saved);
  let kr = null;
  for (let i = 0; i < 180; i++) {
    await page.waitForTimeout(500);
    kr = await pc(() => { const r = window.partcraft.regen; return { on: !!window.ccExactSolids?.on, engine: r.krn?.engine || null, fallback: !!r.krn?.fallback, round: (r.faces || []).filter((f) => f.type === 'cylinder').length }; });
    if (kr.fallback) break;
  }
  ok(kr.on && kr.engine === 'mesh' && kr.fallback && kr.round === 4, `fallback to the mesh kernel, both holes (${JSON.stringify(kr)})`);
  await page.getByText('Mirror1', { exact: true }).first().click();
  await page.waitForTimeout(800);
  ok(await page.locator('[data-mirror-exact-note]').count() === 1, 'the panel says in one line that the mesh kernel builds it');

  if (h.problems.length) console.log('    console: ' + h.problems.slice(0, 4).join(' | '));
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
