#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sketch-merge-fit.mjs — 0.16 MW.1497: Merge regions (sketch-merge.js) and Fit to lines and arcs (sketch-fit.js).
 *   timeout 120 node tools/partcraft-test/test-sketch-merge-fit.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.resolve(HERE, '../../public_html/assets/apps/partcraft/dev') + '/';
const S = await import(DEV + 'sketch.js');
const M = await import(DEV + 'sketch-merge.js');
const F = await import(DEV + 'sketch-fit.js');
const { solveSketch } = await import(DEV + 'solver.js');

let n = 0, bad = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log('FAIL ' + what); } };
const why = (fn) => { try { fn(); return ''; } catch (e) { return e.message; } };
const near = (a, b, rel = 1e-4) => Math.abs(a - b) <= rel * Math.abs(b);
const areas = (sk) => { const p = S.profile(sk, 2000); return p.error ? [] : p.loops.map((l) => Math.abs(S.loopArea(l))).sort((a, b) => b - a); };
const curves = (sk) => sk.entities.filter((e) => e.type !== 'point');
const clean = (sk) => { const r = solveSketch(sk); return r.ok && !r.conflicts.length; };
const poly = (sk, P, closed) => {
  const L = [];
  for (let i = 0; i < P.length - (closed ? 0 : 1); i++) L.push(S.addLine(sk, i ? L[i - 1].p2 : P[0], P[(i + 1) % P.length]));
  if (closed) S.addConstraint(sk, 'coincident', [L.at(-1).p2, L[0].p1]);
  return L;
};

{ // the acceptance sketch: two overlapping rectangles and a circle over an edge of one
  const sk = S.newSketch();
  S.addRect(sk, [0, 0], [40, 20]); S.addRect(sk, [30, 10], [60, 30]); S.addCircle(sk, [0, 10], 5);
  const before = JSON.stringify(sk);
  const r = M.mergeRegions(sk);
  const a = areas(sk);
  ok(a.length === 1 && near(a[0], 800 + 600 - 100 + Math.PI * 25 / 2), 'one outline with the union area (' + a + ')');
  ok(curves(sk).filter((e) => e.type === 'arc').length === 1 && !curves(sk).some((e) => e.type === 'circle'), 'the circle is now an arc');
  ok(clean(sk), 'solves');
  ok(r.cut === 6 && r.outlines === 3, 'counts ' + r.cut + '/' + r.outlines);
  const old = JSON.parse(before);
  ok(curves(sk).filter((e) => curves(old).some((o) => o.id === e.id)).length >= 8, 'cut curves keep their ids');
}
{ // side by side with a shared edge, a hole inside stays
  const sk = S.newSketch();
  S.addRect(sk, [0, 0], [40, 20]); S.addCircle(sk, [10, 10], 3); S.addRect(sk, [40, 0], [50, 20]);
  M.mergeRegions(sk);
  const a = areas(sk);
  ok(a.length === 2 && near(a[0], 1000) && near(a[1], 9 * Math.PI), 'shared edge gone, hole kept (' + a + ')');
}
{ // a circle wholly covered by the second outline goes; an enclosed gap between outlines is kept as a hole
  const sk = S.newSketch();
  S.addRect(sk, [0, 0], [30, 5]); S.addRect(sk, [0, 25], [30, 30]); S.addRect(sk, [0, 0], [5, 30]); S.addRect(sk, [25, 0], [30, 30]);
  M.mergeRegions(sk);
  const a = areas(sk);
  ok(a.length === 2 && near(a[0], 900) && near(a[1], 400), 'a frame of four bars (' + a + ')');
}
{ // circle and circle
  const sk = S.newSketch();
  S.addCircle(sk, [0, 0], 10); S.addCircle(sk, [10, 0], 10);
  M.mergeRegions(sk);
  const lens = 2 * 100 * Math.acos(0.5) - 5 * Math.sqrt(300);
  ok(curves(sk).length === 2 && near(areas(sk)[0], 200 * Math.PI - lens), 'two arcs round the union (' + areas(sk) + ')');
}
{ // refusals
  const sk = S.newSketch();
  S.addRect(sk, [0, 0], [10, 10]); S.addRect(sk, [20, 0], [30, 10]);
  ok(why(() => M.mergeRegions(sk)) !== '', 'apart: nothing to merge');
  const one = S.newSketch(); S.addRect(one, [0, 0], [10, 10]);
  ok(why(() => M.mergeRegions(one)) !== '', 'one outline');
  const two = S.newSketch(); const a = S.addCircle(two, [0, 0], 5); S.addCircle(two, [5, 0], 5);
  const msg = why(() => M.mergeRegions(two, { locked: new Set([a.id]) }));
  ok(/doubles.locked|something else uses/.test(msg) && curves(two).every((e) => e.type === 'circle'), 'a curve used elsewhere stops it: ' + msg);
}
{ // only the picked outlines
  const sk = S.newSketch();
  const a = S.addCircle(sk, [0, 0], 5), b = S.addCircle(sk, [5, 0], 5); S.addCircle(sk, [40, 0], 5);
  M.mergeRegions(sk, { ids: [a.id, b.id] });
  ok(curves(sk).length === 3 && curves(sk).filter((e) => e.type === 'circle').length === 1, 'the third is left');
}

