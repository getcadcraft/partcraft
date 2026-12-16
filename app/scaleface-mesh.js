/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scaleface-mesh.js — 0.14 MW.400: the Scale face feature on the mesh kernel (DOM-free).
 *
 * The picked flat face is a named face of the body so far: the points of its own triangles are the points on the face, so a second
 * face lying in the same plane elsewhere on the part is never touched. Each of them moves in the face's plane toward or away from the
 * fixed point (the middle of the face, the centre of area of its outline, unless a point is given): uniformly by `factor`, or in one
 * direction by `factor` and across it by `factor2`. The body is warped (manifold's warp keeps every triangle's tool and flat-face id),
 * so the walls that share those points follow. Then:
 *   - a result that is empty, not a valid solid, of volume zero or less, with a flipped triangle, or that cuts through itself is refused;
 *   - the named surfaces are refitted on the new points: the scaled face stays the same plane; a wall that was a plane is a plane with a
 *     new normal; a cylinder or cone wall (a uniform scale about a point on its axis) is a cone; anything else is `other`.
 * Result: { body, info: { scaled: { face, mode, factor, factor2, area, volume0, volume, moved, surfaces: [{ name, from, to }], checked } } }
 * and the tools' surface lists in ctx.toolSurfs are replaced (never edited in place: checkpoints share them).
 */
import * as V from './vec.js';
import { findFace } from './brep.js';
import * as MF from './meshfaces.js';
import { scalefaceProblem } from './scaleface.js';
import { t } from './i18n.js';

const CHECK_CAP = 6e7;   // edges × triangles the self-cut test may run through; beyond it the test is skipped and the step says so

/** Segment p→q through the inside of triangle abc? (touching edges and corners do not count.) */
function pierces(p, q, a, b, c) {
  const d = V.sub(q, p), e1 = V.sub(b, a), e2 = V.sub(c, a), h = V.cross(d, e2), det = V.dot(e1, h);
  if (Math.abs(det) <= 1e-12 * V.len(d) * V.len(e1) * V.len(e2)) return false;
  const f = 1 / det, s = V.sub(p, a), u = f * V.dot(s, h), eps = 1e-6;
  if (u <= eps || u >= 1 - eps) return false;
  const qv = V.cross(s, e1), v = f * V.dot(d, qv);
  if (v <= eps || u + v >= 1 - eps) return false;
  const tt = f * V.dot(e2, qv);
  return tt > eps && tt < 1 - eps;
}

/** Does any moved triangle's edge pass through another triangle, or any edge through a moved triangle? → true | false | null (too big to say). */
export function cutsItself(P, I, movedTri) {
  const nt = I.length / 3, pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const moved = [];
  for (let ti = 0; ti < nt; ti++) if (movedTri[ti]) moved.push(ti);
  const edgesOf = (tris) => { const s = new Map(); for (const ti of tris) for (let k = 0; k < 3; k++) { const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3]; s.set(u < v ? u * 4294967296 + v : v * 4294967296 + u, [u, v]); } return [...s.values()]; };
  const eMoved = edgesOf(moved), eAll = edgesOf(Array.from({ length: nt }, (_, i) => i));
  if (nt * (eMoved.length + moved.length * 3) > CHECK_CAP) return null;
  const bb = new Float64Array(nt * 6);
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) {
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < 3; j++) { const x = P[I[ti * 3 + j] * 3 + k]; lo = Math.min(lo, x); hi = Math.max(hi, x); }
    bb[ti * 6 + k] = lo; bb[ti * 6 + 3 + k] = hi;
  }
  const hit = (u, v, ti) => {
    if (I[ti * 3] === u || I[ti * 3 + 1] === u || I[ti * 3 + 2] === u || I[ti * 3] === v || I[ti * 3 + 1] === v || I[ti * 3 + 2] === v) return false;
    const p = pt(u), q = pt(v);
    for (let k = 0; k < 3; k++) if (Math.max(p[k], q[k]) < bb[ti * 6 + k] || Math.min(p[k], q[k]) > bb[ti * 6 + 3 + k]) return false;
    return pierces(p, q, pt(I[ti * 3]), pt(I[ti * 3 + 1]), pt(I[ti * 3 + 2]));
  };
  for (const [u, v] of eMoved) for (let ti = 0; ti < nt; ti++) if (hit(u, v, ti)) return true;
  for (const ti of moved) for (const [u, v] of eAll) if (hit(u, v, ti)) return true;
  return false;
}

/* The next four are shared with Move face (moveface-mesh.js, 0.15 MW.790): `ns` picks the message family (`<ns>.err.*`). */

