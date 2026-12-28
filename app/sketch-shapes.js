/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-shapes.js — 0.13 ORS4.22 (session part-13): more ways to draw the plain shapes of a PartCraft sketch. Pure geometry on
 * the sketch model of sketch.js (no DOM); the canvas steps are sketch-draw-shapes.js. Every shape is made of the entities the
 * sketch already has (points, lines, circles, arcs), so profiles, the solver, DXF, the mesh kernel and the Exact Solids add-on
 * take them as they take any other line or arc. Positions are 64-bit numbers throughout (memory numerical-accuracy).
 *
 *   addCenterRect(sk, c, corner)        rectangle from its centre and a corner (construction diagonal, centre at its midpoint)
 *   add3PointRect(sk, a, b, p)          rectangle at any angle: one side a→b, the opposite side through p
 *   addRoundedRect(sk, a, b, r)         corner-to-corner rectangle with four equal corner arcs of radius r
 *   circle2P(a, b) / circle3P(a, b, c)  { c, r } through two points (a diameter) or three points; null when they cannot
 *   tangentCircle(sk, picks)            { c, r } touching three lines / circles / arcs near where they were clicked
 *   polygonOnEdge(a, b, n)              { c, v } for TL.addPolygon: a regular n-gon whose first side is a→b (on its left)
 *   addPolygonAround(sk, c, m, n)       regular n-gon around a construction circle: m = the middle of one side
 *   slotOverall(a, b, w) / slotCentre(c, b)   centres for TL.addSlot from the two tips / from the middle and one centre
 *   addArcSlot(sk, c, s, e, w, ccw)     a slot bent along an arc about c from s to e (four arcs, tangent at their ends)
 *   addMidLine(sk, m, e)                a line from its middle point m to e (and as far the other way), midpoint relation
 *   chamferCorner(sk, pointId, d1, d2, firstLine?)   cut a corner of two lines: d1 along the first line, d2 along the other
 *   chamferAngle(sk, pointId, d, angleDeg, firstLine?)   the second distance from an angle (degrees) to the first line
 *   addXLine(sk, p, dir, opts)          an endless construction line through p (drawn to the edges of the view)
 *   bisector(sk, lineA, lineB, toward)  { p, dir } the bisector through the lines' crossing, on the side of `toward`
 *   tangentAt(sk, round, at)            { p, dir } the tangent of a circle or arc at the point nearest `at`
 */
