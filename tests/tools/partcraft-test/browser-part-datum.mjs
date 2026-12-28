#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-part-datum.mjs: MW.1489 — a layout link also brings reference axes, reference points, sketch blocks and a font file kept
 * in the layout (part-links.js), on https://getcadcraft.com/lab/partcraft. Section 10 (MW.1548, alone with --refs): axes and
 * planes from picked faces and edges, and a fitted plane, with and without Exact Solids. Files are real File System Access handles (the origin's
 * private folder), as browser-part-layout.mjs.
 *   tools/gpu-remote/run.sh --session mw1489 --lab --timeout 600 -- tools/partcraft-test/browser-part-datum.mjs
 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/vendor/source-sans-font/current
import { startHarness, cliArgs } from './browser-harness.mjs';
import { sources } from './part-links-fixtures.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev')).href + '/';
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/mw1489/shots'), exact: false });
const { page, ctx, ok, pc, built, tool, shot } = h;
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js'), TF = await import(DEV + 'text-font.js'), FF = await import(DEV + 'text-font-file.js');
const F = await sources(DEV);
const wait = (ms = 300) => page.waitForTimeout(ms);
const entry = FF.fontFileEntry('My Face.otf', new Uint8Array(fs.readFileSync(path.join(REPO, 'public_html', TF.BUNDLED.humanist.base, TF.fontFile('humanist', false, false)))));
const got = await TF.resolveText({ font: 'sans', file: entry.id, fileName: entry.name });
const font = { entry, font: got.font, fields: got.fields, TF };
const text = async (o) => P.toJSON(await F.datum({ font, ...o }));

const disk = {
  write: (name, txt) => pc(async ([n, x]) => { const r = await navigator.storage.getDirectory(); const f = await r.getFileHandle(n, { create: true }); const w = await f.createWritable(); await w.write(x); await w.close(); }, [name, txt]),
  remove: (name) => pc(async (n) => { const r = await navigator.storage.getDirectory(); await r.removeEntry(n); }, name),
  next: (name) => pc((n) => { (window.__picks ||= []).push(n); }, name),
};
const status = async () => (await page.textContent('[data-status]')).trim();
const facts = () => pc(() => { const C = window.partcraft, r = C.regen, p = C.part; const by = (n) => p.features.find((f) => f.name === n); const geo = (n) => by(n) && r.refGeom?.get(by(n).id); return {
  steps: p.features.map((f) => f.name), linked: p.features.filter((f) => f.linked).map((f) => f.name), errors: p.features.filter((f) => r.results.get(f.id)?.status !== 'ok').map((f) => [f.name, r.results.get(f.id)?.message]),
  volume: r.stats?.volume ?? 0, version: JSON.parse(C.P.toJSON(p)).version, links: (p.layoutLinks || []).length, axis: geo('Turn')?.o ?? null, plane: geo('Plane1') ? [...geo('Plane1').frame.n] : null,
  blocks: (p.sketchBlocks || []).map((b) => b.name), fonts: (p.fontFiles || []).map((e) => e.name), gone: p.features.filter((f) => f.linkGone).map((f) => f.name) }; });