/** The picked flat face of the body so far: its own triangles' points, outward normal, area and centre of area. */
export function flatFace(ctx, ref, { bodyFaces, fail, ns }) {
  const B = bodyFaces(ctx), Pp = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3;
  const fi = findFace(B.faces, ref);
  if (fi < 0) fail(t(ns + '.err.face_gone', { face: ref.name }));
  if (B.faces[fi].type !== 'plane') fail(t(ns + '.err.not_flat', { face: ref.name }));
  const vert = (i) => [Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]];
  const onFace = new Set();
  let nn = [0, 0, 0], area = 0, cen = [0, 0, 0];
  for (let ti = 0; ti < nt; ti++) {
    if (B.triFace[ti] !== fi) continue;
    const a = vert(I[ti * 3]), b = vert(I[ti * 3 + 1]), c = vert(I[ti * 3 + 2]), cr = V.cross(V.sub(b, a), V.sub(c, a)), A = V.len(cr) / 2;
    nn = V.add(nn, cr); area += A; cen = V.add(cen, V.mul(V.add(V.add(a, b), c), A / 3));
    for (let k = 0; k < 3; k++) onFace.add(I[ti * 3 + k]);
  }
  if (!(area > 0)) fail(t(ns + '.err.face_gone', { face: ref.name }));
  // 0.15 MW.820: the other half of a split face shares the cut line's points and lies in the same plane: moving them would bend it
  const own = V.norm(nn), size = Math.sqrt(area);
  for (let ti = 0; ti < nt; ti++) {
    const j = B.triFace[ti], o = B.faces[j];
    if (j < 0 || j === fi || !o || o.type !== 'plane' || !(o.split || B.faces[fi].split) || Math.abs(V.dot(own, o.n)) < 1 - 1e-6) continue;
    for (let k = 0; k < 3; k++) if (onFace.has(I[ti * 3 + k]) && Math.abs(V.dot(V.sub(vert(I[ti * 3 + k]), o.o), o.n)) <= 1e-5 * size + 1e-6) fail(t('splitface.err.beside', { face: ref.name, other: o.name }));
  }
  return { B, Pp, I, nt, fi, onFace, n: V.norm(nn), area, cen: V.mul(cen, 1 / area) };
}

/** The face's points go where moveP says and the body is warped after them. A flipped triangle, a result that cuts through itself and
 *  a result that is no solid are refused. → { newP, movedTri, cut (false | null = too big to say), body, before } */
export function warpFace(ctx, { Pp, I, nt, onFace }, moveP, { fail, ns, name }) {
  const vert = (i) => [Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]];
  const key = (p) => `${Math.fround(p[0])},${Math.fround(p[1])},${Math.fround(p[2])}`;
  const fresh = new Set();   // the face's points (as 32-bit floats, the way the mesh lists them)
  for (const i of onFace) fresh.add(key(vert(i)));
  const newP = Float64Array.from(Pp);
  for (const i of onFace) { const q = moveP(vert(i)); newP[i * 3] = q[0]; newP[i * 3 + 1] = q[1]; newP[i * 3 + 2] = q[2]; }

  // refuse a fold before building anything: a flipped triangle, or an edge through a triangle
  const movedTri = new Uint8Array(nt);
  for (let ti = 0; ti < nt; ti++) if (onFace.has(I[ti * 3]) || onFace.has(I[ti * 3 + 1]) || onFace.has(I[ti * 3 + 2])) movedTri[ti] = 1;
  const nrm = (P, ti) => V.cross(V.sub([P[I[ti * 3 + 1] * 3], P[I[ti * 3 + 1] * 3 + 1], P[I[ti * 3 + 1] * 3 + 2]], [P[I[ti * 3] * 3], P[I[ti * 3] * 3 + 1], P[I[ti * 3] * 3 + 2]]),
    V.sub([P[I[ti * 3 + 2] * 3], P[I[ti * 3 + 2] * 3 + 1], P[I[ti * 3 + 2] * 3 + 2]], [P[I[ti * 3] * 3], P[I[ti * 3] * 3 + 1], P[I[ti * 3] * 3 + 2]]));
  for (let ti = 0; ti < nt; ti++) {
    if (!movedTri[ti]) continue;
    const a = nrm(Pp, ti), b = nrm(newP, ti), la = V.len(a), lb = V.len(b);
    if (la > 1e-12 && (lb < 1e-9 * la || V.dot(a, b) < 0)) fail(t(ns + '.err.folds', { face: name }));
  }
  const cut = cutsItself(newP, I, movedTri);
  if (cut) fail(t(ns + '.err.cuts', { face: name }));

  // the warp
  const before = ctx.body.volume();
  const body = ctx.T(ctx.body.warp((p) => {
    if (!fresh.has(key(p))) return;
    const q = moveP(p);
    p[0] = q[0]; p[1] = q[1]; p[2] = q[2];
  }));
  if (body.status() !== 'NoError' || body.isEmpty() || !(body.volume() > 0)) fail(t(ns + '.err.not_solid'));
  return { newP, movedTri, cut, body, before };
}

