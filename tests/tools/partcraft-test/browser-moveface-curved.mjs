#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/vendor/manifold-3d
/**
 * browser-moveface-curved.mjs — MW.1672 on the page as it ships (https://getcadcraft.com/lab/partcraft): Move face moves round faces,
 * by X, Y, Z, and whole holes and posts. A plate 60 x 40 x 10 with a hole, a rounded upright edge and a round post: the faces are
 * clicked in the view and the values typed; neighbor read-out, a refusal, arrow drag, undo/redo, suppress, save/open, a STEP plate.
 *   [MW_PART=1|2, default both] node tools/partcraft-test/browser-moveface-curved.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const TMP = path.join(REPO, 'tmp/mw1672');
fs.mkdirSync(TMP, { recursive: true });
const load = (f) => import(new URL('file://' + DEV + f));
const I18N = await load('i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await load('kernel.js'), P = await load('part.js'), S = await load('sketch.js'), SE = await load('step-exact.js');
const { default: Module } = await import(new URL('file://' + path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')));
const M = await Module(); M.setup();
const front = { kind: 'base', name: 'front' };
const sk = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
const build = (part) => { const r = K.regenerate(part, M); if (![...r.results.values()].every((x) => x.status === 'ok')) throw new Error('the fixture did not build: ' + [...r.results.values()].map((x) => x.message).join(' ')); return r; };
const plate = (post) => {
  const part = P.newPart('Plate');
  P.addFeature(part, 'extrude', { sketch: sk(part, front, (s) => S.addRect(s, [0, 0], [60, 40])).id, depth: 10 });
  P.addFeature(part, 'hole', { sketch: sk(part, front, (s) => S.addPoint(s, 10, 10)).id, kind: 'simple', d: 8, through: true, reverse: true });
  if (post) {
    const r = build(part);
    const up = r.edges.find((e) => e.type === 'line' && [e.a, e.b].every((q) => Math.abs(q[0] - 60) < 1e-6 && Math.abs(q[1] - 40) < 1e-6));
    P.addFeature(part, 'fillet', { edges: [{ faces: [...up.faces], at: [...up.at] }], r: 6 });
    P.addFeature(part, 'extrude', { sketch: sk(part, { kind: 'face', feature: part.features[1].id, face: 'end' }, (s) => S.addCircle(s, [25, 28], 5)).id, depth: 6 });
  }
  return part;
};
const PLATE = plate(true);
const simple = plate(false), SR = build(simple), STEP = path.join(TMP, 'plate-hole.step');
fs.writeFileSync(STEP, SE.stepExact(SR, 'plate-hole', { segments: 64 }).text);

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
  const ghost = p.view.overlays.get('mw1672-ghost'), ring = p.handles?.items?.find((i) => i.h.kind === 'copyturn');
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
const look = async (x, y, z) => { await pc(([x, y, z]) => { const v = window.partcraft.view, t = v.controls.target, d = v.camera.position.distanceTo(t), l = Math.hypot(x, y, z); v.camera.up.set(0, 1, 0); v.camera.position.set(t.x + d * x / l, t.y + d * y / l, t.z + d * z / l); v.camera.lookAt(t); v.controls.update(); v.render(); }, [x, y, z]); await page.waitForTimeout(500); };
const info = () => pc(() => { const p = window.partcraft, f = p.part.features.filter((x) => x.type === 'moveface').pop(), m = f && p.regen.results.get(f.id)?.info?.movedFace; let hi = -1e9; const q = p.regen.mesh.positions; for (let i = 2; i < q.length; i += 3) hi = Math.max(hi, q[i]); return { m: m ? JSON.parse(JSON.stringify(m)) : null, hi, lines: [...document.querySelectorAll('[data-moveface-beside] button')].map((b) => b.dataset.movefaceDid + ' ' + b.textContent) }; });
const newMove = async () => {
  await menu('moveface');
  if (!(await page.getByRole('button', { name: /Done picking/ }).count())) { await page.getByRole('button', { name: /Pick faces/ }).first().click(); await settle(); }
};
const dirTo = async (v) => { await page.selectOption('[data-moveface-dir]', v); await settle(); };
const count = () => pc(() => window.partcraft.part.features.filter((x) => x.type === 'moveface').length);
const axis = (s, r) => s.cyl.filter((c) => Math.abs(c.r - r) < 1e-3).map((c) => c.at[0] + ' ' + c.at[1]).sort().join(';');

let s = null, g = null;
const PART = process.env.MW_PART || '';   // 1 = the five steps; 2 = arrows, undo, save/open and the STEP plate
try {
  if (PART !== '2') {
  await pc((j) => window.partcraft.openText(j, 'plate.partcraft.json'), P.toJSON(PLATE)); await settle();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(500);
  s = await read();
  const V0 = s.vol, top0 = 10;
  ok(s.cyl.length >= 3, `the plate with a hole, a rounded edge and a post opens (${V0.toFixed(1)} mm3)`);

  console.log('\n== 1) the hole wall, 12 along X');
  await newMove(); await look(0.3, -0.3, 0.9);
  await pickOne(await wallPoints(10, 10, 4, [8, 7, 6, 4]), (g) => g.type === 'cylinder' && Math.abs(g.r - 4) < 0.1, 'the hole wall');
  s = await read();
  ok(s.f.dir?.v?.join() === '0,0,0' && s.f.distance === undefined && /By X, Y, Z/.test(s.status_), 'a curved face switches Direction to By X, Y, Z and says so: ' + s.status_);
  await done();
  s = await read();
  ok(s.status === 'ok' && /step waits/.test(s.message) && near(s.vol, V0, 1e-3) && s.arrows.map((a) => a.key).join() === 'vx,vy,vz', 'it waits, with three arrows: ' + s.message);
  await dirTo('x'); await setField('distance', 12);
  s = await read(); g = await info();
  ok(s.status === 'ok' && near(s.vol, V0, 0.05) && s.closed && axis(s, 4) === '22 10' && g.m.whole >= 1, `the hole is 12 further, volume as before (${s.vol.toFixed(2)}), axis ${axis(s, 4)} ${s.message}`);
  ok(/as a whole/.test(s.props), 'the panel says it moved as a whole shape');
  await shot('mw1672-hole');
  await setField('distance', 30);
  s = await read();
  ok(s.status === 'ok' && axis(s, 4) === '40 10' && near(s.vol, V0, 0.05), '30: rebuilt, ' + axis(s, 4));

  console.log('\n== 2) the rounded edge face by 3, 2, 0');
  await newMove(); await look(0.55, 0.45, 0.7);
  await pickOne([20, 35, 50, 65].flatMap((a) => [5, 7, 3].map((z) => [54 + 6 * Math.cos(a * Math.PI / 180), 34 + 6 * Math.sin(a * Math.PI / 180), z])), (g) => g.type === 'cylinder' && Math.abs(g.r - 6) < 0.1, 'the rounded edge');
  await done();
  await setField('vx', 3); await setField('vy', 2);
  s = await read(); g = await info();
  ok(s.status === 'ok' && s.f.dir.v.join() === '3,2,0' && s.closed && axis(s, 6) === '57 36', `the round face is moved (axis ${axis(s, 6)}) ${s.message}`);
  ok(g.lines.length >= 2 && g.lines.some((x) => /^(leaned|bent)/.test(x)), 'the panel says what the faces beside it did: ' + g.lines.join(' | '));
  await page.click('[data-moveface-beside] button'); await page.waitForTimeout(300);
  const shown = await page.getAttribute('[data-moveface-beside] button', 'data-shown');
  ok(+shown > 0, 'a click on a line marks that face in the view (' + shown + ' triangles)');
  await shot('mw1672-fillet');

  console.log('\n== 4) the post, 6 taller');
  const before = s.vol;
  await newMove(); await look(0.3, -0.5, 0.8);
  const d0 = await camDir(), a1 = Math.atan2(d0[1], d0[0]);
  await pickOne([0, 0.4, -0.4, 0.8, -0.8].flatMap((a) => [13, 14, 12].map((z) => [25 + 5 * Math.cos(a1 + a), 28 + 5 * Math.sin(a1 + a), z])), (g) => g.type === 'cylinder' && Math.abs(g.r - 5) < 0.1, 'the post wall');
  await done(); await dirTo('z'); await setField('distance', 6);
  s = await read(); g = await info();
  ok(s.status === 'ok' && near(g.hi, 22, 1e-4) && near(s.vol - before, Math.PI * 25 * 6, 6) && s.closed, `the post is 6 taller: top at ${g.hi}, ${(s.vol - before).toFixed(1)} mm3 more ${s.message}`);
  await shot('mw1672-post');

  console.log('\n== 3) the top face by 5, 0, 4');
  const n0 = await count(), v3 = s.vol;
  await newMove(); await look(0.2, -0.3, 0.93);
  await pickOne([[45, 15, top0], [30, 8, top0], [48, 20, top0]], (g) => g.type === 'plane' && g.area > 500, 'the top face');
  await done(); await dirTo('vec');
  s = await read();
  ok(s.f.dir.v.join() === '0,0,0', 'By X, Y, Z chosen for a flat face: ' + JSON.stringify(s.f.dir));
  await setField('vx', 5); await setField('vz', 4);
  s = await read(); g = await info();
  ok(s.status === 'ok' && s.closed && await count() === n0 + 1 && s.vol > v3 && g.lines.some((x) => /^leaned/.test(x)), `one step: higher and slid, walls lean (${s.vol.toFixed(1)}) ${g.lines.join(' | ')} ${s.message}`);
  await shot('mw1672-top');
  await undo(); await undo(); await redo(); await redo();
  s = await read();
  ok(s.f.dir.v.join() === '5,0,4' && s.status === 'ok', 'undo and redo of the last two values');

  console.log('\n== 5) a hole pushed out through the side');
  const first = await pc(() => window.partcraft.part.features.find((x) => x.type === 'moveface').name);
  await page.locator('[data-tree] >> text=' + first).first().click(); await settle();
  await setField('distance', 47);
  // the hole's ring on the bottom face (which no later step moves) says where the hole is
  const r1 = await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'moveface'), r = p.regen.results.get(f.id), q = p.regen.mesh.positions; let at10 = 0, at57 = 0; for (let i = 0; i < q.length; i += 3) { if (Math.abs(q[i + 2]) > 1e-4) continue; if (Math.abs(Math.hypot(q[i] - 10, q[i + 1] - 10) - 4) < 0.01) at10++; if (Math.abs(Math.hypot(q[i] - 57, q[i + 1] - 10) - 4) < 0.01) at57++; } return { s: r.status, m: r.message, at10, at57, vol: p.regen.stats.volume }; });
  ok(r1.s === 'error' && /partly|off the body/.test(r1.m) && r1.at10 > 8 && !r1.at57, `refused in words, the hole stays where it was (${r1.at10} ring points at 10 10): ${r1.m}`);
  await shot('mw1672-refused');
  await setField('distance', 12);
  s = await read();
  ok(s.status === 'ok', 'and a value that fits builds again');

  console.log('\n== arrows, suppress, save and open');
  await pc(() => window.partcraft.view.view('iso'));
  const second = await pc(() => window.partcraft.part.features.filter((x) => x.type === 'moveface')[1].name);
  await page.locator('[data-tree] >> text=' + second).first().click(); await settle();
  await look(0.45, -0.3, 0.84);
  const a = await pc(() => { const p = window.partcraft, it = p.handles.items[0]; return { key: it?.h.key, base: it?.h.base, value: it?.h.value, k: p.handles.size() }; });
  ok(a.key === 'vx' && a.value === 3, 'the X arrow of the second step: ' + JSON.stringify(a));
  const grab = [a.base[0] + a.value + a.k * 1.1, a.base[1], a.base[2]];
  const [x0, y0] = await screen(grab), [x1, y1] = await screen([grab[0] + 3, grab[1], grab[2]]);
  await page.mouse.move(x0, y0); await page.waitForTimeout(250);
  await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await page.mouse.move(x1, y1, { steps: 4 }); await page.waitForTimeout(500);
  await page.mouse.up(); await settle();
  const second_ = () => pc(() => window.partcraft.part.features.filter((x) => x.type === 'moveface')[1].dir.v.join());
  const dragged = await second_();
  ok(dragged !== '3,2,0' && near(+dragged.split(',')[0], 6, 1.01), 'the arrow drags its own number, in 1 mm steps: ' + dragged);
  await undo();
  ok(await second_() === '3,2,0', 'one undo step for the drag');
  const full = (await read()).vol;
  const third = await pc(() => window.partcraft.part.features.filter((x) => x.type === 'moveface')[2].name);
  await page.locator('[data-tree] >> text=' + third).first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Suppress/ }).first().click(); await settle();
  s = await read();
  ok(s.vol < full - 100, `suppressed: the post is short again (${s.vol.toFixed(1)} from ${full.toFixed(1)})`);
  await undo();
  s = await read();
  ok(near(s.vol, full, 1e-3), 'and back');
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  await pc((j) => window.partcraft.openText(j, 'again.partcraft.json'), saved); await settle();
  s = await read();
  ok(JSON.parse(saved).version === 242 && near(s.vol, full, 1e-3) && s.status === 'ok', `saved and opened again (version ${JSON.parse(saved).version})`);

  }
  if (PART !== '1') {
  console.log('\n== a STEP plate with a hole');
  await openFile(STEP);
  const v = (await read()).vol;
  await newMove(); await look(0.3, -0.3, 0.9);
  await pickOne(await wallPoints(10, 10, 4, [8, 7, 6, 4]), (g) => g.type === 'cylinder', 'the hole wall of the STEP plate');
  await done(); await setField('vx', 25); await setField('vy', 12);
  s = await read(); g = await info();
  ok(s.status === 'ok' && near(s.vol, v, 0.5) && axis(s, 4) === '35 22' && g.m.whole >= 1 && s.closed, `the hole moved by 25, 12 on an opened STEP solid: ${axis(s, 4)} ${s.vol.toFixed(1)} ${s.message}`);
  await shot('mw1672-step');
  }
  ok(!h.problems.length, 'no errors on the page: ' + h.problems.join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
