#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-draft-parting.mjs — Draft, Every wall from the parting plane (draft-parting.js), in Node with manifold-3d.
 * A 60 × 40 × 30 block centered on Top with a Ø20 boss: volumes by hand, counts, the left-alone list, sharp pocket corners,
 * a parting plane on the bottom face, a crossing hole, refusals, an old file.
 *   node tools/partcraft-test/test-draft-parting.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const build = (part) => K.regenerate(part, M);
const msgs = (r) => [...r.results.values()].map((x) => x.message).filter(Boolean).join('; ');
const okAll = (r) => [...r.results.values()].every((x) => x.status === 'ok');
const closed = (mesh) => {
  const e = new Map(); const I = mesh.indices;
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); }
  for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) return false; }
  return true;
};
const top = { kind: 'base', name: 'top' };
const at = (y) => ({ kind: 'fixed', n: [0, 1, 0], o: [0, y, 0] });
const T = Math.tan(3 * Math.PI / 180);
const near = (a, b, rel, what) => ok(Math.abs(a - b) <= rel * Math.abs(b), `${what}: ${a.toFixed(3)} ≈ ${b.toFixed(3)}`);
const sketch = (draw) => { const sk = S.newSketch(); draw(sk); return sk; };
function block({ boss = true, holes = [], pocket = false } = {}) {
  const part = P.newPart('Block'); part.resolution = 96;
  const s1 = P.addFeature(part, 'sketch', { plane: top, sketch: sketch((sk) => { S.addRect(sk, [-30, -20], [30, 20]); for (const h of holes) S.addCircle(sk, h, 4); }) });
  P.addFeature(part, 'extrude', { sketch: s1.id, end: 'mid', depth: 30 });
  if (boss) {
    const s2 = P.addFeature(part, 'sketch', { plane: at(15), sketch: sketch((sk) => S.addCircle(sk, [0, 0], 10)) });
    P.addFeature(part, 'extrude', { sketch: s2.id, depth: 10 });
  }
  if (pocket) {
    const s3 = P.addFeature(part, 'sketch', { plane: at(15), sketch: sketch((sk) => S.addRect(sk, [-10, -8], [10, 8])) });
    P.addFeature(part, 'extrude', { sketch: s3.id, op: 'cut', depth: 8 });
  }
  return part;
}
const draft = (part, extra = {}) => P.addFeature(part, 'draft', { faces: [], neutral: top, angle: 3, all: true, ...extra });
const info = (r, f) => r.results.get(f.id).info?.draftAll;
/** Volume of a w × d rectangle's prism from u = u0 to u1 whose sides lean in by k per unit u (each side). */
const prism = (w, d, u0, u1, k) => w * d * (u1 - u0) - (w + d) * k * (u1 * u1 - u0 * u0) + 4 / 3 * k * k * (u1 ** 3 - u0 ** 3);
const frust = (h, r0, r1) => Math.PI * h / 3 * (r0 * r0 + r0 * r1 + r1 * r1);
/** Every flat wall and cone leans `deg` to the pull: the triangles' angles to +Y. */
const leans = (r, deg) => {
  const Pp = r.mesh.positions, I = r.mesh.indices, bad = [];
  for (let i = 0; i < I.length; i += 3) {
    const q = [0, 1, 2].map((k) => [Pp[I[i + k] * 3], Pp[I[i + k] * 3 + 1], Pp[I[i + k] * 3 + 2]]);
    const u = q[1].map((v, k) => v - q[0][k]), v = q[2].map((x, k) => x - q[0][k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...n);
    if (L < 1e-2) continue;   // slivers (the hair the wedges reach past an old face leaves steps of 3e-6 of the size)
    const a = Math.asin(Math.min(1, Math.abs(n[1]) / L)) * 180 / Math.PI;
    if (a < 45 && Math.abs(a - deg) > 0.05) bad.push(a);
  }
  return bad;
};

console.log('== the goal: block and boss, parting plane Top, 3°');
{
  const part = block(), before = build(part), f = draft(part), r = build(part);
  ok(okAll(before), 'the block builds: ' + msgs(before));
  ok(okAll(r), 'the draft builds: ' + msgs(r));
  const i = info(r, f);
  ok(i && i.above === 5 && i.below === 4 && i.split === 4 && i.left.length === 0, 'above 5, below 4, split 4, left 0: ' + JSON.stringify(i));
  near(r.stats.volume, 2 * prism(60, 40, 0, 15, T) + frust(10, 10 - 15 * T, 10 - 25 * T), 2e-4, 'volume');
  ok(closed(r.mesh), 'closed solid');
  const bad = leans(r, 3);
  ok(!bad.length, 'every wall leans 3°: ' + bad.slice(0, 4));
  const xs = []; for (let k = 0; k < r.mesh.positions.length; k += 3) { const y = r.mesh.positions[k + 1]; if (Math.abs(y) < 1e-3) xs.push(Math.abs(r.mesh.positions[k])); }
  near(Math.max(...xs), 30, 1e-5, 'the crease at the parting plane keeps the width');
  const AN = await import(DEV + 'analysis.js'), C = { positive: [0, 1, 0], needs: [1, 1, 0], negative: [1, 0, 0] };
  const an = AN.draftAnalysis(r.mesh, [0, 1, 0], 3, C, r.faces);
  ok(an.areas.needs === 0, 'Draft analysis, pull +Y, minimum 3°: nothing needs draft (' + an.areas.needs.toFixed(3) + ' mm²)');
  const names = r.faces.map((x) => x.name).sort().join(' '), again = build(part).faces.map((x) => x.name).sort().join(' ');
  ok(names === again, 'the face names are the same after a rebuild');
  f.angle = 5; const r5 = build(part), T5 = Math.tan(5 * Math.PI / 180);
  ok(okAll(r5), 'the angle edits to 5°: ' + msgs(r5));
  near(r5.stats.volume, 2 * prism(60, 40, 0, 15, T5) + frust(10, 10 - 15 * T5, 10 - 25 * T5), 2e-4, '5° volume');
  const saved = P.readPart(JSON.parse(P.toJSON(part)));
  const g = saved.features.find((x) => x.type === 'draft');
  ok(g.all === true && g.faces.length === 0, 'saved and read back');
  near(build(saved).stats.volume, r5.stats.volume, 1e-9, 'the read part builds the same');
  f.angle = -3; const rn = build(part);
  ok(okAll(rn) && closed(rn.mesh), '−3° builds: ' + msgs(rn));
  near(rn.stats.volume, 2 * prism(60, 40, 0, 15, -T) + frust(10, 10 + 15 * T, 10 + 25 * T), 2e-4, '−3° volume (outside corners filled)');
}
console.log('== parting plane on the bottom face');
{
  const part = block({ boss: false }), f = draft(part, { neutral: at(-15) }), r = build(part);
  const i = info(r, f);
  ok(okAll(r) && i.above === 4 && i.below === 0 && i.split === 0, 'four walls one way, none split: ' + JSON.stringify(i) + msgs(r));
  near(r.stats.volume, prism(60, 40, 0, 30, T), 2e-5, 'volume');
}
console.log('== a sharp pocket');
{
  const part = block({ boss: false, pocket: true }), f = draft(part, { neutral: at(-15) }), r = build(part);
  ok(okAll(r) && closed(r.mesh), 'builds closed: ' + msgs(r) + JSON.stringify(info(r, f)));
  // the pocket opens upwards, away from the plane: it widens by k per unit u on each side (u = 22..30)
  near(r.stats.volume, prism(60, 40, 0, 30, T) - prism(20, 16, 22, 30, -T), 2e-5, 'volume (sharp inside corners cut through)');
}
console.log('== a hole across the parting plane');
{
  const part = block({ boss: false, holes: [[18, 0]] }), f = draft(part), r = build(part);
  const i = info(r, f);
  ok(okAll(r) && closed(r.mesh), 'builds: ' + msgs(r));
  ok(i.above === 5 && i.below === 5 && i.split === 4 && i.round === 1 && i.left.length === 0, 'the hole is split and drafted both ways: ' + JSON.stringify(i));
  near(r.stats.volume, 2 * (prism(60, 40, 0, 15, T) - frust(15, 4, 4 + 15 * T)), 3e-4, 'volume');
}
console.log('== nothing to do');
{
  const part = block({ boss: false }), f = draft(part, { angle: 0 }), r = build(part);
  ok(r.results.get(f.id).status === 'error' && /angle/i.test(r.results.get(f.id).message), 'angle 0: ' + msgs(r));
  near(r.stats.volume, 72000, 1e-6, 'nothing changed');
}
{
  const part = P.newPart('Rod'); part.resolution = 96;
  const s = P.addFeature(part, 'sketch', { plane: top, sketch: sketch((sk) => S.addCircle(sk, [0, 0], 10)) });
  P.addFeature(part, 'extrude', { sketch: s.id, end: 'mid', depth: 30 });
  const f = draft(part), r = build(part);
  ok(okAll(r) && closed(r.mesh) && info(r, f).round === 1, 'only a crossing round wall is drafted: ' + msgs(r));
  near(r.stats.volume, 2 * frust(15, 10, 10 - 15 * T), 1e-3, 'rod volume');   // 96-sided facets
}
{
  const part = block({ boss: false }), f = draft(part); const g = draft(part, { angle: 2 }), r = build(part);
  ok(r.results.get(f.id).status === 'ok' && r.results.get(g.id).status === 'error', 'walls already at 3° are not drafted to 2°: ' + msgs(r));
  near(r.stats.volume, 2 * prism(60, 40, 0, 15, T), 2e-5, 'the second step changed nothing');
  g.angle = 4; const r4 = build(part), T4 = Math.tan(4 * Math.PI / 180);
  ok(okAll(r4), '4° on top of 3° builds: ' + msgs(r4));
  near(r4.stats.volume, 2 * prism(60, 40, 0, 15, T4), 2e-4, '4° volume');
}
console.log('== an old file');
{
  const part = block({ boss: false });
  const r0 = build(part), wall = r0.faces.find((x) => x.type === 'plane' && Math.abs(x.n[1]) < 0.1);
  const B = await import(DEV + 'brep.js');
  P.addFeature(part, 'draft', { faces: [B.faceRef(wall)], neutral: top, angle: 3 });
  const read = P.readPart(JSON.parse(P.toJSON(part))), g = read.features.find((x) => x.type === 'draft');
  ok(!('all' in g) && g.faces.length === 1, 'a picked-faces step reads without the new field');
  ok(okAll(build(read)), 'and builds: ' + msgs(build(read)));
}
// MW.1480: round walls across the parting plane
const AN = await import(DEV + 'analysis.js'), BR = await import(DEV + 'brep.js');
const C3 = { positive: [0, 1, 0], needs: [1, 1, 0], negative: [1, 0, 0] };
/** Draft analysis of the upright walls only (top and bottom face the pull): 0 mm² needs draft. */
const needs = (r, deg = 3) => AN.draftAnalysis(r.mesh, [0, 1, 0], deg, C3, r.faces).areas.needs;
/** Distances from the axis (cx, cz) of the vertices at height y that are within 2 of radius r. */
const radiiAt = (r, y, r0, cx = 0, cz = 0) => { const out = [], Q = r.mesh.positions; for (let k = 0; k < Q.length; k += 3) { const d = Math.hypot(Q[k] - cx, Q[k + 2] - cz); if (Math.abs(Q[k + 1] - y) < 1e-3 && Math.abs(d - r0) < 1) out.push(d); } return out; };
function slab(draw, cuts) {
  const part = P.newPart('Slab'); part.resolution = 96;
  const s1 = P.addFeature(part, 'sketch', { plane: top, sketch: sketch(draw || ((sk) => S.addRect(sk, [-30, -20], [30, 20]))) });
  const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, end: 'mid', depth: 30 });
  if (cuts) {
    const s2 = P.addFeature(part, 'sketch', { plane: top, sketch: sketch(cuts) });
    P.addFeature(part, 'extrude', { sketch: s2.id, op: 'cut', end: 'mid', depth: 40 });
  }
  return { part, e1 };
}
console.log('== a through hole 10 across');
{
  const { part } = slab(null, (sk) => S.addCircle(sk, [0, 0], 5)), f = draft(part), r = build(part), i = info(r, f);
  ok(okAll(r) && closed(r.mesh), 'builds closed: ' + msgs(r));
  ok(i.round === 1 && i.left.length === 0 && i.above === 5 && i.below === 5, 'split and drafted: ' + JSON.stringify(i));
  near(r.stats.volume, 2 * (prism(60, 40, 0, 15, T) - frust(15, 5, 5 + 15 * T)), 3e-4, 'volume');
  for (const [y, d] of [[0, 5], [15, 5 + 15 * T], [-15, 5 + 15 * T]]) {
    const xs = radiiAt(r, y, d);
    // a corner of a facet sits on the circle; a point the crease adds on a chord lies inside it by at most the chord's sag
    ok(xs.length > 20 && Math.abs(Math.max(...xs) - d) < 2e-4 && xs.every((x) => x > d * Math.cos(Math.PI / 96) - 2e-4), `radius ${d.toFixed(4)} at y ${y}: ${xs.length} vertices, ${Math.min(...xs).toFixed(4)}…${Math.max(...xs).toFixed(4)}`);
  }
  const cones = r.faces.filter((x) => x.type === 'cone');
  ok(cones.length === 2 && cones.every((c) => Math.abs((c.surf?.k ?? c.k) - T) < 1e-9) && cones[0].name !== cones[1].name, 'two cone faces with their own names: ' + cones.map((c) => c.name));
  ok(!leans(r, 3).length && needs(r) < 0.2, 'every wall 3°, nothing needs draft: ' + needs(r) + ' ' + leans(r, 3).slice(0, 4));
  ok(build(part).faces.map((x) => x.name).sort().join() === r.faces.map((x) => x.name).sort().join(), 'names stable over a rebuild');
  f.angle = -3; const rn = build(part);
  ok(okAll(rn) && closed(rn.mesh), '−3° builds: ' + msgs(rn));
  near(rn.stats.volume, 2 * (prism(60, 40, 0, 15, -T) - frust(15, 5, 5 - 15 * T)), 3e-4, '−3° volume');
}
/** Area of the block's section (half-widths 30 − d, 20 − d) joined with a circle of radius r − d about (30, 0). */
const sideBossArea = (d, r) => { const q = r - d, seg = q * q * Math.acos(d / q) - d * Math.sqrt(q * q - d * d); return 4 * (30 - d) * (20 - d) + Math.PI * q * q - seg; };
const simpson = (fn, a, b, n = 200) => { let s = fn(a) + fn(b); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * fn(a + (b - a) * i / n); return s * (b - a) / n / 3; };
console.log('== a round boss through the parting plane at one side (sharp joins with the side wall)');
{
  const part = block({ boss: false }), s2 = P.addFeature(part, 'sketch', { plane: at(-8), sketch: sketch((sk) => S.addCircle(sk, [30, 0], 6)) });
  P.addFeature(part, 'extrude', { sketch: s2.id, depth: 16 });
  const before = build(part), f = draft(part), r = build(part), i = info(r, f);
  ok(okAll(before) && okAll(r) && closed(r.mesh), 'builds closed: ' + msgs(r));
  ok(i.round === 1 && i.left.length === 0, 'the boss is split, left 0: ' + JSON.stringify(i));
  const want = 2 * (prism(60, 40, 0, 15, T) + simpson((u) => sideBossArea(u * T, 6) - 4 * (30 - u * T) * (20 - u * T), 0, 8));
  near(r.stats.volume, want, 3e-5, 'volume');
  ok(!leans(r, 3).length && needs(r) < 0.2, 'every wall 3°: ' + needs(r) + ' ' + leans(r, 3).slice(0, 4));
  f.angle = -3; const rn = build(part);
  ok(okAll(rn) && closed(rn.mesh), '−3° builds: ' + msgs(rn));
  near(rn.stats.volume, 2 * (prism(60, 40, 0, 15, -T) + simpson((u) => sideBossArea(-u * T, 6) - 4 * (30 + u * T) * (20 + u * T), 0, 8)), 3e-5, '−3° volume (corners filled)');
}
console.log('== a D-shaped hole (a flat and a round wall meet sharply)');
{
  const part = slab().part, s2 = P.addFeature(part, 'sketch', { plane: top, sketch: sketch((sk) => { S.addArc(sk, [0, 0], [4, 3], [4, -3]); S.addLine(sk, [4, -3], [4, 3]); }) });
  P.addFeature(part, 'extrude', { sketch: s2.id, op: 'cut', end: 'mid', depth: 40 });
  const before = build(part), f = draft(part), r = build(part), i = info(r, f);
  ok(okAll(before) && okAll(r) && closed(r.mesh), 'builds closed: ' + msgs(before) + msgs(r));
  // the hole widens by d: a circle of radius 5 + d cut by the flat at 4 + d
  const hole = (d) => { const q = 5 + d, h = 4 + d; return Math.PI * q * q - (q * q * Math.acos(h / q) - h * Math.sqrt(q * q - h * h)); };
  near(r.stats.volume, 2 * (prism(60, 40, 0, 15, T) - simpson((u) => hole(u * T), 0, 15)), 3e-5, 'volume: ' + JSON.stringify(i));
  ok(!leans(r, 3).length && needs(r) < 0.2, 'every wall 3°: ' + needs(r) + ' ' + leans(r, 3).slice(0, 4));
}
console.log('== a slot with round ends');
{
  const { part } = slab(null, (sk) => { S.addLine(sk, [-10, -5], [10, -5]); S.addArc(sk, [10, 0], [10, -5], [10, 5]); S.addLine(sk, [10, 5], [-10, 5]); S.addArc(sk, [-10, 0], [-10, 5], [-10, -5]); });
  const before = build(part), f = draft(part), r = build(part), i = info(r, f);
  ok(okAll(before) && okAll(r) && closed(r.mesh), 'builds closed: ' + msgs(before) + msgs(r));
  ok(i.round === 2 && i.left.length === 0, 'both ends split: ' + JSON.stringify(i));
  const hole = (d) => 20 * 2 * (5 + d) + Math.PI * (5 + d) ** 2;
  near(r.stats.volume, 2 * (prism(60, 40, 0, 15, T) - simpson((u) => hole(u * T), 0, 15)), 3e-4, 'volume');
  ok(!leans(r, 3).length && needs(r) < 0.2, 'every wall 3°: ' + needs(r) + ' ' + leans(r, 3).slice(0, 4));
}
console.log('== filleted vertical corners, a through hole and a side boss');
{
  const { part } = slab(null, (sk) => S.addCircle(sk, [0, 0], 5));
  const upright = build(part).edges.filter((e) => e.type === 'line' && Math.abs(e.a[0] - e.b[0]) < 1e-6 && Math.abs(e.a[2] - e.b[2]) < 1e-6);
  P.addFeature(part, 'fillet', { edges: upright.map((e) => BR.edgeRef(e)), r: 4 });
  const before = build(part), f = draft(part), r = build(part), i = info(r, f);
  ok(upright.length === 4 && okAll(before) && okAll(r) && closed(r.mesh), 'builds closed: ' + msgs(before) + msgs(r));
  ok(i.round === 5 && i.left.length === 0, 'four corners and the hole split: ' + JSON.stringify(i));
  const area = (d) => (60 - 2 * d) * (40 - 2 * d) - (4 - Math.PI) * (4 - d) ** 2;
  near(r.stats.volume, 2 * (simpson((u) => area(u * T), 0, 15) - frust(15, 5, 5 + 15 * T)), 3e-4, 'volume');
  ok(!leans(r, 3).length && needs(r) < 0.2, 'every wall 3°: ' + needs(r) + ' ' + leans(r, 3).slice(0, 4));
  f.angle = -3; const rn = build(part);
  ok(okAll(rn) && closed(rn.mesh), '−3° builds: ' + msgs(rn));
  near(rn.stats.volume, 2 * (simpson((u) => area(-u * T), 0, 15) - frust(15, 5, 5 - 15 * T)), 3e-4, '−3° volume');
}
console.log('== a crossing cone');
{
  const rod = (deg) => {
    const part = P.newPart('Cone'); part.resolution = 96;
    const s = P.addFeature(part, 'sketch', { plane: top, sketch: sketch((sk) => S.addCircle(sk, [0, 0], 10)) });
    P.addFeature(part, 'extrude', { sketch: s.id, end: 'mid', depth: 30 });
    draft(part, { neutral: at(-15), angle: deg });   // a cone from the bottom up, leaning deg
    return part;
  };
  for (const deg of [1, 5]) {
    const part = rod(deg), before = build(part), f = draft(part), r = build(part), i = info(r, f), k = Math.tan(deg * Math.PI / 180);
    ok(okAll(before) && okAll(r) && closed(r.mesh), `${deg}° cone builds: ` + msgs(r));
    const r0 = 10 - 15 * k;   // at the parting plane
    if (deg < 3) {
      ok(i.left.length === 0 && i.round === 1, 'both halves drafted: ' + JSON.stringify(i));
      near(r.stats.volume, frust(15, r0, r0 - 15 * T) + frust(15, r0, r0 - 15 * T), 1e-3, 'volume');
    } else {
      ok(i.left.length === 1 && i.left[0].why === 'leans' && i.above === 0 && i.below === 1, 'the upper half already leans enough: ' + JSON.stringify(i));
      near(r.stats.volume, frust(15, r0, r0 - 15 * k) + frust(15, r0, r0 - 15 * T), 1e-3, 'volume');
    }
  }
}
console.log('== a hole square to the pull');
{
  const part = slab().part, s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => S.addCircle(sk, [0, 0], 4)) });
  P.addFeature(part, 'extrude', { sketch: s.id, op: 'cut', end: 'mid', depth: 80 });
  const before = build(part), f = draft(part), r = build(part), i = info(r, f);
  ok(okAll(before) && okAll(r), 'builds: ' + msgs(before) + msgs(r));
  ok(i.left.length === 1 && i.left[0].why === 'axis' && i.round === 0, 'listed with its reason: ' + JSON.stringify(i));
}