/** The tools' surfaces by name, with the tolerances the refit uses (call before ctx.body is replaced). */
export function surfTables(ctx) {
  const gm = ctx.body.getMesh(), size = (() => { const bb = ctx.body.boundingBox(); return Math.max(1e-9, V.len(V.sub(bb.max, bb.min))); })();
  const tol = 2e-6 * size + 1e-7, sag = 1.5 * (1 - Math.cos(Math.PI / Math.max(8, ctx.part.resolution || 64)));
  const byName = new Map();
  for (const oid of new Set(gm.runOriginalID)) (ctx.toolSurfs.get(oid) || []).forEach((s, k) => { if (s.name) (byName.get(s.name) || byName.set(s.name, []).get(s.name)).push({ oid, k }); });
  return { size, tol, sag, byName };
}

/** Replace records ("oid:k" → record) in the tools' surface lists (never edited in place: checkpoints share them). */
export function putSurfs(ctx, changes) {
  const lists = new Map();
  for (const [ck, rec] of changes) {
    const [oid, k] = ck.split(':').map(Number);
    if (!lists.has(oid)) lists.set(oid, [...ctx.toolSurfs.get(oid)]);
    lists.get(oid)[k] = rec;
  }
  for (const [oid, list] of lists) ctx.toolSurfs.set(oid, list);
}

export function installScalefaceMesh(FEATURES, { fail, bodyFaces }) {
  FEATURES.scaleface = (f, ctx) => {
    const prob = scalefaceProblem(f);
    if (prob) fail(t(prob));
    if (!ctx.body) fail(t('scaleface.err.no_body'));
    if (!f.faces?.length) fail(t('scaleface.err.pick'));
    const ref = f.faces[0];
    const face = flatFace(ctx, ref, { bodyFaces, fail, ns: 'scaleface' });
    const { B, Pp, I, nt, fi, onFace, n, area, cen } = face;
    const vert = (i) => [Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]];
    const f1 = f.factor, f2 = f.mode === 'one' ? (f.factor2 ?? 1) : f.factor;
    const uniform = f.mode === 'uniform' || f1 === f2;
    let o = cen;
    if (f.about) o = V.sub(f.about, V.mul(n, V.dot(V.sub(f.about, cen), n)));   // a picked point is taken into the face's plane

    // the in-plane map
    let u = null, w = null;
    if (!uniform) {
      const axis = Array.isArray(f.dir) ? f.dir : { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[f.dir];
      const din = V.sub(V.norm(axis), V.mul(n, V.dot(V.norm(axis), n)));
      if (V.len(din) < 1e-6) fail(t('scaleface.err.dir_normal', { face: ref.name }));
      u = V.norm(din); w = V.cross(n, u);
    }
    const moveP = (p) => {
      const v = V.sub(p, o);
      if (uniform) return V.add(o, V.mul(v, f1));
      return V.add(o, V.add(V.mul(u, f1 * V.dot(v, u)), V.mul(w, f2 * V.dot(v, w))));
    };
    const { newP, cut, body, before } = warpFace(ctx, face, moveP, { fail, ns: 'scaleface', name: ref.name });

    // the named surfaces on the new points
    const { tol, sag, size, byName } = surfTables(ctx);
    const faceVerts = B.faces.map(() => new Set());
    for (let ti = 0; ti < nt; ti++) if (B.triFace[ti] >= 0) for (let k = 0; k < 3; k++) faceVerts[B.triFace[ti]].add(I[ti * 3 + k]);
    const np = (i) => [newP[i * 3], newP[i * 3 + 1], newP[i * 3 + 2]];
    const changes = new Map();   // "oid:k" → the new record
    const report = [];
    B.faces.forEach((fc, j) => {
      if (j === fi || !fc.name) return;
      const vs = [...faceVerts[j]];
      if (!vs.some((i) => onFace.has(i))) return;
      for (const { oid, k } of byName.get(fc.name) || []) {
        const old = ctx.toolSurfs.get(oid)[k];
        const rec = refit(old, vs.map(np), vs.map(vert), n, o, { uniform, tol, sag, size });
        changes.set(oid + ':' + k, rec);
        report.push({ name: fc.name, from: old.type, to: rec.type });
      }
    });
    // the scaled face stays the same plane; the bounds that tell coincident surfaces apart are widened to take in the new points
    for (const { oid, k } of byName.get(B.faces[fi].name) || []) {
      const old = ctx.toolSurfs.get(oid)[k];
      if (old.within || old.span) changes.set(oid + ':' + k, widen(old, [...onFace].map(np), tol));
    }
    putSurfs(ctx, changes);

    return { body, info: { scaled: { face: ref.name, mode: f.mode, factor: f1, factor2: f2, area, volume0: before, volume: body.volume(), moved: onFace.size, surfaces: report, checked: cut === false } },
      ...(cut === null ? { warning: t('scaleface.warn.unchecked') } : {}) };
  };
}

