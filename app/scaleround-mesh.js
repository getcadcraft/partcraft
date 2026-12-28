/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scaleround-mesh.js — 0.16 MW.1331: Scale face on a round wall (a hole, a boss, a pin, the inside or outside of a tube), on the mesh
 * kernel (DOM-free). The wall is read as "Resize hole or boss" reads it (resizehole-mesh.js: a full circle at each end, met by a flat
 * face square to the axis) and the same code cuts the end faces out again round the new outlines.
 *
 * Every point w away from the axis (at height h along it) goes to lerp(w, A(w), s(h)):
 *   A    one factor: k·w; across (mode 'one'): k1 along the direction square to the axis, k2 square to both (an oval);
 *   s(h) 1 for the whole wall; for one rim (f.end 'lo' | 'hi') 1 at that end and 0 at the other, so the wall becomes a cone.
 * Heights stay (a drill point under a hole scales with a whole-wall factor). The mesh keeps its triangles, so the facets per circle
 * are the part's Curves setting, as before.
 * Surfaces: a cylinder or cone stays one with its new size; a rim makes a cone (a cylinder again when both ends are equal); an oval
 * wall becomes a plain curved face (a straight sweep of its outline, listed as 'other'). Two different factors take the whole wall only.
 */
import * as V from './vec.js';
import { findEdge } from './brep.js';
import * as MF from './meshfaces.js';
import { readWall, rebuildWall } from './resizehole-mesh.js';
import { surfTables, putSurfs, widen } from './scaleface-surf.js';
import { scaleDirection, endSign } from './scaleface.js';
import { t } from './i18n.js';

const at3 = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];