import * as S from './sketch.js';
import * as TL from './sketch-tools.js';
import { solveSketch } from './solver.js';   // 0.16 MW.1251: Make level is tried on a copy first
import { reachOf } from './sketch-sizes.js';   // 0.16 MW.1251
import { t as tr } from './i18n.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (a) => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l] : null; };
const left = (u) => [-u[1], u[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const xy = (sk, v) => (typeof v === 'string' ? S.pointXY(sk, v) : v);
const tolOf = (sk) => 1e-9 * Math.max(1, S.extent(sk));
const err = (key) => new Error(tr('model.sketch_shapes.' + key));

/** Join four lines into a closed ring at their corners (line i's end = line i+1's start). */
function ring(sk, lines) {
  for (let i = 0; i < lines.length; i++) S.addConstraint(sk, 'coincident', [lines[i].p2, lines[(i + 1) % lines.length].p1]);
}

// ---------------------------------------------------------------- rectangles

export function addCenterRect(sk, c, corner) {
  const cx = xy(sk, c), k = xy(sk, corner);
  if (!(Math.abs(k[0] - cx[0]) > 0 && Math.abs(k[1] - cx[1]) > 0)) throw err('rect_size');
  const a = [2 * cx[0] - k[0], 2 * cx[1] - k[1]];
  const r = S.addRect(sk, a, k);
  const l0 = S.byId(sk, r.lines[0]), l2 = S.byId(sk, r.lines[2]);
  const diag = S.addLine(sk, l0.p1, l2.p1, { construction: true });
  const centre = S.addPoint(sk, cx[0], cx[1]);
  S.addConstraint(sk, 'midpoint', [centre, diag.id]);
  return { lines: r.lines, diagonal: diag.id, centre, made: [...r.lines, diag.id] };
}

export function add3PointRect(sk, a, b, p) {
  const A = xy(sk, a), B = xy(sk, b), Pp = xy(sk, p);
  const u = unit(sub(B, A));
  if (!u) throw err('rect_side');
  const n = left(u), h = dot(sub(Pp, A), n);
  if (!(Math.abs(h) > tolOf(sk))) throw err('rect_size');
  const C = add(B, mul(n, h)), D = add(A, mul(n, h));
  const pts = [A, B, C, D];
  const lines = pts.map((q, i) => S.addLine(sk, q, pts[(i + 1) % 4]));
  ring(sk, lines);
  S.addConstraint(sk, 'perpendicular', [lines[0].id, lines[1].id]);
  S.addConstraint(sk, 'parallel', [lines[0].id, lines[2].id]);
  S.addConstraint(sk, 'parallel', [lines[1].id, lines[3].id]);
  return { lines: lines.map((l) => l.id), corners: lines.map((l) => l.p1), made: lines.map((l) => l.id) };
}

export function addRoundedRect(sk, a, b, r) {
  const A = xy(sk, a), B = xy(sk, b);
  const w = Math.abs(B[0] - A[0]), h = Math.abs(B[1] - A[1]);
  if (!(w > 0 && h > 0)) throw err('rect_size');
  if (!(r > 0)) throw err('round_radius');
  if (!(2 * r < Math.min(w, h))) throw err('round_too_big');
  const rect = S.addRect(sk, A, B);
  const corners = rect.lines.map((id) => S.byId(sk, id).p1);
  const arcs = corners.map((pid) => S.filletCorner(sk, pid, r).arc);
  // one radius drives all four: the other three become Equal
  const radii = sk.constraints.filter((k) => k.type === 'radius' && arcs.includes(k.refs[0]));
  for (const k of radii.slice(1)) S.removeConstraints(sk, [k.id]);
  for (const id of arcs.slice(1)) S.addConstraint(sk, 'equal', [arcs[0], id]);
  return { lines: rect.lines, arcs, made: [...rect.lines, ...arcs] };
}

// ---------------------------------------------------------------- circles

export function circle2P(a, b) {
  const r = dist(a, b) / 2;
  return r > 0 ? { c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r } : null;
}

/** The circle through three points (null when they are in one line or two are the same). */
export function circle3P(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  const scale = Math.max(dist(a, b), dist(b, c), dist(a, c));
  if (!(scale > 0) || Math.abs(d) <= 1e-12 * scale * scale) return null;
  const a2 = a[0] * a[0] + a[1] * a[1], b2 = b[0] * b[0] + b[1] * b[1], c2 = c[0] * c[0] + c[1] * c[1];
  const ux = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const uy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [ux, uy], r: dist([ux, uy], a) };
}

/** What a tangent pick touches: { kind: 'L', a, u } (a line through a along u) or { kind: 'R', c, r } (a circle or arc's circle). */
function shapeOf(sk, id) {
  const e = S.byId(sk, id);
  if (!e) return null;
  if (e.type === 'line') { const a = S.pointXY(sk, e.p1), u = unit(sub(S.pointXY(sk, e.p2), a)); return u ? { kind: 'L', a, u } : null; }
  if (e.type === 'circle' || e.type === 'arc') return { kind: 'R', c: S.pointXY(sk, e.c), r: S.radiusOf(sk, e) };
  return null;
}

/** Where a circle (c, r) touches a shape: the foot on a line, the point on a circle along the centres' line. */
function touchPoint(sh, c, r) {
  if (sh.kind === 'L') { const t = dot(sub(c, sh.a), sh.u); return add(sh.a, mul(sh.u, t)); }
  const d = unit(sub(c, sh.c)) || [1, 0];
  return add(sh.c, mul(d, sh.r));
}

/**
 * A circle tangent to three picked lines / circles / arcs: picks = [{ id, at }] (at = where each was clicked). Every way of
 * touching (which side of each line, inside or outside each circle) is solved by Newton's method from the circle through the
 * three clicks, and the circle whose touching points are nearest the clicks wins. → { c, r } or null.
 */
export function tangentCircle(sk, picks) {
  if (picks.length !== 3) return null;
  const sh = picks.map((p) => shapeOf(sk, p.id));
  if (sh.some((s) => !s)) return null;
  const at = picks.map((p) => p.at);
  const scale = Math.max(1, ...at.map((p) => len(p)), ...sh.map((s) => (s.kind === 'R' ? s.r + len(s.c) : len(s.a))));
  const start = circle3P(at[0], at[1], at[2]) || { c: [(at[0][0] + at[1][0] + at[2][0]) / 3, (at[0][1] + at[1][1] + at[2][1]) / 3], r: scale / 4 };
  // residual of one shape for a sign s: line: signed distance − s·r; circle: |c − ci| − (ri + s·r) (s = +1 outside, −1 inside)
  const res = (s, k, x) => {
    const c = [x[0], x[1]], r = x[2];
    if (s.kind === 'L') { const n = left(s.u); return [dot(sub(c, s.a), n) - k * r, [n[0], n[1], -k]]; }
    const d = sub(c, s.c), l = len(d) || 1e-300;
    if (k > 0) return [l - (s.r + r), [d[0] / l, d[1] / l, -1]];
    return [l - Math.abs(s.r - r), [d[0] / l, d[1] / l, r > s.r ? -1 : 1]];   // inside: |ri − r| (the new circle may hold the old one)
  };
  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    const signs = [0, 1, 2].map((i) => ((mask >> i) & 1 ? 1 : -1));
    let x = [start.c[0], start.c[1], start.r];
    let okRun = false;
    for (let it = 0; it < 60; it++) {
      const rows = sh.map((s, i) => res(s, signs[i], x));
      const F = rows.map((r) => r[0]), J = rows.map((r) => r[1]);
      if (Math.max(...F.map(Math.abs)) <= 1e-12 * scale) { okRun = true; break; }
      const dx = solve3(J, F.map((f) => -f));
      if (!dx) break;
      let k = 1;
      const step = Math.max(Math.abs(dx[0]), Math.abs(dx[1]), Math.abs(dx[2]));
      if (step > scale) k = scale / step;   // keep a far jump from leaving the picture
      x = [x[0] + k * dx[0], x[1] + k * dx[1], x[2] + k * dx[2]];
    }
    if (!okRun || !(x[2] > 1e-9 * scale)) continue;
    const c = [x[0], x[1]], r = x[2];
    const score = sh.reduce((sum, s, i) => sum + dist(touchPoint(s, c, r), at[i]), 0);
    if (!best || score < best.score - 1e-12 * scale) best = { c, r, score };
  }
  return best ? { c: best.c, r: best.r } : null;
}

