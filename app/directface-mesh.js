/* SPDX-License-Identifier: Apache-2.0 */
/**
 * directface-mesh.js — 0.15 ORS4.27: Offset face and Merge faces on the mesh kernel (DOM-free).
 *
 * Offset face: each picked flat face's plane moves along the face's own outward normal. A corner of a moved face is solved from
 * the planes that meet there: the picked faces' planes moved by the distance, every other face's plane where it was. The smallest
 * shift that satisfies them is taken (so a point along an edge stays beside where it was), and when no shift satisfies them all the
 * step is refused. A curved neighbor is carried along only when all of it runs straight along the offset (the wall of a hole drilled
 * square to the face); any other curved neighbor is refused. The body is then warped with the same fold, self-cut and solid checks
 * as Scale face and Move face. Walls keep their surfaces; the moved faces' planes are shifted.
 * MW.1392: the full round wall of a hole or boss is taken too (offsetRound); ORS4.27: a cone, a ball or a ring that goes all the way
 * round as well (offsetturn-mesh.js, handed in as tools.turn).
 *
 * Replace face (0.17 ORS4.27, `to`): the same step with the target plane in place of the moved plane. A face may tilt: its corners
 * are still solved from the planes that meet there, up to 80° from where it was.
 * MW.2073: with `to` a picked face may be curved (a crowned top, the round end of a pin, a rounded edge): it is replaced by a flat face on the target
 * plane. Its triangles go, the faces beside it are run on to that plane, and the face is cut into triangles afresh from its outline.
 *
 * Merge faces: nothing about the solid changes. The surface records under the faces of one group (on one surface — a plane,
 * cylinder, cone, sphere or torus —, facing the same way, joined by edges) take one name and a common `join` tag, so meshfaces.js reads their triangles as one face and draws no
 * edge between them. The names that went are kept on the face (`was`), so a later step that points at one finds the merged face.
 *
 * Results: { body, info: { offsetFace: … } } and { info: { mergedFaces: { groups, faces, into, gone } } }.
 */
import * as V from './vec.js';
import { findFace } from './brep.js';
import { warpFace, cutsItself, surfTables, putSurfs, widen, sizeFault } from './scaleface-mesh.js';
import { touches, follow, onTriangle } from './moveface-mesh.js';
import { offsetfaceProblem } from './directface.js';
import { readWall, fullRound } from './resizehole-mesh.js';
import { listBodies } from './body-shells.js';
import { insideMesh } from './boundaryfill.js';
import { t } from './i18n.js';

/** Unit normal of a triangle and whether it can be trusted (a needle's normal means nothing). */
function triNormal(P, I, ti) {
  const at = (k) => { const i = I[ti * 3 + k] * 3; return [P[i], P[i + 1], P[i + 2]]; };
  const a = at(0), b = at(1), c = at(2), cr = V.cross(V.sub(b, a), V.sub(c, a)), l = V.len(cr);
  const long = Math.max(V.len(V.sub(b, a)), V.len(V.sub(c, b)), V.len(V.sub(a, c)));
  return { a, b, c, area: l / 2, n: l > 0 ? V.mul(cr, 1 / l) : [0, 0, 0], good: l > 1e-4 * long * long };
}

/** Area, centre of area and outward normal of every face; a plane's normal is taken from its surface record where they agree
 *  (64-bit, from the sketch) rather than from the 32-bit points. */
function measure(B) {
  const P = B.mesh.positions, I = B.mesh.indices;
  const out = B.faces.map(() => ({ nn: [0, 0, 0], area: 0, cen: [0, 0, 0], n: [0, 0, 0] }));
  for (let ti = 0; ti < I.length / 3; ti++) {
    const j = B.triFace[ti];
    if (j < 0) continue;
    const r = triNormal(P, I, ti), m = out[j];
    m.nn = V.add(m.nn, V.mul(r.n, r.area)); m.area += r.area;
    m.cen = V.add(m.cen, V.mul(V.add(V.add(r.a, r.b), r.c), r.area / 3));
  }
  out.forEach((m, j) => {
    if (!(m.area > 0)) return;
    m.cen = V.mul(m.cen, 1 / m.area);
    m.n = V.norm(m.nn);
    const exact = B.faces[j].type === 'plane' && B.faces[j].n;
    if (exact && V.dot(V.norm(exact), m.n) > 1 - 1e-6) m.n = V.norm(exact);
  });
  return out;
}

/** The smallest shift d with n·d = r for every constraint [n (unit), r, …] → { d } or { bad: the constraint that cannot be met }. */
export function solveCorner(cons, tol) {
  const q = [];
  let d = [0, 0, 0];
  for (const c of cons) {
    const [n, r] = c;
    let p = n;
    for (const u of q) p = V.sub(p, V.mul(u, V.dot(p, u)));
    const l = V.len(p);
    if (q.length < 3 && l > 1e-5) {   // a new direction: move along it until this plane is met (the ones before stay met)
      const u = V.mul(p, 1 / l);
      d = V.add(d, V.mul(u, (r - V.dot(n, d)) / V.dot(n, u)));
      q.push(u);
    }
  }
  for (const c of cons) if (Math.abs(V.dot(c[0], d) - c[1]) > tol) return { bad: c };
  return { d };
}

const fkey = (p) => `${Math.fround(p[0])},${Math.fround(p[1])},${Math.fround(p[2])}`;   // as warpFace keys the moved points
/** Points part way along a wall that runs straight along the offset (an opened STEP part's walls carry many) are slid along that
 *  wall, so the moved face never runs into them: between the face and the nearest point that has to stay, their heights are shrunk
 *  or stretched evenly. They stay on the same surfaces, so the shape is what moving the face alone would give. Point → shift.
 *  from(face) → { dist: how far it goes along its normal, cen: a point it starts from }. */
function slides(B, M, picked, onFace, from, tol) {
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3;
  const facesAt = new Map(), vertsOf = B.faces.map(() => new Set()), normals = B.faces.map(() => []);
  for (let ti = 0; ti < nt; ti++) {
    const j = B.triFace[ti];
    for (let k = 0; k < 3; k++) {
      const i = I[ti * 3 + k];
      if (!facesAt.has(i)) facesAt.set(i, new Set());
      facesAt.get(i).add(j);
      if (j >= 0) vertsOf[j].add(i);
    }
    if (j >= 0 && B.faces[j].type !== 'plane') { const r = triNormal(P, I, ti); if (r.good) normals[j].push(r.n); }
  }
  const along = (j, n) => {
    const fc = B.faces[j];
    if (fc.type === 'plane') return Math.abs(V.dot(M[j].n, n)) < 1e-6;
    if (fc.type === 'cylinder') return Math.abs(V.dot(V.norm(fc.axis.d), n)) > 1 - 1e-9;
    return normals[j].every((tn) => Math.abs(V.dot(tn, n)) <= 1e-4);
  };
  const out = new Map();
  for (const [p] of picked) {
    const { dist, cen } = from(p), side = Math.sign(dist);
    if (!dist) continue;   // a face that tilts, or stays: nothing is slid for it
    const n = M[p].n, walls = new Set(), queue = [p];
    while (queue.length) for (const i of vertsOf[queue.pop()]) for (const j of facesAt.get(i)) if (j >= 0 && !walls.has(j) && !picked.has(j) && along(j, n)) { walls.add(j); queue.push(j); }
    const free = [], height = (i) => V.dot(V.sub([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], cen), n);
    let limit = Infinity;   // how far from the face, the way it moves, the first point that stays
    for (const i of new Set([...walls].flatMap((j) => [...vertsOf[j]]))) {
      if (onFace.has(i)) continue;
      const h = side * height(i);
      if (!(h > tol)) continue;
      if ([...facesAt.get(i)].every((j) => walls.has(j))) free.push([i, h]); else limit = Math.min(limit, h);
    }
    if (!(limit < Infinity) || limit <= Math.abs(dist) + tol) continue;   // nothing beyond, or something stands in the way (refused below)
    for (const [i, h] of free) if (h < limit) out.set(i, V.add(out.get(i) || [0, 0, 0], V.mul(n, dist * (limit - h) / limit)));
  }
  return out;
}

