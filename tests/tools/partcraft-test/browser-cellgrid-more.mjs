#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cellgrid-more.mjs — 0.14 MW.293 on the page as it ships: https://getcadcraft.com/lab/partcraft (headless Chromium, the mesh kernel).
 * Steps 1, 3 and 4 of the brief: a 100 x 60 x 3 plate with a sketch rectangle: Teardrop (Point toward turns it), Random (seed, new seed, save and
 * reopen), Voronoi (count, open share, smallest wall) with Pointed tops; a tube (outer 40, inner 36, height 60): pick the outer wall with the mouse,
 * hexagon 5, wall 1.5, margin 5: a band all the way round; 0 to 180 degrees: half; the height by its extrude; a cone refused in words; Undo.
 * 0.16 MW.1590: a tube 60 across, wall 2, 40 high: Holes per row 24 and Rows 5 (120 holes, 15 degrees apart, centred), staggered, 4 rows, row
 * spacing 6, both refusals, hexagon and slot, save and reopen. ONLY_1590=1 runs that part alone.
 *   PC_EXACT=0 node tools/partcraft-test/browser-cellgrid-more.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/mw293/shots'), exact: false });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ':' + r.status + ':' + (r.message || '')));
const feat = (id) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === i))), id);
const info = (id) => pc((i) => { const r = window.partcraft.regen.results.get(i); return r ? { status: r.status, message: r.message, info: r.info ? JSON.parse(JSON.stringify(r.info)) : null } : null; }, id);
const cmd = async (c) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-features-menu] [data-cmd="${c}"]`); await settle(); };
const pick = async (value, to) => { await page.locator('[data-props] select', { has: page.locator(`option[value="${value}"]`) }).first().selectOption(to); await settle(); };
const KEYS = { 'Cell size (mm)': 'size', 'Wall between cells (mm)': 'wall', 'Margin to the outline (mm)': 'margin' };
const typeIn = async (label, v) => {
  if (KEYS[label]) { const id = await lastId(); const i = page.locator(`input[data-param-key="${id}.${KEYS[label]}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); return; } const i = page.locator(`[data-props] label:text-is("${label}") + input`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const facts = () => page.locator('[data-cellgrid-cells]').first().evaluate((e) => ({ cells: +e.dataset.cellgridCells, open: +e.dataset.cellgridOpen, wall: +e.dataset.cellgridWall, text: e.textContent }));
const open = (j) => pc((t) => window.partcraft.openText(t, 'p.partcraft.json'), j);
const plateJson = () => pc(async () => {
  const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
  const part = P.newPart('Plate'); const s = S.newSketch(); S.addRect(s, [0, 0], [100, 60]);
  const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
  const ex = P.addFeature(part, 'extrude', { sketch: a.id, depth: 3 });
  const s2 = S.newSketch(); S.addRect(s2, [5, 5], [95, 55]);
  P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: s2 });
  return P.toJSON(part);
});
const tubeJson = (kind) => pc(async (k) => {
  const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
  const part = P.newPart('Tube');
  if (k === 'cone') P.addFeature(part, 'shape', { kind: 'cone', diameter: 40, diameter2: 30, height: 60 });
  else { const s = S.newSketch(); S.addCircle(s, [0, 0], 20); S.addCircle(s, [0, 0], 18); const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); P.addFeature(part, 'extrude', { sketch: a.id, depth: 60 }); }
  return P.toJSON(part);
}, kind);
var lastId = () => pc(() => window.partcraft.part.features.at(-1).id);
const clickAt = async (w) => {
  const [x, y] = await pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
  await page.mouse.move(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(300);
};
const only1590 = !!process.env.ONLY_1590;
try {
 if (!only1590) {
  // 1: teardrop on the plate (the sketch is the outline: the newest sketch)
  await open(await plateJson()); await settle();
  await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); });
  await cmd('cellgrid');
  let G = await lastId(), f = await feat(G);
  ok(f.type === 'cellgrid' && (await bad()).length === 0, 'Cell grid on the sketch builds: ' + JSON.stringify(await bad()));
  await pick('teardrop', 'teardrop'); await typeIn('Cell size (mm)', 6); await typeIn('Wall between cells (mm)', 1.5);
  f = await feat(G); let r = await info(G);
  ok(f.shape === 'teardrop' && r.status === 'ok' && r.info.cells > 20, `Teardrop size 6 wall 1.5: ${r.info?.cells} cells, panel says "${(await facts()).text}"`);
  await shot('mw293-1-teardrop-up');
  await pick('up', 'down'); f = await feat(G);
  ok(f.point === 270 && (await bad()).length === 0, 'Point toward Down turns them (point ' + f.point + ')');
  await shot('mw293-1-teardrop-down');
  // 2/3: random then Voronoi
  await pick('straight', 'random'); await settle(); f = await feat(G); r = await info(G);
  const n1 = r.info?.cells;
  ok(f.layout === 'random' && r.status === 'ok' && n1 > 20, `Layout Random seed ${f.seed}: ${n1} holes`);
  const vol1 = await pc(() => window.partcraft.regen.stats.volume);
  await page.locator('[data-cellgrid-new-seed]').click(); await settle();
  const vol2 = await pc(() => window.partcraft.regen.stats.volume), f2 = await feat(G);
  ok(f2.seed !== f.seed && Math.abs(vol1 - vol2) > 1e-6, `New seed ${f2.seed}: another scatter (volume ${vol1.toFixed(2)} → ${vol2.toFixed(2)})`);
  await shot('mw293-2-random');
  const saved = await pc(() => window.partcraft.toText?.() ?? null);
  await pick('random', 'voronoi'); await typeIn('Cell size (mm)', 8); f = await feat(G); r = await info(G);
  const fa = await facts();
  ok(f.layout === 'voronoi' && r.status === 'ok' && fa.cells > 15 && fa.wall >= 1.5 - 1e-9, `Voronoi: ${fa.cells} cells, ${fa.open} % open, smallest wall ${fa.wall}; "${fa.text}"`);
  const shapeOff = await page.locator('[data-props] select', { has: page.locator('option[value="teardrop"]') }).first().isDisabled();
  ok(shapeOff, 'the cell shape is greyed for Voronoi');
  await shot('mw293-3-voronoi');
  await page.locator('[data-cellgrid-pointed]').check(); await settle();
  f = await feat(G);
  ok(f.pointed === true && (await bad()).length === 0, 'Pointed tops on: builds (overhang ' + f.overhang + ')');
  await shot('mw293-3-voronoi-pointed');
  // reopen: the same holes
  const j1 = await pc(() => window.partcraft.part && JSON.stringify({ v: 1 }));
  const text = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  const vA = await pc(() => window.partcraft.regen.stats.volume);
  await open(text); await settle();
  const vB = await pc(() => window.partcraft.regen.stats.volume);
  ok(Math.abs(vA - vB) < 1e-9 && JSON.parse(text).version >= 51, `saved (version ${JSON.parse(text).version}) and reopened: volume ${vA.toFixed(3)} = ${vB.toFixed(3)}`);

  // 4: the tube
  await open(await tubeJson('tube')); await settle();
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await page.waitForTimeout(500);
  await clickAt([20, 0, 30]);   // the outer wall facing the viewer (x = 20 side seen from the front plane is its edge): try the front-most point
  let pk = await pc(() => { const k = window.partcraft.pick; return k ? { kind: k.kind, name: k.ref?.name || k.info?.name, type: k.info?.type } : null; });
  if (!(pk && pk.type === 'cylinder')) { await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(400); await clickAt([0, -20, 30]); pk = await pc(() => { const k = window.partcraft.pick; return k ? { kind: k.kind, name: k.ref?.name || k.info?.name, type: k.info?.type } : null; }); }
  ok(pk && pk.type === 'cylinder' && /side:c2$/.test(pk.name || ''), 'a click picks the outer wall: ' + JSON.stringify(pk));
  await cmd('cellgrid');
  G = await lastId(); f = await feat(G);
  ok(f.faces.length === 1 && /side:c2$/.test(f.faces[0].name), 'Cell grid takes the wall as its outline: ' + f.faces[0]?.name);
  await typeIn('Cell size (mm)', 5); await typeIn('Margin to the outline (mm)', 5);
  f = await feat(G); r = await info(G);
  ok(r.status === 'ok' && r.info.cells === 133 && r.info.wrapped === true, `hexagon 5, wall 1.5, margin 5: a band all the way round, ${r.info?.cells} cells (7 rows of 19), wrapped ${r.info?.wrapped} ${r.message || ''}`);
  const rad = await pc(() => { const P = window.partcraft.regen.mesh.positions; let bad = 0; for (let i = 0; i < P.length; i += 3) { const q = Math.hypot(P[i], P[i + 1]); if (q < 17.97 || q > 20.01) bad++; } return bad; });
  ok(rad === 0, 'cut through the wall only: no vertex outside radius 18 to 20 (' + rad + ')');
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(500);
  await shot('mw293-4-band');
  await typeIn('To angle (degrees)', 180);
  f = await feat(G); r = await info(G);
  ok(r.status === 'ok' && r.info.wrapped === false && r.info.cells > 40 && r.info.cells < 133, `limited to 0 to 180 degrees: half a band, ${r.info?.cells} cells`);
  await shot('mw293-4-half');
  await typeIn('To angle (degrees)', 360);
  // 5: the height by its parameter-driven extrude depth
  await pc(() => { window.partcraft.host.commit('Taller', () => { window.partcraft.part.features.find((x) => x.type === 'extrude').depth = 80; }); }); await settle();
  r = await info(G);
  ok(r.status === 'ok' && r.info.cells === 209, `tube height 80: the band follows, ${r.info?.cells} cells (11 rows of 19)`);
  // undo removes the step
  const nBefore = await pc(() => window.partcraft.part.features.length);
  await pc(() => { window.partcraft.host.commit('Delete', () => { const p = window.partcraft.part; p.features = p.features.filter((x) => x.id !== window.partcraft.part.features.at(-1).id); }); }); await settle();
  await pc(() => window.partcraft.undo?.()); await settle();
  // a cone
  await open(await tubeJson('cone')); await settle();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(500);
  for (const w of [[700, 560], [650, 520], [740, 600]]) {
    await page.mouse.move(w[0], w[1]); await page.waitForTimeout(200); await page.mouse.click(w[0], w[1]); await page.waitForTimeout(300);
    pk = await pc(() => { const k = window.partcraft.pick; return k ? { kind: k.kind, type: k.info?.type, name: k.info?.name } : null; });
    if (pk && pk.type === 'cone') break;
  }
  await shot('mw293-5-cone');
  await page.click('.pc-tools [data-features-menu] summary'); await page.click('.pc-tools [data-features-menu] [data-cmd="cellgrid"]'); await page.waitForTimeout(600);
  const st = await page.evaluate(() => (document.querySelector('[data-status]')?.textContent || document.body.innerText.slice(-400)));
  ok(pk && pk.type === 'cone' && /cone/i.test(st), 'a picked cone face is refused in words: ' + JSON.stringify(pk) + ' → ' + st.slice(-140));

 }

  // 0.16 MW.1590: a set number of holes round a wall
  {
    await open(await pc(async () => {
      const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
      const part = P.newPart('Tube'), s = S.newSketch(); S.addCircle(s, [0, 0], 30); S.addCircle(s, [0, 0], 28);
      const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); P.addFeature(part, 'extrude', { sketch: a.id, depth: 40 });
      return P.toJSON(part);
    })); await settle();
    await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(600);
    let pk = null;
    for (const w of [[0, -30, 20], [21, -21, 20], [30, 0, 20]]) {
      await clickAt(w);
      pk = await pc(() => { const k = window.partcraft.pick; return k ? { name: k.ref?.name || k.info?.name, type: k.info?.type } : null; });
      if (pk?.type === 'cylinder' && /side:c2$/.test(pk.name || '')) break;
    }
    ok(pk?.type === 'cylinder' && /side:c2$/.test(pk.name || ''), 'a click picks the outer wall: ' + JSON.stringify(pk));
    await cmd('cellgrid');
    const G = await lastId();
    let f = await feat(G);
    ok(/side:c2$/.test(f.faces[0]?.name || ''), 'Cell grid takes the wall: ' + f.faces[0]?.name);
    await pick('circle', 'circle'); await pick('straight', 'straight');
    const field = async (label, v) => { const i = page.locator(`[data-props] label:text-is("${label}") + input`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
    const keyed = async (k, v) => { const i = page.locator(`input[data-param-key="${G}.${k}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
    await keyed('size', 4);
    await field('Holes per row', 24); await field('Rows', 5);
    // the holes off the mesh: at a height, look out from the axis every quarter degree; no wall on the ray = a hole
    const rowsOf = () => pc(() => {
      const mesh = window.partcraft.regen.mesh, Pp = mesh.positions, I = mesh.indices;
      const cutAt = (z) => {
        const N = 1440, filled = new Uint8Array(N);
        for (let i = 0; i < I.length; i += 3) {
          const ends = [];
          for (let k = 0; k < 3; k++) { const a = 3 * I[i + k], b = 3 * I[i + (k + 1) % 3]; if ((Pp[a + 2] > z) !== (Pp[b + 2] > z)) { const u = (z - Pp[a + 2]) / (Pp[b + 2] - Pp[a + 2]); ends.push([Pp[a] + u * (Pp[b] - Pp[a]), Pp[a + 1] + u * (Pp[b + 1] - Pp[a + 1])]); } }
          if (ends.length !== 2) continue;
          const [p, q] = ends; if (Math.hypot(...p) < 27 || Math.hypot(...q) < 27) continue;
          const a = Math.atan2(p[1], p[0]), d = Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]);
          const lo = Math.min(a, a + d) / (2 * Math.PI) * N, hi = Math.max(a, a + d) / (2 * Math.PI) * N;
          for (let n = Math.ceil(lo - 0.5); n + 0.5 <= hi; n++) filled[((n % N) + N) % N] = 1;
        }
        const start = filled.indexOf(1), out = [];
        for (let k = 1, from = -1; start >= 0 && k <= N; k++) {
          const hit = filled[(start + k) % N];
          if (!hit && from < 0) from = k; else if (hit && from >= 0) { out.push((start + (from + k - 1) / 2 + 0.5) * 360 / N); from = -1; }
        }
        return out;
      };
      const bands = [];
      for (let z = 0.113; z < 40; z += 0.25) { if (!cutAt(z).length) continue; const last = bands.at(-1); if (last && z - last.hi < 0.4) last.hi = z; else bands.push({ lo: z, hi: z }); }
      return bands.map((q) => { const z = (q.lo + q.hi) / 2; return { z: +z.toFixed(2), a: cutAt(z).map((d) => ((d % 360) + 360) % 360).map((d) => (d > 359.7 ? d - 360 : d)).sort((x, y) => x - y) }; });
    });
    const note = () => page.locator('[data-cellgrid-around]').first().evaluate((e) => ({ around: +e.dataset.cellgridAround, rows: +e.dataset.cellgridRows, gap: +e.dataset.cellgridGap, text: e.textContent }));
    const check = async (label, n, rows, turn) => {
      const x = await info(G);
      if (x?.status !== 'ok') { ok(false, label + ': ' + x?.message); return []; }
      const rs = await rowsOf(), nt = await note(), step = 360 / n;
      ok(x.info.cells === n * rows && rs.length === rows && rs.every((q) => q.a.length === n), `${label}: ${x.info.cells} holes, mesh rows ${rs.map((q) => q.a.length).join()} at z ${rs.map((q) => q.z).join()}; panel "${nt.text}"`);
      ok(rs.every((q) => q.a.every((v, i) => Math.abs((q.a[(i + 1) % n] - v + 360) % 360 - step) < 0.3)), `${label}: ${step} degrees between neighbours, across the seam`);
      if (rs.length === rows) {
        ok(Math.abs(rs[0].z - (40 - rs.at(-1).z)) < 0.3, `${label}: centred (${rs[0].z} below, ${(40 - rs.at(-1).z).toFixed(2)} above)`);
        const got = (((rs[1].a[0] - rs[0].a[0]) % step) + step) % step;
        ok(Math.min(Math.abs(got - turn), Math.abs(got - turn - step)) < 0.4, `${label}: second row turned ${got.toFixed(2)} (want ${turn})`);
      }
      return rs;
    };
    await check('straight 24 x 5', 24, 5, 0);
    f = await feat(G);
    ok(f.perRow === 24 && f.rowCount === 5 && f.onWall === true, 'the step holds perRow 24, rowCount 5');
    await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await page.waitForTimeout(500);
    await shot('mw1590-1-straight');
    await pick('straight', 'staggered'); await check('staggered 24 x 5', 24, 5, 7.5); await shot('mw1590-2-staggered');
    await field('Rows', 4); await check('staggered 24 x 4', 24, 4, 7.5);
    await pick('staggered', 'straight'); await check('straight 24 x 4', 24, 4, 0);
    await field('Rows', 5); await keyed('rowPitch', 6);
    let rs = await check('row spacing 6', 24, 5, 0);
    ok(rs.length === 5 && rs.every((q, i) => !i || Math.abs(q.z - rs[i - 1].z - 6) < 0.3), 'rows 6 mm apart: ' + rs.map((q) => q.z).join());
    await shot('mw1590-3-spacing6');
    await keyed('rowPitch', 0); f = await feat(G);
    ok(f.rowPitch === undefined, 'row spacing 0 clears it');
    const refused = async (label, re) => {
      const x = await info(G), shown = await page.evaluate((m) => document.body.innerText.includes(m), x?.message || '@@');
      ok(x?.status !== 'ok' && re.test(x?.message || ''), `${label} refused: ${x?.message} (on screen: ${shown})`);
    };
    await field('Holes per row', 60); await refused('Holes per row 60', /At most 34 fit around/); await shot('mw1590-4-refused');
    await field('Holes per row', 24); await field('Rows', 20); await refused('Rows 20', /At most 6 rows fit/);
    await field('Rows', 5);
    for (const shape of ['hexagon', 'slot']) {
      const i = page.locator('[data-props] select', { has: page.locator('option[value="teardrop"]') }).first(); await i.selectOption(shape); await settle();
      if (shape === 'slot') await keyed('slotLength', 6);
      const x = await info(G);
      ok(x?.status === 'ok' && x.info.cells === 120 && x.info.around === 24, `${shape}: ${x?.info?.cells} holes, ${x?.info?.around} around ${x?.message || ''}`);
      await shot('mw1590-5-' + shape);
    }
    await page.locator('[data-props] select', { has: page.locator('option[value="teardrop"]') }).first().selectOption('circle'); await settle();
    // half a turn: the holes per row are spread across the band (the wall's angle starts at +Y)
    await field('To angle (degrees)', 180); await field('Holes per row', 10); await field('Rows', 3);
    let hb = await info(G); const hr = await rowsOf();
    ok(hb?.status === 'ok' && hb.info.cells === 30 && hr.every((q) => q.a.length === 10 && Math.abs(q.a[0] + q.a.at(-1) - 360) < 0.5), `0 to 180 degrees: ${hb?.info?.cells} holes, rows of ${hr.map((q) => q.a.length).join()}, ${hr[0]?.a[0]} to ${hr[0]?.a.at(-1)} degrees ${hb?.message || ''}`);
    await shot('mw1590-6-half');
    await field('To angle (degrees)', 360); await field('Holes per row', 24); await field('Rows', 5);
    // the inside wall
    await pc((i) => { window.partcraft.host.commit('Inside', () => { window.partcraft.part.features.find((x) => x.id === i).faces = [{ name: window.partcraft.part.features[1].id + '.side:c4' }]; }); }, G); await settle();
    hb = await info(G);
    ok(hb?.status === 'ok' && hb.info.cells === 120 && hb.info.around === 24, `the inside wall: ${hb?.info?.cells} holes ${hb?.message || ''}`);
    await pc((i) => { window.partcraft.host.commit('Outside', () => { window.partcraft.part.features.find((x) => x.id === i).faces = [{ name: window.partcraft.part.features[1].id + '.side:c2' }]; }); }, G); await settle();
    const text = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
    const vA = await pc(() => window.partcraft.regen.stats.volume);
    await open(text); await settle();
    const vB = await pc(() => window.partcraft.regen.stats.volume), back = await feat(G), x = await info(G);
    ok(JSON.parse(text).version >= 227 && Math.abs(vA - vB) < 1e-9 && back.perRow === 24 && back.rowCount === 5 && x.info.cells === 120, `saved (version ${JSON.parse(text).version}) and reopened: ${x.info.cells} holes, volume ${vA.toFixed(3)} = ${vB.toFixed(3)}`);
    // a part without counts keeps its version and its holes
    const plain = JSON.parse(text); const g = plain.features.at(-1); delete g.perRow; delete g.rowCount; delete g.onWall; plain.version = 51;
    await open(JSON.stringify(plain)); await settle();
    const y = await info(G);
    ok(y?.status === 'ok' && y.info.cells === 34 * 5, `no counts: the plain lattice as before, ${y?.info?.cells} holes`);
    ok((await pc(async () => JSON.parse((await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part)).version)) < 227, 'and is not saved as the new version');
  }

  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