/** Solve a 3 × 3 system J x = b (Cramer; null when singular). */
function solve3(J, b) {
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(J);
  if (!(Math.abs(D) > 1e-300)) return null;
  return [0, 1, 2].map((k) => det(J.map((row, i) => row.map((v, j) => (j === k ? b[i] : v)))) / D);
}

/** Add a circle (c, r) and a tangent relation to each picked entity. */
export function addTangentCircle(sk, picks) {
  const g = tangentCircle(sk, picks);
  if (!g) throw err('tangent_none');
  const m = S.addCircle(sk, g.c, g.r);
  for (const p of picks) { try { S.addConstraint(sk, 'tangent', [p.id, m.id]); } catch { /* the geometry holds it */ } }
  return { circle: m.id, c: g.c, r: g.r, made: [m.id] };
}

// ---------------------------------------------------------------- polygons

/** Centre and first corner of a regular n-gon whose first side runs a → b, the polygon on the left of that side. */
export function polygonOnEdge(a, b, n) {
  const s = dist(a, b), u = unit(sub(b, a));
  if (!u || !Number.isInteger(n) || n < 3) return null;
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], apothem = s / 2 / Math.tan(Math.PI / n);
  return { c: add(mid, mul(left(u), apothem)), v: a };
}

export function addPolygonOnEdge(sk, a, b, n) {
  const g = polygonOnEdge(xy(sk, a), xy(sk, b), n);
  if (!g) throw err('polygon_side');
  return TL.addPolygon(sk, g.c, g.v, n);
}

