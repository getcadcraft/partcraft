/* SPDX-License-Identifier: Apache-2.0 */
/**
 * krn-face-shift.js — Offset face and Move face on plain exact topology (the records of kernel/shapes.js). DOM-free; krn-build.js
 * calls it with Exact Solids on, and the rules are those of the mesh kernel (directface-mesh.js, moveface-mesh.js).
 *
 *   offsetTopo(topo, flats: Map(face → distance), rounds: Map(face → distance)) → { topo, touched, walls }
 *       Each flat face's plane moves along its own outward normal, each full round wall of a hole or boss gets a new radius
 *       (a positive distance adds material). Every other face keeps its surface: a corner is the point where the planes at it now
 *       meet, or slides along a round wall that runs straight along the offset.
 *   moveTopoFaces(topo, picked: Map(face → shift)) → { topo, touched, beside: [{ k, did, plane }] }   (plane: a flat wall with a new plane)
 *       Every corner of a picked flat face moves by the shift; a corner of two faces with different shifts goes to where both moved
 *       planes meet. A flat wall stays on its plane or leans to a new one, a round wall may only get longer or shorter.
 *   soundness(old, now, touched, draw, chord, was) → true | null (too big to say)      cuts through or touches itself: throws
 *   centreOf(topo, k) → the centre of a flat face
 *
 * Nothing is approximated. What these records cannot hold (a wall that would bend, a round wall that would lean, a free-form face
 * beside the face, or an opened file whose rounded numbers do not quite meet) throws ShiftRefuse('other'): the caller takes the mesh
 * kernel, as before. Every other code is a refusal in words:
 *   folds · cuts · corner · coplanar · curved_neighbor · round_kind · round_gone · rim (vars.why: the resizehole.err.* that says it)
 */
import * as V from './vec.js';
import { solveCorner } from './directface-mesh.js';
import { cutsItself } from './scaleface-surf.js';
import { onTriangle } from './resizehole-mesh.js';

export class ShiftRefuse extends Error { constructor(why, face = -1, vars = {}) { super(why); this.name = 'ShiftRefuse'; this.why = why; this.face = face; this.vars = vars; } }
const no = (why, face, vars) => { throw new ShiftRefuse(why, face, vars); };
const TAU = 2 * Math.PI, ARC = 256;       // the sides a full circle is drawn with where outlines are compared
const PAIRS = 4e7;                        // pairs of points and triangles, or of edges, looked at before the step says "not checked"
const along = (a, b) => Math.abs(V.dot(a, b)) > 1 - 1e-9;

/** The outward normal of a flat face. */
export const outward = (fc) => (fc.out < 0 ? V.mul(fc.s.n, -1) : fc.s.n);
const normalOfCircle = (c) => V.norm(V.cross(c.x, c.y));
/** p measured on an axis: its height, its foot on the axis and what is left square to it. */
function onAxis(s, p) { const h = V.dot(V.sub(p, s.o), s.z), foot = V.add(s.o, V.mul(s.z, h)); return { h, foot, w: V.sub(p, foot) }; }

/** Which faces use each edge and stand at each corner, and how big the solid is. */
function read(topo) {
  const at = topo.vertices.map(() => new Set()), users = topo.edges.map(() => []);
  topo.faces.forEach((fc, k) => fc.loops.forEach((L) => L.forEach((ce) => { const i = Math.abs(ce) - 1; users[i].push(k); for (const v of topo.edges[i].v) at[v].add(k); })));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of topo.vertices) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  for (const e of topo.edges) if (e.c.kind !== 'line') for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], e.c.c[k] - (e.c.a || 0)); hi[k] = Math.max(hi[k], e.c.c[k] + (e.c.a || 0)); }
  const size = V.len(V.sub(hi, lo));
  return { at, users, eps: 1e-9 * Math.max(1, size) + 1e-8, size };
}

