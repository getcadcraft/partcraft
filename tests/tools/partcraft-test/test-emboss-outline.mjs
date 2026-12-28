#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-emboss-outline.mjs — MW.1510: the real outline of a turned face (emboss-outline.js) and the Emboss cut along it, in Node with
 * manifold-3d (the mesh kernel): the map of a curved meridian and back, rims across the seam, a hole, a notch, a slanted rim (areas against
 * hand-worked numbers), a cup with a slanted and notched rim and a vase with a hole.
 *   node tools/partcraft-test/test-emboss-outline.mjs [--verbose]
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
const section = (t) => console.log('\n== ' + t);
const rel = (a, b, r) => Math.abs(a - b) <= r * Math.max(1e-12, Math.abs(b));

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const S = await import(DEV + 'sketch.js');
const K = await import(DEV + 'kernel.js');
const B = await import(DEV + 'brep.js');
const O = await import(DEV + 'emboss-outline.js');
const PR = await import(DEV + 'print3d.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const T = (x) => x;

section('the map of a curved wall and back');
{
  const pts = []; for (let i = 0; i <= 40; i++) pts.push([20 + 6 * Math.sin(Math.PI * i / 40), 60 * i / 40]);
  const m = O.meridian(pts), axis = { o: [0, 0, 0], d: [0, 1, 0] };
  ok(m.length > 60 && m.length < 62, 'the length along the curve: ' + m.length.toFixed(3));
  ok(O.meridian([...pts].reverse()).pts[0][1] === 0, 'a meridian drawn downwards is read upwards');
  const map = O.turnedMap(axis, m, 1, 0.4, 25, 24);
  let worst = 0;
  for (const u of [-30, -5, 0, 12, 40]) for (const v of [-24, -3, 0, 9, 30]) {
    const q = map.param(map.at(u, v, 0));
    worst = Math.max(worst, Math.abs(q[0] * 24 - u), Math.abs(q[1] - v));
  }
  ok(worst < 1e-6, 'there and back: ' + worst.toExponential(2));
  const end = m.at(m.length + 5), top = m.at(m.length);
  ok(rel(Math.hypot(end.r - top.r, end.h - top.h), 5, 1e-9) && end.h > 60, 'past the rim the wall runs on straight along its end');
  const n = m.at(m.length / 2);
  ok(n.nr > 0.99, 'the normal at the belly points away from the axis');
}

section('outlines on a cylinder of radius 30, height 80');
const R = 30, N = 256;
const cyl = (a, h) => [R * Math.cos(a), R * Math.sin(a), h];
const param = (p) => [Math.atan2(p[1], p[0]), p[2]];
const rim = (h, dir) => Array.from({ length: N }, (_, i) => { const a = dir * (i / N) * 2 * Math.PI; return cyl(a, typeof h === 'function' ? h(a) : h); });
const rect = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
const areaOf = (loops, pattern) => {
  const b = { a0: Math.min(...pattern[0].map((p) => p[0])) / R, a1: Math.max(...pattern[0].map((p) => p[0])) / R, s0: Math.min(...pattern[0].map((p) => p[1])), s1: Math.max(...pattern[0].map((p) => p[1])) };
  const region = O.outlineRegion({ loops, param, aScale: R, toXY: (a, s) => [a * R, s], box: b });
  return { area: O.cutToOutline(M, T, pattern, region).area(), region };
};
// a top rim (run backwards) with a V notch 10 deep and 0.4 rad wide at angle `at`
const notched = (at) => {
  const l = [];
  for (let i = 0; i < N; i++) { const a = -(i / N) * 2 * Math.PI; if (Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at))) > 0.2 + 1e-9) l.push([a, 80]); }
  // the notch goes where the points were left out (the rim runs towards smaller angles)
  const from = (a) => Math.atan2(Math.sin(a - at), Math.cos(a - at));
  const k = l.findIndex(([a], i) => from(a) < 0 && from(a) > -1 && from(l[(i + l.length - 1) % l.length][0]) > 0);
  l.splice(k, 0, [at + 0.2, 80], [at, 70], [at - 0.2, 80]);
  return l.map(([a, h]) => cyl(a, h));
};
for (const at of [0, Math.PI, -Math.PI + 0.05]) {
  const u = at * R;
  const r = areaOf([rim(0, 1), notched(at)], rect(u - 20, 60, u + 20, 100));
  ok(rel(r.area, 800 - 0.5 * 0.4 * R * 10, 1e-3) && r.region.rims === 2, `a full turn rim with a notch at ${at.toFixed(2)} rad: ${r.area.toFixed(3)} (740)`);
  const hole = [[at - 0.1, 30], [at - 0.1, 40], [at + 0.1, 40], [at + 0.1, 30]].map(([a, h]) => cyl(a, h));
  const q = areaOf([rim(0, 1), rim(80, -1), hole], rect(u - 10, 25, u + 10, 45));
  ok(rel(q.area, 400 - 60, 1e-3) && q.region.holes === 1, `a hole at ${at.toFixed(2)} rad: ${q.area.toFixed(3)} (340)`);
}
{
  const r = areaOf([rim(0, 1), rim((a) => 60 + 10 * Math.cos(a), -1)], rect(-20, 40, 20, 90));
  const want = 20 * 40 + 10 * 2 * R * Math.sin(20 / R);
  ok(rel(r.area, want, 1e-3), `a slanted rim: ${r.area.toFixed(3)} (${want.toFixed(3)})`);
  const low = areaOf([rim(0, 1), rim(80, -1)], rect(-20, -15, 20, 5));
  ok(rel(low.area, 200, 1e-6), 'the lower rim cuts too: ' + low.area);
  // a part-round face: one outer loop, no rims
  const part = [[-1, 0], [1, 0], [1, 80], [-1, 80]].flatMap(([a, h], i, l) => { const b = l[(i + 1) % 4]; return Array.from({ length: 20 }, (_, k) => cyl(a + (b[0] - a) * k / 20, h + (b[1] - h) * k / 20)); });
  const p = areaOf([part], rect(-40, 10, 40, 20));
  ok(rel(p.area, 600, 1e-3) && p.region.rims === 0, 'a part-round face, both side edges: ' + p.area.toFixed(3));
}