/** Widen a bounded plane's within / span so the points still lie in them. */
export function widen(s, pts, tol) {
  const r = { ...s };
  if (s.within) { const m = Math.max(...pts.map((p) => { const v = V.sub(p, s.within.o); return V.len(V.sub(v, V.mul(s.within.d, V.dot(v, s.within.d)))); })); r.within = { ...s.within, r: Math.max(s.within.r, m + tol) }; }
  if (s.span) {
    const us = pts.map((p) => V.dot(V.sub(p, s.span.a), s.span.d)), lo = Math.min(0, ...us), hi = Math.max(s.span.len, ...us);
    r.span = { a: V.add(s.span.a, V.mul(s.span.d, lo)), d: s.span.d, len: hi - lo };
  }
  return r;
}

/** The surface `old` after its points (`pts`, were `was`) moved, as a surface record of the same name. */
export function refit(old, pts, was, n0, o0, { uniform, tol, sag, size }) {
  const name = old.name;
  if (old.type === 'plane') {
    let nn = [0, 0, 0];
    // Newell's normal over the face's boundary is not available here; the plane is fitted through the points instead
    const c = V.mul(pts.reduce((s, p) => V.add(s, p), [0, 0, 0]), 1 / pts.length);
    // the plane through the old plane's line of intersection with the scaled face's plane is the same for all moved points; take the
    // best normal from the farthest-apart triple (largest cross product) so a thin sliver does not decide it
    let best = 0;
    const m = pts.length, step = Math.max(1, Math.floor(m / 24));
    for (let a = 0; a < m; a += step) for (let b = a + step; b < m; b += step) for (let d = b + step; d < m; d += step) {
      const cr = V.cross(V.sub(pts[b], pts[a]), V.sub(pts[d], pts[a])), l = V.len(cr);
      if (l > best) { best = l; nn = cr; }
    }
    if (!(best > 1e-12 * size * size)) return MF.other(name);
    let nu = V.norm(nn);
    if (V.dot(nu, old.n) < 0) nu = V.mul(nu, -1);
    if (!pts.every((p) => Math.abs(V.dot(V.sub(p, c), nu)) <= tol * 20)) return MF.other(name);
    return { ...MF.plane(name, nu, c), ...(old.within || old.span ? widen(old, pts, tol) : {}), n: nu, o: c };
  }
  if ((old.type === 'cylinder' || old.type === 'cone') && uniform && Math.abs(V.dot(old.axis.d, n0)) > 1 - 1e-6) {
    const ax = old.axis, v0 = V.sub(o0, ax.o);
    if (V.len(V.sub(v0, V.mul(ax.d, V.dot(v0, ax.d)))) <= 1e-6 * size + tol) {   // the fixed point lies on the axis: the circles stay centred on it
      const rh = pts.map((p) => { const v = V.sub(p, ax.o), h = V.dot(v, ax.d); return [V.len(V.sub(v, V.mul(ax.d, h))), h]; });
      const hmin = Math.min(...rh.map((x) => x[1])), hmax = Math.max(...rh.map((x) => x[1]));
      if (hmax - hmin > 20 * tol) {
        const rLo = Math.max(...rh.filter((x) => x[1] <= hmin + 20 * tol).map((x) => x[0])), rHi = Math.max(...rh.filter((x) => x[1] >= hmax - 20 * tol).map((x) => x[0]));
        const b = (rHi - rLo) / (hmax - hmin);
        if (rh.every(([r, h]) => { const l = rLo + b * (h - hmin); return r <= l + tol * 20 && r >= l - (tol * 20 + sag * Math.max(l, 0)); })) {
          if (Math.abs(b) < 1e-9) return MF.cylinder(name, ax.o, ax.d, rLo);
          const h0 = hmin - rLo / b, apex = V.add(ax.o, V.mul(ax.d, h0));
          return MF.cone(name, apex, b > 0 ? ax.d : V.mul(ax.d, -1), Math.abs(b));
        }
      }
    }
  }
  return MF.other(name);
}