/** The full round wall the cylinder face j is part of (a file may split it): { faces, s, sign (1 boss, −1 hole), tips (cones that close a hole) }. */
function wallOf(topo, R, j) {
  const s = topo.faces[j].s, out = topo.faces[j].out, faces = new Set([j]), queue = [j], rims = new Map(), tips = new Set();
  const same = (o) => o.s.kind === 'cylinder' && o.out === out && along(o.s.z, s.z) && Math.abs(o.s.r - s.r) <= R.eps && V.len(onAxis(s, o.s.o).w) <= R.eps;
  while (queue.length) for (const ce of topo.faces[queue.pop()].loops.flat()) {
    const i = Math.abs(ce) - 1, c = topo.edges[i].c;
    if (c.kind === 'line') {
      for (const k of R.users[i]) if (!faces.has(k)) { if (!same(topo.faces[k])) no('round_kind', j); faces.add(k); queue.push(k); }
    } else rims.set(i, c);
  }
  const ends = [];   // { h, span, caps }
  for (const [i, c] of rims) {
    if (c.kind !== 'circle') no('rim', j, { why: c.kind === 'ellipse' ? 'slanted' : 'interrupted' });
    const { h, w } = onAxis(s, c.c);
    if (!along(normalOfCircle(c), s.z) || V.len(w) > R.eps) no('rim', j, { why: 'interrupted' });
    let end = ends.find((x) => Math.abs(x.h - h) <= R.eps);
    if (!end) ends.push(end = { h, span: 0, caps: new Set() });
    end.span += Math.abs(topo.edges[i].t[1] - topo.edges[i].t[0]);
    for (const k of R.users[i]) if (!faces.has(k)) end.caps.add(k);
  }
  if (ends.length !== 2 || ends.some((x) => Math.abs(x.span - TAU) > 1e-9)) no(ends.length > 2 ? 'rim' : 'round_kind', j, { why: 'interrupted' });
  for (const x of ends) {
    if (x.caps.size !== 1) no('rim', j, { why: 'two_faces' });
    const [k] = x.caps, fc = topo.faces[k], q = fc.s;
    if (q.kind === 'plane') { if (!along(q.n, s.z)) no('rim', j, { why: 'slanted' }); } else if (q.kind === 'cone') {
      if (fc.loops.length !== 1 || !fc.loops[0].every((ce) => rims.has(Math.abs(ce) - 1))) no('rim', j, { why: 'countersunk' });
      tips.add(k);
    } else no('rim', j, { why: q.kind === 'torus' ? 'filleted' : 'curved' });
  }
  // a corner on the rim belongs to the wall and the face at that end, to nothing else
  const own = new Set([...faces, ...ends.flatMap((x) => [...x.caps])]);
  for (const i of rims.keys()) for (const v of topo.edges[i].v) if ([...R.at[v]].some((k) => !own.has(k))) no('rim', j, { why: 'touches' });
  return { faces, s, sign: out, tips, h: (ends[0].h + ends[1].h) / 2 };
}

/** The wall, or 'other' when only a file's rounded numbers keep it from being one. */
function wallNear(topo, R, j) {
  try { return wallOf(topo, R, j); } catch (e) {
    if (e instanceof ShiftRefuse && e.why !== 'other') { let near = true; try { wallOf(topo, { ...R, eps: 1e-5 * R.size }, j); } catch { near = false; } if (near) no('other', j); }
    throw e;
  }
}