/**
 * Regular n-gon around a construction circle of centre c: m = the middle of one side (the circle's radius = |m − c|). Built as
 * the inscribed polygon of TL.addPolygon (corners on an outer construction circle, equal sides) plus the inner circle,
 * concentric and tangent to the first side: equal sides around a circle alone would let an even polygon lean (a rhombus).
 */
export function addPolygonAround(sk, c, m, n) {
  if (!Number.isInteger(n) || n < 3 || n > 64) throw new Error(tr('model.sketch_tools.polygon_sides'));
  const C = xy(sk, c), M = xy(sk, m), ap = dist(C, M);
  if (!(ap > 0)) throw new Error(tr('model.sketch_tools.polygon_size'));
  const R = ap / Math.cos(Math.PI / n), a0 = Math.atan2(M[1] - C[1], M[0] - C[0]) - Math.PI / n;
  const r = TL.addPolygon(sk, C, [C[0] + R * Math.cos(a0), C[1] + R * Math.sin(a0)], n);
  const inner = S.addCircle(sk, C, ap, { construction: true });
  S.addConstraint(sk, 'concentric', [r.circle, inner.id]);
  S.addConstraint(sk, 'tangent', [r.lines[0], inner.id]);
  return { circle: inner.id, outer: r.circle, lines: r.lines, made: [inner.id, ...r.made] };
}

// ---------------------------------------------------------------- slots

/** The two centres of a slot whose tips are a and b (overall length |ab|), width w. */
export function slotOverall(a, b, w) {
  const l = dist(a, b), u = unit(sub(b, a));
  if (!u || !(w > 0) || !(l > w)) return null;
  return [add(a, mul(u, w / 2)), add(b, mul(u, -w / 2))];
}

/** The two centres of a slot from its middle c and one centre b. */
export const slotCentre = (c, b) => [[2 * c[0] - b[0], 2 * c[1] - b[1]], b];

export function addSlotOverall(sk, a, b, w) {
  const cs = slotOverall(xy(sk, a), xy(sk, b), w);
  if (!cs) throw err('slot_overall');
  return TL.addSlot(sk, cs[0], cs[1], w);
}

/** A straight slot drawn from its middle: the centres' construction line carries the middle point (midpoint relation). */
export function addSlotFromCentre(sk, c, b, w) {
  const [A, B] = slotCentre(xy(sk, c), xy(sk, b));
  const r = TL.addSlot(sk, A, B, w);
  const axis = S.addLine(sk, r.centres[0], r.centres[1], { construction: true });
  const mid = S.addPoint(sk, ...xy(sk, c));
  S.addConstraint(sk, 'midpoint', [mid, axis.id]);
  return { ...r, axis: axis.id, middle: mid, made: [...r.made, axis.id] };
}

/**
 * A slot bent along an arc: centre c, the slot's middle line from s to e (counter-clockwise, or clockwise when ccw is false),
 * width w. Two concentric arcs and two half-circle ends, each end tangent to both long sides at the points they share.
 */