const front = { kind: 'base', name: 'front' };
const sketch = (part, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane: front, sketch: sk }).id; };
const poly = (s, q) => q.forEach((p, i) => S.addLine(s, p, q[(i + 1) % q.length]));
const rm = (part) => K.regenerate(part, M);
const bad = (r) => [...r.results.values()].filter((x) => x.status !== 'ok').map((x) => x.message);
const shape = (r) => { const m = r.mesh, c = PR.printCheck({ positions: m.positions ?? m.vertices, indices: m.indices }); return { ok: c.open === 0 && c.nonManifold === 0 && c.inverted === 0 && c.shells === 1, c }; };
const emboss = (part, sk, face, extra) => { P.addFeature(part, 'emboss', { sketch: sk, faces: [B.faceRef(face)], method: 'wrap', depth: 1, ...extra }); const r = rm(part); return { r, res: [...r.results.values()].at(-1), info: [...r.results.values()].at(-1)?.info?.patterns?.[0] }; };

section('a cup with a slanted and notched rim');
{
  const cup = () => {
    const part = P.newPart('C');
    P.addFeature(part, 'shape', { kind: 'tube', diameter: 60, wall: 3, height: 80 });
    P.addFeature(part, 'extrude', { sketch: sketch(part, (s) => poly(s, [[-40, 56], [40, 76], [40, 95], [-40, 95]])), op: 'cut', end: 'mid', depth: 100 });
    P.addFeature(part, 'extrude', { sketch: sketch(part, (s) => poly(s, [[0, 52], [8, 75], [-8, 75]])), op: 'cut', depth: 50 });
    return part;
  };
  const base = rm(cup()), face = base.faces.filter((x) => x.type === 'cylinder').sort((a, b) => b.r - a.r)[0];
  ok(!bad(base).length && face.r === 30, 'the cut cup: ' + bad(base).join());
  const run = (extra) => { const part = cup(), sk = sketch(part, (s) => { for (let i = -3; i <= 3; i++) S.addRect(s, [i * 9 - 3, 30], [i * 9 + 3, 90]); }); return { part, ...emboss(part, sk, face, { centre: false, shift: -40, ...extra }) }; };
  const no = run({});
  ok(no.res.status !== 'ok' && /Cut off at the face edges/.test(no.res.message), 'without the tick: refused, the tick is named: ' + no.res.message);
  for (const mode of ['raised', 'cut']) {
    const a = run({ mode, trim: true }), dv = a.r.stats.volume - base.stats.volume;
    ok(a.res.status === 'ok' && shape(a.r).ok, `${mode}: closed, one body ${bad(a.r).join()} ${JSON.stringify(shape(a.r).c)}`);
    ok(a.info?.kept > 0.2 && a.info?.kept < 0.9 && !a.info.warn, `${mode}: kept ${a.info?.kept}`);
    const want = a.info.area * (mode === 'raised' ? 31 * 31 - 900 : 900 - 29 * 29) / 60;
    ok(rel(Math.abs(dv), want, 0.03), `${mode}: the volume differs by the text only: ${dv.toFixed(2)} (${want.toFixed(2)})`);
    // the ribs stop on the slanted rim: nothing above the plane y = 66 + x / 4
    const p = a.r.mesh.positions; let over = -Infinity;
    for (let i = 0; i < p.length; i += 3) over = Math.max(over, p[i + 1] - (66 + p[i] / 4));
    ok(over < 0.25, `${mode}: ends on the slanted rim (at most ${over.toFixed(3)} mm over the plane, the radial sweep)`);
  }
}