/** The faces that have a triangle which the move turns over or flattens (the test warpFace refuses by). */
function overturned(B, newP, moved) {
  const P = B.mesh.positions, I = B.mesh.indices, out = new Set();
  const cross = (Q, ti) => { const at = (k) => { const i = I[ti * 3 + k] * 3; return [Q[i], Q[i + 1], Q[i + 2]]; }; const a = at(0); return V.cross(V.sub(at(1), a), V.sub(at(2), a)); };
  for (let ti = 0; ti < I.length / 3; ti++) {
    if (!moved.has(I[ti * 3]) && !moved.has(I[ti * 3 + 1]) && !moved.has(I[ti * 3 + 2])) continue;
    const a = cross(P, ti), b = cross(newP, ti), la = V.len(a), lb = V.len(b);
    if (la > 1e-12 && (lb < 1e-9 * la || V.dot(a, b) < 0)) out.add(B.triFace[ti]);
  }
  return out;
}

/** Do two segments in a plane cross each other between their ends? */
function crosses(a, b, c, d) {
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** How far a point is from a segment, in a plane. */
function offSide(p, a, b) {
  const x = b[0] - a[0], y = b[1] - a[1], l2 = x * x + y * y, u = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - u * x, p[1] - a[1] - u * y);
}

/** A long thin triangle of a flat face can turn over although the face's outline is still sound. Those faces (`bad`) are cut into
 *  triangles afresh from their moved outlines: an edge that would reverse, or an outline that would cross itself, is a real fold.
 *  MW.2073: `level` are the curved faces that become flat; `drop` the outline points that then lie on a straight edge and are left out.
 *  → the same facts warpFace gives, with the new triangle list and the face each triangle is part of. */
