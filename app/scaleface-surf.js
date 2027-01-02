/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scaleface-surf.js — helpers shared by the mesh builds that move a face's points (scaleface-mesh.js, resizehole-mesh.js,
 * scaleround-mesh.js): the self-cut test and the tools' surface records. Kept apart so those files do not import each other
 * in a circle (the exact kernel's worker refuses one).
 */
import * as V from './vec.js';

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

/** Does any moved triangle's edge pass through another triangle, or any edge through a moved triangle? → true | false | null (too big to say).
 *  own (ORS4.27): the triangles of one surface known to be sound by itself: they are not tested against each other. */
export function cutsItself(P, I, movedTri, own = null) {
  const nt = I.length / 3, pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const moved = [];
  for (let ti = 0; ti < nt; ti++) if (movedTri[ti]) moved.push(ti);
  const edgesOf = (tris) => { const s = new Map(); for (const ti of tris) for (let k = 0; k < 3; k++) { const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3]; s.set(u < v ? u * 4294967296 + v : v * 4294967296 + u, [u, v]); } return [...s.values()]; };
  const every = Array.from({ length: nt }, (_, i) => i), eMoved = edgesOf(own ? moved.filter((ti) => !own[ti]) : moved), eAll = edgesOf(every);
  const rest = own ? every.filter((ti) => !own[ti]) : every, eOwn = own ? edgesOf(every.filter((ti) => own[ti])) : [], eRest = own ? edgesOf(rest) : eAll;
  const mine = own ? moved.filter((ti) => own[ti]).length : 0;
  if ((own ? nt * eMoved.length + rest.length * eOwn.length + (moved.length - mine) * eAll.length + mine * eRest.length : nt * (eMoved.length + moved.length * 3)) > CHECK_CAP) return null;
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
  for (const [u, v] of eOwn) for (const ti of rest) if (hit(u, v, ti)) return true;
  for (const ti of moved) for (const [u, v] of own?.[ti] ? eRest : eAll) if (hit(u, v, ti)) return true;
  return false;
}

/* The next four are shared with Move face (moveface-mesh.js, 0.15 MW.790): `ns` picks the message family (`<ns>.err.*`). */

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