export function offsetTopo(topo, flats, rounds) {
  const R = read(topo), W = topo.vertices.slice(), radii = new Map(), walls = [], surf = new Map();
  for (const [j, d] of rounds) {
    if (radii.has(j)) continue;   // another piece of a wall already taken
    const w = wallNear(topo, R, j), r = w.s.r + w.sign * d;
    if (!(r > 1e-5 * Math.max(1e-3, R.size))) no('round_gone', j);
    for (const k of w.faces) { radii.set(k, r); surf.set(k, { ...topo.faces[k].s, r }); }
    for (const k of w.tips) {   // a drill point keeps its angle and its rim's height
      const q = topo.faces[k].s;
      surf.set(k, { ...q, o: V.sub(q.o, V.mul(q.z, (r - w.s.r) / Math.tan(q.a))) });
    }
    walls.push({ face: j, kind: w.sign > 0 ? 'boss' : 'hole', d0: 2 * w.s.r, d: 2 * r, c: V.add(w.s.o, V.mul(w.s.z, w.h)), axis: [...w.s.z] });
  }
  const planes = new Map([...flats].map(([k, d]) => [k, { n: outward(topo.faces[k]), d }]));
  for (const [k, { n, d }] of planes) surf.set(k, { ...topo.faces[k].s, o: V.add(topo.faces[k].s.o, V.mul(n, d)) });
  topo.vertices.forEach((p, v) => {
    const fs = [...R.at[v]], mine = fs.filter((k) => planes.has(k)), wall = fs.find((k) => radii.has(k));
    if (!mine.length && wall === undefined) return;
    const round = fs.filter((k) => topo.faces[k].s.kind !== 'plane' && !radii.has(k) && !surf.has(k));
    // beside a picked flat face, a curved wall has to run straight along the offset
    for (const k of round) if (topo.faces[k].s.kind !== 'cylinder' || mine.some((m) => !along(topo.faces[k].s.z, planes.get(m).n))) no('curved_neighbor', k);
    const lead = wall !== undefined ? topo.faces[wall].s : round.length ? topo.faces[round[0]].s : null;
    if (lead) {
      const h = mine.map((m) => planes.get(m).d * Math.sign(V.dot(planes.get(m).n, lead.z)));
      if (h.some((x) => Math.abs(x - h[0]) > R.eps)) no('corner', mine[0]);
      const by = V.mul(lead.z, h[0] || 0);
      if (wall !== undefined) { const { foot, w } = onAxis(lead, p); W[v] = V.add(V.add(foot, V.mul(w, radii.get(wall) / lead.r)), by); return; }
      for (const k of fs) if (topo.faces[k].s.kind === 'plane' && !planes.has(k)) { const off = Math.abs(V.dot(outward(topo.faces[k]), by)); if (off > R.eps) no(off > 1e-4 * V.len(by) ? 'curved_neighbor' : 'other', round[0]); }
      W[v] = V.add(p, by);
      return;
    }
    const cons = [...mine.map((k) => [planes.get(k).n, planes.get(k).d, k]), ...fs.filter((k) => !planes.has(k)).map((k) => [outward(topo.faces[k]), 0, k])], got = solveCorner(cons, 10 * R.eps);
    if (got.bad) {
      if (!solveCorner(cons, 1e-4 * Math.max(...mine.map((k) => Math.abs(planes.get(k).d)))).bad) no('other', mine[0]);   // it meets but for a file's rounded numbers
      const k = got.bad[2], flat = !planes.has(k) && mine.some((m) => Math.abs(V.dot(planes.get(m).n, got.bad[0])) > 1 - 1e-6);
      no(flat ? 'coplanar' : 'corner', flat ? k : mine[0]);
    }
    W[v] = V.add(p, got.d);
  });
  return { ...rebuilt(topo, R, W, surf, radii), walls };
}