function retriangulate(ctx, B, M, newP, moved, bad, { fail, name, level, drop, tol }) {
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3, gm = B.gm;
  const folds = (j = -1) => { if (level.has(j)) fail(t('offsetface.err.flatten', { face: wordsOfFace(ctx.part, B.faces[j].name) })); fail(t('offsetface.err.folds', { face: name }), sizeFault('offsetface', 'folds')); };
  const runOf = new Uint32Array(nt);
  for (let r = 0; r + 1 < gm.runIndex.length; r++) for (let ti = gm.runIndex[r] / 3; ti < gm.runIndex[r + 1] / 3; ti++) runOf[ti] = gm.runOriginalID[r];
  const hasFid = gm.faceID && gm.faceID.length === nt;
  const tris = [];   // [a, b, c, run, faceID, face]
  const halves = new Map();   // face → Map(directed edge "u:v" → [u, v, ti])
  for (let ti = 0; ti < nt; ti++) {
    const j = B.triFace[ti];
    if (!bad.has(j)) { tris.push([I[ti * 3], I[ti * 3 + 1], I[ti * 3 + 2], runOf[ti], hasFid ? gm.faceID[ti] : 0, j]); continue; }
    if (!halves.has(j)) halves.set(j, new Map());
    for (let k = 0; k < 3; k++) { const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3]; halves.get(j).set(u + ':' + v, [u, v, ti]); }
  }
  for (const [j, map] of halves) {
    if (j < 0 || (B.faces[j].type !== 'plane' && !level.has(j))) folds();
    const next = new Map();
    let first = 0;
    for (const [u, v, ti] of map.values()) {
      if (map.has(v + ':' + u)) continue;   // inside the face
      if (next.has(u)) folds(j);   // the outline touches itself
      next.set(u, v); first = ti;
    }
    const n = M[j].n, x = V.norm(V.cross(Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], n)), y = V.cross(n, x);
    const flat = (Q, i) => { const p = [Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]]; return [V.dot(p, x), V.dot(p, y)]; };
    const loops = [], order = [], done = new Set();
    for (const start of next.keys()) {
      if (done.has(start)) continue;
      const ids = [];
      for (let i = start; !done.has(i); i = next.get(i)) { if (!next.has(i)) folds(j); done.add(i); if (!drop.has(i)) ids.push(i); }
      if (ids.length < 3) folds(j);
      const was = ids.map((i) => flat(P, i)), now = ids.map((i) => flat(newP, i));
      const area = (q) => q.reduce((s, a, k) => { const b = q[(k + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
      for (let k = 0; k < ids.length; k++) {
        const m = (k + 1) % ids.length;
        if ((was[m][0] - was[k][0]) * (now[m][0] - now[k][0]) + (was[m][1] - was[k][1]) * (now[m][1] - now[k][1]) < 0) folds(j);
      }
      if (area(was) * area(now) <= 0) folds(j);
      loops.push(now); order.push(...ids);
    }
    const sides = loops.flatMap((q) => q.map((a, k) => [a, q[(k + 1) % q.length]]));
    if (sides.length <= 4000) for (let a = 0; a < sides.length; a++) for (let b = a + 1; b < sides.length; b++) if (crosses(...sides[a], ...sides[b])) folds(j);
    // a face is one piece: one outer outline (turning left) with every inner one inside it, none inside another
    const turn = loops.map((q) => q.reduce((s, a, k) => { const b = q[(k + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0));
    const inside = ([px, py], q) => q.reduce((odd, a, k) => { const b = q[(k + 1) % q.length]; return (a[1] > py) !== (b[1] > py) && px < a[0] + (py - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) ? !odd : odd; }, false);
    const outer = loops.filter((_, k) => turn[k] > 0);
    if (outer.length !== 1) folds(j);
    // MW.2073: every point of a hole is asked: an edge run exactly through two of its corners crosses none of its sides
    const outside = (p, q) => !inside(p, q) && !q.some((a, i) => offSide(p, a, q[(i + 1) % q.length]) <= tol);
    loops.forEach((q, k) => { if (turn[k] < 0 && (q.some((p) => outside(p, outer[0])) || loops.some((h, m) => m !== k && turn[m] < 0 && inside(q[0], h)))) folds(j); });
    let made;
    try { made = ctx.M.triangulate(loops); } catch { folds(j); }
    const fid = hasFid ? gm.faceID[first] : 0;
    for (const [a, b, c] of made) tris.push([order[a], order[b], order[c], runOf[first], fid, j]);
  }
  tris.sort((a, b) => a[3] - b[3]);
  const triVerts = new Uint32Array(tris.length * 3), faceID = new Uint32Array(tris.length), movedTri = new Uint8Array(tris.length);
  const runIndex = [], runOriginalID = [];
  tris.forEach(([a, b, c, run, fid], k) => {
    triVerts.set([a, b, c], k * 3); faceID[k] = fid;
    if (moved.has(a) || moved.has(b) || moved.has(c)) movedTri[k] = 1;
    if (!runOriginalID.length || runOriginalID[runOriginalID.length - 1] !== run) { runIndex.push(k * 3); runOriginalID.push(run); }
  });
  runIndex.push(tris.length * 3);
  const cut = cutsItself(newP, triVerts, movedTri);
  if (cut) fail(t('offsetface.err.cuts', { face: name }), sizeFault('offsetface', 'cuts'));
  const before = ctx.body.volume();
  let body;
  try {
    body = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: Float32Array.from(newP), triVerts, runIndex: Uint32Array.from(runIndex), runOriginalID: Uint32Array.from(runOriginalID), ...(hasFid ? { faceID } : {}) })));
  } catch { fail(t('offsetface.err.not_solid'), { why: 'not_solid' }); }
  if (body.status() !== 'NoError' || body.isEmpty() || !(body.volume() > 0)) fail(t('offsetface.err.not_solid'), { why: 'not_solid' });
  return { movedTri, indices: triVerts, cut, body, before, faceOf: tris.map((x) => x[5]) };
}

/** MW.2073: the surface record of a curved face once it is flat: its name and merge, on the new plane, no wider than its outline, so
 *  another flat face of the same tool in that plane stays a face of its own. */
function levelled(s, n, pts, tol) {
  const { name, was, join, tol: file, noSpread } = s, rec = { name, type: 'plane', n, o: pts[0], ...(was && { was }), ...(join && { join }), ...(file && { tol: file }), ...(noSpread && { noSpread }) };
  const along = s.type === 'cylinder' ? s.axis.d : s.type === 'extruded' ? V.cross(s.x, s.y) : null, across = along && V.cross(n, along);
  if (across && V.len(across) > 1e-3) {   // the side of an extrude: as long as its curve is wide
    const d = V.norm(across), us = pts.map((p) => V.dot(V.sub(p, pts[0]), d)), lo = Math.min(...us);
    return { ...rec, span: { a: V.add(pts[0], V.mul(d, lo)), d, len: Math.max(...us) - lo } };
  }
  const c = V.mul(pts.reduce((a, p) => V.add(a, p), [0, 0, 0]), 1 / pts.length);
  return { ...rec, within: { o: c, d: n, r: Math.max(...pts.map((p) => V.len(V.sub(p, c)))) + tol } };
}

/** MW.2073: does the new body read as the faces it was made of? By name: as much area as its triangles have, and the levelled ones flat. */
function readsRight(B, R, P, I, faceOf, level) {
  const want = new Map(), got = new Map(), add = (m, k, v) => { if (k) m.set(k, (m.get(k) || 0) + v); };
  faceOf.forEach((j, ti) => { if (j >= 0) add(want, B.faces[j].name, triNormal(P, I, ti).area); });
  for (const fc of R.faces) add(got, fc.name, fc.area);
  const all = [...want.values()].reduce((a, v) => a + v, 0);
  return [...want].every(([k, v]) => Math.abs((got.get(k) || 0) - v) <= 1e-3 * v + 1e-6 * all) && [...level].every((j) => R.faces.every((fc) => fc.name !== B.faces[j].name || fc.type === 'plane'));
}

/** MW.2073: a levelled face can go clean past something without cutting it, which the checks for cuts do not see. Does a point that
 *  stays lie on it (a floor of no thickness), or is a closed shell that stays (a hollow, another body) now on the other side of the part? */
function passedOver(P, newP, I, indices, faceOf, to, level, moved, tol) {
  const at = (Q, i) => [Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]], shells = sets(P.length / 3), tops = [...level].map((j) => ({ ...to.get(j), tris: [] }));
  for (let k = 0; k < I.length; k += 3) { shells.join(I[k], I[k + 1]); shells.join(I[k + 1], I[k + 2]); }
  [...level].forEach((j, m) => faceOf.forEach((x, ti) => { if (x === j) tops[m].tris.push(ti * 3); }));
  const went = new Set([...moved].map(shells.find)), stay = new Map();   // a shell that stays → its points
  for (const i of new Set(I)) {
    if (moved.has(i)) continue;
    const p = at(P, i), r = shells.find(i);
    if (tops.some(({ n, o, tris }) => Math.abs(V.dot(V.sub(p, o), n)) <= tol && tris.some((k) => onTriangle(p, at(newP, indices[k]), at(newP, indices[k + 1]), at(newP, indices[k + 2]), tol)))) return true;
    if (!went.has(r)) (stay.get(r) || stay.set(r, []).get(r)).push(p);
  }
  if (!stay.size) return false;
  const near = (T) => T.filter((_, k) => went.has(shells.find(T[k - k % 3]))), was = near(I), now = near(indices);
  return [...stay.values()].some((all) => { const pts = all.slice(0, 9); return pts.filter((p) => insideMesh(p, P, was) !== insideMesh(p, newP, now)).length * 2 > pts.length; });
}

/** The surface records lying under a flat face: of its name, and containing its centre. */
function recordsOf(ctx, byName, name, m, tol) {
  return (byName.get(name) || []).filter(({ oid, k }) => {
    const s = ctx.toolSurfs.get(oid)[k];
    return s.type === 'plane' && Math.abs(V.dot(s.n, m.n)) > 1 - 1e-6 && Math.abs(V.dot(V.sub(m.cen, s.o), s.n)) <= tol * 20;
  });
}

/** The round surfaces Merge faces knows. */
const ROUND = new Set(['cylinder', 'cone', 'sphere', 'torus']);

/** A round face's exact surface as one plain record (from a face record of meshfaces.js, or a tool's surface record). */
export function surfOfFace(f) {
  if (f.type === 'cylinder') return { type: 'cylinder', o: f.axis.o, d: f.axis.d, r: f.r };
  const s = f.surf || f;
  if (f.type === 'cone') return { type: 'cone', o: s.o || s.axis.o, d: s.d || s.axis.d, k: s.k };
  if (f.type === 'sphere') return { type: 'sphere', c: s.c, r: s.r };
  if (f.type === 'torus') return { type: 'torus', c: s.c || s.axis.o, d: s.d || s.axis.d, R: s.R, r: s.r };
  return null;
}

/**
 * Do two records (surfOfFace) describe one surface? tol: a length in model units (the file's own where it says one); size: how
 * far the faces reach, which turns tol into an angle for the axes. A cylinder's axis and a torus's may run either way; its origin
 * may sit anywhere along the axis. A cone opens one way from one apex, so both must agree.
 */
