#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/vendor/manifold-3d
/**
 * browser-pattern-faces.mjs — MW.1329 on the page as it ships (https://getcadcraft.com/lab/partcraft): patterns of picked faces.
 * STEP plates (made here by our own exact export) are opened through File > Open, faces are clicked in the view, the Linear and
 * Circular buttons pressed, counts typed in Properties; volumes and faces are read back. Arrows, Undo, suppress, save and open.
 *   PC_EXACT=0 node tools/partcraft-test/browser-pattern-faces.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const TMP = path.join(REPO, 'tmp/mw1329');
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
// the plate of the brief, centred so the world Z axis is its centre axis
const HOLE = step('plate-hole', (p) => { plateOf(p, -50, -30, 50, 30, 8); drill(p, [-40, -20]); });
const BOSS = step('plate-boss', (p) => { plateOf(p, -50, -50, 50, 50, 8); P.addFeature(p, 'extrude', { sketch: sk(p, front, (s) => S.addCircle(s, [25, 0], 6)).id, depth: 14, op: 'add' }); });
const POCKET = step('plate-pocket', (p) => {
  plateOf(p, 0, 0, 100, 60, 8);
  const c = P.addFeature(p, 'extrude', { sketch: sk(p, front, (s) => S.addRect(s, [5, 5], [17, 17])).id, depth: 5, op: 'cut' });
  if (Math.abs(K.regenerate(p, M).stats.volume - 48000) < 1) c.reverse = true;
});
const RIB = step('rib', (p) => {
  plateOf(p, -20, 0, 100, 5, 40);
  P.addFeature(p, 'extrude', { sketch: sk(p, front, (s) => S.addRect(s, [-20, 5], [100, 30])).id, depth: 5, op: 'add' });
  const k = sk(p, { kind: 'base', name: 'right' }, () => {});
  const fr = K.regenerate(p, M).frames.get(k.id);
  const to2 = (q) => { const d = [q[0] - fr.o[0], q[1] - fr.o[1], q[2] - fr.o[2]]; return [d[0] * fr.x[0] + d[1] * fr.x[1] + d[2] * fr.x[2], d[0] * fr.y[0] + d[1] * fr.y[1] + d[2] * fr.y[2]]; };
  const pts = [[0, 5, 5], [0, 17, 5], [0, 5, 17]].map(to2);
  for (let i = 0; i < 3; i++) S.addLine(k.sketch, pts[i], pts[(i + 1) % 3]);
  P.addFeature(p, 'extrude', { sketch: k.id, depth: 4, op: 'add' });
});

const { state, out } = cliArgs();
const h = await startHarness({ state, out: path.join(TMP, 'shots'), exact: false });
const { page, ctx, ok, pc, built, shot } = h;
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const near = (a, b, t) => Math.abs(a - b) <= t;
const settle = async () => { await built(); await page.waitForTimeout(350); await built(); };
const read = () => pc(() => {
  const p = window.partcraft, f = p.part.features.filter((x) => x.type === 'lpattern' || x.type === 'cpattern').pop(), r = p.regen;
  const res = f && r.results.get(f.id), I = r.mesh?.indices, e = new Map();
  let closed = !!I;
  if (I) { for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); } for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) { closed = false; break; } } }
  return { f: f ? JSON.parse(JSON.stringify(f)) : null, status: res?.status, message: res?.message || res?.warning || '', pattern: res?.pattern || null, vol: r.stats?.volume, faces: r.stats?.faces, round: (r.faces || []).filter((x) => x.type === 'cylinder').length, closed, features: p.part.features.length,
    whole: document.querySelector('[data-pattern-whole] input, input[data-pattern-whole]')?.checked, repeat: document.querySelector('[data-pattern-repeat]')?.value, note: document.querySelector('[data-pattern-faces]')?.textContent || '' };
});
const open = async (file) => {
  await page.setInputFiles('[data-file]', file);
  await page.waitForSelector('.pc-dialog');
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await settle();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(400);
};
/** Click the face of the shown body at a world point of it (the point must be in sight). */
const clickWorld = async (q) => {
  const [x, y] = await pc((q) => { const v = window.partcraft.view; const w = new v.camera.position.constructor(q[0], q[1], q[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (w.x + 1) / 2 * r.width, r.top + (1 - w.y) / 2 * r.height]; }, q);
  await page.mouse.move(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(300);
};
/** Click candidate points until the view's pick is a face of the wanted type (model mode), or a face was added (pick mode). */
const clickFace = async (points, type, area = null) => {
  for (const q of points) {
    const before = await pc(() => { const p = window.partcraft; return p.tool === 'pick' ? (p.part.features.filter((x) => x.faces).pop()?.faces.length ?? 0) : null; });
    await clickWorld(q);
    const got = await pc(() => { const p = window.partcraft; return { mode: p.tool, area: p.pick?.info?.area ?? p.regen.faces?.[p.pick?.face]?.area, kind: p.pick?.kind, type: p.pick?.info?.type ?? p.regen.faces?.[p.pick?.face]?.type, n: p.part.features.filter((x) => x.faces).pop()?.faces.length ?? 0 }; });
    if (before === null ? got.kind === 'face' && got.type === type && (area === null || Math.abs(got.area - area) < 1) : got.n > before) return true;
  }
  throw new Error('no candidate point picked a ' + type + ' face');
};
/** Points on the wall of a 6 mm hole along z, the side away from the camera first. */
const wallPoints = async (cx, cy) => {
  const d = await camDir(), a0 = Math.atan2(-d[1], -d[0]);
  return [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3].flatMap((a) => [4, 5.5, 2.5].map((z) => [cx + 3 * Math.cos(a0 + a), cy + 3 * Math.sin(a0 + a), z]));
};
/** A point on a face of the regen picked by a test, and a sight line to it from the camera. */
const camDir = () => pc(() => { const v = window.partcraft.view, c = v.camera.position; const t = v.controls?.target || { x: 0, y: 0, z: 0 }; const d = [c.x - t.x, c.y - t.y, c.z - t.z], l = Math.hypot(...d); return d.map((x) => x / l); });
const type = async (suffix, v) => { const inp = page.locator(`input[data-param-key$="${suffix}"]`).first(); await inp.fill(String(v)); await inp.press('Enter'); await settle(); };
const sel = async (label, value) => { await page.locator(`[data-props] label:has-text("${label}") + select, [data-props] label:has-text("${label}") select`).first().selectOption(value); await settle(); };

try {
  console.log('\n== a) one hole of an opened STEP plate: click the wall, Linear 5 x 3');
  await open(HOLE);
  await clickFace(await wallPoints(-40, -20), 'cylinder');
  const picked = await pc(() => { const p = window.partcraft.pick; return p ? { kind: p.kind, type: p.info?.type } : null; });
  ok(picked?.kind === 'face' && picked.type === 'cylinder', `the click selects the hole wall (${JSON.stringify(picked)})`);
  const base = (await read()).vol;
  await h.tool('lpattern'); await settle();
  let s = await read();
  ok(s.f?.faces?.length === 1 && !s.f.seeds.length && s.status === 'ok', `Linear starts on the picked face (${s.status} ${s.message})`);
  if (!s.f?.faces) throw new Error('stopping: the pattern did not take the face');
  ok(s.repeat === 'faces' && s.whole === true, `panel says Repeat: Faces, Whole feature on (${s.repeat}, ${s.whole})`);
  await type('.count', 5);
  await type('.count2', 3);
  s = await read();
  const hole = (100 * 60 * 8 - base);
  ok(s.f.count === 5 && s.f.count2 === 3 && s.round === 15 && near(s.vol, 48000 - 15 * hole, 0.05), `15 holes, ${s.vol.toFixed(2)} mm3 = plate minus 15 (${s.round} walls) ${s.message}`);
  ok(near(s.vol, 48000 - 15 * Math.PI * 9 * 8, 48000 * 0.001) && s.closed, 'within 0.1 percent of 15 cylinders, closed');
  ok(s.pattern?.made === 14 && /14 copies/.test(s.note), `the panel reports the faces and copies ("${s.note}")`);
  const arrows = await pc(() => window.partcraft.handles.items.map((q) => q.h.key));
  ok(arrows.includes('spacing') && arrows.includes('count'), `the spacing and count arrows stand on the copies (${arrows.join(', ')})`);
  await page.waitForSelector('[data-handle-box]:not([hidden])', { timeout: 8000 });
  await page.fill('[data-handle-box]', '18'); await page.press('[data-handle-box]', 'Enter'); await settle();
  s = await read();
  ok(s.f.spacing === 18 && s.round === 15, `typed at the arrow: spacing ${s.f.spacing}, ${s.round} holes`);
  await shot('mw1329-holes');

  console.log('\n== g) edit, Undo, suppress, save and open');
  await type('.count', 3);
  ok((await read()).round === 9, 'count 3: 9 holes');
  await page.keyboard.press('Control+z'); await settle();
  s = await read();
  ok(s.f.count === 5 && s.round === 15, `Undo: 15 holes again (${s.round})`);
  const fid = s.f.id;
  await pc((id) => { window.partcraft.part.features.find((f) => f.id === id).suppressed = true; window.partcraft.rebuild?.(); }, fid); await settle();
  ok(near((await read()).vol, base, 1e-3), 'suppressed: one hole');
  await pc((id) => { delete window.partcraft.part.features.find((f) => f.id === id).suppressed; window.partcraft.rebuild?.(); }, fid); await settle();
  const saved = await pc(() => window.partcraft.toJSON ? window.partcraft.toJSON() : window.partcraft.P.toJSON(window.partcraft.part));
  await pc((t) => window.partcraft.openText(t, 'mw1329.partcraft.json'), saved); await settle();
  s = await read();
  ok(s.round === 15 && s.status === 'ok' && JSON.parse(saved).version === 171, `saved as file version ${JSON.parse(saved).version} and opened again (${s.round} holes)`);

  if (!process.argv.includes('--exact-only')) {
  console.log('\n== b) Circular 6 round the plate centre');
  await open(HOLE);
  await clickFace(await wallPoints(-40, -20), 'cylinder');
  await h.tool('cpattern'); await settle();
  await sel('Axis', 'world:z');
  s = await read();
  ok(s.status === 'ok' && /Copies 1, 4 of 5/.test(s.message) && s.round === 4, `copies 1 and 4 are named and skipped, 4 holes ("${s.message}", ${s.round})`);
  await shot('mw1329-circular');

  console.log('\n== c) a pocket: Whole feature from one click on the floor');
  await open(POCKET);
  s = await read();
  const pv = s.vol;
  const zs = await pc(() => window.partcraft.regen.faces.filter((f) => f.type === 'plane' && Math.abs(f.area - 144) < 0.5).map((f) => f.at));
  const floor = zs.find((a) => a[2] > 0.5 && a[2] < 7.5) || zs[0];
  // the front plane is XY: the Front view sees the z = 8 face, the Back view the z = 0 face the pocket may open in
  await pc((v) => { window.partcraft.view.view(v); window.partcraft.view.fit(); }, floor[2] > 4 ? 'back' : 'front'); await page.waitForTimeout(600);
  await clickFace([floor, [floor[0] + 2, floor[1] + 2, floor[2]], [floor[0] - 2, floor[1], floor[2]]], 'plane', 144);
  await h.tool('lpattern'); await settle();
  await type('.count', 4);
  s = await read();
  ok(s.f.faces.length === 1 && s.status === 'ok' && s.pattern?.faces === 5 && s.pattern?.made === 3 && s.faces === 26 && near(s.vol, 48000 - 4 * (48000 - pv), 0.05), `5 faces taken, 3 copies in a row (${s.status} ${s.message} ${s.faces} faces, ${s.vol?.toFixed(1)})`);
  await shot('mw1329-pocket');

  console.log('\n== d) a boss, Circular 4');
  await open(BOSS);
  const bv = (await read()).vol;
  const top = await pc(() => window.partcraft.regen.faces.find((f) => f.type === 'plane' && f.at[2] > 12)?.at);
  await clickFace([top, [top[0] + 2, top[1], top[2]], [top[0], top[1] + 2, top[2]]], 'plane');
  await h.tool('cpattern'); await settle();
  await sel('Axis', 'world:z');
  await type('.count', 4);
  s = await read();
  ok(s.status === 'ok' && s.pattern?.faces === 2 && s.round === 4 && near(s.vol, 80000 + 4 * (bv - 80000), 0.05) && s.closed, `from a click on the top: four bosses (${s.status} ${s.message} ${s.vol?.toFixed(1)})`);
  await shot('mw1329-bosses');

  console.log('\n== e) a rib, Linear 4, picked through the panel; f) a part with history');
  await open(RIB);
  const rv = (await read()).vol;
  const slope = await pc(() => window.partcraft.regen.faces.find((f) => f.type === 'plane' && f.n && Math.abs(Math.abs(f.n[1]) - Math.SQRT1_2) < 0.01)?.at);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(300);
  await clickFace([slope, [slope[0], slope[1] + 1.5, slope[2] - 1.5], [slope[0], slope[1] - 1.5, slope[2] + 1.5]], 'plane');
  await h.tool('lpattern'); await settle();
  await type('.count', 4);
  s = await read();
  ok(s.status === 'ok' && s.pattern?.faces === 3 && s.pattern?.made === 3 && near(s.vol, rv + 3 * 288, 0.05) && s.closed, `four ribs (${s.status} ${s.message} ${s.vol?.toFixed(1)} = ${(rv + 3 * 288).toFixed(1)})`);
  await shot('mw1329-ribs');

  const native = P.newPart('Native');
  plateOf(native, 0, 0, 100, 60, 8); const hf = drill(native, [10, 10]);
  await pc((t) => window.partcraft.openText(t, 'native.partcraft.json'), P.toJSON(native)); await settle();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(300);
  await h.tool('lpattern'); await settle();
  s = await read();
  ok(s.f.seeds.length === 1 && !s.f.faces && s.round === 3 && s.repeat === 'features', `with history, Linear still repeats a feature (${JSON.stringify(s.f.seeds)}, ${s.repeat})`);
  await page.locator('[data-pattern-repeat]').selectOption('faces'); await settle();
  const inPick = await pc(() => window.partcraft.tool);
  ok(inPick === 'pick', `Repeat: Faces goes straight to picking (${inPick})`);
  await clickFace(await wallPoints(10, 10), 'cylinder');
  await settle();
  s = await read();
  ok(s.f.faces?.length === 1, `a click in the view adds the face (${s.f.faces?.map((x) => x.name)})`);
  await page.getByRole('button', { name: /Done picking/ }).first().click(); await settle();
  s = await read();
  ok(s.status === 'ok' && s.round === 3 && near(s.vol, 48000 - 3 * Math.PI * 9 * 8, 48), `faces on a part with history: 3 holes (${s.status} ${s.message} ${s.round})`);
  await page.locator('[data-pattern-repeat]').selectOption('features'); await settle();
  s = await read();
  ok(s.f.seeds.length === 1 && !s.f.faces && s.round === 3, `back to Features: the feature choice works as before (${s.round})`);
  void hf;
  }
  console.log('\n== Exact Solids on: the default engine builds it and the history says so');
  await pc(() => { const k = 'cc-addons:partcraft', q = JSON.parse(localStorage.getItem(k) || '{}'); q.on = { ...(q.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(q)); });
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'mw1329.partcraft.json'), saved);
  let kr = null;
  for (let i = 0; i < 90; i++) {
    await page.waitForTimeout(500);
    kr = await pc(() => { const r = window.partcraft.regen; return { kernel: window.partcraft.part.kernel ?? null, features: window.partcraft.part.features.map((f) => f.type), chip: document.querySelector('[data-krn]')?.dataset.krn || '', on: !!window.ccExactSolids?.on, krn: r.krn ? { engine: r.krn.engine, fallback: r.krn.fallback || null } : null, round: (r.faces || []).filter((f) => f.type === 'cylinder').length }; });
    if (kr.krn?.fallback) break;
  }
  ok(kr.on && kr.krn?.engine === 'mesh' && !!kr.krn.fallback && kr.round === 15, `fallback to the default engine, 15 holes (${JSON.stringify(kr)})`);

  if (h.problems.length) console.log('    console: ' + h.problems.slice(0, 4).join(' | '));
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