export function moveTopoFaces(topo, picked) {
  const R = read(topo), W = topo.vertices.slice(), shift = topo.vertices.map(() => null), surf = new Map(), beside = [];
  topo.vertices.forEach((p, v) => {
    const mine = [...R.at[v]].filter((k) => picked.has(k));
    if (!mine.length) return;
    let s = picked.get(mine[0]);
    if (mine.some((k) => V.len(V.sub(picked.get(k), s)) > R.eps)) {   // straight out of each face: where both moved planes meet
      const got = solveCorner(mine.map((k) => { const n = outward(topo.faces[k]); return [n, V.dot(picked.get(k), n)]; }), 10 * R.eps);
      if (got.bad) no('corner', mine[0]);
      s = got.d;
    }
    shift[v] = s; W[v] = V.add(p, s);
  });
  topo.faces.forEach((fc, k) => {
    const s = fc.s;
    if (picked.has(k)) { surf.set(k, { ...s, o: V.add(s.o, picked.get(k)) }); return; }
    const vs = [...new Set(fc.loops.flat().flatMap((ce) => topo.edges[Math.abs(ce) - 1].v))], ds = vs.map((v) => shift[v]);
    if (!ds.some(Boolean)) return;
    const together = ds.every((d) => d && V.len(V.sub(d, ds[0])) <= R.eps), moved = ds.filter(Boolean);
    let did = together ? 'same' : 'longer';
    if (s.kind === 'cylinder') {
      if (!moved.every((d) => V.len(V.sub(d, V.mul(s.z, V.dot(d, s.z)))) <= R.eps)) { if (!together) no('other', k); surf.set(k, { ...s, o: V.add(s.o, ds[0]) }); }
    } else if (s.kind !== 'plane') no('other', k);
    else if (!moved.every((d) => Math.abs(V.dot(d, s.n)) <= R.eps)) {
      if (together) surf.set(k, { ...s, o: V.add(s.o, ds[0]) });
      else {   // the wall leans: still flat only when all its corners lie in one plane and nothing round is cut into it
        if (fc.loops.flat().some((ce) => topo.edges[Math.abs(ce) - 1].c.kind !== 'line')) no('other', k);
        const n = newell(topo, W, fc);
        if (!n || vs.some((v) => Math.abs(V.dot(V.sub(W[v], W[vs[0]]), n)) > R.eps)) no('other', k);
        if (V.dot(n, outward(fc)) <= 1e-9) no('folds', k);
        const m = fc.out < 0 ? V.mul(n, -1) : n, { x } = V.frameFor(m, W[vs[0]]);
        surf.set(k, { kind: 'plane', o: W[vs[0]], x, y: V.cross(m, x), n: m });
        did = along(n, outward(fc)) ? 'longer' : 'leaned';
      }
    }
    beside.push({ k, did, plane: s.kind === 'plane' && surf.has(k) });
  });
  return { ...rebuilt(topo, R, W, surf, new Map()), beside };
}

/** The outward normal of a flat face with straight edges, from its corners (the loops run counter-clockwise about it). */
function newell(topo, W, fc) {
  let n = [0, 0, 0];
  for (const L of fc.loops) for (const ce of L) { const [a, b] = topo.edges[Math.abs(ce) - 1].v, p = W[ce > 0 ? a : b], q = W[ce > 0 ? b : a]; n = V.add(n, V.cross(p, q)); }
  return V.len(n) > 1e-12 ? V.norm(n) : null;
}

/** The topology with its corners at W and the surfaces `surf` (face → record): every edge at a moved corner is worked out again. */
function rebuilt(topo, R, W, surf, radii) {
  const moved = topo.vertices.map((p, v) => W[v] !== p), touched = new Set(surf.keys());
  R.at.forEach((fs, v) => { if (moved[v]) for (const k of fs) touched.add(k); });
  const edges = topo.edges.map((e, i) => {
    const [a, b] = e.v, r = radii.get(R.users[i].find((k) => radii.has(k)));
    if (!moved[a] && !moved[b]) return e;
    if (e.c.kind === 'line') {
      const d = V.sub(W[b], W[a]), L = V.len(d), was = V.sub(topo.vertices[b], topo.vertices[a]);
      if (!(L > 10 * R.eps) || V.dot(d, was) < -(1 - 1e-9) * L * V.len(was)) no('folds', R.users[i][0]);
      return { c: { kind: 'line', p: W[a], d: V.mul(d, 1 / L) }, t: [0, L], v: e.v.slice() };
    }
    if (e.c.kind !== 'circle' && !(e.c.kind === 'ellipse' && r === undefined)) no('other', R.users[i][0]);
    const z = normalOfCircle(e.c), rise = r === undefined ? null : V.mul(z, V.dot(V.sub(W[a], topo.vertices[a]), z));
    const by = rise || V.sub(W[a], topo.vertices[a]);
    if (!rise && V.len(V.sub(V.sub(W[b], topo.vertices[b]), by)) > R.eps) no('other', R.users[i][0]);
    return { c: { ...e.c, c: V.add(e.c.c, by), ...(rise ? { a: r, b: r } : {}) }, t: e.t.slice(), v: e.v.slice() };
  });
  const faces = topo.faces.map((fc, k) => (surf.has(k) ? { ...fc, s: surf.get(k) } : fc));
  const now = { vertices: W, edges, faces };
  for (const k of touched) if (faces[k].s.kind === 'plane') outlines(topo, now, k, R); else if (faces[k].s.kind === 'cylinder') heights(topo, now, k, R);
  return { topo: now, touched };
}