export function addArcSlot(sk, c, s, e, w, ccw = true) {
  const C = xy(sk, c), Sx = xy(sk, s), Ex = xy(sk, e);
  const R = dist(C, Sx);
  if (!(R > 0) || !(dist(C, Ex) > 0)) throw err('slot_arc');
  if (!(w > 0) || !(w / 2 < R)) throw err('slot_arc_width');
  let t0 = Math.atan2(Sx[1] - C[1], Sx[0] - C[0]), t1 = Math.atan2(Ex[1] - C[1], Ex[0] - C[0]);
  if (!ccw) [t0, t1] = [t1, t0];
  let sweep = t1 - t0;
  while (sweep <= 0) sweep += 2 * Math.PI;
  while (sweep > 2 * Math.PI) sweep -= 2 * Math.PI;
  if (sweep * R <= 1e-9 * Math.max(1, R) || sweep >= 2 * Math.PI - 1e-9) throw err('slot_arc');
  // the ends' half circles must not meet across the slot
  if (2 * R * Math.sin(sweep / 2) <= w) throw err('slot_arc_short');
  const at = (r, t) => [C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)];
  const ro = R + w / 2, ri = R - w / 2;
  const cid = S.addPoint(sk, ...C);
  const os = S.addPoint(sk, ...at(ro, t0)), oe = S.addPoint(sk, ...at(ro, t0 + sweep));
  const is = S.addPoint(sk, ...at(ri, t0)), ie = S.addPoint(sk, ...at(ri, t0 + sweep));
  const cs = S.addPoint(sk, ...at(R, t0)), ce = S.addPoint(sk, ...at(R, t0 + sweep));
  const nid = (k) => k + (sk.seq++);
  const outer = { id: nid('a'), type: 'arc', c: cid, s: os, e: oe };
  const inner = { id: nid('a'), type: 'arc', c: cid, s: is, e: ie };
  const capS = { id: nid('a'), type: 'arc', c: cs, s: is, e: os };   // bulges back against the slot's direction
  const capE = { id: nid('a'), type: 'arc', c: ce, s: oe, e: ie };
  sk.entities.push(outer, inner, capS, capE);
  for (const [cap, side] of [[capS, outer], [capS, inner], [capE, outer], [capE, inner]]) S.addConstraint(sk, 'tangent', [cap.id, side.id]);
  return { made: [outer.id, inner.id, capS.id, capE.id], centre: cid, arcs: [outer.id, inner.id], caps: [capS.id, capE.id], ends: [cs, ce] };
}

// ---------------------------------------------------------------- midpoint line

export function addMidLine(sk, m, e) {
  const M = xy(sk, m), E = xy(sk, e);
  if (!(dist(M, E) > 0)) throw err('line_short');
  const l = S.addLine(sk, [2 * M[0] - E[0], 2 * M[1] - E[1]], E);
  const mid = S.addPoint(sk, ...M);
  S.addConstraint(sk, 'midpoint', [mid, l.id]);
  return { id: l.id, p1: l.p1, p2: l.p2, middle: mid, made: [l.id] };
}

// ---------------------------------------------------------------- chamfer

/** The two lines that end at the corner point, each with the end at the corner (`mine`) and the far end (`other`). */
export function cornerLines(sk, pointId) {
  const at = S.pointXY(sk, pointId);
  if (!at) return [];
  const tol = 1e-6 * Math.max(1, S.extent(sk));
  const ends = [];
  for (const e of sk.entities) {
    if (e.type !== 'line' || e.construction) continue;
    for (const [mine, other] of [[e.p1, e.p2], [e.p2, e.p1]]) if (dist(S.pointXY(sk, mine), at) <= tol) ends.push({ line: e, mine, other });
  }
  return ends.length === 2 && ends[0].line !== ends[1].line ? ends : [];
}

/** The corner's angle between its two lines (radians, 0..π). */
export function cornerAngle(sk, pointId) {
  const ends = cornerLines(sk, pointId);
  if (!ends.length) return null;
  const P = S.pointXY(sk, pointId);
  const u1 = unit(sub(S.pointXY(sk, ends[0].other), P)), u2 = unit(sub(S.pointXY(sk, ends[1].other), P));
  return u1 && u2 ? Math.acos(Math.max(-1, Math.min(1, dot(u1, u2)))) : null;
}