const node = (name) => pc((n) => window.partcraft.part.features.find((f) => f.name === n)?.id, name).then((id) => `.pc-node[data-id="${id}"]`);
const dialog = async (key) => { await page.click(`dialog[open] button[data-key="${key}"]`); await wait(); await built(); await wait(); };
const nothing = async () => { await page.keyboard.press('Escape'); await wait(200); };
const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]'); await wait(); await built(); await wait(); };
const redo = async () => { await page.click('.pc-tools [data-cmd="redo"]'); await wait(); await built(); await wait(); };
const update = async () => { await page.click('[data-link-update]'); await wait(800); await built(); await wait(); };
const fresh = async () => {
  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await built(); await wait();
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const vol = (ax, r) => 2 * Math.PI * ((20 - ax) * 400 - Math.PI * r * r * ((15 - ax) + (25 - ax)));

/** MW.1548 acceptance (a) to (h) on a 60 × 40 × 20 block with a hole of 10 at (20, 15) and the edge at (60, 40) filleted at 8. */
async function refsCases(exactOn) {
  const tag = exactOn ? 'exact' : 'default';
  const M = await import('./mw1548-block.mjs');
  const { part } = await M.block(M.builders.default);
  const sk = M.S.newSketch(); M.S.addPoint(sk, 60, 40);
  const high = M.P.addFeature(part, 'sketch', { name: 'Lifted', plane: { kind: 'fixed', o: [0, 0, 21], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, sketch: sk });
  const sk2 = M.S.newSketch(); M.S.addPoint(sk2, 30, 0);
  const mid = M.P.addFeature(part, 'sketch', { name: 'Between', plane: { kind: 'fixed', o: [0, 0, 20], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, sketch: sk2 });
  const pid = (f) => `sk:${f.id}:${M.S.loosePoints(f.sketch)[0].id}`;
  await pc((on) => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': on }; localStorage.setItem(k, JSON.stringify(p)); }, exactOn);
  await h.open();
  if (exactOn) await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  ok(await pc(() => !!window.ccExactSolids?.on) === exactOn, `${tag}: Exact Solids is ${exactOn ? 'on' : 'off'}`);
  const later = page.locator('button', { hasText: 'Not now' });
  if (await later.count()) { await later.first().click(); await wait(400); }
  const settle = async () => { await built(); await wait(350); await built(); };
  const openText = async (json) => {
    for (let i = 0; i < 40; i++) {
      await pc(() => window.partcraft.selectFeature(null));
      await pc((t) => window.partcraft.openText(t, 'refs.partcraft.json'), json); await settle();
      if (await pc(() => window.partcraft.part.features.some((f) => f.name === 'Lifted'))) return;
      await wait(1000);
    }
  };
  await openText(M.P.toJSON(part));
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait(500);
  /** The screen place of a world point. */
  const screen = (p) => pc((p) => { const v = window.partcraft.view, c = v.camera, q = c.position.clone().set(...p).project(c), r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
  /** Click the first of some world points where the view's own pick answers with the wanted face or edge. */
  const clickOn = async (kind, test, points) => {
    for (const p of points) {
      const [x, y] = await screen(p);
      const hit = await pc(([x, y]) => { const C = window.partcraft, h = C.view.pickAt(x, y, { planes: false }); if (!h) return null; const r = h.kind === 'face' ? C.regen.faces[h.face] : h.kind === 'edge' ? C.regen.edges[h.edge] : null; return r ? { kind: h.kind, name: r.name, type: r.type, circ: r.circ || null, a: r.a, b: r.b, r: r.r || null, n: r.n || null } : { kind: h.kind }; }, [x, y]);
      if (hit && hit.kind === kind && test(hit)) { await page.mouse.click(x, y); await settle(); return true; }
    }
    ok(false, `${tag}: nothing to click for a ${kind} near ${points[0]}`);
    return false;
  };
  const ring = (c, r, z, n = 24) => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(2 * Math.PI * i / n), c[1] + r * Math.sin(2 * Math.PI * i / n), z]);
  const along = (a, b) => [0.5, 0.35, 0.65, 0.2, 0.8].map((t) => a.map((v, i) => v + (b[i] - v) * t));
  const make = async (type, mode) => {
    const id = await pc(([type, mode]) => { const C = window.partcraft; let id; C.commit('ref', () => { id = C.P.addFeature(C.part, type, { mode: type === 'plane' ? 'offset' : mode === '2pt' ? mode : '2pt' }).id; }); return id; }, [type, mode]);
    await settle();
    await pc((id) => { const C = window.partcraft; C.paramsUI.showTab('props'); C.selectFeature(id); }, id); await wait(250);
    const label = M.I18N(`ui.design.${type}_mode.${mode}`);
    await page.locator('[data-props] select').filter({ has: page.locator('option', { hasText: label }) }).first().selectOption({ label }); await settle();
    return id;
  };
  const select = async (id) => { await pc((id) => { const C = window.partcraft; C.paramsUI.showTab('props'); C.selectFeature(id); }, id); await wait(250); };
  const pickSlot = async (key) => { await page.click(`[data-props] [data-slot="${key}"]`); await wait(150); };
  const geo = (id) => pc((id) => { const C = window.partcraft, g = C.regen.refGeom?.get(id), r = C.regen.results.get(id); return { d: g?.d || null, o: g?.o || null, n: g?.frame?.n || null, at: g?.center || null, max: g?.maxDist ?? null, status: r?.status, message: r?.message || '', panel: document.querySelector('[data-props]')?.textContent || '' }; }, id);
  const near = (a, b, t = 1e-6) => !!a && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= t);
  let notYet = [];
  const check = async (id) => { const g = await geo(id); if (/not built yet/i.test(g.panel + g.message)) notYet.push(g.message || 'panel'); return g; };
  const straight = (z, fixed, k) => (e) => e.type === 'line' && Math.abs(e.a[2] - z) < 1e-6 && Math.abs(e.b[2] - z) < 1e-6 && Math.abs(e.a[k] - fixed) < 1e-6 && Math.abs(e.b[k] - fixed) < 1e-6;
  const holeTop = (e) => e.circ && Math.abs(e.circ.c[2] - 20) < 1e-6 && Math.abs(e.circ.r - 5) < 1e-6;
  const topFace = (f) => f.n && f.n[2] > 0.99;

  // (a) an axis along a top edge parallel to X
  const aId = await make('axis', 'edge');
  await pickSlot('edge'); await clickOn('edge', straight(20, 0, 1), along([0, 0, 20], [60, 0, 20]));
  let g = await check(aId);
  ok(g.status === 'ok' && near(g.d, [1, 0, 0]) && near(g.o.slice(1), [0, 20]), `${tag} (a) axis along the edge: ${g.d} through ${g.o} ${g.message}`);
  // (b) the hole wall, the fillet face
  const bId = await make('axis', 'cyl');
  await pickSlot('face'); await clickOn('face', (f) => f.type === 'cylinder' && Math.abs(f.r - 5) < 1e-6, [210, 225, 240, 195, 255].flatMap((deg) => [19, 18, 17, 16].map((z) => [20 + 4.99 * Math.cos(deg * Math.PI / 180), 15 + 4.99 * Math.sin(deg * Math.PI / 180), z])));
  g = await check(bId);
  ok(g.status === 'ok' && near(g.d, [0, 0, 1]) && near(g.o.slice(0, 2), [20, 15]), `${tag} (b) axis of the hole wall: ${g.d} through ${g.o} ${g.message}`);
  const b2 = await make('axis', 'cyl');
  const fm = 8 * Math.SQRT1_2;
  await pickSlot('face'); await clickOn('face', (f) => f.type === 'cylinder' && Math.abs(f.r - 8) < 1e-6, [10, 7, 13, 4, 16].map((z) => [52 + fm, 32 + fm, z]));
  g = await check(b2);
  ok(g.status === 'ok' && near(g.d, [0, 0, 1]) && near(g.o.slice(0, 2), [52, 32]), `${tag} (b) axis of the fillet: ${g.d} through ${g.o} ${g.message}`);
  // (c) square to the hole's top circle at a point, and to a straight edge
  const cId = await make('plane', 'normal');
  await pickSlot('edge'); await clickOn('edge', holeTop, ring([20, 15], 5, 20));
  await pickSlot('points0'); await clickOn('face', topFace, [[27, 21, 20], [28, 18, 20], [14, 22, 20]]);
  g = await check(cId);
  const radius = g.at ? [g.at[0] - 20, g.at[1] - 15, g.at[2] - 20] : null, dot = radius ? g.n.reduce((s, v, i) => s + v * radius[i], 0) / Math.hypot(...radius) : NaN;
  ok(g.status === 'ok' && Math.abs(dot) < 1e-6 && Math.abs(Math.hypot(...radius) - 5) < 1e-6, `${tag} (c) normal · radius = ${dot}, through ${g.at} ${g.message}`);
  const c2 = await make('plane', 'normal');
  await pickSlot('edge'); await clickOn('edge', straight(20, 0, 1), along([0, 0, 20], [60, 0, 20]));
  await pickSlot('points0'); await clickOn('face', topFace, [[40, 8, 20], [45, 10, 20]]);
  g = await check(c2);
  ok(g.status === 'ok' && near(g.n, [1, 0, 0]) && Math.abs(g.at[1]) < 1e-9 && Math.abs(g.at[2] - 20) < 1e-9, `${tag} (c) on a straight edge the normal is its direction: ${g.n} at ${g.at} ${g.message}`);
  // (d) fitted planes: four top corners clicked; one of them a lifted sketch point; three in a line
  const corner = async (at, toward, test) => clickOn('edge', test, [0.06, 0.09, 0.12, 0.04].map((t) => at.map((v, i) => v + (toward[i] - v) * t)));
  const dId = await make('plane', 'fit');
  await pickSlot('fit');
  await corner([0, 0, 20], [0, 40, 20], straight(20, 0, 0));   // (0,0,20): the axis of (a) lies on its other edge
  await corner([60, 0, 20], [0, 0, 20], straight(20, 0, 1));
  await corner([0, 40, 20], [0, 0, 20], straight(20, 0, 0));
  await corner([52, 40, 20], [0, 40, 20], straight(20, 40, 1));
  await page.keyboard.press('Escape'); await wait(200); await select(dId);
  ok((await geo(dId)).status === 'ok', `${tag} (d) four corner clicks build a plane`);
  g = await check(dId);
  ok(g.status === 'ok' && near(g.n, [0, 0, 1]) && Math.abs(g.at[2] - 20) < 1e-9 && g.max === 0, `${tag} (d) four top corners: ${g.n} at ${g.at}, largest ${g.max} ${g.message}`);
  ok((await page.$$('[data-props] [data-fit-point]')).length === 4 && /Designer is responsible for confirming values/.test(g.panel), `${tag} (d) four points listed: ${(await page.$$('[data-props] [data-fit-point]')).length}`);
  await shot(`10-${tag}-fit`);
  // the largest distance is read out in the part's unit
  await page.selectOption('[data-unit-switch]', 'in'); await settle(); await select(dId);
  ok(/0 in/.test(await page.textContent('[data-props] [data-fit-max]')), `${tag} (d) read out in the part's unit: ${await page.textContent('[data-props] [data-fit-max]')}`);
  await page.selectOption('[data-unit-switch]', 'mm'); await settle();
  const d2 = await make('plane', 'fit');
  await pickSlot('fit');
  await corner([0, 0, 20], [0, 40, 20], straight(20, 0, 0));   // (0,0,20): the axis of (a) lies on its other edge
  await corner([60, 0, 20], [0, 0, 20], straight(20, 0, 1));
  await corner([0, 40, 20], [0, 0, 20], straight(20, 0, 0));
  await page.keyboard.press('Escape'); await wait(200); await select(d2);
  await page.selectOption('[data-props] [data-fit-add]', pid(high)); await settle();
  g = await check(d2);
  // on its own: for heights z = c + u x + v y over (0,0,0) (60,0,0) (60,40,1) (0,40,0) found by minimizing the sum of squared distances
  const truth = independent([[0, 0, 20], [60, 0, 20], [60, 40, 21], [0, 40, 20]]);
  ok(g.status === 'ok' && Math.abs(g.max - truth) < 1e-6, `${tag} (d) one point lifted 1 mm: largest ${g.max}, on its own ${truth} ${g.message}`);
  await page.click('[data-props] [data-fit-remove="3"]'); await settle();
  ok((await page.$$('[data-props] [data-fit-point]')).length === 3, `${tag} a point can be removed`);
  await page.selectOption('[data-props] [data-fit-add]', pid(high)); await settle();
  const d3 = await make('plane', 'fit');
  await pickSlot('fit');
  await clickOn('edge', straight(20, 0, 1), along([0, 0, 20], [60, 0, 20]));
  await page.keyboard.press('Escape'); await wait(200); await select(d3);
  await page.selectOption('[data-props] [data-fit-add]', pid(mid)); await settle();
  g = await check(d3);
  ok(g.status !== 'ok' && /all in one line/.test(g.message), `${tag} (d) three in a line: ${g.message}`);
  await pc((id) => { const C = window.partcraft; C.commit('drop', () => { C.P.deleteFeatures(C.part, [id]); }); }, d3); await settle();
  // (e) the block 30 high
  await pc(() => { const C = window.partcraft; C.commit('h', () => { C.part.features.find((f) => f.type === 'extrude').depth = 30; }); }); await settle();
  ok(near((await geo(aId)).o.slice(1), [0, 30]) && near((await geo(bId)).d, [0, 0, 1]) && near((await geo(bId)).o.slice(0, 2), [20, 15]) && near((await geo(b2)).o.slice(0, 2), [52, 32]), `${tag} (e) the axes follow: ${(await geo(aId)).o}`);
  const c3 = await geo(cId), d4 = await geo(dId);
  ok(Math.abs(c3.at[2] - 30) < 1e-6 && Math.abs((await geo(c2)).at[2] - 30) < 1e-6 && Math.abs(d4.at[2] - 30) < 1e-6 && near(d4.n, [0, 0, 1]), `${tag} (e) the planes follow: ${c3.at} / ${d4.at}`);
  // (f) revolve about the axis of (b), a sketch on the plane of (c)
  const ids = await pc(([bId, cId]) => { const C = window.partcraft, S = C.S, P = C.P; let out; C.commit('f', () => {
    const a = S.newSketch(); S.addRect(a, [25, 40], [28, 43]);
    const sa = P.addFeature(C.part, 'sketch', { plane: { kind: 'fixed', o: [0, 15, 0], x: [1, 0, 0], y: [0, 0, 1], n: [0, -1, 0] }, sketch: a });
    const rv = P.addFeature(C.part, 'revolve', { sketch: sa.id, axis: { kind: 'ref', feature: bId }, angle: 360 });
    const b = S.newSketch(); S.addCircle(b, [0, 0], 2);
    const sb = P.addFeature(C.part, 'sketch', { plane: { kind: 'ref', feature: cId }, sketch: b });
    out = [rv.id, sb.id]; }); return out; }, [bId, cId]);
  await settle();
  const st = await pc((ids) => ids.map((id) => { const r = window.partcraft.regen.results.get(id); return [r?.status, r?.message || '']; }), ids);
  ok(st.every((x) => x[0] === 'ok'), `${tag} (f) revolve and sketch build: ${JSON.stringify(st)}`);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait(500);
  await shot(`10-${tag}-all`);
  // (g) save, reopen
  const before = [aId, bId, b2, cId, c2, dId, d2], was = [];
  for (const id of before) was.push(await geo(id));
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await fresh(); await openText(saved);
  let same = true;
  for (const [i, id] of before.entries()) { const x = await geo(id); if (!(x.status === 'ok' && near(x.d || x.n, was[i].d || was[i].n, 1e-9) && near(x.o || x.at, was[i].o || was[i].at, 1e-9))) { same = false; console.log('    differs', id, JSON.stringify(x.message), x.d || x.n); } }
  ok(same, `${tag} (g) reopened: all there`);
  // (h) every type of the three windows, with what was picked, says nothing is "not built yet"
  for (const id of before) { await select(id); await check(id); }
  ok(!notYet.length, `${tag} (h) no "not built yet": ${notYet}`);
}
/** The largest distance from the least-squares plane, worked out apart from the app: Newton on the two slopes. */
function independent(pts) {
  const o = pts.reduce((s, p) => s.map((v, i) => v + p[i] / pts.length), [0, 0, 0]);
  const cost = (u, v) => pts.reduce((s, p) => s + ((p[0] - o[0]) * u + (p[1] - o[1]) * v + p[2] - o[2]) ** 2, 0) / (u * u + v * v + 1);
  let u = 0, v = 0;
  for (let k = 0; k < 40; k++) {
    const d = 1e-4, c = cost(u, v), gu = (cost(u + d, v) - cost(u - d, v)) / (2 * d), gv = (cost(u, v + d) - cost(u, v - d)) / (2 * d);
    const uu = (cost(u + d, v) - 2 * c + cost(u - d, v)) / (d * d), vv = (cost(u, v + d) - 2 * c + cost(u, v - d)) / (d * d);
    const uv = (cost(u + d, v + d) - cost(u + d, v - d) - cost(u - d, v + d) + cost(u - d, v - d)) / (4 * d * d), det = uu * vv - uv * uv;
    u -= (vv * gu - uv * gv) / det; v -= (uu * gv - uv * gu) / det;
  }
  return Math.max(...pts.map((p) => Math.abs((p[0] - o[0]) * u + (p[1] - o[1]) * v + p[2] - o[2]) / Math.hypot(u, v, 1)));
}

try {
  await ctx.addInitScript(() => {
    localStorage.setItem('cc-autofocus', 'off');
    window.showOpenFilePicker = async () => { const n = (window.__picks || []).shift(); const r = await navigator.storage.getDirectory(); return [await r.getFileHandle(n)]; };
  });
  await h.open();
  if (!process.argv.includes('--refs')) {   // --no-refs: sections 1 to 9 alone
  console.log('\n== 1. the layout: a profile with a block placed twice, a text in its own font file, a plane, an axis, a point');
  await pc((t) => window.partcraft.openText(t, 'datum.partcraft.json'), await text({})); await built(); await wait();
  let f = await facts();
  ok(f.steps.join() === 'Profile,Words,Shelf,Turn,Spot' && !f.errors.length && !f.volume && f.blocks.join() === 'Pin' && f.fonts.length === 1, 'the layout opens: ' + JSON.stringify(f));
  await disk.write('datum.partcraft.json', await pc(() => window.partcraft.P.toJSON(window.partcraft.part)));
  await fresh();

  console.log('\n== 2. Link from a part file');
  await disk.next('datum.partcraft.json'); await page.click('[data-fixed-body="link"]');
  await page.waitForSelector('dialog[open] [data-link-card]');
  const c = await page.$$eval('dialog[open] [data-link-card] input', (n) => n.map((x) => [Object.keys(x.dataset)[0], Object.values(x.dataset)[0], x.checked]));
  ok(c.map((x) => x[1]).join() === 'Profile,Words,Shelf,Turn,Spot' && c.every((x) => x[2]) && c[3][0] === 'linkAxis' && c[4][0] === 'linkPoint', 'five offered and ticked, Axes and Points as groups: ' + JSON.stringify(c));
  const cardText = await page.textContent('dialog[open] [data-link-card]');
  ok(/Axes/.test(cardText) && /Points/.test(cardText), 'the card has the two new headings');
  await shot('1-card');
  await dialog('link');
  f = await facts();
  ok(f.linked.length === 5 && !f.errors.length && f.version >= 205 && f.blocks.join() === 'Pin' && f.fonts.join() === 'My Face.otf', 'linked: ' + JSON.stringify(f));
  ok((await page.$$('[data-layout-link]')).length === 1 && (await page.$$('[data-linked-mark]')).length === 5, 'one link header with five members');
  ok(/Axes: 1, points: 1\./.test(await status()), 'status: ' + await status());
  const links = await page.textContent('[data-body-links]');
  ok(/sketches: 2, planes: 1/.test(links) && /axes: 1, points: 1/.test(links), 'Links row: ' + links.replace(/\s+/g, ' ').slice(0, 200));

  console.log('\n== 3. Revolve about the linked axis; a plane through the linked point');
  await page.click(await node('Profile')); await tool('revolve'); await wait(600); await built(); await wait();
  if (await page.$('dialog[open]')) await dialog('ok');
  const tid = await pc(() => window.partcraft.part.features.find((x) => x.name === 'Turn').id);
  const offered = await page.$$eval('select', (n, id) => n.map((s, i) => [i, [...s.options].find((o) => o.value === 'ref:' + id || o.value === 'axis:' + id)?.value]).filter((x) => x[1]), tid);
  ok(offered.length > 0, 'the Revolve axis list offers the linked axis: ' + JSON.stringify(offered));
  if (offered.length) { await page.locator('select').nth(offered[0][0]).selectOption(offered[0][1]); await wait(600); await built(); await wait(); }
  f = await facts();
  ok(!f.errors.length && near(f.volume, vol(0, 3), vol(0, 3) * 0.01), `volume ${f.volume.toFixed(0)}, worked ${vol(0, 3).toFixed(0)}`);
  await pc(() => window.partcraft.commit('plane', () => { const C = window.partcraft, p = C.part, a = p.features.find((x) => x.name === 'Turn'), s = p.features.find((x) => x.name === 'Spot'); C.P.addFeature(p, 'plane', { name: 'Plane1', mode: 'edgept', axis: { kind: 'ref', feature: a.id }, points: [{ kind: 'ref', feature: s.id }] }); }));
  await built(); await wait();
  f = await facts();
  const n0 = f.plane;
  ok(!f.errors.length && n0, 'a plane through the linked axis and point builds: ' + JSON.stringify(n0));
  await nothing(); await shot('2-built');

  console.log('\n== 4. read-only');
  await page.dblclick(await node('Turn')); await wait(500);
  ok(/Turn is linked from datum\.partcraft\.json\. Change it there, then Update\./.test(await status()), 'double-click on the axis: ' + await status());
  await page.click(await node('Spot')); await wait();
  ok(!!(await page.$('[data-link-member]')), 'its panel says it is linked');
  await page.keyboard.press('Delete'); await wait(500);
  ok((await facts()).linked.length === 5 && /is linked from/.test(await status()), 'Delete is refused: ' + await status());
  await pc(() => window.partcraft.commit('try', () => { window.partcraft.part.features.find((x) => x.name === 'Turn').o = [3, 0, 0]; }));
  await built(); await wait();
  ok((await facts()).axis[0] === 0, 'a change from a tool is taken back');
  const work = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));

  console.log('\n== 5. the axis moves 10 mm, the point 5 mm, the block grows; Update; Undo; Redo');
  await disk.write('datum.partcraft.json', await text({ ax: -10, px: 45, r: 4 }));
  await nothing(); await update();
  f = await facts();
  ok(!f.errors.length && near(f.volume, vol(-10, 4), vol(-10, 4) * 0.01), `volume follows: ${f.volume.toFixed(0)}, worked ${vol(-10, 4).toFixed(0)}`);
  ok(f.axis[0] === -10 && f.plane.some((v, i) => Math.abs(v - n0[i]) > 1e-4), 'the plane follows: ' + JSON.stringify(f.plane));
  await shot('3-updated');
  await undo(); f = await facts();
  ok(near(f.volume, vol(0, 3), vol(0, 3) * 0.01) && f.axis[0] === 0, 'Undo brings it back');
  await redo(); f = await facts();
  ok(near(f.volume, vol(-10, 4), vol(-10, 4) * 0.01), 'Redo');

  console.log('\n== 6. the point is deleted in the layout');
  await disk.write('datum.partcraft.json', await text({ ax: -10, r: 4, spot: false }));
  await update(); f = await facts();
  ok(f.gone.join() === 'Spot' && f.steps.includes('Plane1') && !f.errors.length, 'Spot is marked, the plane stays: ' + JSON.stringify([f.gone, f.errors]));
  await page.click(await node('Spot')); await wait();
  ok(/Spot is no longer in datum\.partcraft\.json/.test(await page.textContent('[data-link-member]')), 'its panel says it is gone');
  await undo(); ok((await facts()).gone.length === 0, 'Undo'); await redo(); ok((await facts()).gone.length === 1, 'Redo');

  console.log('\n== 7. Break link: the axis can be edited; Undo, Redo; save and reopen without the layout');
  await nothing(); await page.click('[data-link-break]'); await wait(800); await built(); await wait();
  f = await facts();
  ok(!f.links && !f.linked.length && f.blocks.length === 1, 'Break link: ordinary steps, the block stays: ' + JSON.stringify(f));
  await undo(); ok((await facts()).links === 1, 'Undo links again'); await redo(); ok((await facts()).links === 0, 'Redo breaks');
  await page.click(await node('Turn')); await wait(500);
  const fields = await page.$$eval('[data-fixed-axis]', (n) => n.map((x) => x.dataset.fixedAxis));
  ok(fields.join() === 'o0,o1,o2,d0,d1,d2', 'the fixed axis has six boxes: ' + fields.join());
  const box = page.locator('[data-fixed-axis="o0"]');
  await box.fill('-5'); await box.press('Enter'); await wait(600); await built(); await wait();
  f = await facts();
  ok(f.axis[0] === -5 && near(f.volume, vol(-5, 4), vol(-5, 4) * 0.01), `typed -5: volume ${f.volume.toFixed(0)}, worked ${vol(-5, 4).toFixed(0)} ` + JSON.stringify(f.axis));
  await undo(); ok((await facts()).axis[0] === -10, 'Undo'); await redo(); ok((await facts()).axis[0] === -5, 'Redo');
  const own = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await disk.remove('datum.partcraft.json');
  await fresh();
  await pc((t) => window.partcraft.openText(t, 'work.partcraft.json'), own); await built(); await wait(1200);
  f = await facts();
  ok(!f.errors.length && near(f.volume, vol(-5, 4), vol(-5, 4) * 0.01) && f.fonts.length === 1, 'opens and builds without the layout: ' + JSON.stringify(f));
  await pc((t) => window.partcraft.openText(t, 'work.partcraft.json'), work); await built(); await wait(1500);
  f = await facts();
  ok(!f.errors.length && f.linked.length === 5 && near(f.volume, vol(0, 3), vol(0, 3) * 0.01), 'the still-linked part opens complete without the layout file: ' + JSON.stringify(f));
  await shot('4-reopened');

  console.log('\n== 8. a linked block cannot be edited or renamed');
  await pc(() => window.partcraft.commit('own', () => { const C = window.partcraft; C.P.addFeature(C.part, 'sketch', { name: 'Mine', plane: { kind: 'base', name: 'top' }, sketch: { seq: 2, entities: [{ id: 'p1', type: 'point', x: 80, y: 80 }], constraints: [] } }); }));
  await built(); await wait();
  await page.dblclick(await node('Mine')); await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await wait(900);
  const btns = await page.$$eval('[data-block-edit], [data-block-rename]', (n) => n.map((x) => [x.disabled, x.title]));
  ok(btns.length === 2 && btns.every((b) => b[0] && /is linked from/.test(b[1])), 'Edit and Rename are off with the reason: ' + JSON.stringify(btns));
  await shot('5-block');
  await tool('exit-sketch'); await page.waitForFunction(() => window.partcraft.mode === 'model'); await built();

  console.log('\n== 9. a 3D sketch line snaps to the linked point (Exact Solids on)');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'work.partcraft.json'), work); await built(); await wait(2500);
  f = await facts();
  ok(!f.errors.length && f.linked.length === 5 && near(f.volume, vol(0, 3), vol(0, 3) * 0.01), 'the linked part builds with Exact Solids: ' + JSON.stringify([f.errors, f.volume]));
  const later = page.locator('button', { hasText: 'Not now' });   // the reload offers the unsaved tabs back
  if (await later.count()) { await later.first().click(); await wait(400); }
  await page.click('.pc-tools [data-cmd="sketch3d"]'); await page.waitForSelector('[data-s3d-layer]'); await wait(600);
  await page.click('.pc-tools [data-cmd="view-iso"]').catch(() => {}); await wait(600);
  const at = () => pc(() => { const b = document.querySelector('[data-s3d-layer]').getBoundingClientRect(); const [x, y] = window.partcraft.sketch3d.screen([40, 5, 25]); return [b.left + x, b.top + y]; });
  let [x, y] = await at();
  await page.mouse.move(x, y, { steps: 4 }); await wait(400); [x, y] = await at(); await page.mouse.move(x, y, { steps: 2 }); await wait(200);
  const snap = await page.getAttribute('[data-s3d-layer] [data-snap]', 'data-snap').catch(() => null);
  await page.mouse.click(x, y); await wait(250);
  await page.mouse.move(x + 90, y - 60, { steps: 4 }); await page.mouse.click(x + 90, y - 60); await wait(250);
  const made = await pc(() => window.partcraft.sketch3d.sketch.points.map((p) => ({ at: [p.x, p.y, p.z], bind: p.bind?.kind || null })));
  ok(made.length >= 2 && made[0].bind === 'ref' && made[0].at.join() === '40,5,25', 'the line starts on the linked point: ' + JSON.stringify([snap, made]));
  await shot('6-3dsketch');

  }
  if (!process.argv.includes('--no-refs')) {
  console.log('\n== 10. MW.1548: axes and planes from picked faces and edges, and a fitted plane, with the default kernel and with Exact Solids');
  await refsCases(false);
  await refsCases(true);
  }

  h.problems = h.problems.filter((p) => !/429/.test(p));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