/** A round wall may change its length only where it is plain: straight sides along the axis between two heights, and those stay in order. */
function heights(old, now, k, R) {
  const of = (tp) => {
    const s = tp.faces[k].s, out = [];
    for (const ce of tp.faces[k].loops.flat()) {
      const c = tp.edges[Math.abs(ce) - 1].c;
      if (c.kind === 'line' ? !along(c.d, s.z) : c.kind !== 'circle' || !along(normalOfCircle(c), s.z)) no('other', k);
      if (c.kind === 'circle') out.push(onAxis(s, c.c).h);
    }
    return out;
  };
  const a = of(old), b = of(now), far = a.findIndex((h) => Math.abs(h - a[0]) > R.eps);
  if (far < 0) no('other', k);
  if (a.some((h) => Math.abs(h - a[0]) > R.eps && Math.abs(h - a[far]) > R.eps)) no('other', k);
  if (!((b[far] - b[0]) * Math.sign(a[far] - a[0]) > 10 * R.eps)) no('folds', k);
}

/** An edge of a face as points in the face's plane, the way the loop runs it (an arc in short straight pieces). */
function drawn(tp, ce, flat) {
  const e = tp.edges[Math.abs(ce) - 1], pts = [];
  if (e.c.kind === 'line') pts.push(flat(tp.vertices[e.v[0]]), flat(tp.vertices[e.v[1]]));
  else {
    const n = Math.max(2, Math.ceil(Math.abs(e.t[1] - e.t[0]) / TAU * ARC)), b = e.c.b ?? e.c.a;
    for (let i = 0; i <= n; i++) { const th = e.t[0] + (e.t[1] - e.t[0]) * i / n; pts.push(flat(V.add(e.c.c, V.add(V.mul(e.c.x, e.c.a * Math.cos(th)), V.mul(e.c.y, b * Math.sin(th)))))); }
  }
  return ce > 0 ? pts : pts.reverse();
}
const flatIn = (n) => { const fr = V.frameFor(n, [0, 0, 0]), y = V.cross(n, fr.x); return (p) => [V.dot(p, fr.x), V.dot(p, y)]; };
const ring = (q) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const inside = ([px, py], q) => q.reduce((odd, a, i) => { const b = q[(i + 1) % q.length]; return (a[1] > py) !== (b[1] > py) && px < a[0] + (py - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) ? !odd : odd; }, false);
const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
const crosses = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
function toSide(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, k = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0; return Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k); }

/** A flat face whose outline changed is still one: every loop runs the way it did, none crosses or touches another, the openings lie inside. */
function outlines(old, now, k, R) {
  const fc = now.faces[k], s0 = old.vertices, ds = fc.loops.flat().flatMap((ce) => now.edges[Math.abs(ce) - 1].v).map((v) => V.sub(now.vertices[v], s0[v]));
  if (ds.every((d) => V.len(V.sub(d, ds[0])) <= R.eps) && fc.loops.flat().every((ce) => { const i = Math.abs(ce) - 1; return (now.edges[i].c.a || 0) === (old.edges[i].c.a || 0); })) return;   // it moved as it is
  const flat = flatIn(outward(fc)), flat0 = flatIn(outward(old.faces[k]));
  const parts = [], loops = fc.loops.map((L, li) => {
    const pts = L.map((ce, i) => {
      const e = now.edges[Math.abs(ce) - 1], p = drawn(now, ce, flat), slack = e.c.kind === 'line' ? 0 : e.c.a * (1 - Math.cos(Math.PI / ARC));
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), pad = slack + 10 * R.eps;
      parts.push({ li, i, n: L.length, p, pad, own: e.v, moved: e !== old.edges[Math.abs(ce) - 1], box: [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad] });
      return p.slice(0, -1);
    }).flat();
    const was = ring(old.faces[k].loops[li].flatMap((ce) => drawn(old, ce, flat0).slice(0, -1))), is = ring(pts);
    if (!(was * is > 0)) no('folds', k);
    return { pts, is };
  });
  if (parts.length * parts.length > PAIRS) no('other', k);
  for (let a = 0; a < parts.length; a++) for (let b = a + 1; b < parts.length; b++) {
    const A = parts[a], B = parts[b];
    if (!A.moved && !B.moved) continue;
    if (A.box[0] > B.box[2] || B.box[0] > A.box[2] || A.box[1] > B.box[3] || B.box[1] > A.box[3]) continue;
    const apart = !A.own.some((v) => B.own.includes(v)), gap = A.pad + B.pad;   // two edges that share a corner may only not cross
    for (let i = 0; i + 1 < A.p.length; i++) for (let j = 0; j + 1 < B.p.length; j++) {
      const [p, q, r, t] = [A.p[i], A.p[i + 1], B.p[j], B.p[j + 1]];
      if (crosses(p, q, r, t) || (apart && Math.min(toSide(p, r, t), toSide(q, r, t), toSide(r, p, q), toSide(t, p, q)) <= gap)) no('folds', k);
    }
  }
  const outer = loops.filter((x) => x.is > 0), holes = loops.filter((x) => x.is < 0);
  if (outer.length !== 1) no('other', k);
  if (holes.some((h) => !inside(h.pts[0], outer[0].pts) || holes.some((x) => x !== h && inside(h.pts[0], x.pts)))) no('folds', k);
}