// ---------------------------------------------------------------- MW.1652: fixed edges and a parting line (draft-edges.js)
const box = () => block({ boss: false });
const lines = (r, pred) => r.edges.filter((e) => e.type === 'line' && pred(e)).map((e) => BR.edgeRef(e));
const vol = (r) => r.stats.volume;
const edit = (part, kind, edges, extra = {}) => P.addFeature(part, 'draft', { faces: [], neutral: top, angle: 5, kind, edges, ...extra });
const oneSolid = (r) => closed(r.mesh);
console.log('== fixed edges: the four top edges of a box');
{
  const part = box(), r0 = build(part);
  const edges = lines(r0, (e) => e.a[1] > 14.9 && e.b[1] > 14.9);
  ok(edges.length === 4, 'four top edges');
  const f = edit(part, 'fixed', edges), r = build(part), k = Math.tan(5 * Math.PI / 180);
  ok(okAll(r), 'builds ' + msgs(r));
  near(vol(r), 60 * 40 * 30 + 100 * 2 * k * 900 / 2 + 4 * k * k * 27000 / 3, 1e-4, 'the bottom grows, volume');
  ok(oneSolid(r), 'closed');
  const topF = r.faces.find((x) => x.type === 'plane' && x.n[1] > 0.99), bottom = r.faces.find((x) => x.type === 'plane' && x.n[1] < -0.99);
  near(topF.area, 2400, 1e-4, 'the top keeps its size'); ok(bottom.area > 2500, 'the bottom grew ' + bottom.area);
  const walls = r.faces.filter((x) => x.name.startsWith(f.id + '.draft'));
  console.log('  walls', walls.map((x) => x.name + ' ' + x.n.map((v) => v.toFixed(4))), 'down', r.faces.filter((x) => x.type === 'plane' && x.n[1] < -0.99).map((x) => x.name + ' ' + x.area.toFixed(1)));
  ok(walls.length === 4 && walls.every((x) => Math.abs(Math.asin(x.n[1]) * 180 / Math.PI - 5) < 1e-6), 'each wall at 5 degrees');
  const back = build(P.readPart(JSON.parse(P.toJSON(part))));
  ok(Math.abs(vol(back) - vol(r)) < 1e-6, 'saved and read again');
  ok(P.fileVersion(part) === 239, 'file version ' + P.fileVersion(part));
  f.angle = -5; const rn = build(part);
  ok(okAll(rn) && oneSolid(rn), 'negative angle builds ' + msgs(rn));
  near(vol(rn), 60 * 40 * 30 - 100 * 2 * k * 900 / 2 + 4 * k * k * 27000 / 3, 1e-4, 'negative: the bottom shrinks');
  const up = lines(build(box()), (e) => Math.abs(e.a[1] - e.b[1]) > 29);
  const bad = box(); const g = edit(bad, 'fixed', up.slice(0, 1)), rb = build(bad);
  ok(rb.results.get(g.id).status === 'error' && /closer to the pull/.test(rb.results.get(g.id).message), 'an upright edge is refused: ' + rb.results.get(g.id).message);
  const gone = box(); const h = edit(gone, 'fixed', [{ faces: ['f2.side:nothing', 'f2.end'] }]), rg = build(gone);
  ok(rg.results.get(h.id).status === 'error', 'a lost edge is an error: ' + rg.results.get(h.id).message);
}
const info5 = (r) => [...r.results.values()].at(-1).info?.draftEdges?.pieces;
console.log('== parting line: a chain that rises and falls round a box');
let chainPart = null;
{
  const part = box();
  const r0 = build(part);
  const face = (r, pred) => r.faces.filter((x) => x.type === 'plane' && pred(x.n)).map((x) => BR.faceRef(x));
  const zig = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => { S.addLine(sk, [-30, -3], [0, 6]); S.addLine(sk, [0, 6], [30, -3]); }) });
  P.addFeature(part, 'splitface', { faces: face(r0, (n) => Math.abs(n[2]) > 0.99), sketch: zig.id, tool: { kind: 'sketch' } });
  const flatLine = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: sketch((sk) => S.addLine(sk, [-20, -3], [20, -3])) });
  P.addFeature(part, 'splitface', { faces: face(r0, (n) => Math.abs(n[0]) > 0.99), sketch: flatLine.id, tool: { kind: 'sketch' } });
  const r1 = build(part);
  ok(okAll(r1), 'split faces build ' + msgs(r1));
  const chain = r1.edges.filter((e) => e.faces.some((n) => /\.flat:/.test(n)) && e.faces.every((n) => { const x = r1.faces.find((q) => q.name === n); return Math.abs(x.n[1]) < 0.5; }) && !(e.type === 'line' && Math.abs(e.a[0] - e.b[0]) < 1e-6 && Math.abs(e.a[2] - e.b[2]) < 1e-6));
  console.log('  chain edges', chain.map((e) => e.type + ' ' + e.a.map((v) => +v.toFixed(2)) + ' > ' + e.b.map((v) => +v.toFixed(2))).join(' | '));
  chainPart = JSON.parse(P.toJSON(part));
  const refs = chain.map((e) => BR.edgeRef(e)), t3 = T;
  const f = edit(part, 'parting', refs, { angle: 3, sides: 'both' });
  const r = build(part);
  ok(okAll(r), 'both sides builds ' + msgs(r));
  ok(oneSolid(r), 'closed');
  const beta = Math.atan(9 / 30), k = Math.cos(beta) * Math.tan(Math.asin(Math.sin(3 * Math.PI / 180) / Math.cos(beta)));
  const integral = (above, below) => {
    const N = 600; let v = 0;
    for (let j = 0; j < N; j++) {
      const y = -15 + 30 * (j + 0.5) / N, X = 30 - (y > -3 ? above : below) * t3 * Math.abs(y + 3);
      for (let i = 0; i < N; i++) {
        const x = -X + 2 * X * (i + 0.5) / N, hf = 6 - 0.3 * Math.abs(x), z = 20 - (y > hf ? above : below) * k * Math.abs(y - hf);
        v += 2 * z * (2 * X / N) * (30 / N);
      }
    }
    return v;
  };
  near(vol(r), integral(1, 1), 2e-4, 'both sides, volume');
  const P3 = r.mesh.positions;
  const onBody = (p) => { for (let i = 0; i < P3.length; i += 3) if (Math.hypot(P3[i] - p[0], P3[i + 1] - p[1], P3[i + 2] - p[2]) < 1e-3) return true; return false; };
  ok(chain.every((e) => onBody(e.a) && onBody(e.b)) && onBody([0, 6, 20]) && onBody([0, 6, -20]), 'the chain has not moved');
  f.angle = 5; const r5d = build(part), t5 = Math.tan(5 * Math.PI / 180), k5 = Math.cos(beta) * Math.tan(Math.asin(Math.sin(5 * Math.PI / 180) / Math.cos(beta)));
  let v5 = 0; { const N = 600; for (let j = 0; j < N; j++) { const y = -15 + 30 * (j + 0.5) / N, X = 30 - t5 * Math.abs(y + 3); for (let i = 0; i < N; i++) { const x = -X + 2 * X * (i + 0.5) / N; v5 += 2 * (20 - k5 * Math.abs(y - (6 - 0.3 * Math.abs(x)))) * (2 * X / N) * (30 / N); } } }
  near(vol(r5d), v5, 2e-4, 'both sides at 5 degrees');
  ok(info5(r5d) === 12, 'twelve wall pieces ' + info5(r5d));
  f.angle = 3;
  f.sides = 'one'; const r2 = build(part);
  ok(okAll(r2) && oneSolid(r2), 'one side ' + msgs(r2));
  near(vol(r2), integral(1, 0), 2e-4, 'one side, volume');
  f.sides = 'other'; const r3 = build(part);
  ok(okAll(r3) && oneSolid(r3), 'other side ' + msgs(r3));
  near(vol(r3), integral(0, 1), 2e-4, 'other side, volume');
  f.sides = 'both'; f.angle = -3; const r4 = build(part);
  ok(okAll(r4) && oneSolid(r4), 'negative ' + msgs(r4));
  console.log('  negative volume', vol(r4).toFixed(1), 'base 72000, cut', vol(r).toFixed(1));
  ok(Math.abs((vol(r4) - 72000) - (72000 - vol(r))) < 0.04 * (72000 - vol(r)), 'negative adds about what positive takes');
  f.angle = 3; f.edges = chain.filter((e) => e.type !== 'line').map((e) => BR.edgeRef(e));
  const r5 = build(part);
  ok(r5.results.get(f.id).status === 'error' && /chain/.test(r5.results.get(f.id).message), 'two separate edges are refused: ' + r5.results.get(f.id).message);
}
console.log('== a step in the top: chain round the top with upright jogs');
{
  const part = P.newPart('Step'); part.resolution = 64;
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => { const p = [[-30, -15], [30, -15], [30, 15], [0, 15], [0, 7], [-30, 7]]; p.forEach((q, i) => S.addLine(sk, q, p[(i + 1) % p.length])); }) });
  P.addFeature(part, 'extrude', { sketch: s.id, end: 'mid', depth: 40 });
  const r0 = build(part), T5 = Math.tan(5 * Math.PI / 180);
  ok(okAll(r0), 'step block ' + msgs(r0));
  const chain = r0.edges.filter((e) => e.type === 'line' && e.a[1] > 6.9 && e.b[1] > 6.9 && ((Math.abs(Math.abs(e.a[2]) - 20) < 1e-6 && Math.abs(e.a[2] - e.b[2]) < 1e-6) || (Math.abs(Math.abs(e.a[0]) - 30) < 1e-6 && Math.abs(e.a[0] - e.b[0]) < 1e-6 && Math.abs(e.a[1] - e.b[1]) < 1e-6)));
  const f = edit(part, 'parting', chain.map((e) => BR.edgeRef(e)), { sides: 'other' }), r = build(part);
  ok(okAll(r) && oneSolid(r), `stepped chain (${chain.length} edges) ${msgs(r)}`);
  ok(vol(r) < vol(r0) && vol(r) > vol(r0) * 0.8, `volume ${vol(r0).toFixed(1)} to ${vol(r).toFixed(1)}`);
}
console.log('== round boss: its base circle');
{
  const part = block(), r0 = build(part);
  const circ = r0.edges.find((e) => e.type === 'circle' && Math.abs(e.circ.c[1] - 15) < 1e-6);
  const f = edit(part, 'parting', [BR.edgeRef(circ)], { sides: 'one' }), r = build(part), k = Math.tan(5 * Math.PI / 180);
  ok(okAll(r) && oneSolid(r), 'builds ' + msgs(r));
  near(vol(r), 72000 + frust(10, 10, 10 - 10 * k), 1e-3, 'the boss is a cone');
  ok(r.faces.some((x) => x.type === 'cone' && x.name.startsWith(f.id)), 'a cone face');
}
console.log('== a sphere face is refused');
{
  const part = P.newPart('Ball'), s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => { S.addArc(sk, [0, 0], [10, 0], [0, 10]); S.addLine(sk, [0, 10], [0, 0]); S.addLine(sk, [0, 0], [10, 0]); S.addLine(sk, [0, -20], [0, 20], { construction: true }); }) });
  P.addFeature(part, 'revolve', { sketch: s.id });
  const r0 = build(part), circ = r0.edges.find((e) => e.type === 'circle');
  ok(okAll(r0) && !!circ, 'dome ' + msgs(r0));
  const f = edit(part, 'parting', [BR.edgeRef(circ)]), r = build(part);
  ok(r.results.get(f.id).status === 'error' && /free-form/.test(r.results.get(f.id).message), 'refused: ' + r.results.get(f.id).message);
}
console.log('== rounded vertical corners and a pocket');
{
  const simpson = (fn, a, b, n = 400) => { let t = fn(a) + fn(b); for (let i = 1; i < n; i++) t += (i % 2 ? 4 : 2) * fn(a + (b - a) * i / n); return t * (b - a) / n / 3; };
  const T5 = Math.tan(5 * Math.PI / 180);
  const part = box(); part.resolution = 128;
  P.addFeature(part, 'fillet', { edges: lines(build(part), (e) => Math.abs(e.a[1] - e.b[1]) > 29), r: 4 });
  const rim = build(part).edges.filter((e) => e.a[1] > 14.9 && e.b[1] > 14.9).map((e) => BR.edgeRef(e));
  for (const [kind, extra, k] of [['parting', { sides: 'other' }, T5], ['fixed', {}, -T5]]) {
    edit(part, kind, rim, extra); const r = build(part);
    ok(okAll(r) && oneSolid(r), kind + ' with rounded corners ' + msgs(r));
    near(vol(r), simpson((u) => (60 - 2 * u * k) * (40 - 2 * u * k) - (4 - Math.PI) * (4 - u * k) ** 2, 0, 30), 1e-4, kind + ' volume');
    part.features.pop();
  }
  const pk = block({ boss: false, pocket: true }), mouth = build(pk).edges.filter((e) => e.a[1] > 14.9 && e.b[1] > 14.9 && [e.a, e.b].every((p) => Math.abs(p[0]) <= 10.01 && Math.abs(p[2]) <= 8.01)).map((e) => BR.edgeRef(e));
  for (const a of [5, -5]) {
    edit(pk, 'fixed', mouth, { angle: a }); const r = build(pk), k = Math.tan(a * Math.PI / 180);
    ok(okAll(r) && oneSolid(r), 'pocket ' + a + ' ' + msgs(r));
    near(vol(r), 72000 - simpson((u) => (20 - 2 * u * k) * (16 - 2 * u * k), 0, 8), 1e-4, 'pocket volume ' + a);
    pk.features.pop();
  }
}
console.log('== MW.1773: an angle for each side');
{
  const y = -5, k3 = T, k8 = Math.tan(8 * Math.PI / 180);
  const part = box(), f = draft(part, { neutral: at(y), angle2: 8 }), r = build(part);
  ok(okAll(r) && oneSolid(r), 'every wall 3/8 builds ' + msgs(r));
  near(vol(r), prism(60, 40, 0, 20, k3) + prism(60, 40, 0, 10, k8), 2e-5, '3 above, 8 below');
  const lean = (name) => r.faces.filter((x) => x.type === 'plane' && x.name.startsWith(f.id + '.draft')).map((x) => Math.asin(x.n[1]) * 180 / Math.PI);
  ok(lean().filter((a) => Math.abs(a - 3) < 1e-6).length === 4 && lean().filter((a) => Math.abs(a + 8) < 1e-6).length === 4, 'four faces each way: ' + lean().map((a) => a.toFixed(2)));
  ok(P.fileVersion(part) === P.VERSION - 1, 'a second angle raises the version ' + P.fileVersion(part));
  delete f.angle2; const v0 = vol(build(part)), ver = P.fileVersion(part);
  f.angle2 = 3; ok(Math.abs(vol(build(part)) - v0) < 1e-9 && P.fileVersion(part) === ver && ver < P.VERSION - 1, 'the same angle: the old result and the old version');
  f.angle2 = 0; const r0 = build(part);
  ok(okAll(r0) && info(r0, f).left.length === 0, 'side two upright, nothing listed as left: ' + msgs(r0));
  near(vol(r0), prism(60, 40, 0, 20, k3) + 60 * 40 * 10, 2e-5, 'side two upright');
  f.angle2 = 8; const g = JSON.parse(P.toJSON(part)), back = P.readPart(g);
  ok(back.features.at(-1).angle2 === 8 && Math.abs(vol(build(back)) - vol(build(part))) < 1e-9, 'saved and reopened equal');
}
console.log('== MW.1773: move the parting line');
{
  const k = Math.tan(5 * Math.PI / 180), half = (w, d, h, t) => prism(w, d, 0, h, -t);   // grows outward going from the far edge
  const move = (part, y, extra = {}) => P.addFeature(part, 'draft', { faces: [], neutral: at(y), angle: 5, kind: 'move', edges: [], all: true, sides: 'both', ...extra });
  const part = box(), f = move(part, 0), r = build(part), i = (x) => x.results.get(f.id).info?.draftEdges;
  ok(okAll(r) && oneSolid(r), 'mid plane builds ' + msgs(r));
  near(vol(r), 2 * half(60, 40, 15, k), 2e-5, 'far outlines stay, the line grows');
  const ext = (rr, y) => { let x = 0, z = 0; const Q = rr.mesh.positions; for (let j = 0; j < Q.length; j += 3) if (Math.abs(Q[j + 1] - y) < 1e-3) { x = Math.max(x, Math.abs(Q[j])); z = Math.max(z, Math.abs(Q[j + 2])); } return [x, z]; };
  const close = (a, b) => Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3;
  ok(close(ext(r, 15), [30, 20]) && close(ext(r, -15), [30, 20]) && close(ext(r, 0), [30 + 15 * k, 20 + 15 * k]), 'outlines ' + JSON.stringify([ext(r, 15), ext(r, 0)]));
  ok(i(r).move.ledge === 0 && i(r).move.level, 'no ledge ' + JSON.stringify(i(r).move));
  ok(P.fileVersion(part) === P.VERSION, 'move raises the version ' + P.fileVersion(part));
  f.neutral = at(-5); const r2 = build(part), m = i(r2).move;
  ok(okAll(r2) && oneSolid(r2), 'one third builds ' + msgs(r2));
  near(vol(r2), half(60, 40, 20, k) + half(60, 40, 10, k), 2e-5, 'one third');
  near(m.ledge, 10 * k, 1e-6, 'ledge width'); ok(m.level && Math.abs(m.h1 - 20) < 1e-6 && Math.abs(m.h2 - 10) < 1e-6, 'heights ' + JSON.stringify(m));
  ok(/Ledge/.test(r2.results.get(f.id).warning || ''), 'the note says the ledge: ' + r2.results.get(f.id).warning);
  f.angle2 = Math.atan(m.h1 * k / m.h2) * 180 / Math.PI; const r3 = build(part);
  ok(okAll(r3) && oneSolid(r3) && i(r3).move.ledge === 0, 'solved: no ledge ' + JSON.stringify(i(r3).move) + msgs(r3));
  near(vol(r3), half(60, 40, 20, k) + half(60, 40, 10, 2 * k), 2e-5, 'solved volume');
  f.sides = 'other'; const r4 = build(part); ok(okAll(r4) && oneSolid(r4) && i(r4).second === f.id + '.draft:0', 'other side only ' + msgs(r4));
  near(vol(r4), half(60, 40, 10, 2 * k) + 60 * 40 * 20, 2e-5, 'other side volume');
  const back = P.readPart(JSON.parse(P.toJSON(part))), g = back.features.at(-1);
  ok(g.kind === 'move' && g.all === true && g.sides === 'other' && g.angle2 === f.angle2 && Math.abs(vol(build(back)) - vol(r4)) < 1e-9, 'saved and reopened equal');

  // a cylinder: two cones meeting at the line
  const rod = P.newPart('Rod'); rod.resolution = 128;
  const s1 = P.addFeature(rod, 'sketch', { plane: top, sketch: sketch((sk) => S.addCircle(sk, [0, 0], 10)) });
  P.addFeature(rod, 'extrude', { sketch: s1.id, end: 'mid', depth: 30 });
  const fr = move(rod, 0), rr = build(rod);
  ok(okAll(rr) && oneSolid(rr), 'cylinder builds ' + msgs(rr));
  near(vol(rr), 2 * frust(15, 10, 10 + 15 * k), 2e-3, 'two cones');
  ok(rr.faces.filter((x) => x.type === 'cone').length === 2, 'two cone faces ' + rr.faces.map((x) => x.type));
  fr.neutral = at(-5); const rr2 = build(rod);
  ok(okAll(rr2) && oneSolid(rr2), 'cylinder with a ledge ' + msgs(rr2));
  near(vol(rr2), frust(20, 10, 10 + 20 * k) + frust(10, 10, 10 + 10 * k), 2e-3, 'cones at one third');

  // a picked line round the top: walls hinge on their bottom edges
  const b2 = box(), rim = lines(build(b2), (e) => e.a[1] > 14.9 && e.b[1] > 14.9);
  const fp = edit(b2, 'move', rim, { sides: 'other' }), rp = build(b2);
  ok(okAll(rp) && oneSolid(rp), 'picked line builds ' + msgs(rp));
  near(vol(rp), half(60, 40, 30, k), 2e-5, 'picked line volume ' + fp.id);

  // an L footprint: stepped parting line made with Split face
  const L = P.newPart('L'); L.resolution = 64;
  const s2 = P.addFeature(L, 'sketch', { plane: top, sketch: sketch((sk) => { const p = [[0, 0], [60, 0], [60, 20], [20, 20], [20, 40], [0, 40]]; p.forEach((q, j) => S.addLine(sk, q, p[(j + 1) % p.length])); }) });
  P.addFeature(L, 'extrude', { sketch: s2.id, end: 'mid', depth: 30 });
  const l0 = build(L);
  const zs = P.addFeature(L, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => { const p = [[-5, -5], [30, -5], [30, 5], [65, 5]]; for (let j = 0; j < 3; j++) S.addLine(sk, p[j], p[j + 1]); }) });
  const walls = (pred) => l0.faces.filter((x) => x.type === 'plane' && pred(x)).map((x) => BR.faceRef(x));
  P.addFeature(L, 'splitface', { faces: walls((x) => Math.abs(x.n[2]) > 0.99), sketch: zs.id, tool: { kind: 'sketch' } });
  const sideAt = (xs, y) => {
    const sk = P.addFeature(L, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: sketch((q) => S.addLine(q, [-60, y], [60, y])) });
    P.addFeature(L, 'splitface', { faces: walls((x) => Math.abs(x.n[0]) > 0.99 && xs.some((v) => Math.abs(x.o[0] - v) < 1e-6)), sketch: sk.id, tool: { kind: 'sketch' } });
  };
  sideAt([0, 20], -5); sideAt([60], 5);
  const l1 = build(L);
  if (!okAll(l1)) console.log('  (split of the L: ' + msgs(l1) + ')');
  const wallEdge = (e) => e.faces.every((n) => Math.abs(l1.faces.find((q) => q.name === n)?.n[1] ?? 1) < 0.5);
  const level = (e) => Math.abs(e.a[1] - e.b[1]) < 1e-6 && Math.abs(Math.abs(e.a[1]) - 5) < 1e-6;
  const jog = (e) => Math.abs(e.a[0] - 30) < 1e-6 && Math.abs(e.b[0] - 30) < 1e-6 && Math.abs(Math.abs(e.a[1] - e.b[1]) - 10) < 1e-6;
  const flats = (e) => e.faces.some((n) => /\.flat:/.test(n));   // an edge Split face made
  const upright = (e) => e.type === 'line' && Math.abs(e.a[0] - e.b[0]) < 1e-6 && Math.abs(e.a[2] - e.b[2]) < 1e-6 && !jog(e);
  const chain = l1.edges.filter((e) => e.faces.length === 2 && wallEdge(e) && flats(e) && !upright(e));
  if (process.argv.includes('--dbg')) for (const e of l1.edges) if (e.type === 'line' && wallEdge(e) && Math.abs(e.a[1]) < 14 && Math.abs(e.b[1]) < 14) console.log('   e', e.a.map((v) => +v.toFixed(1)).join(), '>', e.b.map((v) => +v.toFixed(1)).join(), e.faces.join(' '));
  if (process.argv.includes('--dbg')) console.log([...l1.results.values()].map((x) => x.status + ' ' + (x.warning || '') + JSON.stringify(x.info || '')).join('\n'));
  console.log('  L chain', chain.length, chain.map((e) => e.a.map((v) => +v.toFixed(1)) + ' > ' + e.b.map((v) => +v.toFixed(1))).join(' | '));
  const fl = edit(L, 'move', chain.map((e) => BR.edgeRef(e))), rl = build(L);
  ok(okAll(rl) && oneSolid(rl), 'stepped line on an L ' + msgs(rl));
  ok(vol(rl) > vol(l0) && i && !rl.results.get(fl.id).info.draftEdges.move.level && rl.results.get(fl.id).info.draftEdges.move.ledge > 0, 'grows, heights uneven ' + JSON.stringify(rl.results.get(fl.id).info?.draftEdges?.move));

  // two far edges above one another: refused in words
  const w = box();
  const s3 = P.addFeature(w, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => S.addRect(sk, [-10, 3], [10, 9])) });
  P.addFeature(w, 'extrude', { sketch: s3.id, op: 'cut', end: 'mid', depth: 80 });
  const fw = move(w, -5), rw = build(w);
  ok(rw.results.get(fw.id).status === 'error' && /two far edges/.test(rw.results.get(fw.id).message), 'stacked refused: ' + rw.results.get(fw.id).message);
  // a far edge that is not level
  const sl = slab((sk) => S.addRect(sk, [-30, -20], [30, 20])).part;
  const s4 = P.addFeature(sl, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => { S.addLine(sk, [-31, 16], [31, 16]); S.addLine(sk, [31, 16], [31, 8]); S.addLine(sk, [31, 8], [-31, 16]); }) });
  P.addFeature(sl, 'extrude', { sketch: s4.id, op: 'cut', end: 'mid', depth: 80 });
  const fs2 = move(sl, -5), rs = build(sl);
  ok(rs.results.get(fs2.id).status === 'error' && /not level/.test(rs.results.get(fs2.id).message), 'sloped far edge refused: ' + rs.results.get(fs2.id).message);
}
console.log('== MW.1773: a picked parting line with an angle for each side');
{
  const part = box(), r0 = build(part);
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((q) => S.addLine(q, [-40, -5], [40, -5])) });
  P.addFeature(part, 'splitface', { faces: r0.faces.filter((x) => x.type === 'plane' && Math.abs(x.n[2]) > 0.99).map((x) => BR.faceRef(x)), sketch: sk.id, tool: { kind: 'sketch' } });
  const sk2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: sketch((q) => S.addLine(q, [-40, -5], [40, -5])) });
  P.addFeature(part, 'splitface', { faces: r0.faces.filter((x) => x.type === 'plane' && Math.abs(x.n[0]) > 0.99).map((x) => BR.faceRef(x)), sketch: sk2.id, tool: { kind: 'sketch' } });
  const chain = build(part).edges.filter((e) => Math.abs(e.a[1] + 5) < 1e-6 && Math.abs(e.b[1] + 5) < 1e-6).map((e) => BR.edgeRef(e));
  const f = edit(part, 'parting', chain, { angle: 3, angle2: 8 }), r = build(part);
  ok(okAll(r) && oneSolid(r), `parting 3/8 (${chain.length} edges) ${msgs(r)}`);
  near(vol(r), prism(60, 40, 0, 20, T) + prism(60, 40, 0, 10, Math.tan(8 * Math.PI / 180)), 2e-5, 'parting line 3 and 8');
  ok(r.results.get(f.id).info.draftEdges.second === f.id + '.draft:4', 'side two named ' + JSON.stringify(r.results.get(f.id).info.draftEdges));
  f.kind = 'move'; f.angle = 5; f.angle2 = 5; const m = build(part), k = Math.tan(5 * Math.PI / 180);
  ok(okAll(m) && oneSolid(m), 'move on split walls ' + msgs(m));
  near(vol(m), prism(60, 40, 0, 20, -k) + prism(60, 40, 0, 10, -k), 2e-5, 'move on split walls, volume');
  near(m.results.get(f.id).info.draftEdges.move.ledge, 10 * k, 1e-6, 'ledge on split walls');
}
console.log('== MW.1773: move round an inner corner and a hole');
{
  const k = Math.tan(5 * Math.PI / 180), mv = (part) => P.addFeature(part, 'draft', { faces: [], neutral: top, angle: 5, kind: 'move', edges: [], all: true, sides: 'both' });
  const L = P.newPart('L'); L.resolution = 64;
  const s2 = P.addFeature(L, 'sketch', { plane: top, sketch: sketch((sk) => { const p = [[0, 0], [60, 0], [60, 20], [20, 20], [20, 40], [0, 40]]; p.forEach((q, j) => S.addLine(sk, q, p[(j + 1) % p.length])); }) });
  P.addFeature(L, 'extrude', { sketch: s2.id, end: 'mid', depth: 30 });
  mv(L); const r = build(L);
  ok(okAll(r) && oneSolid(r), 'L builds ' + msgs(r));
  near(vol(r), 2 * (1600 * 15 + 200 * k * 112.5 + 4 * k * k * 1125), 2e-5, 'L volume, mitred corners');
  const h = block({ boss: false, holes: [[0, 0]] }); mv(h); const rh = build(h);
  ok(okAll(rh) && oneSolid(rh), 'block with a hole ' + msgs(rh));
  const simpson = (fn, a, b, n = 200) => { let t = fn(a) + fn(b); for (let i = 1; i < n; i++) t += (i % 2 ? 4 : 2) * fn(a + (b - a) * i / n); return t * (b - a) / n / 3; };
  near(vol(rh), 2 * simpson((u) => (60 + 2 * u * k) * (40 + 2 * u * k) - Math.PI * (4 - u * k) ** 2, 0, 15), 1e-4, 'hole narrows to the line');
}
console.log('== MW.1773: move with rounded corners, and a negative angle');
{
  const simpson = (fn, a, b, n = 400) => { let t = fn(a) + fn(b); for (let i = 1; i < n; i++) t += (i % 2 ? 4 : 2) * fn(a + (b - a) * i / n); return t * (b - a) / n / 3; };
  const mv = (part, angle) => P.addFeature(part, 'draft', { faces: [], neutral: top, angle, kind: 'move', edges: [], all: true, sides: 'both' });
  const part = box(); part.resolution = 128;
  P.addFeature(part, 'fillet', { edges: lines(build(part), (e) => Math.abs(e.a[1] - e.b[1]) > 29), r: 4 });
  for (const deg of [5, -5]) {
    const k = Math.tan(deg * Math.PI / 180), f = mv(part, deg), r = build(part);
    ok(okAll(r) && oneSolid(r), `rounded corners ${deg}: ` + msgs(r));
    near(vol(r), 2 * simpson((u) => (60 + 2 * u * k) * (40 + 2 * u * k) - (4 - Math.PI) * (4 + u * k) ** 2, 0, 15), 2e-4, 'rounded corners volume ' + deg);
    part.features.pop();
  }
  const b = box(); mv(b, -5); const r = build(b), k = Math.tan(-5 * Math.PI / 180);
  ok(okAll(r) && oneSolid(r), 'box -5 ' + msgs(r));
  near(vol(r), 2 * prism(60, 40, 0, 15, -k), 2e-5, 'box -5 volume');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