export function scaleRound(f, ctx, { B, fi, ref, fail }) {
  const { tol, sag, size, byName } = surfTables(ctx);
  const W = readWall(B, fi, tol, sag, { cones: true });
  if (typeof W === 'string') fail(t(W === 'resizehole.err.partial' || W === 'resizehole.err.interrupted' ? 'scaleface.err.part_wall' : 'scaleface.err.wall_end', { face: ref.name }));
  const { axis, onAxis, wall, ends, kind } = W, { o, d } = axis, face = B.faces[fi];
  const oval = f.mode === 'one' && (f.factor2 ?? 1) !== f.factor;
  const k1 = f.factor, k2 = f.mode === 'one' ? (f.factor2 ?? 1) : f.factor;

  // across: the direction's part square to the axis
  let u = null, w2 = null;
  if (f.mode === 'one') {
    const dir = V.norm(scaleDirection(f, B, { fail, findEdge }));
    const din = V.sub(dir, V.mul(d, V.dot(dir, d)));
    if (V.len(din) < 1e-6) fail(t('scaleface.err.dir_axis', { face: ref.name }));
    u = V.norm(din); w2 = V.cross(d, u);
  }
  const A = f.mode === 'one' ? (w) => V.add(V.mul(u, k1 * V.dot(w, u)), V.mul(w2, k2 * V.dot(w, w2))) : (w) => V.mul(w, k1);

  // which end, when one rim is scaled: 'lo' and 'hi' by the way the axis points with its first non-zero part positive
  let sOf = () => 1, hEnd = null, hFixed = null;
  if (f.end) {
    if (ends.length !== 2) fail(t('scaleface.err.part_wall', { face: ref.name }));
    const sg = endSign(d), hs = ends.map((e) => e.h).sort((a, b) => sg * (a - b));
    hEnd = f.end === 'hi' ? hs[1] : hs[0]; hFixed = f.end === 'hi' ? hs[0] : hs[1];
    sOf = (h) => (h - hFixed) / (hEnd - hFixed);
  }
  if (f.end && oval) fail(t('scaleface.err.rim_oval'));
  const tips = ends.filter((e) => e.type === 'tip');
  if (tips.length && (f.end || oval)) fail(t('scaleface.err.wall_end', { face: ref.name }));

  const volume0 = ctx.body.volume();
  const P = B.mesh.positions, I = B.mesh.indices;
  const moveTo = (p, s, tip) => {
    let { h, w } = onAxis(p);
    if (tip !== null) h = tip + (h - tip) * k1;
    const a = A(w);
    return V.add(V.add(o, V.mul(d, h)), s === 1 ? a : V.add(w, V.mul(V.sub(a, w), s)));
  };
  const movedV = new Map();
  const put = (i, q) => { if (V.len(V.sub(q, at3(P, i))) > 0) movedV.set(i, q); };
  for (const ti of wall) for (let k = 0; k < 3; k++) { const i = I[ti * 3 + k]; put(i, moveTo(at3(P, i), sOf(onAxis(at3(P, i)).h), null)); }
  // a face the circle alone bounds (a blind floor, a boss top) and a drill point go along with their end
  for (const e of ends) if (e.type !== 'face') for (const ti of e.tris) for (let k = 0; k < 3; k++) {
    const i = I[ti * 3 + k]; put(i, moveTo(at3(P, i), sOf(e.h), e.type === 'tip' ? e.h : null));
  }
  const newP = Float64Array.from(P);
  for (const [i, q] of movedV) { newP[i * 3] = q[0]; newP[i * 3 + 1] = q[1]; newP[i * 3 + 2] = q[2]; }

  // the ends' sizes before and after (a mean radius; for an oval, the two half widths)
  const endInfo = ends.map((e) => {
    const rad = (A0) => e.loop.reduce((s, i) => s + V.len(onAxis(at3(A0, i)).w), 0) / e.loop.length;
    return { h: e.h, r0: rad(P), r: rad(newP), c: V.add(o, V.mul(d, e.h)) };
  });
  const info = (body, ok, surfaces) => ({ scaled: { face: ref.name, mode: f.mode, factor: k1, factor2: k2, area: face.area ?? 0, volume0, volume: body.volume(), moved: movedV.size, surfaces, checked: ok,
    round: { kind, axis: { o: [...o], d: [...d] }, end: f.end || null, oval, ends: endInfo, ...(u ? { u, v: w2 } : {}) } } });
  if (!movedV.size) return { body: ctx.body, info: info(ctx.body, true, []) };

  const say = (k) => t('scaleface.err.wall_' + k, { face: ref.name });
  const { body, cut, touch } = rebuildWall(ctx, B, W, newP, movedV, { fail, say, tol });

  // the named surfaces
  const changes = new Map(), report = [];
  const onCircle = (s) => onAxis(s.axis?.o || s.within.o).rho <= tol * 10;
  const mine = (s) => (face.type === 'cone' ? s.type === 'cone' && onCircle(s) && V.len(V.sub(s.axis.o, o)) <= tol * 20 && Math.abs(s.k - (face.k ?? face.surf?.k)) <= 1e-5 * (1 + (face.k ?? face.surf?.k))
    : s.type === 'cylinder' && onCircle(s) && Math.abs(s.r - face.r) <= tol * 10);
  // an oval wall: a straight sweep of the new outline along the axis (the face says 'other'; STEP writes facets, not a cylinder)
  let outline = null;
  if (oval) {
    outline = ends[0].loop.map((i) => { const v = V.sub(at3(newP, i), o); return [V.dot(v, u), V.dot(v, w2)]; });
    outline.push(outline[0]);
  }
  const rec = (name, s) => {
    if (oval) return MF.extruded(name, o, u, w2, outline);
    if (!f.end) {
      const within = s.within && onAxis(s.within.o).rho <= tol * 10 ? { within: { ...s.within, r: s.within.r * Math.max(1, k1) } } : {};
      return s.type === 'cylinder' ? { ...s, ...within, r: s.r * k1 } : { ...s, ...within, k: s.k * k1 };
    }
    const [a, b] = [...endInfo].sort((x, y) => x.h - y.h);
    const slope = (b.r - a.r) / (b.h - a.h);
    if (Math.abs(b.r - a.r) <= Math.max(tol * 20, 1e-6 * size)) return MF.cylinder(name, o, d, a.r);
    const apex = V.add(o, V.mul(d, a.h - a.r / slope));
    return MF.cone(name, apex, slope > 0 ? d : V.mul(d, -1), Math.abs(slope));
  };
  for (const name of W.names) for (const { oid, k } of byName.get(name) || []) {
    const s = ctx.toolSurfs.get(oid)[k];
    if (!mine(s)) continue;
    const r = rec(name, s);
    changes.set(oid + ':' + k, r);
    report.push({ name, from: s.type, to: r.type });
  }
  for (const e of ends) {
    const pts = e.loop.map((i) => at3(newP, i));
    for (const { oid, k } of byName.get(e.name) || []) {
      const s = ctx.toolSurfs.get(oid)[k];
      if (e.type === 'tip' && s.type === 'cone') {
        const h = onAxis(s.axis.o).h;
        changes.set(oid + ':' + k, { ...s, axis: { ...s.axis, o: V.add(o, V.mul(d, e.h + (h - e.h) * k1)) } });
      } else if (s.type === 'plane' && (s.within || s.span)) changes.set(oid + ':' + k, widen(s, pts, tol));
    }
  }
  putSurfs(ctx, changes);
  const checked = cut === false && touch === false;
  return { body, info: info(body, checked, report), ...(checked ? {} : { warning: t('scaleface.warn.unchecked') }) };
}
