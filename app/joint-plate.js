/* SPDX-License-Identifier: Apache-2.0 */
/**
 * joint-plate.js — joint plates of a Structural member (MW.1743; DOM-free, no words: reasons are codes the page words).
 * weldment.js's memberTools calls jointPlates() once the members are laid out.
 *
 * A joint is a point where three or more member ends meet, or where a member ends on another that runs through it.
 *   feature.jointPlates = { t, reach, margin, radius, side: 'mid'|'plus'|'minus', all, over: { '<node key>': { on, t, reach, margin } } }
 *   all: every joint gets a plate unless its `over.on` is false; otherwise only the joints with `over.on` true.
 * Each member at a joint is covered for `reach` from the joint (less where the member stops sooner), as wide as its section
 * across the plate's plane plus `margin` on each side. The pieces are one outline; `radius` rounds its corners, and must
 * be no more than half the narrowest of those strips, half the reach and half the longest strip of a joint, over every plate.
 * The plate lies on the middle of the members or against one of their faces; 'plus' is the face toward the positive direction
 * of the axis the plane faces most.
 *
 * jointPlates(c) → { tools, info: { joints: [{ key, members, on }], items: [{ key, members, t, radius, w, h, area, shape }],
 *   skipped: [{ key, members, why }], overlaps: [[members, members]] } }
 *   why: 'line' (the members are all in one line) | 'flat' (they are not in one plane) | 'apart' (the outline would be in pieces)
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { nodeKey } from './slot-frame.js';

export const JOINT_SIDES = ['mid', 'plus', 'minus'];
export const MAX_JOINT_OVERRIDES = 2000;
export const JOINT_DEFAULTS = () => ({ t: 8, reach: 120, margin: 10, radius: 0, side: 'mid', all: true });

const FLAT = 1e-4;   // radians: how far a member may lean out of the joint's plane

/** The joints of the laid-out members: [{ key, P, first: { i, e }, arms: [{ m, dir, length }], members: [index…] }] */
export function findJoints(mem, nodes, tol) {
  const out = [];
  for (const nd of nodes) {
    const ending = new Set(nd.ends.map((x) => x.m));
    const through = mem.filter((o) => {
      if (ending.has(o)) return false;
      const s = V.dot(V.sub(nd.P, o.a), o.d);
      return s > tol && s < o.L - tol && V.len(V.sub(V.add(o.a, V.mul(o.d, s)), nd.P)) <= tol;
    });
    if (nd.ends.length < 3 && !through.length) continue;
    const arms = nd.ends.map(({ m, e }) => ({ m, dir: e === 0 ? m.d : V.mul(m.d, -1), length: m.L }));
    for (const o of through) {
      const s = V.dot(V.sub(nd.P, o.a), o.d);
      arms.push({ m: o, dir: o.d, length: o.L - s }, { m: o, dir: V.mul(o.d, -1), length: s });
    }
    out.push({ key: nodeKey(nd.P), P: nd.P, first: { i: nd.ends[0].m.i, e: nd.ends[0].e }, arms, members: [...new Set(arms.map((a) => a.m.i))].sort((a, b) => a - b) });
  }
  return out;
}

/** The unit normal of the plane the arms lie in, turned toward the positive side of its largest axis; or why there is none. */
export function armPlane(arms) {
  let N = null, best = 1e-6;
  for (const a of arms) for (const b of arms) {
    const c = V.cross(a.dir, b.dir), l = V.len(c);
    if (l > best) { best = l; N = V.mul(c, 1 / l); }
  }
  if (!N) return { why: 'line' };
  if (arms.some((a) => Math.abs(V.dot(a.dir, N)) > FLAT)) return { why: 'flat' };
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(N[i]) > Math.abs(N[m]) + 1e-9 ? i : m), 0);
  return { N: N[k] < 0 ? V.mul(N, -1) : N };
}

const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
const areaOf = (loop) => loop.reduce((s, p, i) => s + cross2(p, loop[(i + 1) % loop.length]), 0) / 2;

/**
 * The counter-clockwise polygons whose union is the plate's outline, in the joint's plane with the joint at (0, 0).
 * arms: [{ d: [x, y] unit, lo, hi (the section across the arm, left positive, margin included), r (how far it reaches) }]
 */