export function centreOf(topo, k) {
  const fc = topo.faces[k], n = outward(fc), fr = V.frameFor(n, [0, 0, 0]), y = V.cross(n, fr.x), flat = flatIn(n), o = topo.vertices[topo.edges[Math.abs(fc.loops[0][0]) - 1].v[0]], [ox, oy] = flat(o);
  let area = 0, cx = 0, cy = 0;
  for (const L of fc.loops) {
    const q = L.flatMap((ce) => drawn(topo, ce, flat).slice(0, -1)).map(([a, b]) => [a - ox, b - oy]);
    q.forEach((a, i) => { const b = q[(i + 1) % q.length], w = a[0] * b[1] - b[0] * a[1]; area += w / 2; cx += (a[0] + b[0]) * w / 6; cy += (a[1] + b[1]) * w / 6; });
  }
  return V.add(o, V.add(V.mul(fr.x, cx / area), V.mul(y, cy / area)));
}

/** Points of the corners and round edges, each with the faces it belongs to. */
function points(topo, R) {
  const out = topo.vertices.map((p, v) => ({ p, of: R.at[v] }));
  topo.edges.forEach((e, i) => { if (e.c.kind !== 'line') for (let k = 1; k < 32; k++) { const th = e.t[0] + (e.t[1] - e.t[0]) * k / 32; out.push({ p: V.add(e.c.c, V.add(V.mul(e.c.x, e.c.a * Math.cos(th)), V.mul(e.c.y, (e.c.b ?? e.c.a) * Math.sin(th)))), of: new Set(R.users[i]) }); } });
  return out;
}
/** Does a corner or round edge lie on a face it does not belong to, one of the two changed by the step? Or do two flat faces lie on each other? */
function contact(topo, { positions: P, indices: I, triFace }, touched) {
  const R = read(topo), tol = 1e-7 * Math.max(1, R.size), pts = points(topo, R), nt = I.length / 3;
  if (pts.length * nt > PAIRS) return null;
  const at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let ti = 0; ti < nt; ti++) {
    const k = triFace[ti], near = touched.has(k), a = at(I[ti * 3]), b = at(I[ti * 3 + 1]), c = at(I[ti * 3 + 2]);
    const lo = [0, 1, 2].map((x) => Math.min(a[x], b[x], c[x]) - tol), hi = [0, 1, 2].map((x) => Math.max(a[x], b[x], c[x]) + tol);
    for (const { p, of } of pts) {
      if (of.has(k) || p[0] < lo[0] || p[0] > hi[0] || p[1] < lo[1] || p[1] > hi[1] || p[2] < lo[2] || p[2] > hi[2]) continue;
      if ((near || [...of].some((x) => touched.has(x))) && onTriangle(p, a, b, c, tol)) return true;
    }
  }
  const flats = topo.faces.map((fc, k) => ({ fc, k })).filter((x) => x.fc.s.kind === 'plane');
  for (const A of flats) if (touched.has(A.k)) for (const B of flats) {
    const n = outward(A.fc);
    if (B.k === A.k || V.dot(n, outward(B.fc)) > -(1 - 1e-9) || Math.abs(V.dot(V.sub(B.fc.s.o, A.fc.s.o), n)) > tol) continue;
    const flat = flatIn(n), sides = (fc) => fc.loops.flat().flatMap((ce) => { const p = drawn(topo, ce, flat); return p.slice(1).map((q, i) => [p[i], q]); });
    const sb = sides(B.fc);
    if (sides(A.fc).some(([p, q]) => sb.some(([r, t]) => crosses(p, q, r, t)))) return true;
  }
  return false;
}