section('a vase from a spline outline with a 12 mm hole');
{
  const vase = (hole) => {
    const part = P.newPart('V');
    const prof = sketch(part, (q) => {
      S.addLine(q, [0, 0], [20, 0]); S.addSpline(q, [[20, 0], [25, 20], [25, 40], [20, 60]]); S.addLine(q, [20, 60], [18, 60]);
      S.addSpline(q, [[18, 60], [23, 40], [23, 20], [18, 2]]); S.addLine(q, [18, 2], [0, 2]); S.addLine(q, [0, 2], [0, 0]); S.addLine(q, [0, -5], [0, 65], { construction: true });
    });
    P.addFeature(part, 'revolve', { sketch: prof, angle: 360 });
    P.addFeature(part, 'extrude', { sketch: sketch(part, (s) => S.addCircle(s, [0, 30], hole)), op: 'cut', depth: 50 });
    return part;
  };
  const base = rm(vase(6));
  const face = base.faces.filter((x) => x.free?.kind === 'revolved').sort((a, b) => b.area - a.area)[0];
  ok(!bad(base).length && !!face, 'the vase: ' + bad(base).join() + base.faces.map((x) => x.name + ' ' + x.type).join(', '));
  const diamonds = (s) => { for (const y of [10, 40]) for (let k = -5; k <= 5; k++) { const x = k * 13; poly(s, [[x, y - 7], [x + 5, y], [x, y + 7], [x - 5, y]]); } };
  const run = (extra, hole = 6) => { const part = vase(hole), sk = sketch(part, diamonds); return { part, ...emboss(part, sk, face, { centre: false, spot: [0, 20, -25], ...extra }) }; };
  const no = run({});
  ok(no.res.status !== 'ok' && /Cut off at the face edges/.test(no.res.message), 'without the tick: refused, the tick is named: ' + no.res.message);
  for (const mode of ['raised', 'cut']) {
    const t0 = Date.now(), a = run({ mode, trim: true }), dv = a.r.stats.volume - base.stats.volume;
    ok(a.res.status === 'ok' && shape(a.r).ok, `${mode}: closed, one body in ${Date.now() - t0} ms ${bad(a.r).join()} ${JSON.stringify(shape(a.r).c)}`);
    if (a.res.status !== 'ok') continue;
    ok(a.info.type === 'turned' && a.info.kept > 0.3 && a.info.kept < 0.97, `${mode}: kept ${a.info.kept}, ${a.info.facets} triangles`);
    ok(mode === 'raised' ? dv > 0.6 * a.info.area && dv < 1.3 * a.info.area : -dv > 0.6 * a.info.area && -dv < 1.3 * a.info.area, `${mode}: volume ${dv.toFixed(1)} for ${a.info.area.toFixed(1)} mm2`);
    const p = a.r.mesh.positions; let inHole = 0, least = Infinity, top = 0;
    for (let i = 0; i < p.length; i += 3) { const d = Math.hypot(p[i], p[i + 1] - 30); if (p[i + 2] < -10) { least = Math.min(least, d); if (d < 5.97) inHole++; } top = Math.max(top, p[i + 1]); }
    ok(inHole === 0, `${mode}: nothing stands in the hole (nearest ${least.toFixed(3)} mm from its axis, ${inHole} corners inside)`);
    ok(top < 60 + 0.6, `${mode}: nothing runs off over the top rim (top ${top.toFixed(3)})`);
    const b = run({ mode, trim: true }, 8);
    ok(b.res.status === 'ok' && shape(b.r).ok && b.info.kept < a.info.kept, `${mode}: a 16 mm hole: the cut follows (${b.info?.kept})`);
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