export function outlinePolygons(arms) {
  const polys = [];
  const at = (a, s, q) => [a.d[0] * s - a.d[1] * q, a.d[1] * s + a.d[0] * q];   // s along the arm, q to its left
  for (const a of arms) polys.push([at(a, 0, a.lo), at(a, a.r, a.lo), at(a, a.r, a.hi), at(a, 0, a.hi)]);
  // where the next arm round the joint is more than half a turn on, carry both edges back until they meet
  const round = [...arms].sort((a, b) => Math.atan2(a.d[1], a.d[0]) - Math.atan2(b.d[1], b.d[0]));
  round.forEach((a, i) => {
    const b = round[(i + 1) % round.length];
    let gap = Math.atan2(b.d[1], b.d[0]) - Math.atan2(a.d[1], a.d[0]);
    if (i === round.length - 1) gap += 2 * Math.PI;
    if (!(gap > Math.PI + 1e-6)) return;
    const P = at(a, 0, a.hi), Q = at(b, 0, b.lo), det = cross2(a.d, b.d);
    const s = Math.abs(det) > 1e-9 ? cross2([Q[0] - P[0], Q[1] - P[1]], b.d) / det : NaN;
    const X = [P[0] + s * a.d[0], P[1] + s * a.d[1]];
    const limit = 3 * Math.max(a.hi, -b.lo);
    polys.push(Math.hypot(X[0], X[1]) <= limit ? [[0, 0], P, X, Q] : [[0, 0], P, Q]);   // a very long point is cut off straight
  });
  return polys.filter((p) => areaOf(p) > 1e-9);
}

/** The smallest rectangle round the outline (one of its sides lies along a side of the outline's hull): [longer, shorter]. */
export function smallestRect(loop) {
  const pts = [...loop].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const h = [];
    for (const p of list) {
      while (h.length > 1 && cross2([h[h.length - 1][0] - h[h.length - 2][0], h[h.length - 1][1] - h[h.length - 2][1]], [p[0] - h[h.length - 2][0], p[1] - h[h.length - 2][1]]) <= 0) h.pop();
      h.push(p);
    }
    return h.slice(0, -1);
  };
  const hull = [...half(pts), ...half([...pts].reverse())];
  let best = null;
  hull.forEach((p, i) => {
    const q = hull[(i + 1) % hull.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 1e-6) return;
    const x = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    const us = hull.map((h) => h[0] * x[0] + h[1] * x[1]), vs = hull.map((h) => h[1] * x[0] - h[0] * x[1]);
    const w = Math.max(...us) - Math.min(...us), v = Math.max(...vs) - Math.min(...vs);
    if (!best || w * v < best[0] * best[1] - 1e-6) best = [w, v];
  });
  return best ? [Math.max(...best), Math.min(...best)] : [0, 0];
}

/**
 * An outline whatever way it lies: how far each corner is from the middle of its area, sorted. The union can leave edges a
 * hundred-millionth long, so points closer than 0.01 mm are one, and a corner is more than 0.01 mm off its neighbours' line.
 */
function cornerDistances(loop) {
  const apart = loop.filter((p, i) => { const q = loop[(i + 1) % loop.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.01; });
  const pts = apart.filter((p, i) => {
    const a = apart[(i + apart.length - 1) % apart.length], b = apart[(i + 1) % apart.length];
    const u = [b[0] - a[0], b[1] - a[1]];
    return Math.abs(cross2([p[0] - a[0], p[1] - a[1]], u)) > 0.01 * Math.hypot(...u);
  });
  let k = 0, x = 0, y = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], c = cross2(p, q); k += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; });
  return pts.map((p) => Math.hypot(p[0] - x / (3 * k), p[1] - y / (3 * k))).sort((m, n) => m - n);
}

/**
 * Whether two listed plates are one piece (either may be turned over): the same thickness, corner radius and outline. The
 * outline is compared before rounding, so how the arcs fall into points does not count.
 */
export const samePlate = (a, b) => Math.abs(a.t - b.t) < 1e-6 && Math.abs(a.radius - b.radius) < 1e-6 && Math.abs(a.shape.area - b.shape.area) <= 1e-4 * a.shape.area + 1
  && a.shape.corners.length === b.shape.corners.length && a.shape.corners.every((v, i) => Math.abs(v - b.shape.corners[i]) <= 0.05);

/** The settings of one joint: the plate's own, with what the joint sets for itself. */
export function jointSettings(jp, key) {
  const o = (jp.over && jp.over[key]) || {};
  return { on: o.on ?? !!jp.all, t: o.t ?? jp.t, reach: o.reach ?? jp.reach, margin: o.margin ?? jp.margin };
}