const fit = (sk, ids, tol = 0.01, opts) => { const p = F.plan(sk, ids, tol, opts); return { p, r: F.apply(sk, p) }; };
{ // 72 short lines → one circle
  const sk = S.newSketch(), L = poly(sk, Array.from({ length: 72 }, (_, i) => [10 * Math.cos(2 * Math.PI * i / 72), 10 * Math.sin(2 * Math.PI * i / 72)]), true);
  const { r } = fit(sk, [L[0].id]);
  ok(r.from === 72 && r.to === 1 && curves(sk)[0].type === 'circle' && r.far < 0.01, 'circle, far ' + r.far);
  ok(near(curves(sk)[0].r, 10, 1e-3) && clean(sk), 'radius');
}
{ // a slot of 40 pieces → 2 lines and 2 arcs
  const sk = S.newSketch(), P = [], R = 1.5;
  for (let i = 0; i < 6; i++) P.push([i * 8 / 6, -R]);
  for (let i = 0; i < 14; i++) { const a = -Math.PI / 2 + Math.PI * i / 14; P.push([8 + R * Math.cos(a), R * Math.sin(a)]); }
  for (let i = 0; i < 6; i++) P.push([8 - i * 8 / 6, R]);
  for (let i = 0; i < 14; i++) { const a = Math.PI / 2 + Math.PI * i / 14; P.push([R * Math.cos(a), R * Math.sin(a)]); }
  const L = poly(sk, P, true);
  ok(L.length === 40, '40 pieces');
  const { r } = fit(sk, [L[3].id]);
  const types = curves(sk).map((e) => e.type).sort().join(' ');
  ok(types === 'arc arc line line' && r.far < 0.01, types + ', far ' + r.far);
  ok(near(areas(sk)[0], 8 * 3 + Math.PI * R * R, 2e-3) && clean(sk), 'closed, area ' + areas(sk));
}
{ // a spline, open: arcs within the distance, the ends stay
  const sk = S.newSketch(), sp = S.addSpline(sk, [[0, 0], [10, 6], [20, -2], [30, 4]]);
  const { r } = fit(sk, [sp.id]);
  ok(r.to > 1 && r.far <= 0.01 && curves(sk).every((e) => e.type === 'arc' || e.type === 'line'), 'spline → ' + r.to + ', far ' + r.far);
  const ends = curves(sk).flatMap((e) => S.endsOf(e).map((p) => S.pointXY(sk, p)));
  ok(ends.some((p) => Math.hypot(...p) < 1e-9) && ends.some((p) => Math.hypot(p[0] - 30, p[1] - 4) < 1e-9) && clean(sk), 'ends did not move');
}
{ // closed spline stays closed
  const sk = S.newSketch(), sp = S.addSpline(sk, [[10, 0], [0, 7], [-10, 0], [0, -7]], { closed: true });
  const { r } = fit(sk, [sp.id], 0.05);
  ok(r.far <= 0.05 && areas(sk).length === 1 && clean(sk), 'closed → ' + r.to + ', far ' + r.far);
}
{ // corners stay; straight runs join into one line each; a second run changes nothing
  const sk = S.newSketch(), L = poly(sk, [[0, 0], [10, 0], [20, 0], [20, 5], [20, 10]], false);
  const { r } = fit(sk, [L[0].id]);
  ok(r.from === 4 && r.to === 2 && r.far < 1e-9, 'two lines');
  const again = F.plan(sk, [curves(sk)[0].id], 0.01);
  ok(!again.chains.length && again.from === again.to, 'nothing left to gain');
}
{ // exact tangent line and arc are left alone
  const sk = S.newSketch(), a = S.addLine(sk, [0, 0], [10, 0]);
  S.addArc(sk, [10, 5], a.p2, [10, 10]);
  ok(!F.plan(sk, [a.id], 0.01).chains.length, 'already minimal');
}
{ // used elsewhere: one for many is refused, naming them; caps and bad input
  const sk = S.newSketch(), L = poly(sk, [[0, 0], [10, 0], [20, 0]], false);
  let held = null;
  try { F.plan(sk, [L[0].id], 0.01, { locked: new Set([L[1].id]) }); } catch (e) { held = e.ids; }
  ok(held?.length === 1 && held[0] === L[1].id, 'refused, saying which: ' + held);
  ok(why(() => F.plan(sk, [L[0].id], 0)) !== '', 'zero distance');
  ok(why(() => F.plan(sk, [], 0.01)) !== '', 'nothing picked');
  const p = F.plan(sk, [L[0].id], 0.01);
  S.byId(sk, L[0].p1).y = 1;
  ok(why(() => F.apply(sk, p)) !== '', 'changed since the preview');
}
console.log(`sketch merge and fit: ${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