export function sameSurface(a, b, tol, size) {
  if (!a || !b || a.type !== b.type) return false;
  const close = (x, y) => Math.abs(x - y) <= tol;
  const parallel = (u, v) => V.len(V.cross(V.norm(u), V.norm(v))) * size <= tol;
  if (a.type === 'cylinder') {
    const w = V.sub(b.o, a.o), d = V.norm(a.d);
    return close(a.r, b.r) && parallel(a.d, b.d) && V.len(V.sub(w, V.mul(d, V.dot(w, d)))) <= tol;
  }
  if (a.type === 'cone') return V.len(V.sub(b.o, a.o)) <= tol && parallel(a.d, b.d) && V.dot(a.d, b.d) > 0 && Math.abs(Math.atan(a.k) - Math.atan(b.k)) * size <= tol;
  if (a.type === 'sphere') return V.len(V.sub(b.c, a.c)) <= tol && close(a.r, b.r);
  if (a.type === 'torus') return V.len(V.sub(b.c, a.c)) <= tol && parallel(a.d, b.d) && close(a.R, b.R) && close(a.r, b.r);
  return false;
}

/** Which way a round face looks: + away from its axis or centre (a boss), − toward it (a hole). Summed over its triangles. */
function facing(B, s, j, tris) {
  const P = B.mesh.positions, I = B.mesh.indices;
  let sum = 0;
  for (const ti of tris[j]) {
    const r = triNormal(P, I, ti), mid = V.mul(V.add(V.add(r.a, r.b), r.c), 1 / 3);
    let out;
    if (s.type === 'sphere') out = V.sub(mid, s.c);
    else {
      const d = V.norm(s.d), w = V.sub(mid, s.o || s.c), h = V.dot(w, d), radial = V.sub(w, V.mul(d, h));
      if (s.type === 'cylinder') out = radial;
      else if (s.type === 'cone') out = V.sub(V.norm(radial), V.mul(d, s.k));
      else out = V.sub(w, V.mul(V.norm(radial), s.R));
    }
    sum += r.area * V.dot(r.n, V.norm(out));
  }
  return Math.sign(sum);
}

/** The cosine of the most a replaced face may tilt (80°). */
const TILT = Math.cos(80 * Math.PI / 180);

/** Where each picked face goes: Map(face → { n: unit outward normal, o: a point of the new plane, dist: the distance when it stays
 *  parallel, else null }). */
function targets(f, ctx, B, M, picked, { fail, resolvePlane }) {
  const out = new Map();
  if (!f.to) {
    for (const [j] of picked) out.set(j, { n: M[j].n, o: V.add(M[j].cen, V.mul(M[j].n, f.distance)), dist: f.distance });
    return out;
  }
  let frame;
  if (f.to.kind === 'face' && f.to.face === 'named') {
    const k = findFace(B.faces, { name: f.to.name });
    if (k < 0 || !(M[k].area > 0)) fail(t('offsetface.err.target_gone', { face: f.to.name }));
    if (B.faces[k].type !== 'plane') fail(t('offsetface.err.target_flat', { face: f.to.name }));
    if (picked.has(k)) fail(t('offsetface.err.target_self'));
    frame = { n: M[k].n, o: M[k].cen };
  } else frame = resolvePlane(f.to, ctx);
  const tn = V.norm(frame.n);
  let moves = false;
  for (const [j] of picked) {
    const c = V.dot(tn, M[j].n);
    if (Math.abs(c) < TILT) fail(t('offsetface.err.tilt', { face: picked.get(j) }));
    const n = c < 0 ? V.mul(tn, -1) : tn;
    if (B.faces[j].type !== 'plane') { moves = true; out.set(j, { n, o: frame.o, dist: null }); continue; }   // MW.2073: a curved face is made flat
    const dist = Math.abs(c) > 1 - 1e-9 ? V.dot(V.sub(frame.o, M[j].cen), M[j].n) : null;
    if (dist === null || Math.abs(dist) > 1e-7) moves = true;
    out.set(j, { n: dist === null ? n : M[j].n, o: frame.o, dist });
  }
  if (!moves) fail(t('offsetface.err.already_there'));
  return out;
}

/**
 * MW.1392: Offset face on round walls, alone or with flat faces. Each full round wall (a hole or a boss) goes through "Resize hole or
 * boss" once, then the flat faces go as they always do, all in this one step. A positive distance adds material: a boss grows and a
 * hole narrows. When anything is refused the body, the named surfaces and the sketch frames are put back as they were.
 */
function offsetRound(f, ctx, B, found, tools) {
  const { fail, resize } = tools;
  const { tol, sag } = surfTables(ctx);
  const flats = [], walls = [], turns = [];
  for (const { ref, j } of found) {
    if (j < 0) fail(t('offsetface.err.face_gone', { face: ref.name }));
    const fc = B.faces[j];
    if (fc.type === 'plane') { flats.push(ref); continue; }
    const face = wordsOfFace(ctx.part, ref.name);
    if (tools.turn && ['cone', 'sphere', 'torus'].includes(fc.type)) {   // ORS4.27: once, also when a file split it and both halves are picked
      const T = tools.turn.read(B, j, ctx);
      if (!turns.some((x) => x.T.faces?.includes(j))) turns.push({ ref, T });
      continue;
    }
    if (fc.type !== 'cylinder') fail(t('offsetface.err.round_kind', { face }));
    if (walls.some((w) => w.W.wall.some((ti) => B.triFace[ti] === j))) continue;   // another piece of a wall already taken
    const W = readWall(B, j, tol, sag);
    if (typeof W === 'string') fail(W === 'resizehole.err.partial' ? t('offsetface.err.round_kind', { face }) : t('offsetface.err.on_face', { why: t(W, { face }), face }));
    const r = W.kind === 'boss' ? W.r + f.distance : W.r - f.distance;   // outward from the metal: away from a boss's axis, toward a hole's
    if (!(r > 10 * tol)) fail(t('offsetface.err.round_gone', { face }), sizeFault('offsetface', 'round_gone'));
    walls.push({ ref, W, r, face });
  }
  const volume0 = ctx.body.volume(), body0 = ctx.body, surfs0 = new Map(ctx.toolSurfs), cands0 = ctx.candidates && new Map(ctx.candidates);
  const undo = () => {
    for (const [map, was] of [[ctx.toolSurfs, surfs0], [ctx.candidates, cands0]]) if (map) { map.clear(); for (const [k, v] of was) map.set(k, v); }
    ctx.body = body0;
  };
  let flat = null, checked = true, warning = null;
  const done = [];
  try {
    for (const { ref, W, r, face } of walls) {
      let out;
      try { out = resize({ id: f.id, type: 'resizehole', name: f.name, faces: [ref], diameter: 2 * r, moveU: 0, moveV: 0 }, ctx); }
      catch (e) {
        if (e?.constructor?.name !== 'FeatureError') throw e;
        fail(t('offsetface.err.on_face', { why: e.message, face }));
      }
      ctx.body = out.body;
      checked = checked && out.info.resizedHole.checked;
      warning = warning || out.warning;
      const h = W.ends.reduce((s, e) => s + e.h, 0) / W.ends.length;
      done.push({ face: ref.name, kind: W.kind, d0: 2 * W.r, d: 2 * r, c: V.add(W.axis.o, V.mul(W.axis.d, h)), axis: [...W.axis.d] });
    }
    for (const { ref } of turns) {
      const out = tools.turn.offset(f, ref, ctx, tools);
      ctx.body = out.body;
      checked = checked && out.checked;
      if (!out.checked) warning = warning || t('offsetface.warn.unchecked');
      done.push(out.wall);
    }
    if (flats.length) {
      flat = offsetStep({ ...f, faces: flats }, ctx, tools);
      checked = checked && flat.info.offsetFace.checked;
      warning = warning || flat.warning;
    }
  } catch (e) { undo(); throw e; }
  const body = flat ? flat.body : ctx.body;
  ctx.body = body0;
  const at = flat?.info.offsetFace;
  return { body, info: { offsetFace: { faces: [...done.map((w) => w.face), ...flats.map((x) => x.name)], distance: f.distance, round: done[0].kind, d0: done[0].d0, d: done[0].d, walls: done,
    wallFirst: found[0].j >= 0 && B.faces[found[0].j].type !== 'plane', ...(at ? { dir: at.dir, at: at.at } : {}), volume0, volume: body.volume(), checked } },
    ...(warning ? { warning } : {}) };
}