/** c: { f, prof, mem, nodes, tol, M, T, fail(code, values) } */
export function jointPlates(c) {
  const { f, prof, mem, nodes, tol, M, T, fail } = c;
  const jp = f.jointPlates, tools = [], info = { joints: [], items: [], skipped: [], overlaps: [] };
  const section = prof.loops[0], plated = [];
  const skip = (j, why) => info.skipped.push({ key: j.key, members: j.members, why });
  // the outer loops of an outline: a plate is one piece
  const pieces = (cs) => cs.toPolygons().filter((loop) => areaOf(loop) > 0);
  for (const j of findJoints(mem, nodes, tol)) {
    const s = jointSettings(jp, j.key);
    info.joints.push({ key: j.key, members: j.members, on: s.on });
    if (!s.on) continue;
    const plane = armPlane(j.arms);
    if (plane.why) { skip(j, plane.why); continue; }
    const N = plane.N, e1 = V.norm(V.sub(j.arms[0].dir, V.mul(N, V.dot(j.arms[0].dir, N)))), e2 = V.cross(N, e1);
    let zlo = Infinity, zhi = -Infinity;
    const arms = j.arms.map((a) => {
      const d = [V.dot(a.dir, e1), V.dot(a.dir, e2)], l = Math.hypot(d[0], d[1]), left = V.cross(N, a.dir);
      const world = section.map(([u, v]) => V.add(V.mul(a.m.u, u), V.mul(a.m.v, v)));
      const across = world.map((p) => V.dot(p, left)), up = world.map((p) => V.dot(p, N));
      zlo = Math.min(zlo, ...up); zhi = Math.max(zhi, ...up);
      return { d: [d[0] / l, d[1] / l], lo: Math.min(...across) - s.margin, hi: Math.max(...across) + s.margin, r: Math.min(s.reach, a.length) };
    });
    const sharp = T(new M.CrossSection(outlinePolygons(arms), 'Positive'));
    const loops = pieces(sharp);
    if (!loops.length) fail('joint_empty');
    if (loops.length > 1) { skip(j, 'apart'); continue; }   // a section held well off its line: the strips do not meet
    plated.push({ j, s, N, e1, e2, zlo, zhi, arms, sharp, outline: loops[0] });
  }
  // one radius for every plate: it has to fit all of them, so the largest radius named does work
  const radius = jp.radius || 0;
  // (half the longest strip too: where every member at a joint is very short, a larger radius would leave nothing)
  const max = plated.reduce((m, p) => p.arms.reduce((k, a) => Math.min(k, (a.hi - a.lo) / 2), Math.min(m, p.s.reach / 2, Math.max(...p.arms.map((a) => a.r)) / 2)), Infinity);
  if (radius > max + 1e-9) fail('joint_radius', { r: radius, max: Math.floor(max * 10 + 1e-6) / 10 });
  const r = Math.min(radius, max - 1e-3);   // a strip exactly twice the radius wide would vanish when it is shrunk
  for (const p of plated) {
    const { j, s, N, e1, e2, zlo, zhi } = p;
    let cs = p.sharp;
    if (radius > 0) {
      const seg = 64;
      cs = T(cs.offset(r, 'Miter', 100));
      cs = T(cs.offset(-r, 'Round', 2, seg));   // inside corners
      cs = T(cs.offset(-r, 'Miter', 100));
      cs = T(cs.offset(r, 'Round', 2, seg));    // outside corners
    }
    const loops = pieces(cs);
    if (!loops.length) fail('joint_empty');
    if (loops.length > 1) { skip(j, 'apart'); continue; }
    const [w, h] = smallestRect(loops[0]);
    const z = jp.side === 'plus' ? zhi : jp.side === 'minus' ? zlo - s.t : (zlo + zhi) / 2 - s.t / 2;
    const origin = V.add(j.P, V.mul(N, z));
    const solid = T(T(cs.extrude(s.t)).transform(V.basisMatrix(e1, e2, N, origin)));
    const name = `${f.id}.joint:${j.first.i}:${j.first.e}`;   // i18n-ignore: a face name (identifier)
    tools.push({ m: solid, op: 'add', surfs: [MF.plane(name + ':1', N, V.add(origin, V.mul(N, s.t))), MF.plane(name + ':0', V.mul(N, -1), origin)] });   // i18n-ignore: face names
    info.items.push({ key: j.key, members: j.members, t: s.t, radius, w, h, area: cs.area(), shape: { area: p.sharp.area(), corners: cornerDistances(p.outline) } });
  }
  // plates close together can overlap; they are separate pieces, so say which do
  const boxes = tools.map((x) => x.m.boundingBox());
  for (let a = 0; a < tools.length; a++) {
    for (let b = a + 1; b < tools.length; b++) {
      if (boxes[a].min.some((v, k) => v > boxes[b].max[k]) || boxes[b].min.some((v, k) => v > boxes[a].max[k])) continue;
      if (T(tools[a].m.intersect(tools[b].m)).volume() > 1e-3) info.overlaps.push([info.items[a].members, info.items[b].members]);
    }
  }
  return { tools, info };
}
