#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-loft-center.mjs — 0.16 MW.1519: a loft that follows a centerline, on https://getcadcraft.com/lab/partcraft with Exact
 * Solids on: the Centerline row and Clear, a bent bar (volume, mid cross-section, against the same loft without), a spline, a
 * line-arc-line, a square to a circle with a tangent start, two guide curves, the refusals, save and reopen, STEP out and in.
 *
 *   PC_EXACT=0 node tools/partcraft-test/browser-loft-center.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok, pc, built, shot, nearRel } = h;
const PI = Math.PI, T0 = Date.now();
const stamp = (m) => console.log(`\n== [${((Date.now() - T0) / 1000).toFixed(0)} s] ${m}`);
const status = async () => (await h.statusText()) || '';
const menu = async (cmd) => { await page.evaluate((c) => document.querySelector(`[data-features-menu] [data-cmd="${c}"]`).click(), cmd); await built(); await page.waitForTimeout(250); };
const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? null);
const last = () => pc(() => { const f = window.partcraft.part.features.at(-1), r = window.partcraft.regen.results.get(f.id); return { type: f.type, id: f.id, sections: f.sections, status: r?.status, message: r?.message || '', krn: window.partcraft.regen.krn || null }; });
const props = () => page.evaluate(() => document.querySelector('[data-props]')?.textContent || '');
const checkGeometry = () => pc(async () => {
  const G = await import('/assets/apps/partcraft/dev/geom-check-ui.js'), C = await import('/assets/apps/partcraft/dev/geom-check.js');
  return G.bodiesOf(window.partcraft.part, window.partcraft.regen).map((b) => { const r = C.checkBody(b.mesh, { quick: false }); return { closed: r.closed, faults: r.faults.map((f) => f.kind) }; });
});
// PartCraft is Y-up: Top faces +Y; on Front a point (x, y) stands at (x, y, 0); on Right (x, y) stands at (·, y, -x)
const make = (spec) => pc((o) => {
  const { P, S } = window.partcraft, part = P.newPart('Center'), top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' }, right = { kind: 'base', name: 'right' };
  const offset = (base, d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [base], d }).id });
  const on = (plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }).id; };
  const circle = (r, c = [0, 0]) => (s) => S.addCircle(s, c, r);
  const square = (a) => (s) => S.addRect(s, [-a / 2, -a / 2], [a / 2, a / 2]);
  const arc = (s) => S.addArc(s, [80, 0], [80, 80], [0, 0]);
  const sc = (s) => S.addSpline(s, [[0, 10], [0, 30], [20, 55], [40, 80], [40, 100]]);
  let sections = [on(top, circle(10)), on(offset(right, 80), circle(10, [0, 80]))], line = arc, rails = [], more = {};
  if (o.kind === 'spline') line = (s) => S.addSpline(s, [[0, 0], [15, 50], [80, 80]]);
  if (o.kind === 'lal') { line = (s) => { S.addLine(s, [0, 0], [0, 30]); S.addArc(s, [30, 30], [30, 60], [0, 30]); S.addLine(s, [30, 60], [60, 60]); }; sections = [on(top, circle(10)), on(offset(right, 60), circle(10, [0, 60]))]; }
  if (o.kind === 's') {
    P.addFeature(part, 'extrude', { sketch: on(top, square(20)), depth: 10 });
    sections = [on(offset(top, 10), square(20)), on(offset(top, 100), circle(8, [40, 0]))]; line = sc; more.startCond = { kind: 'tangent', strength: 1 };
  }
  if (o.kind === 'guides') {
    sections = [on(top, circle(10)), on(offset(right, 80), circle(15, [0, 80]))];
    for (const sg of [1, -1]) rails.push(on(front, (s) => S.addSpline(s, [0, 0.25, 0.5, 0.75, 1].map((k) => { const a = (Math.PI / 2) * k, R = 80 + sg * (10 + 5 * k); return [80 - R * Math.cos(a), R * Math.sin(a)]; }))));
  }
  if (o.kind === 'corner') line = (s) => { S.addLine(s, [0, 0], [0, 80]); S.addLine(s, [0, 80], [80, 80]); };
  if (o.kind === 'miss') line = (s) => S.addLine(s, [0, 0], [0, 80]);
  if (o.kind === 'tight') { sections = [on(top, circle(10)), on(offset(right, 5), circle(10, [0, 5]))]; line = (s) => S.addArc(s, [5, 0], [5, 5], [0, 0]); }
  const path = on(front, line);
  P.addFeature(part, 'loft', { sections: sections.map((id) => ({ sketch: id })), ...(o.bare ? {} : { centerline: [{ sketch: path }] }), ...(rails.length ? { rails: rails.map((id) => ({ sketch: id })) } : {}), ...more });
  return JSON.stringify(part);
}, spec);
const openSpec = async (spec) => {
  await pc(() => window.partcraft.selectFeature(null));
  const json = await make(spec);
  for (let k = 0; k < 14 && (await page.locator('[data-ptab-close]').count()) > 4; k++) { await page.locator('[data-ptab-close]').first().dispatchEvent('click'); await page.waitForTimeout(150); const yes = page.locator('dialog[open] button.btn-plot, dialog[open] button.is-primary'); if (await yes.count()) await yes.first().click(); }
  await built(); await page.waitForTimeout(900);
  await pc((t) => { window.__old = window.partcraft.regen; return window.partcraft.openText(t, 'Center.partcraft.json'); }, json);
  await built();
  await page.waitForFunction(() => { const p = window.partcraft; return p.regen !== window.__old && p.part.features.every((f) => p.regen.results.has(f.id)); }, null, { timeout: 45000 });
  await built(); await page.waitForTimeout(400);
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); });
  await page.waitForTimeout(250);
};
/** The mesh cut by a plane: the crossing points of the triangles' edges. */
const cut = (o, n) => pc((q) => {
  const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, out = [];
  const tri = (i) => { const k = I ? I[i] : i; return [P[3 * k], P[3 * k + 1], P[3 * k + 2]]; };
  const d = (p) => (p[0] - q.o[0]) * q.n[0] + (p[1] - q.o[1]) * q.n[1] + (p[2] - q.o[2]) * q.n[2];
  const count = I ? I.length : P.length / 3;
  for (let t = 0; t < count; t += 3) for (let e = 0; e < 3; e++) {
    const a = tri(t + e), b = tri(t + ((e + 1) % 3)), da = d(a), db = d(b);
    if (da * db < 0) { const u = da / (da - db); out.push(a.map((v, i) => v + (b[i] - v) * u)); }
  }
  return out;
}, { o, n });
/** Is the point inside the closed mesh (an odd number of triangles along a ray)? */
const inside = (pt) => pc((p) => {
  const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, count = I ? I.length : P.length / 3, dir = [0.5377, 0.6171, 0.5741];
  const tri = (i) => { const k = I ? I[i] : i; return [P[3 * k], P[3 * k + 1], P[3 * k + 2]]; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let hits = 0;
  for (let t = 0; t < count; t += 3) {
    const a = tri(t), e1 = sub(tri(t + 1), a), e2 = sub(tri(t + 2), a), h = cr(dir, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(p, a), u = dot(s, h) / det, qq = cr(s, e1), v = dot(dir, qq) / det;
    if (u >= 0 && v >= 0 && u + v <= 1 && dot(e2, qq) / det > 0) hits++;
  }
  return hits % 2 === 1;
}, pt);
const gordon = () => pc(() => window.partcraft.regen.results.get(window.partcraft.part.features.at(-1).id)?.gordon || null);
const loftInfo = () => pc(() => window.partcraft.regen.results.get(window.partcraft.part.features.at(-1).id)?.loft || null);
const meshVol = () => pc(() => { const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, count = I ? I.length : P.length / 3; let v = 0; for (let t = 0; t < count; t += 3) { const [a, b, c] = [0, 1, 2].map((e) => { const k = I ? I[t + e] : t + e; return [P[3 * k], P[3 * k + 1], P[3 * k + 2]]; }); v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return v; });
const sound = async (label) => { const g = await checkGeometry(); ok(g.length === 1 && g[0].closed && !g[0].faults.length, `${label}: Check geometry ${JSON.stringify(g)}`); };

try {
  let r, g;
  await openSpec({ bare: true });
  let off = await last();
  ok(off.status === 'skipped' && /Loft needs Exact Solids/.test(off.message), `add-on off, the card says so: "${off.message}"`);
  stamp('Exact Solids on');
  await page.click('[data-kernel]');
  await page.getByRole('menuitem', { name: /Exact Solids/ }).or(page.locator('button, a, li', { hasText: /^\s*Exact Solids\s*$/ })).first().click();
  await page.waitForFunction(() => !!window.ccExactSolids && window.partcraft.regen.krn, null, { timeout: 90000 });
  await built();

  stamp('a: the bent bar, centerline chosen in the panel');
  await openSpec({ bare: true });
  r = await last();
  const straight = await vol();
  ok(r.status === 'ok' && !r.krn.fallback, `without a centerline: ${r.status} ${r.message}, ${straight}`);
  await pc((x) => window.partcraft.selectFeature(x), r.id); await page.waitForTimeout(300);
  const pick = page.locator('[data-props] select[data-loft-center]:visible').first();
  const opts = await pick.locator('option').allTextContents();
  ok(opts.length >= 2 && /Centerline/.test(await props()), `the panel has Centerline: ${opts.join(' | ')}`);
  await pick.selectOption({ index: opts.length - 1 });
  await built(); await page.waitForTimeout(600);
  r = await last();
  const barVol = await vol(), want = PI * 100 * 40 * PI;
  ok(r.status === 'ok' && nearRel(barVol, want, 0.005), `bent bar ${r.status} ${r.message}: ${barVol} (area × arc ${want.toFixed(1)}); straight ${straight}`);
  ok(Math.abs(barVol - straight) > 1000, 'the straight loft has another volume');
  const info = await loftInfo();
  ok(info?.loops.length >= 3 && /in-between outlines follow the curve/.test(await props()), `copies ${info?.copies}`);
  ok(await pc(() => window.partcraft.view.overlays.has('loft-loops')), 'the outlines are drawn faintly while the panel is open');
  await shot('loft-center-bar');
  const mid = [80 - 80 * Math.SQRT1_2, 80 * Math.SQRT1_2, 0], t = [Math.SQRT1_2, Math.SQRT1_2, 0];
  const ring = (await cut(mid, t)).map((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2])).filter((d) => d < 30);
  ok(ring.length > 8 && ring.every((d) => Math.abs(d - 10) < 0.05), `mid section is a 20 mm circle: ${ring.length} points, radius ${Math.min(...ring).toFixed(4)} to ${Math.max(...ring).toFixed(4)}`);
  await sound('a');
  await page.locator('[data-props] [data-loft-center-clear]:visible').first().click();
  await built(); await page.waitForTimeout(500);
  ok(nearRel(await vol(), straight, 1e-9), `Clear centerline: ${await vol()}`);
  ok(!(await pc(() => window.partcraft.view.overlays.has('loft-loops'))), 'the outlines are gone');
  await pc(() => window.partcraft.commands?.undo?.());
  await page.keyboard.press('Control+z'); await built(); await page.waitForTimeout(500);
  ok(nearRel(await vol(), barVol, 1e-9), `Undo brings the centerline back: ${await vol()}`);

  stamp('g: save, reopen, STEP');
  await pc(() => window.partcraft.selectFeature(null));
  const text = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(JSON.parse(text).version >= 212, `file version ${JSON.parse(text).version}`);
  await pc((x) => window.partcraft.openText(x, 'Again.partcraft.json'), text); await built(); await page.waitForTimeout(800);
  ok(nearRel(await vol(), barVol, 1e-9), `saved, opened again, rebuilt: ${await vol()}`);
  const barMesh = await meshVol();
  const fstep = path.join(h.OUT, 'loft-center.step');
  const coming = page.waitForEvent('download', { timeout: 60000 });
  await page.evaluate(() => document.querySelector('[data-cmd="export-step"]').click());
  const choose = page.locator('.pc-dialog button.btn-plot:visible, dialog[open] button.btn-plot:visible');
  const first = await Promise.race([coming.then(() => 'file'), choose.first().waitFor({ timeout: 8000 }).then(() => 'ask').catch(() => 'file')]);
  if (first === 'ask') await choose.first().click();
  await (await coming).saveAs(fstep);
  const stepText = fs.readFileSync(fstep, 'utf8');
  ok((stepText.match(/MANIFOLD_SOLID_BREP\(/g) || []).length === 1, `STEP holds one solid (${stepText.length} characters): "${await status()}"`);
  await pc(() => { window.__old = window.partcraft.regen; });
  await page.setInputFiles('[data-file]', fstep); await page.waitForTimeout(800);
  const dlg = page.locator('dialog[open], .pc-dialog').filter({ hasText: 'as a solid body' });
  await dlg.first().waitFor({ timeout: 30000 });
  ok(/1 solid, \d+ faces/.test(await dlg.first().textContent()) && /It closes, so it becomes a solid body/.test(await dlg.first().textContent()), 'STEP read back: one solid that closes');
  await dlg.first().locator('button', { hasText: 'New part' }).click();
  await page.waitForFunction(() => window.partcraft.regen !== window.__old && window.partcraft.regen.stats?.volume > 0, null, { timeout: 60000 }); await built(); await page.waitForTimeout(600);
  g = await checkGeometry();
  const again = await vol(), againMesh = await meshVol(), info2 = await pc(() => ({ stats: window.partcraft.regen.stats, types: window.partcraft.part.features.map((f) => f.type), faces: window.partcraft.regen.faces.map((f) => f.type) }));
  ok(nearRel(again, barVol, 3e-3) && g.length === 1 && g[0].closed, `STEP opened again: ${again} (mesh ${againMesh}; the loft ${barVol}, its mesh ${barMesh}) ${JSON.stringify(g)} ${JSON.stringify(info2)}`);
  stamp('b: a spline');
  await openSpec({ kind: 'spline' });
  r = await last();
  ok(r.status === 'ok' && !r.krn.fallback, `spline: ${r.status} ${r.message}, ${await vol()}`);
  // three points of the spline itself
  const samples = await pc(async () => {
    const SP = await import('/assets/apps/partcraft/dev/sketch-spline.js'), S = await import('/assets/apps/partcraft/dev/sketch.js'), p = window.partcraft.part;
    const sk = p.features.filter((f) => f.type === 'sketch').at(-1).sketch, bs = S.curveBS(sk, sk.entities.find((e) => e.type === 'spline')), [lo, hi] = SP.domain(bs);
    return [0.25, 0.5, 0.75].map((k) => { const q = SP.pointAt(bs, lo + (hi - lo) * k); return [q[0], q[1], 0]; });
  });
  const ins = []; for (const s of samples) ins.push(await inside(s));
  ok(ins.every(Boolean), `the body contains the spline: ${JSON.stringify(samples.map((s) => s.map((v) => +v.toFixed(2))))} ${ins}`);
  await sound('b'); await shot('loft-center-spline');

  stamp('c: line, arc, line');
  await openSpec({ kind: 'lal' });
  r = await last();
  ok(r.status === 'ok' && nearRel(await vol(), PI * 100 * (60 + 15 * PI), 0.001), `line-arc-line: ${r.status} ${r.message}, ${await vol()} (${(PI * 100 * (60 + 15 * PI)).toFixed(1)})`);
  for (const y of [5, 20, 29]) {
    const rr = (await cut([0, y, 0], [0, 1, 0])).map((p) => Math.hypot(p[0], p[2])).filter((d) => d < 20);
    ok(rr.length > 8 && rr.every((d) => Math.abs(d - 10) < 0.03), `straight beside the line, height ${y}: ${Math.min(...rr).toFixed(4)} to ${Math.max(...rr).toFixed(4)}`);
  }
  await sound('c'); await shot('loft-center-lal');

  stamp('d: square to circle along an S, tangent start');
  await openSpec({ kind: 's' });
  r = await last();
  ok(r.status === 'ok' && !r.krn.fallback, `S with Tangent: ${r.status} ${r.message}, ${await vol()}`);
  await sound('d'); await shot('loft-center-s');

  stamp('e: two guide curves');
  await openSpec({ kind: 'guides' });
  r = await last(); const gd = await gordon();
  ok(r.status === 'ok' && gd?.guides === 2 && gd.dev < 0.01, `two guides: ${r.status} ${r.message}, ${JSON.stringify(gd)}, ${await vol()}`);
  await sound('e'); await shot('loft-center-guides');

  stamp('f: refusals');
  for (const [kind, words] of [['corner', /corner of 90 degrees at 0, 80, 0/], ['miss', /does not cross Sketch2 .*80, 80, 0/], ['tight', /too sharply .*5 mm/]]) {
    await openSpec({ kind });
    r = await last();
    ok(r.status === 'error' && words.test(r.message), `${kind}: "${r.message}"`);
  }
  await shot('loft-center-tight');
  const bad = h.problems.filter((p) => !/status of 429/.test(p));
  ok(!bad.length, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