/** MW.1352: the bodies of the part as this step finds it (the Bodies list's own ids and names) and the body each corner belongs to. */
export function bodiesOf(ctx, B) {
  const { gm, mesh } = B, nt = mesh.indices.length / 3, runs = gm.runIndex, ids = gm.runOriginalID;
  const triFeature = new Int32Array(nt).fill(-1), triStyle = new Int32Array(nt).fill(-1), featIds = [], styles = [];
  for (let r = 0; r + 1 < runs.length; r++) {
    const fid = ctx.origin?.get(ids[r]), style = ctx.styleOf?.get(ids[r]);
    if (!fid) continue;
    let k = featIds.indexOf(fid);
    if (k < 0) k = featIds.push(fid) - 1;
    const s = style ? styles.push({ feature: fid, body: style.body, colour: style.colour }) - 1 : -1;
    for (let ti = runs[r] / 3; ti < runs[r + 1] / 3; ti++) { triFeature[ti] = k; triStyle[ti] = s; }
  }
  const solids = [...(ctx.results?.values() || [])].flatMap((x) => x.solids || []);
  const list = listBodies(ctx.part, { mesh: { ...mesh, triFace: B.triFace, triFeature, featIds, ...(styles.length ? { styles, triStyle } : {}) }, bodies: solids });
  const ofVert = new Int32Array(mesh.positions.length / 3).fill(-1), ofFace = new Map();
  list.forEach((b, k) => {
    for (const ti of b.tris) {
      for (let c = 0; c < 3; c++) ofVert[mesh.indices[ti * 3 + c]] = k;
      if (B.triFace[ti] >= 0) ofFace.set(B.triFace[ti], k);
    }
  });
  return { list, ofVert, ofFace };
}

/** MW.1352: the volume of each body after the step, from the triangles as they are now. */
export function volumesOf(bodies, P, I) {
  const out = bodies.list.map(() => 0), o = [0, 1, 2].map((k) => P[k]);
  for (let ti = 0; ti < I.length / 3; ti++) {
    const k = bodies.ofVert[I[ti * 3]];
    if (k < 0) continue;
    const [a, b, c] = [0, 1, 2].map((j) => [0, 1, 2].map((x) => P[I[ti * 3 + j] * 3 + x] - o[x]));
    out[k] += V.dot(a, V.cross(b, c)) / 6;
  }
  return out;
}

/** A face in the words the panels use ("top of Extrude1"). */
export function wordsOfFace(part, name) {
  const m = /^(f\d+)\.([a-z]+)/.exec(name || '');
  const g = m && part.features.find((x) => x.id === m[1]);
  if (!g) return name || '?';
  const KINDS = ['start', 'end', 'side', 'wall', 'floor', 'top', 'face'];
  return t('app.face.words', { feature: g.name, kind: KINDS.includes(m[2]) ? t('app.face.kind.' + m[2]) : m[2] });
}

/**
 * MW.1352, MW.1494: a refused step with faces on a part of several bodies says which face of which body it came from, found by
 * trying each picked face by itself (the body, the named surfaces and the sketch frames are put back after every trial).
 */
export function refuseByBody(f, ctx, tools, e, run) {
  if (e?.constructor?.name !== 'FeatureError' || !ctx.body || !f.faces?.length) throw e;
  const B = tools.bodyFaces(ctx), found = f.faces.map((ref) => ({ ref, j: findFace(B.faces, ref) }));
  if (found.some((x) => x.j < 0)) throw e;
  const bodies = bodiesOf(ctx, B);
  if (bodies.list.length < 2) throw e;
  const fails = (ref) => {
    const body = ctx.body, surfs = new Map(ctx.toolSurfs), cands = ctx.candidates && new Map(ctx.candidates);
    try { run({ ...f, faces: [ref] }); return null; }
    catch (x) { if (x?.constructor?.name !== 'FeatureError') throw x; return x; }
    finally {
      ctx.body = body;
      for (const [map, was] of [[ctx.toolSurfs, surfs], [ctx.candidates, cands]]) if (map) { map.clear(); for (const [k, v] of was) map.set(k, v); }
    }
  };
  const nameOf = (j) => bodies.list[bodies.ofFace.get(j)]?.name || '?';
  for (const { ref, j } of found) {
    const bad = f.faces.length === 1 ? e : fails(ref);
    if (bad) tools.fail(t('offsetface.err.on_body', { why: bad.message, face: wordsOfFace(ctx.part, ref.name), body: nameOf(j) }), bad.info);   // MW.1766: the code goes along
  }
  const names = [...new Set(found.map((x) => nameOf(x.j)))];
  tools.fail(t(names.length > 1 ? 'offsetface.err.between' : 'offsetface.err.together', { why: e.message, bodies: names.join(', ') }), e.info);
}

/** MW.1494: for a step with a round wall, the bodies and picked faces as they are before it (the walls are rebuilt by it). */
function roundBodies(f, ctx, tools) {
  if (!ctx.body || !f.faces?.length) return null;
  const B = tools.bodyFaces(ctx), at = f.faces.map((ref) => findFace(B.faces, ref));
  if (!at.some((j) => j >= 0 && B.faces[j].type !== 'plane')) return null;
  const shells = bodiesOf(ctx, B), hit = new Map();
  for (const j of at) { const k = shells.ofFace.get(j); if (k !== undefined) hit.set(k, (hit.get(k) || 0) + 1); }
  return hit.size > 1 ? { shells, hit } : null;
}

function offsetByBody(f, ctx, tools) {
  const run = (g) => offsetStep(g, ctx, tools, true);
  try {
    const was = roundBodies(f, ctx, tools), out = offsetStep(f, ctx, tools);
    if (was && out.info?.offsetFace) {   // per body, the faces taken and the volume before and after
      const keep = ctx.body;
      ctx.body = out.body;
      const after = bodiesOf(ctx, tools.bodyFaces(ctx)).list;
      ctx.body = keep;
      out.info.offsetFace.bodies = [...was.hit.keys()].sort((a, b) => a - b).map((k) => { const x = was.shells.list[k]; return { id: x.id, name: x.name, faces: was.hit.get(k), volume0: x.volume, volume: (after.find((y) => y.id === x.id) || after[k])?.volume }; });
    }
    return out;
  } catch (e) { refuseByBody(f, ctx, tools, e, run); }
}