/** Cut a corner of two lines with a straight line: d1 along the first line (`firstLine` id, else the first found), d2 along the other. */
export function chamferCorner(sk, pointId, d1, d2, firstLine = null) {
  if (!(d1 > 0) || !(d2 > 0)) throw err('chamfer_size');
  let ends = cornerLines(sk, pointId);
  if (!ends.length) throw new Error(tr('model.sketch.fillet_two_lines'));
  if (firstLine && ends[1].line.id === firstLine) ends = [ends[1], ends[0]];
  const P = S.pointXY(sk, pointId), [A, B] = ends;
  const fa = S.pointXY(sk, A.other), fb = S.pointXY(sk, B.other);
  const la = dist(fa, P), lb = dist(fb, P);
  const u1 = unit(sub(fa, P)), u2 = unit(sub(fb, P));
  if (!u1 || !u2 || Math.abs(cross(u1, u2)) < 1e-9) throw new Error(tr('model.sketch.fillet_in_line'));
  const tol = tolOf(sk);
  if (d1 >= la - tol || d2 >= lb - tol) throw err('chamfer_too_big');
  const t1 = add(P, mul(u1, d1)), t2 = add(P, mul(u2, d2));
  let ida = A.mine, idb = B.mine;
  if (ida === idb) { idb = S.addPoint(sk, P[0], P[1]); const l = B.line; if (l.p1 === ida) l.p1 = idb; else l.p2 = idb; }
  const removed = sk.constraints.filter((k) => k.refs.includes(ida) || k.refs.includes(idb));
  S.removeConstraints(sk, removed.map((k) => k.id));
  const pa = S.byId(sk, ida), pb = S.byId(sk, idb);
  pa.x = t1[0]; pa.y = t1[1]; pb.x = t2[0]; pb.y = t2[1];
  const cut = { id: 'l' + (sk.seq++), type: 'line', p1: ida, p2: idb };
  sk.entities.push(cut);
  return { line: cut.id, removed: removed.length, made: [cut.id], d1, d2 };
}

/** Second distance of a chamfer d along the first line at `angleDeg` to it (sine rule in the corner's triangle). */
export function chamferSecond(sk, pointId, d, angleDeg) {
  const th = cornerAngle(sk, pointId), al = angleDeg * Math.PI / 180;
  if (th === null) throw new Error(tr('model.sketch.fillet_two_lines'));
  const rest = Math.PI - al - th;
  if (!(al > 0) || !(rest > 1e-9)) throw err('chamfer_angle');
  return d * Math.sin(al) / Math.sin(rest);
}

export function chamferAngle(sk, pointId, d, angleDeg, firstLine = null) {
  let ends = cornerLines(sk, pointId);
  if (firstLine && ends.length && ends[1].line.id === firstLine) ends = [ends[1], ends[0]];
  return chamferCorner(sk, pointId, d, chamferSecond(sk, pointId, d, angleDeg), ends[0]?.line.id || null);
}

// ---------------------------------------------------------------- endless construction lines

/** How long the stored part of an endless line is: its second point only gives the direction. */
export const xlineLength = (sk) => Math.max(10, S.extent(sk) / 4);

/** An endless construction line through p (a position or a point id) along dir. */
export function addXLine(sk, p, dir) {
  const u = unit(dir);
  if (!u) throw err('xline_dir');
  const P = xy(sk, p), L = xlineLength(sk);
  const l = S.addLine(sk, p, add(P, mul(u, L)), { construction: true });
  S.byId(sk, l.id).endless = true;
  return { ...l, made: [l.id] };
}

/** The bisector of two lines that cross: through the crossing, the half pointing toward `toward`. */
export function bisector(sk, lineA, lineB, toward) {
  const a = shapeOf(sk, lineA), b = shapeOf(sk, lineB);
  if (!a || !b || a.kind !== 'L' || b.kind !== 'L') return null;
  const den = cross(a.u, b.u);
  if (Math.abs(den) < 1e-12) return null;
  const tA = cross(sub(b.a, a.a), b.u) / den;
  const X = add(a.a, mul(a.u, tA));
  const sum = unit(add(a.u, b.u)), diff = unit(sub(a.u, b.u));
  const want = toward ? unit(sub(toward, X)) : null;
  const pick = !want || !diff ? sum : !sum ? diff : Math.abs(dot(sum, want)) >= Math.abs(dot(diff, want)) ? sum : diff;
  return { p: X, dir: pick };
}