/** Does an edge go through a facet by more than `deep`? Left out: a needle of a facet (its normal is only the rounding of its corners), two
 *  facets of one face, and a round face and the face it shares an edge with (they meet along that edge; what crosses there is the drawing). */
function cutsDeep(topo, { positions: P, indices: I, triFace }, mark, deep) {
  const next = new Set(), { users } = read(topo), kin = (a, b) => a === b || next.has(a + ':' + b);
  for (const [a, b] of users) if (topo.faces[a].s.kind !== 'plane' || topo.faces[b].s.kind !== 'plane') next.add(a + ':' + b).add(b + ':' + a);
  const nt = I.length / 3, at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let ti = 0; ti < nt; ti++) {
    const T = [0, 1, 2].map((k) => I[ti * 3 + k]), [a, b, c] = T.map(at), nn = V.cross(V.sub(b, a), V.sub(c, a)), l = V.len(nn);
    if (!(l > deep * Math.max(V.len(V.sub(b, a)), V.len(V.sub(c, b)), V.len(V.sub(a, c))))) continue;
    const n = V.mul(nn, 1 / l), lo = [0, 1, 2].map((x) => Math.min(a[x], b[x], c[x])), hi = [0, 1, 2].map((x) => Math.max(a[x], b[x], c[x]));
    for (let tj = 0; tj < nt; tj++) if ((mark[ti] || mark[tj]) && !kin(triFace[ti], triFace[tj])) for (let k = 0; k < 3; k++) {
      const u = I[tj * 3 + k], v = I[tj * 3 + (k + 1) % 3];
      if (T.includes(u) || T.includes(v)) continue;
      const p = at(u), q = at(v);
      if ([0, 1, 2].some((x) => Math.max(p[x], q[x]) < lo[x] || Math.min(p[x], q[x]) > hi[x])) continue;
      const dp = V.dot(V.sub(p, a), n), dq = V.dot(V.sub(q, a), n);
      if (dp * dq >= 0 || Math.min(Math.abs(dp), Math.abs(dq)) <= deep) continue;
      const x = V.add(p, V.mul(V.sub(q, p), dp / (dp - dq))), left = (s, e) => V.dot(V.cross(V.sub(e, s), V.sub(x, s)), n) > 0;
      if (left(a, b) && left(b, c) && left(c, a)) return true;
    }
  }
  return false;
}

/** The solid after the step does not cut through itself or touch itself. draw(k) = the new solid's facets, k times finer than the
 *  view's (chord), was() = the old one's. Facets that cross by a hair say nothing about the solid: they are drawn again, finer, and
 *  when they still cross the mesh kernel has the say. */
export function soundness(old, topo, touched, draw, chord, was) {
  const now = draw(1);
  let cut = true;
  for (const k of [1, 2, 3]) {
    const m = k > 1 ? draw(k) : now, mark = Uint8Array.from({ length: m.indices.length / 3 }, (_, ti) => (touched.has(m.triFace[ti]) ? 1 : 0));
    cut = cutsItself(m.positions, m.indices, mark);
    if (!cut) break;
    if (cutsDeep(topo, m, mark, chord)) no('cuts');
  }
  if (cut) no('other');
  const touch = contact(topo, now, touched);
  if (touch) no(contact(old, was(), touched) === false ? 'cuts' : 'other');   // a solid that touched itself before the step is the mesh kernel's
  return cut === null || touch === null ? null : true;
}
