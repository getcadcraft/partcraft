#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-emboss-trim.mjs — 0.16 MW.1405 on the page as it ships: https://getcadcraft.com/lab/partcraft (the mesh kernel). A cup (tube 60 x 80) with
 * five slanted bars, two running 10 mm past the rim: Emboss refused; Cut off at the face edges ticked: ribs stop at the rim; Cut: grooves through it; Check
 * geometry; reload keeps the tick; the sketch edited and the emboss follows. A half-round wall, a pattern wholly above the rim, a tapered cup.
 * MW.1510: a cup with a slanted and notched rim under a band of text; a vase from a spline outline with a hole through the wall under two rings of
 * diamonds (untick: refused; undo, redo, save, reopen, a 16 mm hole); a free-form face that is not turned. `--only mw1510` skips the MW.1405 part.
 *   tools/gpu-remote/run.sh --session mw1405 --lab --timeout 600 -- tools/partcraft-test/browser-emboss-trim.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/mw1405/shots'), exact: false });
const { page, ok, pc, built, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const settle = async () => { await built(); await page.waitForTimeout(350); await built(); };
const state1 = () => page.evaluate(() => {
  const p = window.partcraft, s = p.regen.stats, m = p.regen.mesh, I = m?.indices, P = m?.positions ?? m?.vertices;
  let closed = !!I; const e = new Map(), ids = new Map(), id = [];
  for (let i = 0; i < P.length / 3; i++) { const k = P[i * 3].toFixed(5) + ',' + P[i * 3 + 1].toFixed(5) + ',' + P[i * 3 + 2].toFixed(5); if (!ids.has(k)) ids.set(k, ids.size); id.push(ids.get(k)); }
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = id[I[i + k]], b = id[I[i + (k + 1) % 3]]; if (a === b) continue; e.set(a + ':' + b, (e.get(a + ':' + b) || 0) + 1); }
  for (const [key, n] of e) { const [a, b] = key.split(':'); if (e.get(b + ':' + a) !== n) { closed = false; break; } }
  let top = -Infinity; for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]);
  return { vol: s.volume, bodies: s.bodies, closed, top, bad: [...p.regen.results].filter(([, r]) => r.status !== 'ok').map(([, r]) => r.message || r.status) };
});
// a reload may offer to recover the parts opened earlier in this run: not now
const reload = async () => { await h.open(); await page.waitForTimeout(900); await page.getByRole('button', { name: 'Not now' }).click({ timeout: 2000 }).catch(() => {}); };
const feat = (id) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === i))), id);
const lastId = () => pc(() => window.partcraft.part.features.at(-1).id);
const more = async (cmd) => { await pc((c) => window.partcraft.run(c), cmd); await settle(); };   // the command itself: where its button sits depends on the layout
const openPart = async (json) => { await pc((t) => window.partcraft.openText(t, 'e.partcraft.json'), json); await settle(); };
const setField = async (key, v) => { const i = page.locator(`input[data-param-key="${key}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const select = async (idx, v) => { await page.locator('[data-props] select').nth(idx).selectOption(v); await settle(); };
const tick = async (label, on) => { const c = page.locator('[data-props] label', { hasText: label }).locator('input[type=checkbox]').first(); await (on ? c.check() : c.uncheck()); await settle(); };
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
const clickAt = async (w) => { const [x, y] = await toPage(w); await page.mouse.move(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(300); };
const picked = () => pc(() => { const k = window.partcraft.pick; return k ? { kind: k.kind, type: k.info?.type } : null; });
const props = () => page.textContent('[data-props]');
const geomCheck = async (tag) => {
  await pc(() => { window.partcraft.run('export-geom'); });   // (not awaited: it settles when the dialog closes)
  await page.waitForSelector('[data-geom-clean], [data-geom-closed]', { timeout: 30000 });
  const r = await pc(() => { const c = document.querySelector('[data-geom-clean]'), o = document.querySelector('[data-geom-closed]'); return { clean: !!c, closed: c ? '1' : o?.dataset.geomClosed, text: (c || o).textContent }; });
  await shot('mw1405-geom-' + tag);
  ok(r.closed === '1' && !/loose|sliver|folded/i.test(r.text), `Check geometry (${tag}): ${r.text}`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
};
const makePart = (spec) => pc(async (spec) => {
  const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
  const part = P.newPart('E'), front = { kind: 'base', name: 'front' };
  const sketch = (draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: front, sketch: s }).id; };
  if (spec.kind === 'half') {
    const w = sketch((s) => { S.addArc(s, [0, 0], [30, 0], [-30, 0]); S.addLine(s, [-30, 0], [-27, 0]); S.addArc(s, [0, 0], [27, 0], [-27, 0]); S.addLine(s, [27, 0], [30, 0]); });
    P.addFeature(part, 'extrude', { sketch: w, op: 'add', end: 'mid', depth: 80 });
  } else P.addFeature(part, 'shape', spec.shape);
  const bars = sketch((s) => { const ys = [-35, -15, 5, 30, 30]; for (let i = 0; i < 5; i++) { const x = -33 + i * 14, y = ys[i], Q = [[x, y], [x + 6, y], [x + 12, y + 20], [x + 6, y + 20]]; for (let k = 0; k < 4; k++) S.addLine(s, Q[k], Q[(k + 1) % 4]); } });
  const rect = sketch((s) => S.addRect(s, spec.rect?.[0] || [-60, -10], spec.rect?.[1] || [60, 10]));
  return { json: P.toJSON(part), bars, rect };
}, spec);
const startEmboss = async (at, sketchId) => {
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(500);
  await clickAt(at);
  const pk = await picked();
  ok(pk && pk.kind === 'face' && (pk.type === 'cylinder' || pk.type === 'cone'), 'a real click picks the round face: ' + JSON.stringify(pk));
  await more('emboss');
  const E = await lastId();
  await select(0, sketchId); await setField(E + '.depth', 1);
  await tick('Center the pattern', false);
  return E;
};
const R = Math.SQRT1_2;

// ---------------------------------------------------------------- MW.1510
const make1510 = (kind) => pc(async (kind) => {
  const dev = '/assets/apps/partcraft/dev/';
  const P = await import(dev + 'part.js'), S = await import(dev + 'sketch.js'), TF = await import(dev + 'text-font.js');
  const part = P.newPart('F'), front = { kind: 'base', name: 'front' };
  const sketch = (draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: front, sketch: s }).id; };
  const poly = (s, q) => q.forEach((p, i) => S.addLine(s, p, q[(i + 1) % q.length]));
  let pattern, hole = null;
  if (kind === 'cup') {
    P.addFeature(part, 'shape', { kind: 'tube', diameter: 60, wall: 3, height: 80 });
    P.addFeature(part, 'extrude', { sketch: sketch((s) => poly(s, [[-40, 56], [40, 76], [40, 95], [-40, 95]])), op: 'cut', end: 'mid', depth: 100 });
    P.addFeature(part, 'extrude', { sketch: sketch((s) => poly(s, [[0, 52], [8, 75], [-8, 75]])), op: 'cut', end: 'mid', depth: 100 });
    const font = TF.parseFont(await (await fetch('/assets/vendor/liberation-fonts/current/' + TF.fontFile('sans', false, false))).arrayBuffer());
    pattern = sketch((s) => TF.addText(s, { font: 'sans', align: 'center', angle: 0, x: 0, y: 0, text: 'HARVEST MOON', size: 14 }, font));
  } else if (kind === 'vase') {
    const prof = sketch((q) => {
      S.addLine(q, [0, 0], [20, 0]); S.addSpline(q, [[20, 0], [25, 20], [25, 40], [20, 60]]); S.addLine(q, [20, 60], [18, 60]);
      S.addSpline(q, [[18, 60], [23, 40], [23, 20], [18, 2]]); S.addLine(q, [18, 2], [0, 2]); S.addLine(q, [0, 2], [0, 0]); S.addLine(q, [0, -5], [0, 65], { construction: true });
    });
    P.addFeature(part, 'revolve', { sketch: prof, angle: 360 });
    hole = sketch((s) => S.addCircle(s, [0, 30], 6));
    P.addFeature(part, 'extrude', { sketch: hole, op: 'cut', end: 'mid', depth: 100 });
    pattern = sketch((s) => { for (const y of [10, 40]) for (let k = -5; k <= 5; k++) { const x = k * 13; poly(s, [[x, y - 7], [x + 5, y], [x, y + 7], [x - 5, y]]); } });
  } else {
    const w = sketch((q) => { S.addLine(q, [-20, 0], [20, 0]); S.addSpline(q, [[20, 0], [22, 10], [8, 17], [-8, 17], [-22, 10], [-20, 0]]); });
    P.addFeature(part, 'extrude', { sketch: w, depth: 30 });
    pattern = sketch((s) => S.addRect(s, [-5, -3], [5, 3]));
  }
  return { json: P.toJSON(part), pattern, hole };
}, kind);
const startFree = async (at, sketchId) => {
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(500);
  await clickAt(at);
  const pk = await picked();
  ok(pk && pk.kind === 'face', 'a real click picks the face: ' + JSON.stringify(pk));
  await more('emboss');
  const E = await lastId();
  await select(0, sketchId); await setField(E + '.depth', 1);
  return E;
};
const info = () => pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'emboss'); return window.partcraft.regen.results.get(f.id).info?.patterns?.[0] || null; });
/** Vertices of the solid inside a hole of radius r whose axis runs along z through (0, 30). */
const inHole = (r) => pc((r) => { const P = window.partcraft.regen.mesh.positions; let n = 0, least = Infinity; for (let i = 0; i < P.length; i += 3) { if (Math.abs(P[i + 2]) < 10) continue; const d = Math.hypot(P[i], P[i + 1] - 30); least = Math.min(least, d); if (d < r - 0.03) n++; } return { n, least }; }, r);

async function mw1510() {
  console.log('\n== MW.1510 cut off at the real edges');
  // (a) the cup: a slanted rim and a V notch under a band of text
  let mk = await make1510('cup');
  await openPart(mk.json);
  const base = await state1();
  ok(!base.bad.length && base.bodies === 1, `the cup with a slanted, notched rim: volume ${base.vol.toFixed(1)}`);
  const E = await startFree([30 * Math.sin(1), 30, 30 * Math.cos(1)], mk.pattern);
  await setField(E + '.angle', -90); await setField(E + '.shift', 32);
  let s = await state1();
  ok(s.bad.length === 1 && /Cut off at the face edges/.test(s.bad[0]), 'not ticked: refused and the tick is named: ' + s.bad[0]);
  await tick('Cut off at the face edges', true);
  s = await state1(); let k = await info();
  const want = k ? k.area * (31 * 31 - 900) / 60 : NaN;
  ok(!s.bad.length && s.closed && s.bodies === 1 && k.outline && k.kept < 0.97 && Math.abs(s.vol - base.vol - want) < 0.04 * want, `ticked: letters cut at the rim, one body, +${(s.vol - base.vol).toFixed(1)} mm3 for the text (${want.toFixed(1)}), ${(100 * k?.kept).toFixed(1)} % kept ${s.bad.join(' ')}`);
  const over = await pc(() => { const P = window.partcraft.regen.mesh.positions; let m = -Infinity; for (let i = 0; i < P.length; i += 3) m = Math.max(m, P[i + 1] - (66 + P[i] / 4)); return m; });
  ok(over < 0.25, `nothing above the slanted rim (${over.toFixed(3)} mm)`);
  await pc(() => window.partcraft.view.view('front')); await page.waitForTimeout(600);
  await shot('mw1510-1-cup-raised');
  await geomCheck('cup-raised');
  await select(1, 'cut'); s = await state1();
  ok(!s.bad.length && s.closed && s.bodies === 1 && s.vol < base.vol, `Cut: grooves, closed, ${(s.vol - base.vol).toFixed(1)} mm3 ${s.bad.join(' ')}`);
  await shot('mw1510-2-cup-cut');
  await geomCheck('cup-cut');
  // (b) the vase with a 12 mm hole under two rings of diamonds
  mk = await make1510('vase');
  await openPart(mk.json);
  const vb = await state1();
  ok(!vb.bad.length && vb.bodies === 1, `the vase with a hole: volume ${vb.vol.toFixed(1)}`);
  const V = await startFree([25 * Math.sin(0.35), 20, 25 * Math.cos(0.35)], mk.pattern);
  await tick('Center the pattern', false);
  s = await state1();
  ok(s.bad.length === 1 && /Cut off at the face edges/.test(s.bad[0]), '(d) not ticked: refused, the words name the tick: ' + s.bad[0]);
  ok(await page.locator('[data-props] [data-emboss-trim]').count() === 1, 'the box is on the card for the spline vase');
  await shot('mw1510-3-vase-untrimmed');
  await tick('Cut off at the face edges', true);
  s = await state1(); k = await info();
  let q = await inHole(6);
  ok(!s.bad.length && s.closed && s.bodies === 1 && s.vol > vb.vol && k.type === 'turned' && k.kept < 0.97, `ticked, ribs: closed, one body, +${(s.vol - vb.vol).toFixed(1)} mm3, ${(100 * k?.kept).toFixed(1)} % kept ${s.bad.join(' ')}`);
  ok(q.n === 0, `nothing stands in the hole (nearest corner ${q.least.toFixed(3)} mm from its axis)`);
  ok(s.top < 60.6, `nothing runs off over the top rim (top ${s.top.toFixed(3)})`);
  await pc(() => window.partcraft.view.view('front')); await page.waitForTimeout(600);
  await shot('mw1510-4-vase-raised');
  await pc(() => { window.partcraft.run('view-section'); }); await page.waitForTimeout(900);
  await shot('mw1510-5-vase-section');
  await pc(() => { window.partcraft.run('view-section'); }); await page.waitForTimeout(400);
  await geomCheck('vase-raised');
  await select(1, 'cut'); s = await state1(); q = await inHole(6);
  ok(!s.bad.length && s.closed && s.bodies === 1 && s.vol < vb.vol && q.n === 0, `grooves: closed, ${(s.vol - vb.vol).toFixed(1)} mm3, the hole clear ${s.bad.join(' ')}`);
  await shot('mw1510-6-vase-cut');
  await geomCheck('vase-cut');
  // (e) undo, redo, save, reopen, a 16 mm hole
  const cutVol = s.vol;
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle(); s = await state1();
  ok(!s.bad.length && s.vol > vb.vol, `undo: ribs again (${s.vol.toFixed(1)})`);
  await page.keyboard.press('Control+y'); await settle(); s = await state1();
  ok(Math.abs(s.vol - cutVol) < 1e-6, 'redo: grooves again');
  const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  await reload(); await openPart(saved);
  s = await state1(); k = await info();
  ok(!s.bad.length && Math.abs(s.vol - cutVol) < 1e-6, 'saved, page reloaded, opened: the same solid');
  const bigger = JSON.parse(saved); let changed = 0;
  (function walk(o) { if (!o || typeof o !== 'object') return; if (o.type === 'circle' && o.r === 6) { o.r = 8; changed++; } Object.values(o).forEach(walk); })(bigger);
  await openPart(JSON.stringify(bigger));
  s = await state1(); const k2 = await info(); q = await inHole(8);
  ok(changed === 1 && !s.bad.length && s.closed && s.bodies === 1 && q.n === 0 && k2.kept < k.kept, `the hole 16 mm: the cut follows (kept ${(100 * k.kept).toFixed(1)} to ${(100 * k2?.kept).toFixed(1)} %, nearest corner ${q.least.toFixed(3)} mm) ${s.bad.join(' ')}`);
  await pc(() => window.partcraft.view.view('front')); await page.waitForTimeout(600);
  await shot('mw1510-7-vase-16mm');
  // a free-form face that is not turned says why
  mk = await make1510('wall');
  await openPart(mk.json);
  await startFree([0, 17, 15], mk.pattern);
  ok(await page.locator('[data-props] [data-emboss-no-trim]').count() === 1 && await page.locator('[data-props] [data-emboss-trim]').count() === 0, 'a free-form face that is not turned: no box, one sentence why');
  await shot('mw1510-8-free');
}

try {
  await mw1510();
  if (process.argv.includes('mw1510')) throw { only: true };
  console.log('\n== MW.1405 emboss cut off at the face edges');
  let mk = await makePart({ shape: { kind: 'tube', diameter: 60, wall: 3, height: 80 }, rect: [[-10, 50], [10, 60]] });
  await openPart(mk.json);
  const base = await state1();
  ok(!base.bad.length && base.bodies === 1, `the cup alone: volume ${base.vol.toFixed(1)}`);
  const E = await startEmboss([30 * R, 40, 30 * R], mk.bars);
  let s = await state1();
  ok(s.bad.length === 1 && /runs off the end/.test(s.bad[0]) && Math.abs(s.vol - base.vol) < 1e-3, 'five bars, two past the rim: refused as before: ' + s.bad[0]);
  ok(await page.locator('[data-props] [data-emboss-trim]').count() === 1, 'the box "Cut off at the face edges" is on the card, not ticked');
  await tick('Cut off at the face edges', true);
  s = await state1();
  ok((await feat(E)).trim === true && !s.bad.length && s.closed && s.bodies === 1 && s.vol > base.vol && Math.abs(s.top - 80) < 1e-6, `Raised: ribs made, stop at the rim (top ${s.top.toFixed(4)}), closed, +${(s.vol - base.vol).toFixed(1)} mm3 ${s.bad.join(' ')}`);
  const kept = await page.locator('[data-props] [data-emboss-kept]').textContent();
  ok(/80 % of the pattern is kept/.test(kept), 'card: ' + kept);
  const st = await h.statusText();
  ok(/80 % of the pattern is kept/.test(st || ''), 'status line: ' + st);
  await pc(() => window.partcraft.view.view('front')); await page.waitForTimeout(500);
  await shot('mw1405-1-cup-raised');
  await geomCheck('raised');
  await select(1, 'cut'); s = await state1();
  ok(!s.bad.length && s.closed && s.bodies === 1 && s.vol < base.vol && Math.abs(s.top - 80) < 1e-6, `Cut: grooves out through the rim, closed, ${(s.vol - base.vol).toFixed(1)} mm3 ${s.bad.join(' ')}`);
  // no skin at the rim: the rim's own face has vertices at the groove depth inside the pattern's angle (radius 29)
  const atRim = await pc(() => { const P = window.partcraft.regen.mesh.positions; let n = 0; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - 80) < 1e-6 && Math.abs(Math.hypot(P[i], P[i + 2]) - 29) < 0.05) n++; return n; });
  ok(atRim >= 4, `the grooves reach the rim plane at their full depth (${atRim} vertices at radius 29, height 80)`);
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(500);
  await shot('mw1405-2-cup-cut');
  await geomCheck('cut');
  // save, reload
  const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  const before = await state1();
  await reload(); await openPart(saved);
  e2: {
    const f = (await pc(() => window.partcraft.part.features.find((x) => x.type === 'emboss')));
    s = await state1();
    ok(f.trim === true && Math.abs(s.vol - before.vol) < 1e-6 && !s.bad.length, 'saved, page reloaded, opened: the tick is kept and the solid is the same');
  }
  await page.locator('.pc-tree [data-id="' + E + '"], [data-feature="' + E + '"]').first().click().catch(() => {});
  await page.waitForTimeout(400);
  ok(await page.locator('[data-props] [data-emboss-trim] input').isChecked().catch(() => false), 'the box is ticked on the card after the reload');
  // edit the sketch by hand: one more rectangle, drawn with the Rectangle tool; the emboss follows
  await pc((id) => window.partcraft.editSketch(id), mk.bars); await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await page.waitForTimeout(700);
  await pc(() => { window.partcraft.editor.setView({ cx: 0, cy: 0, s: 6 }); window.partcraft.editor.draw(); }); await page.waitForTimeout(300);
  const box = await page.locator('canvas[data-sketch-canvas]').boundingBox();
  const skAt = async (u, v) => { const q = await pc(([u, v]) => window.partcraft.editor.toScreen([u, v]), [u, v]); return [box.x + q[0], box.y + q[1]]; };
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('r');
  for (const [u, v] of [[18, -30], [33, -18]]) { const [x, y] = await skAt(u, v); await page.mouse.move(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(250); }
  await page.keyboard.press('Escape');
  await pc(() => window.partcraft.run('exit-sketch')); await settle();
  s = await state1();
  const k2 = await pc(() => window.partcraft.regen.results.get(window.partcraft.part.features.find((x) => x.type === 'emboss').id).info?.patterns?.[0]);
  ok(!s.bad.length && s.closed && Math.abs(s.vol - before.vol) > 50 && k2.area > 500, `the sketch edited: the emboss follows (volume ${before.vol.toFixed(1)} to ${s.vol.toFixed(1)}, pattern on the face ${k2?.area?.toFixed(1)} mm2) ${s.bad.join(' ')}`);
  await shot('mw1405-3-sketch-edited');
  // a pattern wholly above the rim
  await openPart(mk.json);
  await startEmboss([30 * R, 40, 30 * R], mk.rect);
  await tick('Cut off at the face edges', true);
  s = await state1();
  ok(s.bad.length === 1 && /wholly off the face/.test(s.bad[0]) && /wholly off the face/.test(await props()), 'wholly above the rim: refused in words: ' + s.bad[0]);
  await shot('mw1405-4-above');
  // half-round wall, pattern wider than it
  mk = await makePart({ kind: 'half' });
  await openPart(mk.json);
  const hb = await state1();
  const E3 = await startEmboss([30 * R, 30 * R, 0], mk.rect);
  await setField(E3 + '.angle', 90);
  s = await state1();
  ok(s.bad.length === 1, 'half-round wall, 120 mm wide pattern, not ticked: refused: ' + s.bad[0]);
  await tick('Cut off at the face edges', true);
  s = await state1();
  ok(!s.bad.length && s.closed && s.bodies === 1 && s.vol > hb.vol && /78\.5 % of the pattern is kept/.test(await props()), `ticked: cut off at both side edges, 78.5 % kept, closed (+${(s.vol - hb.vol).toFixed(1)}) ${s.bad.join(' ')}`);
  await pc(() => window.partcraft.view.view('front')); await page.waitForTimeout(500);
  await shot('mw1405-5-half');
  await geomCheck('half');
  // a tapered cup, both ways round
  for (const [d1, d2] of [[44, 60], [60, 44]]) {
    mk = await makePart({ shape: { kind: 'cone', diameter: d1, diameter2: d2, height: 80 } });
    await openPart(mk.json);
    const cb = await state1();
    const E4 = await startEmboss([(d1 + d2) / 4 * R, 40, (d1 + d2) / 4 * R], mk.bars);
    s = await state1();
    ok(s.bad.length === 1, `cone ${d1} to ${d2}, not ticked: refused: ${s.bad[0]}`);
    await tick('Cut off at the face edges', true);
    s = await state1();
    ok(!s.bad.length && s.closed && s.bodies === 1 && s.vol > cb.vol && s.top <= 80 + 1e-6, `cone ${d1} to ${d2}, ticked: ribs, closed, one body ${s.bad.join(' ')}`);
    ok(Math.round(s.vol / 10) * 10 === (d1 === 44 ? 171450 : 171480), `cone ${d1} to ${d2} with a level rim: the volume of before MW.1510 (${s.vol.toFixed(1)} mm3)`);
    await pc(() => window.partcraft.view.view('front')); await page.waitForTimeout(500);
    await shot(`mw1405-6-cone-${d1}`);
    await geomCheck('cone' + d1);
    await select(1, 'cut'); s = await state1();
    ok(!s.bad.length && s.closed && s.bodies === 1 && s.vol < cb.vol, `cone ${d1} to ${d2} Cut: closed ${s.bad.join(' ')}`);
  }
  ok(!h.problems.filter((p) => !/429/.test(p)).length, 'no console or page errors' + (h.problems.length ? ': ' + h.problems.slice(0, 3).join(' | ') : ''));
} catch (e) { if (!e?.only) await h.failed(e); else ok(!h.problems.filter((p) => !/429/.test(p)).length, 'no console or page errors: ' + h.problems.slice(0, 3).join(' | ')); }
await h.finish();