export function offsetStep(f, ctx, tools, dry = false) {
  const { fail, bodyFaces, resolvePlane } = tools;
  const prob = offsetfaceProblem(f);
  if (prob) fail(t(prob));
  if (!ctx.body) fail(t('offsetface.err.no_body'));
  if (!f.faces?.length) fail(t('offsetface.err.pick'));
  const B = bodyFaces(ctx), Pp = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3, M = measure(B);
  // MW.1392: round walls among the picked faces (a round face of any other kind is refused there in words)
  const found = f.faces.map((ref) => ({ ref, j: findFace(B.faces, ref) }));
  const curves = found.filter((x) => x.j >= 0 && B.faces[x.j].type !== 'plane');
  if (curves.length && !f.to) return offsetRound(f, ctx, B, found, tools);
  if (curves.some((x) => fullRound(B.faces, { ...B.mesh, triFace: B.triFace }, x.j))) fail(t('offsetface.err.round_replace'));
  const picked = new Map(), level = new Set(curves.map((x) => x.j));   // face index → its name as picked; the curved ones, which become flat (MW.2073)
  for (const { ref, j } of found) {
    if (j < 0 || !(M[j].area > 0)) fail(t('offsetface.err.face_gone', { face: ref.name }));
    picked.set(j, B.faces[j].name);
  }
  for (const j of level) if (B.faces.some((o, i) => !picked.has(i) && o.name === B.faces[j].name)) fail(t('offsetface.err.pieces', { face: wordsOfFace(ctx.part, B.faces[j].name) }));
  const first = picked.keys().next().value, name = picked.get(first);
  const to = tools.targets ? tools.targets(B, M, picked) : targets(f, ctx, B, M, picked, { fail, resolvePlane });   // MW.1494: Turn gives its own planes
  for (const j of level) M[j] = { ...M[j], n: to.get(j).n };   // from here on it looks the way it will

  const onFace = new Set();
  for (let ti = 0; ti < nt; ti++) if (picked.has(B.triFace[ti])) for (let k = 0; k < 3; k++) onFace.add(I[ti * 3 + k]);
  const around = new Map([...onFace].map((i) => [i, []]));   // moved point → the triangles that use it
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) around.get(I[ti * 3 + k])?.push(ti);

  // a curved neighbor is carried along when every facet of it runs along the normal of each picked face it touches
  const curved = new Map();   // face index → normals of the picked faces it touches
  for (const tris of around.values()) {
    const ns = tris.filter((ti) => picked.has(B.triFace[ti])).map((ti) => B.triFace[ti]);
    for (const ti of tris) {
      const j = B.triFace[ti];
      if (j < 0 || picked.has(j) || B.faces[j].type === 'plane') continue;
      if (!curved.has(j)) curved.set(j, new Set());
      for (const p of ns) curved.get(j).add(p);
    }
  }
  // a round wall whose axis lies along the offset stays on its surface whatever its facets look like (an opened STEP part's may lean)
  for (const [j, ps] of curved) {
    const fc = B.faces[j];
    if (fc.type === 'cylinder' && [...ps].every((p) => Math.abs(V.dot(V.norm(fc.axis.d), M[p].n)) > 1 - 1e-9)) curved.delete(j);
  }
  if (curved.size) for (let ti = 0; ti < nt; ti++) {
    const j = B.triFace[ti], ps = curved.get(j);
    if (!ps) continue;
    const r = triNormal(Pp, I, ti);
    if (r.good) for (const p of ps) if (Math.abs(V.dot(r.n, M[p].n)) > 1e-4) fail(t('offsetface.err.curved_neighbor', { face: B.faces[j].name || '?' }));
  }

  // how far each moved corner has to go to reach its face's new plane: n · shift = r
  const reach = (j, i) => (to.get(j).dist !== null ? to.get(j).dist : V.dot(to.get(j).n, V.sub(to.get(j).o, [Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]])));
  const shift = new Map(), disp = new Map();
  for (const [i, tris] of around) {
    const own = [], flat = [], round = [];
    const faces = new Set();
    for (const ti of tris) {
      const j = B.triFace[ti];
      if (j >= 0 && (B.faces[j].type === 'plane' || level.has(j))) {
        if (!faces.has(j)) { faces.add(j); (picked.has(j) ? own : flat).push(picked.has(j) ? [to.get(j).n, reach(j, i), j] : [M[j].n, 0, j]); }
        continue;
      }
      const r = triNormal(Pp, I, ti);
      if (r.good) round.push([r.n, j]);
    }
    // a round wall runs exactly along the offset (checked above): what a facet's 32-bit normal has along it is dropped
    const cons = [...own, ...flat, ...round.map(([n, j]) => { let m = n; for (const [, , o] of own) m = V.sub(m, V.mul(M[o].n, V.dot(m, M[o].n))); return [V.norm(m), 0, j]; })];
    const slack = 1e-4 * Math.max(0, ...own.map((c) => Math.abs(c[1]))) + 1e-9;
    // a point inside a picked face (no wall at it) goes straight along the face's old normal, so it stays inside the outline
    const inner = !flat.length && !round.length && own.length === 1 ? M[own[0][2]].n : null;
    const got = inner ? { d: V.mul(inner, own[0][1] / V.dot(own[0][0], inner)) } : solveCorner(cons, slack);
    if (got.bad) {
      const j = got.bad[2], same = j >= 0 && !picked.has(j) && own.some(([n]) => Math.abs(V.dot(n, got.bad[0])) > 1 - 1e-6);
      fail(t(same ? 'offsetface.err.coplanar' : 'offsetface.err.corner', { face: (j >= 0 && B.faces[j].name) || name }));
    }
    shift.set(i, got.d);
    disp.set(fkey([Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]]), got.d);
  }

  const { tol, byName } = surfTables(ctx);
  const moved = new Set(onFace);
  // MW.2073: where a curved face stands out over its new plane, its highest point comes down to it, and the points on the walls with it
  const top = (j) => { let h = 0; for (const [i, tris] of around) if (tris.some((ti) => B.triFace[ti] === j)) h = Math.max(h, -reach(j, i)); return h; };
  const from = (j) => { const h = level.has(j) && top(j); return level.has(j) ? { dist: h > tol ? -h : 0, cen: V.add(to.get(j).o, V.mul(M[j].n, h)) } : { dist: to.get(j).dist, cen: M[j].cen }; };
  for (const [i, d] of slides(B, M, picked, onFace, from, tol)) { moved.add(i); disp.set(fkey([Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]]), d); }
  const moveP = (p) => { const d = disp.get(fkey(p)); return d ? V.add(p, d) : p; };
  let newP = Float64Array.from(Pp);
  for (const i of moved) newP.set(moveP([Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]]), i * 3);
  const bad = overturned(B, newP, moved), drop = new Set();
  // MW.2073: a point between a levelled face and one flat face beside it comes to lie on a straight edge: it goes
  if (level.size) for (const [i, tris] of around) {
    const at = [...new Set(tris.map((ti) => B.triFace[ti]))], wall = at.find((j) => !picked.has(j));
    if (at.length !== 2 || !at.some((j) => level.has(j)) || !(wall >= 0) || B.faces[wall].type !== 'plane') continue;
    drop.add(i);
    bad.add(wall);
  }
  for (const j of level) bad.add(j);
  let movedTri, cut, body, before, faceOf, indices = I;
  if (bad.size) ({ movedTri, indices, cut, body, before, faceOf } = retriangulate(ctx, B, M, newP, moved, bad, { fail, name, level, drop, tol }));
  else ({ newP, movedTri, cut, body, before } = warpFace(ctx, { Pp, I, nt, onFace: moved }, moveP, { fail, ns: 'offsetface', name }));
  const kept = level.size ? new Set(indices) : null;   // the points inside a curved face are gone
  const touch = touches(Pp, newP, indices, kept ? new Set([...onFace].filter((i) => kept.has(i))) : onFace, movedTri, tol);
  if (touch || (level.size && passedOver(Pp, newP, I, indices, faceOf, to, level, moved, tol))) fail(t('offsetface.err.cuts', { face: name }), sizeFault('offsetface', 'cuts'));
  if (dry) return null;
  // MW.1352: faces on more than one body: each of those bodies, before and after
  const shells = bodiesOf(ctx, B), hit = new Map();
  for (const [j] of picked) { const k = shells.ofFace.get(j); if (k !== undefined) hit.set(k, (hit.get(k) || 0) + 1); }
  const after = hit.size > 1 ? volumesOf(shells, newP, indices) : null;
  const perBody = after && [...hit.keys()].sort((a, b) => a - b).map((k) => ({ id: shells.list[k].id, name: shells.list[k].name, faces: hit.get(k), volume0: shells.list[k].volume, volume: after[k] }));

  // the surfaces after the step
  const np = (i) => [newP[i * 3], newP[i * 3 + 1], newP[i * 3 + 2]];
  const faceVerts = B.faces.map(() => new Set());
  for (let ti = 0; ti < nt; ti++) if (B.triFace[ti] >= 0) for (let k = 0; k < 3; k++) faceVerts[B.triFace[ti]].add(I[ti * 3 + k]);
  const changes = new Map(), added = [], planes = new Map();   // planes: "oid:k" → { oid, k, by, pts, keep }
  const flats = new Map();   // MW.2073: the records of the curved faces that became flat: "oid:k" → the points of their outlines
  for (const j of level) for (const { oid, k } of byName.get(picked.get(j)) || []) {
    const s = ctx.toolSurfs.get(oid)[k], ck = oid + ':' + k;
    if (s.type !== 'plane' || s.group) flats.set(ck, { s, n: to.get(j).n, pts: [...(flats.get(ck)?.pts || []), ...[...faceVerts[j]].filter((i) => kept.has(i)).map(np)] });
  }
  for (const [ck, { s, n, pts }] of flats) changes.set(ck, levelled(s, n, pts, tol));
  for (const [j, nm] of picked) {
    if (level.has(j)) continue;
    for (const { oid, k } of recordsOf(ctx, byName, nm, M[j], tol)) {
      const ck = oid + ':' + k, e = planes.get(ck) || { oid, k, pts: [], keep: false };
      e.pts.push(...[...faceVerts[j]].map(np));
      e.j = j;
      // another piece of the same face that stays where it is keeps the old record
      e.keep ||= B.faces.some((o, i) => !picked.has(i) && o.name === nm && Math.abs(V.dot(V.sub(M[i].cen, M[j].cen), M[j].n)) <= tol * 20);
      planes.set(ck, e);
    }
  }
  for (const [ck, e] of planes) {
    const old = ctx.toolSurfs.get(e.oid)[e.k], goal = to.get(e.j);
    let rec;
    if (goal.dist === null) {   // the face tilted: a new plane, without the bounds that belonged to the old one
      const { within, span, ...plain } = old;
      rec = { ...plain, o: e.pts[0], n: V.dot(old.n, M[e.j].n) < 0 ? V.mul(goal.n, -1) : goal.n };
    } else {
      const by = V.mul(M[e.j].n, goal.dist), moved = { ...old, o: V.add(old.o, by) };
      if (old.within) moved.within = { ...old.within, o: V.add(old.within.o, by) };
      if (old.span) moved.span = { ...old.span, a: V.add(old.span.a, by) };
      rec = moved.within || moved.span ? widen(moved, e.pts, tol) : moved;
    }
    if (e.keep) added.push({ oid: e.oid, rec }); else changes.set(ck, rec);
  }
  // the walls keep their surfaces; the bounds that tell coincident surfaces apart take in the new points
  B.faces.forEach((fc, j) => {
    if (picked.has(j) || !fc.name || ![...faceVerts[j]].some((i) => onFace.has(i))) return;
    for (const { oid, k } of byName.get(fc.name) || []) {
      const ck = oid + ':' + k, old = changes.get(ck) || ctx.toolSurfs.get(oid)[k];
      if (!planes.has(ck) && (old.within || old.span)) changes.set(ck, widen(old, [...faceVerts[j]].map(np), tol));
    }
  });
  const surfs0 = new Map(ctx.toolSurfs), cands0 = ctx.candidates && new Map(ctx.candidates);
  // sketches on a moved face, made in later steps, go with it
  for (const [j, nm] of picked) if (!B.faces.some((o, i) => !picked.has(i) && o.name === nm)) follow(ctx, nm, (fr) => {
    if (!(V.dot(fr.n, M[j].n) > 1 - 1e-6)) return fr;
    const goal = to.get(j);
    if (goal.dist !== null) return { ...fr, o: V.add(fr.o, V.mul(M[j].n, goal.dist)) };
    const o = V.add(fr.o, V.mul(M[j].n, V.dot(goal.n, V.sub(goal.o, fr.o)) / V.dot(goal.n, M[j].n))), x = V.norm(V.sub(fr.x, V.mul(goal.n, V.dot(fr.x, goal.n))));
    return { ...fr, o, x, y: V.cross(goal.n, x), n: goal.n };
  });
  // MW.2073: the round side of an extrude or a revolve, once flat, takes a sketch as the flat sides do
  for (const j of level) {
    const m = /^(f\d+)\.side:([^@#]+)$/.exec(picked.get(j)), list = m && ctx.candidates?.get(m[1]), { n, o } = to.get(j);
    if (list && !list.some((c) => c.ref.face === 'side' && c.ref.entity === m[2])) ctx.candidates.set(m[1], [...list, { ref: { face: 'side', entity: m[2] }, frame: V.frameFor(n, V.add(M[j].cen, V.mul(n, V.dot(n, V.sub(o, M[j].cen))))) }]);
  }
  putSurfs(ctx, changes);
  for (const { oid, rec } of added) ctx.toolSurfs.set(oid, [...ctx.toolSurfs.get(oid), rec]);
  if (level.size) {   // MW.2073: a flat face where a curved one was must not take the name of another face in that plane, or lose its own
    const was = ctx.body;
    ctx.body = body;
    const R = bodyFaces(ctx);
    ctx.body = was;
    if (!readsRight(B, R, newP, indices, faceOf, level)) {
      for (const [map, old] of [[ctx.toolSurfs, surfs0], [ctx.candidates, cands0]]) if (map) { map.clear(); for (const [k, v] of old) map.set(k, v); }
      fail(t('offsetface.err.same_plane', { face: wordsOfFace(ctx.part, B.faces[[...level][0]].name) }));
    }
  }

  const goal = to.get(first), travel = V.dot(goal.n, V.sub(goal.o, M[first].cen)) / V.dot(goal.n, M[first].n);
  const at = V.add(M[first].cen, V.mul(M[first].n, travel));
  return { body, info: { offsetFace: { faces: [...picked.values()], distance: f.to ? null : f.distance, replaced: !!f.to, dir: [...M[first].n], at, volume0: before, volume: body.volume(), moved: onFace.size, checked: cut === false && touch === false, ...(perBody ? { bodies: perBody } : {}) } },
    ...(cut === null || touch === null ? { warning: t('offsetface.warn.unchecked') } : {}) };
}

/** Disjoint sets over face indices. */
function sets(n) {
  const p = Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
  return { find, join: (a, b) => { const x = find(a), y = find(b); if (x !== y) p[x] = y; } };
}

function mergeStep(f, ctx, { fail, bodyFaces }) {
  if (!ctx.body) fail(t('mergefaces.err.no_body'));
  const refs = Array.isArray(f.faces) ? f.faces : [];
  if (!f.all && refs.length < 2) fail(t('mergefaces.err.pick'));
  const B = bodyFaces(ctx), I = B.mesh.indices, nt = I.length / 3, M = measure(B);
  const picks = [...new Set(refs.map((ref) => {
    const j = findFace(B.faces, ref);
    if (j < 0) fail(t('mergefaces.err.face_gone', { face: ref.name }));
    if (B.faces[j].type !== 'plane' && !ROUND.has(B.faces[j].type)) fail(t('mergefaces.err.not_flat', { face: ref.name }));
    return j;
  }))];
  const { tol, byName, size } = surfTables(ctx);
  const onePlane = (a, b) => B.faces[a].type === 'plane' && B.faces[b].type === 'plane' && M[a].area > 0 && M[b].area > 0
    && V.dot(M[a].n, M[b].n) > 1 - 1e-9 && Math.abs(V.dot(V.sub(M[b].cen, M[a].cen), M[a].n)) <= tol * 4;
  // round faces: one surface within the file's own tolerance where it says one (never under the mesh's 32-bit rounding, never
  // over a thousandth of the body however loose a file claims to be), looking the same way
  const tris = B.faces.map(() => []);
  for (let ti = 0; ti < nt; ti++) if (B.triFace[ti] >= 0) tris[B.triFace[ti]].push(ti);
  const recsNamed = (name) => (byName.get(name) || []).map(({ oid, k }) => ({ oid, k, rec: ctx.toolSurfs.get(oid)[k] }));
  const surf = B.faces.map((fc) => (ROUND.has(fc.type) ? surfOfFace(fc) : null));
  const fileTol = B.faces.map((fc) => Math.max(0, ...recsNamed(fc.name).map((x) => x.rec.tol || 0)));
  const tolOf = (a, b) => Math.max(tol, Math.min(Math.max(fileTol[a], fileTol[b]), 1e-3 * size));
  const way = new Map(), looks = (j) => { if (!way.has(j)) way.set(j, facing(B, surf[j], j, tris)); return way.get(j); };
  const oneRound = (a, b) => surf[a] && sameSurface(surf[a], surf[b], tolOf(a, b), size) && looks(a) === looks(b);
  const oneFace = (a, b) => onePlane(a, b) || !!oneRound(a, b);

  // which faces meet along an edge, and which belong to one piece of the part
  const edges = new Map(), meet = [], body = sets(B.faces.length);
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) {
    const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u * 4294967296 + v : v * 4294967296 + u, j = B.triFace[ti];
    const was = edges.get(key);
    if (was === undefined) edges.set(key, j);
    else if (j >= 0 && was >= 0 && was !== j) { meet.push([was, j]); body.join(was, j); }
  }
  let wanted = null;
  if (!f.all) wanted = new Set(picks);
  else if (picks.length) wanted = new Set(B.faces.map((_, j) => j).filter((j) => picks.some((p) => body.find(p) === body.find(j))));
  const flat = sets(B.faces.length);
  for (const [a, b] of meet) if ((!wanted || (wanted.has(a) && wanted.has(b))) && oneFace(a, b)) flat.join(a, b);
  const groups = new Map();
  B.faces.forEach((_, j) => { if (!wanted || wanted.has(j)) { const r = flat.find(j); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(j); } });
  const joins = [...groups.values()].filter((g) => g.length > 1);
  if (!f.all) {
    const alone = picks.filter((j) => !joins.some((g) => g.includes(j)));
    if (alone.length) {
      const j = alone[0];
      fail(t(picks.some((o) => o !== j && oneFace(j, o)) ? 'mergefaces.err.apart' : 'mergefaces.err.planes', { face: B.faces[j].name }));
    }
  }
  if (!joins.length) return { info: { mergedFaces: { groups: 0, faces: 0, into: [], gone: [] } }, warning: t('mergefaces.warn.nothing') };

  const changes = new Map(), into = [], gone = new Set();
  let count = 0;
  joins.forEach((g, gi) => {
    const keep = g.reduce((a, b) => (M[b].area > M[a].area * (1 + 1e-9) ? b : a));
    const name = B.faces[keep].name, join = `${f.id}:${gi}`;
    const was = new Set();
    for (const j of g) {
      if (B.faces[j].name !== name) was.add(B.faces[j].name);
      for (const w of B.faces[j].was || []) if (w !== name) was.add(w);
    }
    for (const j of g) {
      const recs = surf[j]
        ? recsNamed(B.faces[j].name).filter((x) => x.rec.type === surf[j].type && sameSurface(surf[j], surfOfFace(x.rec), tolOf(j, j), size))
        : recordsOf(ctx, byName, B.faces[j].name, M[j], tol);
      if (!recs.length) fail(t('mergefaces.err.face_gone', { face: B.faces[j].name }));
      for (const { oid, k } of recs) changes.set(oid + ':' + k, { ...ctx.toolSurfs.get(oid)[k], name, join, was: [...was] });
    }
    count += g.length; into.push(name); for (const w of was) gone.add(w);
  });
  putSurfs(ctx, changes);
  return { info: { mergedFaces: { groups: joins.length, faces: count, into, gone: [...gone] } } };
}

export function installDirectfaceMesh(FEATURES, tools) {
  FEATURES.offsetface = (f, ctx) => offsetByBody(f, ctx, { ...tools, resize: (g, c) => FEATURES.resizehole(g, c) });
  FEATURES.mergefaces = (f, ctx) => mergeStep(f, ctx, tools);
}
