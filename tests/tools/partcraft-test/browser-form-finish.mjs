#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-form-finish.mjs — MW.1688 by real clicks in headless Chromium against /lab/partcraft, with the shipped default
 * kernel: Box → Finish (one body), an edit by the gizmo with a later hole kept, a bulged Plane → Finish (surface) →
 * Thicken (Outside / Inside / Both), a refused thickness, a Quadball → Finish → Shell with a picked face and with none,
 * a self-crossing cage, save / reopen / Export STL, and the Exact Solids add-on on.
 *   node tools/partcraft-test/browser-form-finish.mjs [--state file] [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.resolve(HERE, '../../public_html/assets/apps/partcraft/dev') + '/';

export async function run(h) {
  const { page, ok, pc, built, tool, shot } = h;
  const FM = await import(DEV + 'form.js');
  const choose = async (id) => { if (await pc(() => window.partcraft.workspace) === id) return; await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const load = async (features, studies, name = 'F') => {
    await pc((t) => window.partcraft.openText(t[0], t[1]), [JSON.stringify({ format: 'partcraft', version: 244, name, units: 'mm', resolution: 64, seq: features.length + 1, rollback: null, features, ...(studies ? { studies } : {}) }), name + '.partcraft.json']);
    await built();
    await choose('design');
  };
  const screen = (p) => pc((p) => { const { view, host } = window.partcraft; const r = view.canvas.getBoundingClientRect(); const v = new host.THREE.Vector3(...p).project(view.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }, p);
  // what the build made, measured in the page from the mesh itself
  const state = () => pc(() => {
    const g = window.partcraft.regen, m = g.mesh;
    let open = 0;
    if (m) { const E = new Map(); for (let t = 0; t < m.indices.length / 3; t++) for (let k = 0; k < 3; k++) { const a = m.indices[t * 3 + k], b = m.indices[t * 3 + (k + 1) % 3], key = a < b ? a + ',' + b : b + ',' + a; E.set(key, (E.get(key) || 0) + (a < b ? 1 : -1)); } open = [...E.values()].filter((v) => v).length; }
    return { results: window.partcraft.part.features.map((f) => ({ id: f.id, type: f.type, name: f.name, ...(g.results.get(f.id) || {}) })), stats: g.stats, open, mesh: !!m, sheets: (g.sheets || []).map((s) => s.feature) };
  });
  const rows = (s) => s.results.map((r) => `${r.type}:${r.status}${r.message ? ' (' + r.message + ')' : ''}`).join(', ');
  const allOk = (s) => s.results.every((r) => r.status === 'ok');
  const finish = async () => { await choose('form'); await page.click('[data-form-act="finish"]'); await page.waitForFunction(() => window.partcraft.workspace === 'design'); await built(); };
  const selectFeature = async (id) => { const name = await pc((id) => window.partcraft.part.features.find((f) => f.id === id).name, id); await page.locator('.pc-tree').getByText(name, { exact: false }).first().click(); await page.waitForTimeout(300); };

  console.log('\n== (a) Box cage, Finish');
  await load([], null, 'BoxForm');
  await choose('form');
  await tool('form-box');
  await page.waitForFunction(() => window.partcraft.part.studies?.form?.cage?.faces.length === 24);
  await finish();
  let s = await state();
  ok(s.results.length === 1 && allOk(s) && s.stats.bodies === 1 && s.open === 0, `one body, built, not skipped: ${rows(s)}; volume ${s.stats?.volume.toFixed(0)}, ${s.stats?.tris} triangles`);
  await shot('mw1688-a-box');
  const vols = [];
  for (const level of [1, 2, 3]) { await pc((l) => { const p = window.partcraft.part; p.features[0].level = l; return window.partcraft.openText(JSON.stringify(p), 'BoxForm.partcraft.json'); }, level); await built(); vols.push((await state()).stats.volume); }
  ok(Math.abs(vols[2] - vols[1]) < Math.abs(vols[1] - vols[0]) && Math.abs(s.stats.volume - vols[2]) <= 0.01 * vols[2], `volume by fineness ${vols.map((v) => v.toFixed(0)).join(' → ')}; default within 1 % of the finest`);

  console.log('\n== (b) a hole, then the form edited');
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = JSON.parse(JSON.stringify(window.partcraft.part)); part.features[0].level = null;
    const sk = S.newSketch(); S.addPoint(sk, 0, 0);
    const sf = P.addFeature(part, 'sketch', { sketch: sk, plane: { kind: 'fixed', o: [0, 80, 0], n: [0, 1, 0] } });
    P.addFeature(part, 'hole', { sketch: sf.id, d: 10, through: true });
    await window.partcraft.openText(JSON.stringify(part), 'BoxForm.partcraft.json');
  });
  await built();
  s = await state();
  const before = s.stats;
  ok(allOk(s) && s.stats.genus === 1, `a hole through the form: ${rows(s)}`);
  const formId = await pc(() => window.partcraft.part.features.find((f) => f.type === 'form').id);
  await selectFeature(formId);
  await page.click('[data-act="edit-form"]');
  await page.waitForFunction((id) => window.partcraft.workspace === 'form' && window.partcraft.part.studies?.form?.editing === id, formId);
  await page.waitForTimeout(300);
  const cage = await pc(() => window.partcraft.part.studies.form.cage);
  const top = cage.faces.findIndex((f) => f.every((v) => cage.verts[v][1] > 49) && f.every((v) => cage.verts[v][0] >= -1e-9 && cage.verts[v][2] >= -1e-9));
  const cen = [0, 1, 2].map((i) => cage.faces[top].reduce((a, v) => a + cage.verts[v][i], 0) / 4);
  await page.mouse.click(...await screen(cen));
  await page.waitForTimeout(150);
  const up = await screen([cen[0], cen[1] + 20, cen[2]]);
  await page.mouse.move(...up); await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(up[0], up[1] - 7 * k);
  await page.mouse.up();
  await page.waitForTimeout(200);
  await finish();
  s = await state();
  ok(allOk(s) && s.stats.bbox.max[1] > before.bbox.max[1] + 3 && s.stats.genus === 1, `after the gizmo edit: box top ${before.bbox.max[1].toFixed(2)} → ${s.stats.bbox.max[1].toFixed(2)}, hole still there (genus ${s.stats.genus}): ${rows(s)}`);
  await shot('mw1688-b-edited');

  console.log('\n== (c) a bulged Plane: a surface, then Thicken');
  const plane = FM.plane(4, 4, 100, 60);
  plane.verts = plane.verts.map(([x, y, z]) => [x, y + 10 * Math.max(0, 1 - (x / 50) ** 2) * Math.max(0, 1 - (z / 30) ** 2), z]);
  await load([], { form: { cage: plane, editing: null } }, 'Sheet');
  await finish();
  s = await state();
  ok(allOk(s) && !s.mesh && s.sheets.length === 1, `a surface body, no solid: ${rows(s)}`);
  const area = await pc(() => { const q = window.partcraft.regen.sheets[0]; const P = q.positions, I = q.indices; let A = 0; for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [0, 1, 2].map((j) => I[k + j] * 3); const u = [0, 1, 2].map((i) => P[b + i] - P[a + i]), v = [0, 1, 2].map((i) => P[c + i] - P[a + i]); A += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return A; });
  await selectFeature(await pc(() => window.partcraft.part.features[0].id));
  await shot('mw1688-c-sheet');
  const enabled = await pc(() => { const b = document.querySelector('[data-cmd="thicken"]'); return !!b && !b.disabled && b.dataset.notBuilt === undefined; });
  ok(enabled, 'Thicken is offered (not "Not built yet")');
  await page.click('[data-features-menu] > summary');
  await page.click('[data-features-menu] [data-cmd="thicken"]');
  await built();
  s = await state();
  const th = s.results.find((r) => r.type === 'thicken');
  ok(!!th && allOk(s) && s.open === 0 && !s.sheets.length && Math.abs(s.stats.volume - 2 * area) <= 0.02 * 2 * area, `Thicken 2 outside: closed solid ${s.stats?.volume.toFixed(1)} = area ${area.toFixed(1)} × 2: ${rows(s)}`);
  await selectFeature(th.id);
  const sides = {};
  const sideSelect = page.locator('select').filter({ has: page.locator('option[value="both"]') }).first();
  sides.out = s.stats.bbox;
  for (const side of ['in', 'both']) { await sideSelect.selectOption(side); await built(); await page.waitForTimeout(200); const q = await state(); ok(allOk(q) && q.open === 0 && Math.abs(q.stats.volume - 2 * area) <= 0.02 * 2 * area, `side ${side}: ${q.stats.volume.toFixed(1)}`); sides[side] = q.stats.bbox; }
  ok(Math.abs(sides.out.max[1] - sides.in.max[1] - 2) < 0.02 && Math.abs(sides.out.max[1] - sides.both.max[1] - 1) < 0.02, `top of the wall: outside ${sides.out.max[1].toFixed(3)}, inside ${sides.in.max[1].toFixed(3)}, both ${sides.both.max[1].toFixed(3)}`);
  await shot('mw1688-c-thick');
  const steps = await pc(() => window.partcraft.hist.undoStack.length);
  await page.keyboard.press('Control+z'); await built();
  ok(await pc(() => window.partcraft.part.features.find((f) => f.type === 'thicken').side) === 'in' && await pc(() => window.partcraft.hist.undoStack.length) === steps - 1, 'one undo step for each change');

  console.log('\n== (d) a wall the bend cannot take');
  const half = FM.plane(2, 8, 100, 40);
  half.verts = half.verts.map(([x, , z]) => { const a = x / 50 * Math.PI / 2; return [20 * Math.sin(a), 20 * Math.cos(a), z]; });
  await load([{ id: 'f1', name: 'Form1', type: 'form', cage: half, op: 'new', level: null }, { id: 'f2', name: 'Thicken1', type: 'thicken', sheet: 'f1', t: 30, side: 'in', op: 'new' }], null, 'Bend');
  s = await state();
  const marked = await pc(() => !!window.partcraft.view.overlays.get('form-refused'));
  ok(s.results[1].status === 'error' && /radius/.test(s.results[1].message) && marked, `refused and marked: ${s.results[1].message}`);
  await selectFeature('f2');
  await shot('mw1688-d-refused');

  console.log('\n== (e, f) Quadball radius 40, Shell');
  await load([], { form: { cage: FM.sphere(2, 40), editing: null } }, 'Ball');
  await finish();
  await page.click('.pc-tools [data-cmd="view-iso"]').catch(() => {});
  await page.waitForTimeout(400);
  const outer = (await state()).stats.volume;
  await pc(() => document.querySelector('[data-cmd="shell"]').click());
  await page.waitForTimeout(500);
  const cv = await page.locator('canvas').first().boundingBox();
  await page.mouse.click(cv.x + cv.width * 0.5, cv.y + cv.height * 0.45);
  await page.waitForTimeout(300);
  let picked = await pc(() => window.partcraft.part.features.find((f) => f.type === 'shell').faces.map((r) => r.name));
  ok(picked.length === 1 && /^f\d+\.face:\d+$/.test(picked[0]), `Shell: a click in the view picks a cage face (${picked.join()})`);
  await page.getByRole('button', { name: 'Done picking' }).first().click();
  await built();
  await pc(() => { const p = JSON.parse(JSON.stringify(window.partcraft.part)); p.features.find((f) => f.type === 'shell').t = 1.5; return window.partcraft.openText(JSON.stringify(p), 'Ball.partcraft.json'); });
  await built();
  s = await state();
  ok(allOk(s) && s.open === 0 && s.stats.bodies === 1, `Shell 1.5, one face open: ${rows(s)}; ${s.stats?.tris} triangles`);
  const measure = () => pc(() => {
    const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices;
    const hits = (d) => { const out = []; for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [0, 1, 2].map((j) => [0, 1, 2].map((i) => P[I[k + j] * 3 + i])); const sub = (p, q) => p.map((v, i) => v - q[i]), x = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; const e1 = sub(b, a), e2 = sub(c, a), pv = x(d, e2), det = dot(e1, pv); if (Math.abs(det) < 1e-12) continue; const t = sub([0, 0, 0], a), u = dot(t, pv) / det, qv = x(t, e1), v = dot(d, qv) / det, w = dot(e2, qv) / det; if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9 && w > 1e-9) out.push(w); } return out.sort((p, q) => p - q).filter((v, i, l) => !i || v - l[i - 1] > 1e-6); };
    const dirs = [[1, 0.2, 0.1], [-1, 0.1, 0.3], [0.2, 1, -0.3], [0.1, -1, 0.2], [0.3, 0.2, 1], [-0.2, 0.3, -1], [0.7, 0.7, -0.1], [-0.6, -0.5, 0.6], [-0.7, 0.2, -0.7], [0.5, -0.6, -0.6]].map((d) => d.map((v) => v / Math.hypot(...d)));
    const sf = window.partcraft.part.features.find((f) => f.type === 'shell');
    const at = sf.faces[0]?.at;
    return { walls: dirs.map(hits).filter((h) => h.length === 2).map((h) => h[1] - h[0]), through: at ? hits(at.map((v) => v / Math.hypot(...at))).length : null };
  });
  let w = await measure();
  ok(w.walls.length >= 8 && w.walls.every((v) => v >= 1.4 && v <= 1.6), `wall at ${w.walls.length} points: ${Math.min(...w.walls).toFixed(3)}–${Math.max(...w.walls).toFixed(3)} mm`);
  ok(w.through === 0, 'the opening is there: a ray through it meets no face');
  await shot('mw1688-e-shell');
  await pc(() => { const p = JSON.parse(JSON.stringify(window.partcraft.part)); p.features.find((f) => f.type === 'shell').faces = []; return window.partcraft.openText(JSON.stringify(p), 'Ball.partcraft.json'); });
  await built();
  s = await state();
  const want = await pc(async () => {
    const F = await import('/assets/apps/partcraft/dev/form-mesh.js');
    const S = F.formSurface(window.partcraft.part.features[0].cage), Q = Float32Array.from(S.P, (x, i) => x - 1.5 * S.u[i]);
    let v = 0;
    for (let k = 0; k < S.I.length; k += 3) { const [a, b, c] = [0, 1, 2].map((j) => S.I[k + j] * 3); v += (Q[a] * (Q[b + 1] * Q[c + 2] - Q[b + 2] * Q[c + 1]) - Q[a + 1] * (Q[b] * Q[c + 2] - Q[b + 2] * Q[c]) + Q[a + 2] * (Q[b] * Q[c + 1] - Q[b + 1] * Q[c])) / 6; }
    return v;
  });
  ok(allOk(s) && s.open === 0 && Math.abs(s.stats.volume - (outer - want)) <= 0.005 * (outer - want), `no face open: closed hollow ${s.stats.volume.toFixed(1)} = outer ${outer.toFixed(1)} − inner ${want.toFixed(1)}`);

  console.log('\n== (g) a cage that crosses itself');
  const bad = FM.box(2, 2, 2, 100, 100, 100);
  bad.verts[bad.verts.findIndex((p) => p[0] === 0 && p[1] === 50 && p[2] === 0)] = [0, -250, 0];
  await load([], { form: { cage: bad, editing: null } }, 'Bad');
  await finish();
  s = await state();
  ok(s.results[0].status === 'error' && /crosses itself/.test(s.results[0].message), `red step with words: ${s.results[0].message}`);
  await shot('mw1688-g-crosses');

  console.log('\n== (h) save, reopen, Export STL');
  await load([{ id: 'f1', name: 'Form1', type: 'form', cage: plane, op: 'new', level: null }, { id: 'f2', name: 'Thicken1', type: 'thicken', sheet: 'f1', t: 2, side: 'out', op: 'new' }], null, 'Keep');
  const v0 = (await state()).stats.volume;
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); await window.partcraft.openText(P.toJSON(window.partcraft.part), 'Keep.partcraft.json'); });
  await built();
  s = await state();
  ok(allOk(s) && Math.abs(s.stats.volume - v0) < 1e-6 * v0, `saved and reopened: ${rows(s)}`);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), pc(() => document.querySelector('[data-cmd="export-stl"]').click())]);
  const stl = fs.readFileSync(await dl.path());
  const nt = stl.readUInt32LE(80), E = new Map();
  for (let t = 0; t < nt; t++) {
    const p = [0, 1, 2].map((k) => [0, 1, 2].map((i) => stl.readFloatLE(84 + t * 50 + 12 + k * 12 + i * 4).toFixed(4)).join(' '));
    for (let k = 0; k < 3; k++) { const a = p[k], b = p[(k + 1) % 3]; if (a === b) continue; const key = a < b ? a + '|' + b : b + '|' + a; E.set(key, (E.get(key) || 0) + (a < b ? 1 : -1)); }
  }
  ok(nt > 1000 && [...E.values()].every((v) => !v), `STL: ${nt} triangles, a closed mesh`);
}