/** The tangent of a circle or arc at the point nearest `at`. */
export function tangentAt(sk, round, at) {
  const sh = shapeOf(sk, round);
  if (!sh || sh.kind !== 'R') return null;
  const d = unit(sub(at, sh.c));
  if (!d) return null;
  return { p: add(sh.c, mul(d, sh.r)), dir: left(d) };
}

/** Clip an endless line through a, b (any two of its points) to the box [x0, y0, x1, y1]; null when it misses. */
export function clipEndless(a, b, box) {
  const u = unit(sub(b, a));
  if (!u) return null;
  let lo = -Infinity, hi = Infinity;
  for (const [k, mn, mx] of [[0, box[0], box[2]], [1, box[1], box[3]]]) {
    if (Math.abs(u[k]) < 1e-15) { if (a[k] < mn || a[k] > mx) return null; continue; }
    let t0 = (mn - a[k]) / u[k], t1 = (mx - a[k]) / u[k];
    if (t0 > t1) [t0, t1] = [t1, t0];
    lo = Math.max(lo, t0); hi = Math.min(hi, t1);
  }
  return lo <= hi ? [add(a, mul(u, lo)), add(a, mul(u, hi))] : null;
}

// ---------------------------------------------------------------- 0.16 MW.1251: an ellipse from its box; a rectangle free to turn

/** The ellipse that fills the box with opposite corners a and b: { c, m, r }, m the major axis end on the longer side. */
export function ellipseBox(a, b) {
  const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), tiny = 1e-9 * Math.max(1, w, h);
  if (!(w > tiny && h > tiny)) throw err('ellipse_box');
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return w >= h ? { c, m: [c[0] + w / 2, c[1]], r: h / 2 } : { c, m: [c[0], c[1] + h / 2], r: w / 2 };
}

/**
 * The four lines that close with square corners, one of which is (or ends at) one of `ids`: [line, line, line, line] in order
 * round the rectangle, or null. A rectangle is known by its shape, so one drawn any way is found.
 */
export function findRect(sk, ids) {
  const lines = sk.entities.filter((e) => e.type === 'line' && !e.endless && !e.derived);
  const reach = new Map();
  const near = (p) => reach.get(p) || reach.set(p, reachOf(sk, [p])).get(p);
  const dir = (l) => { const a = xy(sk, l.p1), b = xy(sk, l.p2); return unit(sub(b, a)); };
  const square = (a, b) => { const u = dir(a), v = dir(b); return !!u && !!v && Math.abs(dot(u, v)) < 2e-3; };
  const picked = new Set(ids);
  const starts = lines.filter((l) => picked.has(l.id));
  starts.push(...lines.filter((l) => !picked.has(l.id) && (picked.has(l.p1) || picked.has(l.p2))));
  for (const first of starts) {
    const walk = (path, end) => {
      const last = path[path.length - 1], at = near(end);
      if (path.length === 4) return at.has(first.p1) && square(last, first) ? path : null;
      for (const l of lines) {
        if (path.includes(l) || !!l.construction !== !!first.construction || !square(last, l)) continue;
        const other = at.has(l.p1) ? l.p2 : at.has(l.p2) ? l.p1 : null;
        const got = other !== null ? walk([...path, l], other) : null;
        if (got) return got;
      }
      return null;
    };
    const got = walk([first], first.p2);
    if (got) return got.map((l) => l.id);
  }
  return null;
}

/** The Horizontal / Vertical, or Perpendicular / Parallel, relations among the rectangle's own sides and corners. */
function rectOwn(sk, lines, types) {
  const own = new Set(lines);
  for (const id of lines) { const l = S.byId(sk, id); for (const p of reachOf(sk, [l.p1, l.p2])) own.add(p); }
  return sk.constraints.filter((c) => types.includes(c.type) && c.refs.every((r) => own.has(r)));
}

