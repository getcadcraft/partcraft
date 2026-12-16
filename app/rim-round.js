/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * rim-round.js: fillets and chamfers on round rims, for the mesh kernel (MW.773; DOM-free).
 *
 * A rim is a full circle where a round wall (a cylinder) meets a flat face square to its axis: the mouth of a hole, the top of a
 * round boss, the foot of a boss, the bottom of a blind hole. In the radial plane (rho = distance from the axis, z = along the flat
 * face's outward normal, 0 on the face) the corner is at (R, 0). Two signs describe it:
 *   uz  which way the wall runs from the face: −1 below it (the corner is cut away), +1 above it (the corner is filled);
 *   ur  which side of the circle the flat face is: +1 outside, −1 inside.
 * The tool is the corner region between the face, the wall and the arc (or chamfer line), turned about the axis.
 *
 * A piece of a circle (MW.817: a rounded corner of an outline, a slot's end) is built too when the edge carries on tangentially
 * at both of its ends (edge-run.js): the section is then swept over the arc only, on the corners of the wall's own facets.
 */
import * as V from './vec.js';

/** Is this edge a full circle between a flat face and a cylinder square to it?
 *  → { ok: true, plane, round } | { ok: false, why: 'partial' | 'faces', plane?, round? } (with plane and round for an arc) | null when the edge is not round at all. */
export function rimKind(e, fA, fB) {
  if (e.type !== 'circle' && e.type !== 'curve') return null;
  const plane = fA?.type === 'plane' ? fA : fB?.type === 'plane' ? fB : null;
  const round = fA?.type === 'cylinder' ? fA : fB?.type === 'cylinder' ? fB : null;
  if (!plane || !round || e.type !== 'circle' || !e.circ) return { ok: false, why: 'faces' };
  const { c, r } = e.circ, rel = V.sub(c, round.axis.o), off = V.sub(rel, V.mul(round.axis.d, V.dot(rel, round.axis.d)));
  const tol = 1e-4 * Math.max(1, r);
  if (Math.abs(V.dot(plane.n, round.axis.d)) < 1 - 1e-7 || V.len(off) > tol || Math.abs(V.dot(V.sub(c, plane.o), plane.n)) > tol || Math.abs(r - round.r) > tol) return { ok: false, why: 'faces' };
  // closed: the edge starts where it ends (an arc does not)
  if (V.len(V.sub(e.a, e.b)) > tol || !(e.len > 4 * r)) return { ok: false, why: 'partial', plane, round };
  return { ok: true, plane, round };
}

/**
 * The corner at a rim, read from the built mesh. B = { mesh: { positions, indices }, triFace, faces }; rim = rimKind's answer.
 * → { R, c, n, ur, uz, wall, room, wallFace, planeFace, phase } or null when the faces cannot be read.
 *   wall: how far the round wall reaches from the flat face; room: how far the flat face reaches from the circle (side ur);
 *   phase: the direction of a corner of the wall's facets, so the turned tool's facets line up with them.
 */
export function rimShape(B, e, rim, segments, partial = false) {
  const { c, r: R } = e.circ, n = rim.plane.n;
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3;
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const zt = 2e-5 * Math.max(1, R, V.len(c)), rt = R * (1 - Math.cos(Math.PI / Math.max(8, segments))) * 1.6 + zt;
  const at = (p) => { const v = V.sub(p, c), z = V.dot(v, n), w = V.sub(v, V.mul(n, z)); return { z, rho: V.len(w), w }; };
  const onRim = (q) => Math.abs(q.z) <= zt && Math.abs(q.rho - R) <= rt;
  // the face pieces (two faces can share a name) that have a side on the rim
  const touching = (name) => {
    const out = new Set();
    for (let t = 0; t < nt; t++) {
      const fi = B.triFace[t];
      if (fi < 0 || B.faces[fi].name !== name || out.has(fi)) continue;
      if ([0, 1, 2].filter((q) => onRim(at(pt(I[t * 3 + q])))).length >= 2) out.add(fi);
    }
    return out;
  };
  const wallSet = touching(rim.round.name), planeSet = touching(rim.plane.name);
  if (!wallSet.size || !planeSet.size) return null;
  // an arc (MW.817): where it starts and how far it turns about the flat face's normal, counter-clockwise
  let span = null;
  if (partial) {
    const dir = (p) => V.norm(at(p).w);
    const turn = (from, to) => { const x = Math.atan2(V.dot(V.cross(from, to), n), V.dot(from, to)); return x < 0 ? x + 2 * Math.PI : x; };
    let d0 = dir(e.a), d1 = dir(e.b);
    if (turn(d0, dir(e.at)) > turn(d0, d1)) [d0, d1] = [d1, d0];
    span = { d0, sweep: turn(d0, d1), of: (w) => { const x = turn(d0, V.norm(w)); return x > 2 * Math.PI - 1e-3 ? 0 : x; } };
  }
  /** The sides on the border of a set of face pieces (used by one of their triangles only). */
  const border = (set) => {
    const seen = new Map();
    for (let t = 0; t < nt; t++) {
      if (!set.has(B.triFace[t])) continue;
      for (let q = 0; q < 3; q++) {
        const u = I[t * 3 + q], v = I[t * 3 + (q + 1) % 3], k = u < v ? u + ':' + v : v + ':' + u;
        if (seen.has(k)) seen.delete(k); else seen.set(k, [pt(u), pt(v)]);
      }
    }
    return [...seen.values()];
  };
  let zsum = 0, facing = 0, phase = null, best = -1;
  for (let t = 0; t < nt; t++) {
    if (!wallSet.has(B.triFace[t])) continue;
    const ps = [0, 1, 2].map((q) => pt(I[t * 3 + q])), qs = ps.map(at);
    const cr = V.cross(V.sub(ps[1], ps[0]), V.sub(ps[2], ps[0]));
    for (const q of qs) { zsum += q.z; if (onRim(q) && q.rho > best) { best = q.rho; phase = V.norm(q.w); } }
    facing += V.dot(cr, at(V.mul(V.add(V.add(ps[0], ps[1]), ps[2]), 1 / 3)).w);
  }
  if (!phase || !facing || !zsum) return null;
  const uz = zsum > 0 ? 1 : -1, sigma = facing > 0 ? 1 : -1, ur = sigma * uz;
  // the wall: the nearest thing that ends or interrupts it, away from the rim
  let wall = Infinity;
  for (const seg of border(wallSet)) for (const p of seg) { const q = at(p); if (Math.abs(q.z) > zt) wall = Math.min(wall, uz * q.z); }
  // the flat face: the nearest other boundary, seen from the circle
  let room = ur < 0 ? R : Infinity;
  // (an arc of a run goes over a hole or notch as its straight pieces do: only the faces' reach and the radius limit it)
  for (const [a, b] of span ? [] : border(planeSet)) {
    const qa = at(a), qb = at(b);
    if (onRim(qa) && onRim(qb)) continue;
    if (ur < 0) { for (const q of [qa, qb]) if (q.rho < R - rt) room = Math.min(room, R - q.rho); continue; }
    if (qa.rho < R - rt && qb.rho < R - rt) continue;
    const d = V.sub(qb.w, qa.w), l2 = V.dot(d, d), k = l2 > 0 ? Math.max(0, Math.min(1, -V.dot(qa.w, d) / l2)) : 0;
    room = Math.min(room, V.len(V.add(qa.w, V.mul(d, k))) - R);
  }
  const out = { R, c, n, ur, uz, wall, room: Math.max(0, room), wallFace: [...wallSet][0], planeFace: [...planeSet][0], phase };
  if (!span) return out;
  out.wall = 0;
  for (const seg of border(wallSet)) for (const p of seg) out.wall = Math.max(out.wall, uz * at(p).z);
  // the sweep stops on the corners of the wall's facets, so tool and wall line up
  const angles = [0, span.sweep];
  for (let t = 0; t < nt; t++) {
    if (!wallSet.has(B.triFace[t])) continue;
    for (let k = 0; k < 3; k++) { const q = at(pt(I[t * 3 + k])); if (onRim(q)) { const x = span.of(q.w); if (x < span.sweep) angles.push(x); } }
  }
  angles.sort((x, y) => x - y);
  return { ...out, phase: span.d0, partial: true, angles: angles.filter((x, i) => !i || (x - angles[i - 1] > 1e-3 && (span.sweep - x > 1e-3 || x === span.sweep))) };
}

/** The section swept over an arc: a closed solid's points and triangles (x = sh.phase, z = sh.n, about sh.c), for a mesh.
 *  `triangulate` cuts the section's two end faces (manifold's). */
export function sweptSection(sh, section, triangulate) {
  const loop = section.map(([x, z]) => [Math.max(0, x), z]), m = loop.length, y = V.cross(sh.n, sh.phase);
  const verts = [], tris = [];
  for (const a of sh.angles) for (const [rho, z] of loop) verts.push(...V.add(sh.c, V.add(V.add(V.mul(sh.phase, rho * Math.cos(a)), V.mul(y, rho * Math.sin(a))), V.mul(sh.n, z))));
  const last = (sh.angles.length - 1) * m;
  // the section runs counter-clockwise in (rho, z), and turning goes from rho into y: these windings face outward
  for (let s = 0; s < last; s += m) for (let i = 0; i < m; i++) { const j = (i + 1) % m; tris.push(s + i, s + m + j, s + j, s + i, s + m + i, s + m + j); }
  for (const [a, b, c] of triangulate([loop])) { tris.push(a, b, c); tris.push(last + a, last + c, last + b); }
  return { vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris) };
}

/** The corner section in (rho, z): `ds` back along the flat face, `dw` along the wall, `arc` points between them (from the face to
 *  the wall). It reaches a little past both faces (into the void when cutting, into the material when filling) so the boolean never
 *  meets them face to face. */
export function rimSection(sh, ds, dw, arc, segments) {
  const { R, ur, uz } = sh;
  const pad = R * (1 - Math.cos(Math.PI / Math.max(8, segments))) * 1.5 + 0.01 * Math.min(ds, dw), eps = 0.01 * Math.min(ds, dw);
  const out = [[Math.max(0, R - ur * pad), -uz * eps], [R + ur * ds, -uz * eps], [R + ur * ds, 0], ...arc, [R, uz * dw], [Math.max(0, R - ur * pad), uz * dw]];
  let area = 0;
  for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; area += a[0] * b[1] - b[0] * a[1]; }
  return area < 0 ? out.reverse() : out;
}

/** The quarter circle of radius s between the two tangent points, in (rho, z), from the face to the wall (ends left out). */
export function rimArc(sh, s, segments) {
  const n = Math.max(2, Math.ceil(Math.max(8, segments) / 4)), cr = sh.R + sh.ur * s, cz = sh.uz * s, out = [];
  for (let i = 1; i < n; i++) { const a = (Math.PI / 2) * i / n; out.push([cr - sh.ur * s * Math.sin(a), cz - sh.uz * s * Math.cos(a)]); }
  return out;
}