/** (i) with the Exact Solids add-on on (its own page load). */
async function withAddon(h) {
  const { page, ok, pc, built } = h;
  const FM = await import(DEV + 'form.js');
  console.log('\n== (i) the Exact Solids add-on on');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  const plane = FM.plane(4, 4, 100, 60);
  plane.verts = plane.verts.map(([x, y, z]) => [x, y + 10 * Math.max(0, 1 - (x / 50) ** 2) * Math.max(0, 1 - (z / 30) ** 2), z]);
  for (const [name, features] of [['box', [{ id: 'f1', name: 'Form1', type: 'form', cage: FM.box(2, 2, 2, 100, 100, 100), op: 'new', level: null }]],
    ['plane + Thicken', [{ id: 'f1', name: 'Form1', type: 'form', cage: plane, op: 'new', level: null }, { id: 'f2', name: 'Thicken1', type: 'thicken', sheet: 'f1', t: 2, side: 'out', op: 'new' }]]]) {
    await pc((t) => window.partcraft.openText(t[0], t[1]), [JSON.stringify({ format: 'partcraft', version: 244, name, units: 'mm', resolution: 64, seq: features.length + 1, rollback: null, features }), name + '.partcraft.json']);
    await built();
    await page.waitForFunction((n) => window.partcraft.part.features.length === n && window.partcraft.regen.results.size === n, features.length, { timeout: 90000 });
    const s = await pc(() => { const g = window.partcraft.regen; return { r: window.partcraft.part.features.map((f) => ({ type: f.type, ...(g.results.get(f.id) || {}) })), v: g.stats?.volume, on: !!window.partcraft.addons?.isOn?.('exact-solids'), status: document.querySelector('[data-status]')?.textContent || '', note: document.body.textContent.match(/[^.]*triangles[^.]*\./)?.[0] || '' }; });
    ok(s.r.every((x) => x.status === 'ok') && s.v > 0, `${name}: still bodies (${s.r.map((x) => x.type + ':' + x.status + (x.warning ? ' [' + x.warning + ']' : '')).join(', ')}), volume ${s.v?.toFixed(1)}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness({ ...cliArgs(), exact: false });
  h.only404Host = true;   // the one 404 of a lab page is /lab/host.json; any other address is said and fails
  h.page.on('response', (r) => { if (r.status() === 404 && !r.url().endsWith('/lab/host.json')) { h.only404Host = false; console.log('    404 ' + r.url()); } });
  try { if (!process.argv.includes('--addon-only')) await run(h); if (!process.argv.includes('--no-addon')) await withAddon(h); h.problems.splice(0, h.problems.length, ...h.problems.filter((x) => !/status of 404/.test(x) || !h.only404Host)); h.ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : '')); } catch (err) { await h.failed(err); }
  await h.finish();
}