/** The rectangle at `ids` and which of the two it can become: { lines, level } (level: held by Horizontal / Vertical), or null. */
export function rectState(sk, ids) {
  const lines = findRect(sk, ids);
  return lines ? { lines, level: rectOwn(sk, lines, ['horizontal', 'vertical']).length > 0 } : null;
}

/**
 * mode 'free': the rectangle at `ids` loses its Horizontal and Vertical relations and gets one Perpendicular and two
 * Parallels (five degrees of freedom: place, turn, width, height; a level one has four). mode 'level': back again, turned to
 * the nearer level. Throws in words, changing nothing, when there is no rectangle or when something on it would fight.
 */
export function rectRelations(sk, ids, mode) {
  const lines = findRect(sk, ids);
  if (!lines) throw err('not_rect');
  const add = (s, type, refs) => S.addConstraint(s, type, refs).id;
  if (mode === 'free') {
    S.removeConstraints(sk, rectOwn(sk, lines, ['horizontal', 'vertical', 'perpendicular', 'parallel']).map((c) => c.id));
    return { lines, constraints: [add(sk, 'perpendicular', [lines[0], lines[1]]), add(sk, 'parallel', [lines[0], lines[2]]), add(sk, 'parallel', [lines[1], lines[3]])] };
  }
  const l0 = S.byId(sk, lines[0]), a = xy(sk, l0.p1), b = xy(sk, l0.p2);
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]), q = Math.round(angle / (Math.PI / 2)), turn = angle - q * Math.PI / 2;
  const flat = q % 2 === 0;   // lines[0] ends up horizontal
  const level = (s) => {
    S.removeConstraints(s, rectOwn(s, lines, ['horizontal', 'vertical', 'perpendicular', 'parallel']).map((c) => c.id));
    const corners = new Set();
    for (const id of lines) { const l = S.byId(s, id); for (const p of reachOf(s, [l.p1, l.p2])) if (p !== S.ORIGIN) corners.add(p); }
    const at = lines.map((id) => S.pointXY(s, S.byId(s, id).p1));
    const c = [at.reduce((v, p) => v + p[0], 0) / 4, at.reduce((v, p) => v + p[1], 0) / 4];
    const cos = Math.cos(-turn), sin = Math.sin(-turn);
    for (const id of corners) {
      const e = S.byId(s, id);
      if (e?.type !== 'point') continue;
      const dx = e.x - c[0], dy = e.y - c[1];
      e.x = c[0] + dx * cos - dy * sin; e.y = c[1] + dx * sin + dy * cos;
    }
    return lines.map((id, i) => add(s, (i % 2 === 0) === flat ? 'horizontal' : 'vertical', [id]));
  };
  const trial = S.clone(sk), before = solveSketch(S.clone(sk));
  const made = level(trial), res = solveSketch(trial);
  const had = new Set([...before.conflicts, ...before.redundant]);
  const newBad = [...res.conflicts, ...res.redundant].filter((id) => !had.has(id));
  if (!res.ok || newBad.length) {
    const own = new Set(lines);
    for (const id of lines) { const l = S.byId(sk, id); own.add(l.p1); own.add(l.p2); }
    const there = (c) => c.refs.some((r) => own.has(r)) && !made.includes(c.id);
    let fight = sk.constraints.filter((c) => newBad.includes(c.id) && !made.includes(c.id));
    if (!fight.length) fight = sk.constraints.filter((c) => there(c) && ['angle', 'hdistance', 'vdistance', 'fix'].includes(c.type));
    if (!fight.length) fight = sk.constraints.filter((c) => there(c) && S.CONSTRAINTS[c.type].dim);
    const list = fight.slice(0, 4).map((c) => S.describe(c, (v) => String(Math.round(v * 1000) / 1000))).join(', ');
    throw new Error(tr(list ? 'model.sketch_shapes.level_fights' : 'model.sketch_shapes.level_cannot', { list }));
  }
  return { lines, constraints: level(sk), turned: Math.abs(turn) * 180 / Math.PI };
}
