#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-projections.mjs — 0.16: Weld with Bead: Projections on the page (/lab/partcraft, Exact Solids on): a sheet
 * 200 x 100 x 2, a sheet 200 x 40 x 2 on it hanging 20 past its edge, a sketch on the upper sheet with four points; round,
 * ring and oval welds, refusals, moving a point, undo, redo, save and open again, a deleted sketch; rolled sheets.
 *   tools/gpu-remote/run.sh --session mw1521 --lab -- tools/partcraft-test/browser-weld-projections.mjs
 */
import fs from 'node:fs';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
fs.mkdirSync('tmp', { recursive: true });
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; p.off = { ...(p.off || {}), print3d: 'user' }; delete p.on.print3d; p.on['exact-solids'] = true; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = async () => { await pc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pc(() => window.partcraft.built()); await page.waitForTimeout(250); };
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'Projections.partcraft.json'), t); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(150); };
const sheets = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Projections'), front = { kind: 'base', name: 'front' };
  const rect = (plane, a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
  const off = (d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d }).id });
  rect(front, [0, 0], [200, 100], 2);
  rect(off(2), [0, 80], [200, 120], 2, 'new');
  const sk = S.newSketch();
  for (const [x, y] of [[50, 90], [80, 90], [83, 90], [120, 110]]) S.addPoint(sk, x, y);
  P.addFeature(part, 'sketch', { plane: off(4), sketch: sk });
  return P.toJSON(part);
});
const rolled = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Rolled'), front = { kind: 'base', name: 'front' };
  const off = (d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d }).id });
  const tube = (plane, R, r, L, op) => { const sk = S.newSketch(); S.addCircle(sk, [0, 0], R); S.addCircle(sk, [0, 0], r); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth: L, ...(op ? { op } : {}) }); };
  tube(front, 50, 48, 150);
  tube(off(110), 52, 50, 60, 'new');
  const sk = S.newSketch(); S.addPoint(sk, 0, 70); S.addPoint(sk, -30, 0);
  P.addFeature(part, 'sketch', { plane: off(130), sketch: sk });
  return P.toJSON(part);
});
const state = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = f && p.regen.results.get(f.id);
  const r2 = (v) => Math.round(v * 100) / 100;
  const beads = f ? (p.regen.bodies || []).filter((b) => b.id.split(':')[0] === f.id).map((b) => ({ v: b.volume, c: [0, 1, 2].map((k) => r2((b.bbox.min[k] + b.bbox.max[k]) / 2)), d: [0, 1, 2].map((k) => r2(b.bbox.max[k] - b.bbox.min[k])) })).sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1]) : [];
  return { f: f ? { ...f } : null, status: r?.status, message: r?.message || '', warning: r?.warning || '', beads, undo: p.undoDepth, bodies: (p.regen.bodies || []).map((b) => b.id),
    joints: [...document.querySelectorAll('[data-props] [data-weld-joint]')].map((c) => ({ kind: c.dataset.weldJoint, on: c.querySelector('input').checked, text: c.textContent.trim() })),
    sum: document.querySelector('[data-props] [data-weld-sum]')?.textContent || '',
    keys: [...document.querySelectorAll('[data-props] [data-param-key]')].map((x) => x.dataset.paramKey.split('.').pop()),
    props: document.querySelector('[data-props]')?.textContent || '',
    from: [...document.querySelectorAll('[data-props] [data-weld-proj-sketch] option')].map((o) => o.textContent),
    status_line: document.querySelector('[data-status]')?.textContent || '' };
});
const typeNum = async (key, v) => { const b = page.locator(`[data-props] [data-param-key$=".${key}"]`).first(); await b.fill(String(v)); await b.press('Enter'); await built(); };
const select = async () => { const id = await pc(() => window.partcraft.part.features.find((f) => f.type === 'weld').id); await pc((id) => window.partcraft.selectFeature?.(id), id); if (!(await page.locator('[data-props] [data-weld-run]').count())) await page.click(`.pc-tree [data-id="${id}"]`); await built(); };
const addWeld = async () => { await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built(); };
const hide = async (id) => { await pc((id) => { const p = window.partcraft; p.part.bodyInfo = id ? { [id]: { hidden: true } } : {}; p.rebuild(); }, id); await built(); };
const shot = async (name, view = 'iso') => { await pc((v) => { window.partcraft.view.view(v); window.partcraft.view.fit(); }, view); await page.waitForTimeout(300); await page.screenshot({ path: `tmp/mw1521-${name}.png` }); };
const movePoint = async (from, to) => { await pc(([from, to]) => { const p = window.partcraft; for (const f of p.part.features.filter((f) => f.type === 'sketch')) for (const e of f.sketch.entities) if (e.type === 'point' && e.x === from[0] && e.y === from[1]) { e.x = to[0]; e.y = to[1]; } p.rebuild(); }, [from, to]); await built(); };
const at = (s) => s.beads.map((b) => b.c.join(' ')).join(' | ');
const near = (a, b) => Math.abs(a - b) < 1e-3 * b;
// ---------------------------------------------------------------- MW.1521: sheets of any shape
/** The corners of each weld body's triangles, as the page has them. */
const corners = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = p.regen, m = r.mesh;
  return (r.bodies || []).filter((b) => b.id.split(':')[0] === f.id).map((b) => { const seen = new Set(); for (let k = 0; k < m.triFace.length; k++) if (r.faceBody[m.triFace[k]] === b.id) for (let j = 0; j < 3; j++) seen.add(m.indices[3 * k + j]); return [...seen].map((v) => [m.positions[3 * v], m.positions[3 * v + 1], m.positions[3 * v + 2]]); });
});
/** For each round weld: the angle (degrees) between its axis (the direction of its 32 side edges) and the mean normal of each cap. */
const squareness = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = p.regen, m = r.mesh, P = m.positions;
  const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
  return (r.bodies || []).filter((b) => b.id.split(':')[0] === f.id).map((b) => {
    const tris = [], dirs = new Map();
    for (let k = 0; k < m.triFace.length; k++) {
      if (r.faceBody[m.triFace[k]] !== b.id) continue;
      const c = [0, 1, 2].map((j) => { const v = m.indices[3 * k + j]; return [P[3 * v], P[3 * v + 1], P[3 * v + 2]]; }), u = sub(c[1], c[0]), w = sub(c[2], c[0]);
      tris.push([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
      for (let j = 0; j < 3; j++) { const d = sub(c[(j + 1) % 3], c[j]), l = len(d); if (l < 0.7) continue; let n = d.map((v) => v / l); if (n[0] + 2 * n[1] + 3 * n[2] < 0) n = n.map((v) => -v); const key = n.map((v) => v.toFixed(3)).join(), e = dirs.get(key) || { n, count: 0 }; e.count++; dirs.set(key, e); }
    }
    const axis = [...dirs.values()].sort((a, b) => b.count - a.count)[0].n;
    const caps = [1, -1].map((sign) => tris.filter((n) => sign * dot(n, axis) / len(n) > 0.7).reduce((a, n) => a.map((v, k) => v + n[k]), [0, 0, 0]));
    return Math.max(...caps.map((n) => Math.acos(Math.min(1, Math.abs(dot(axis, n)) / len(n))) * 180 / Math.PI));
  });
});
const made = (kind) => pc((kind) => {
  const { P, S } = window.partcraft, part = P.newPart(kind), front = { kind: 'base', name: 'front' }, top = { kind: 'base', name: 'top' };
  const off = (d, of = front) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [of], d }).id });
  const sketch = (plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }); };
  let points = [], on = front;
  if (kind === 'domes') {
    const t = 20 * Math.PI / 180, A = (R, a) => [R * Math.sin(a), R * Math.cos(a)];
    for (const [R0, R1, op] of [[200, 201.5], [201.5, 203, 'new']]) {
      const s = sketch(top, (sk) => { S.addLine(sk, [0, 0], [0, 300], { construction: true }); S.addArc(sk, [0, 0], A(R0, t), A(R0, 0)); S.addArc(sk, [0, 0], A(R1, t), A(R1, 0)); S.addLine(sk, A(R0, 0), A(R1, 0)); S.addLine(sk, A(R0, t), A(R1, t)); });
      P.addFeature(part, 'revolve', { sketch: s.id, ...(op ? { op } : {}) });
    }
    points = [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30], [90, 0]];
  } else if (kind === 'free') {
    for (const dz of [0, 1.5]) {
      const sections = [[-30, 6], [0, 10], [30, 5]].map(([x, h]) => ({ sketch: sketch(off(x, { kind: 'base', name: 'right' }), (sk) => { const arc = (y) => S.addArc(sk, [0, y + h - (1600 + h * h) / (2 * h)], [40, y], [-40, y]); arc(dz); arc(dz + 1.5); S.addLine(sk, [-40, dz], [-40, dz + 1.5]); S.addLine(sk, [40, dz], [40, dz + 1.5]); }).id }));
      P.addFeature(part, 'loft', { sections, ...(dz ? { op: 'new' } : {}) });
    }
    points = [[-10, -15], [10, 10], [0, 0], [15, -5]]; on = top;
  } else if (kind === 'discs') {
    for (const [plane, R, op] of [[front, 40], [off(2), 25, 'new']]) { const s = sketch(plane, (sk) => S.addCircle(sk, [0, 0], R)); P.addFeature(part, 'extrude', { sketch: s.id, depth: 2, ...(op ? { op } : {}) }); }
    points = [[0, 0], [10, 0], [30, 0]];
  } else {
    for (const [dx, op] of [[0], [2, 'new']]) {
      const q = [[30 + dx, 0], [60 + dx, 40], [62 + dx, 40], [32 + dx, 0]];
      const s = sketch(top, (sk) => { S.addLine(sk, [0, -50], [0, 200], { construction: true }); for (let i = 0; i < 4; i++) S.addLine(sk, q[i], q[(i + 1) % 4]); });
      P.addFeature(part, 'revolve', { sketch: s.id, ...(op ? { op } : {}) });
    }
    points = [[47, 0], [-47, 0], [0, 47]];
  }
  sketch(on, (sk) => { for (const [x, y] of points) S.addPoint(sk, x, y); });
  return P.toJSON(part);
}, kind);
const projections = async (kind) => {
  const t0 = Date.now();
  await openText(await made(kind)); await addWeld();
  await page.locator('[data-props] [data-weld-run]').selectOption('projections'); await built();
  const s = await state();
  console.log(`  (${kind}: ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  return s;
};
async function sheetsOfAnyShape() {
  const L = (v) => Math.hypot(...v);
  let s = await projections('domes');
  ok(s.status === 'ok' && s.beads.length === 5 && s.sum === 'Projection welds: 5. 1 not over both sheets.' && s.joints.length === 1, `domes: ${s.beads.length} welds, "${s.sum}" ${s.message}`);
  for (const shape of ['round', 'ring', 'oval']) {
    if (shape !== 'round') { await page.locator('[data-props] [data-weld-proj-shape]').selectOption(shape); await built(); s = await state(); }
    let worst = 0, depth = 0;
    for (const all of await corners()) {
      for (const v of all) depth = Math.max(depth, Math.abs(Math.abs(L(v) - 201.5) - 0.6));
      const mean = (l) => [0, 1, 2].map((k) => l.reduce((a, v) => a + v[k], 0) / l.length), a = mean(all.filter((v) => L(v) < 201.5)), b = mean(all.filter((v) => L(v) > 201.5)), d = b.map((v, k) => v - a[k]);
      worst = Math.max(worst, Math.acos(Math.min(1, Math.abs(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / L(a) / L(d))) * 180 / Math.PI);
    }
    ok(s.beads.length === 5 && worst < 0.2 && depth < 0.02, `domes, ${shape}: 5 welds, axes through the center within ${worst.toFixed(4)} degrees, ends 0.6 deep within ${depth.toFixed(4)} mm`);
    const up = s.bodies[1]; await hide(up); await shot('domes-' + shape); await hide(null); await select();
    if (shape === 'ring') {
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), pc(() => document.querySelector('[data-cmd="export-step"]').click())]);
      const step = fs.readFileSync(await dl.path(), 'utf8'), n = (step.match(/MANIFOLD_SOLID_BREP/g) || []).length;
      ok(n === 7, `domes with ring welds: STEP holds ${n} solids (2 sheets, 5 welds), ${(step.length / 1e6).toFixed(2)} MB`);
      fs.writeFileSync('tmp/mw1521-domes-ring.step', step);
      await built(); await select();
    }
  }
  const txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part)), key = () => pc(() => [...document.querySelectorAll('[data-props] [data-weld-joint]')].map((c) => c.dataset.weldJoint + ' ' + c.textContent.trim()).join());
  const k0 = await key(), c0 = at(s);
  await openText(await sheets()); await openText(txt); await select(); s = await state();
  ok(s.beads.length === 5 && at(s) === c0 && (await key()) === k0, `domes saved, opened and rebuilt: the same ${s.beads.length} welds, "${s.sum}"`);
  s = await projections('free');
  const sq = await squareness();
  ok(s.status === 'ok' && s.beads.length === 4 && sq.every((a) => a < 1), `two free-form sheets: ${s.beads.length} welds, square to the sheet within ${Math.max(0, ...sq).toFixed(3)} degrees ${s.sum} ${s.message}`);
  await hide(s.bodies[1]); await shot('free'); await hide(null);
  s = await projections('discs');
  ok(s.status === 'ok' && s.beads.length === 2 && s.beads.every((b) => near(b.v, Math.PI * 6.25 * 1.6) && b.d.join() === '5,5,1.6') && s.sum === 'Projection welds: 2. 1 not over both sheets.', `two round discs: "${s.sum}" ${s.beads.map((b) => b.d)}`);
  await hide(s.bodies[1]); await shot('discs'); await hide(null);
  s = await projections('cones');
  ok(s.status === 'ok' && s.beads.length === 3, `a cone in a cone: ${s.beads.length} welds, "${s.sum}" ${s.message}`);
  await hide(s.bodies[1]); await shot('cones'); await hide(null);
}
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 120000 });
  await page.waitForLoadState('networkidle', { timeout: 90000 }).catch(() => {});
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await pc(() => window.partcraft.exactReady());
  await openText(await sheets());
  await addWeld();
  let s = await state();
  const opts = await pc(() => [...document.querySelectorAll('[data-props] [data-weld-run] option')].map((o) => o.textContent));
  ok(opts.join() === 'Continuous,Tacks,Intermittent,Spots,Seam,Projections,Flare groove,Plug and slot,Along picked edges,Along a path', 'Bead offers ' + opts.join(', '));
  const u0 = s.undo;
  await page.locator('[data-props] [data-weld-run]').selectOption('projections'); await built(); s = await state();
  ok(s.status === 'ok' && s.undo === u0 + 1 && s.keys.join() === 'projDiameter,projInto,gap' && s.f.projDiameter === 5 && s.f.projInto === 40 && s.f.projSketch, `Projections shows ${s.keys.join(', ')}, sketch list ${s.from.join(', ')} ${s.message}`);
  ok(s.beads.length === 2 && at(s) === '50 90 2 | 80 90 2' && s.beads.every((b) => b.d.join() === '5,5,1.6' && near(b.v, Math.PI * 6.25 * 1.6)), `two round welds 5 x 5 x 1.6 at the contact: ${at(s)} / ${s.beads.map((b) => b.d)}`);
  ok(s.sum === 'Projection welds: 2. 1 not over both sheets. 1 too near another weld.', `sum line "${s.sum}"`);
  ok(s.joints.length === 1 && /^Overlap 1: .+ on .+$/.test(s.joints[0].text) && /bump pressed into a sheet is not/.test(s.props), `overlap list: ${s.joints.map((j) => j.text).join(' | ')}`);
  await shot('round');
  const upper = s.bodies[1];
  await hide(upper); await shot('hidden'); await hide(null); await select();
  await page.locator('[data-props] [data-weld-joint] input').first().click(); await built(); s = await state();
  ok(s.beads.length === 0 && s.sum === 'Projection welds: 0. 4 not over both sheets.', `overlap unticked: "${s.sum}"`);
  await page.locator('[data-props] [data-weld-joint] input').first().click(); await built();
  await page.locator('[data-props] [data-weld-proj-shape]').selectOption('ring'); await built(); s = await state();
  ok(s.keys.join() === 'projDiameter,projRing,projInto,gap' && s.f.projRing === 1.5 && s.beads.length === 2 && s.beads.every((b) => b.d.join() === '5,5,1.6' && near(b.v, Math.PI * (6.25 - 1) * 1.6)), `ring 5 outside 2 inside: ${s.beads.map((b) => b.v.toFixed(3))}`);
  await hide(upper); await shot('ring', 'top'); await hide(null); await select();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), pc(() => document.querySelector('[data-cmd="export-step"]').click())]);
  const step = fs.readFileSync(await dl.path(), 'utf8'), n = (re) => (step.match(re) || []).length;
  ok(/ISO-10303-21/.test(step) && n(/MANIFOLD_SOLID_BREP/g) === 4 && n(/CYLINDRICAL_SURFACE/g) >= 4, `STEP with the rings: ${n(/MANIFOLD_SOLID_BREP/g)} solids, ${n(/CYLINDRICAL_SURFACE/g)} cylinder faces, ${n(/TRIANGULATED|TESSELLATED/g)} facet entries`);
  await built(); await select();
  await typeNum('projRing', 2.5); s = await state();
  ok(/less than half the diameter/.test(s.status_line) && s.f.projRing === 1.5 && s.beads.length === 2, `ring width 2.5 refused: "${s.status_line}"`);
  await page.locator('[data-props] [data-weld-proj-shape]').selectOption('oval'); await built(); s = await state();
  const V = (16 + 4 * Math.PI) * 1.6;
  ok(s.keys.join() === 'projLength,projWidth,projTurn,projInto,gap' && s.beads.length === 2 && s.beads.every((b) => b.d.join() === '8,4,1.6' && near(b.v, V)), `oval 8 x 4: ${s.beads.map((b) => b.d)}`);
  await typeNum('projLength', 3); s = await state();
  ok(/cannot be less than its width/.test(s.status_line) && s.f.projLength === 8, `length 3 refused: "${s.status_line}"`);
  await typeNum('projTurn', 90); s = await state();
  ok(s.beads.every((b) => b.d.join() === '4,8,1.6') && at(s) === '50 90 2 | 80 90 2', `turned 90: ${s.beads.map((b) => b.d)}`);
  await hide(upper); await shot('oval', 'top'); await hide(null); await select();
  await movePoint([50, 90], [30, 95]); await select(); s = await state();
  ok(at(s) === '30 95 2 | 80 90 2', `point moved: ${at(s)}`);
  await page.locator('[data-props] [data-weld-run]').selectOption('full'); await built(); s = await state();
  ok(!/"proj/.test(JSON.stringify(s.f)) && s.keys.join() === 'leg,width,height,gap', 'back to Continuous: no projection fields');
  await page.keyboard.press('Control+z'); await built(); s = await state();
  ok(s.f.projections === true && s.f.projTurn === 90 && s.beads.length === 2, 'Undo brings Projections back');
  await page.keyboard.press('Control+y'); await built(); s = await state();
  ok(!s.f.projections, 'Redo: Continuous again');
  await page.keyboard.press('Control+z'); await built();
  const txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await sheets()); await openText(txt); await select(); s = await state();
  ok(JSON.parse(txt).version === 175 && s.f.projections === true && s.f.projShape === 'oval' && s.beads.length === 2 && /^Projection welds: 2\./.test(s.sum), `saved (version ${JSON.parse(txt).version}) and opened again: "${s.sum}"`);
  // the sketch taken out of the file: the step says so in words
  const cut = JSON.parse(txt); cut.features = cut.features.filter((g) => g.id !== s.f.projSketch);
  await openText(JSON.stringify(cut)); s = await state();
  ok(s.status !== 'ok' && /gone/.test(s.message), `sketch deleted: ${s.status} "${s.message}"`);
  // rolled sheets
  await openText(await rolled()); await addWeld();
  await page.locator('[data-props] [data-weld-run]').selectOption('projections'); await built(); s = await state();
  // MW.1521: the same two places as before; the ends now follow the cylinders (32 flat sides: 16 r² sin(π/16) instead of π r²)
  ok(s.status === 'ok' && s.beads.length === 2 && at(s) === '-49.97 0 130 | 0 49.97 130' && s.beads.every((b) => near(b.v, 16 * 6.25 * Math.sin(Math.PI / 16) * 1.6)), `rolled sheets: welds along the radius at ${at(s)} / ${s.beads.map((b) => b.v.toFixed(3))} ${s.message}`);
  const radii = (await corners()).map((l) => l.map((v) => Math.hypot(v[0], v[1])));
  ok(radii.length === 2 && radii.every((l) => l.every((q) => Math.abs(q - 49.2) < 0.02 || Math.abs(q - 50.8) < 0.02)), `rolled sheets: every end point 0.8 into its sheet: ${radii.map((l) => [Math.min(...l).toFixed(4), Math.max(...l).toFixed(4)].join('..'))}`);
  await shot('rolled');
  await sheetsOfAnyShape();
  ok(await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js')).text()).includes('Projection welds')), 'the compiled help has the Projection welds paragraph');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) { ok(false, e.stack || String(e)); await page.screenshot({ path: 'tmp/mw1521-failure.png' }).catch(() => {}); }
console.log('  ' + await machine(page).catch(() => ''));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
