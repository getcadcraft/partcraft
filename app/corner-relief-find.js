/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: geometry only; words come from corner-relief-mesh.js. */
/**
 * corner-relief-find.js — 0.13 MW.19: finds the inside corners of a solid that a round tool cannot reach (DOM-free, shared with the tests).
 *
 * An inside corner is a straight edge between two flat walls whose empty side is a wedge narrower than 180 degrees (the walls meet
 * concavely), or a rounded corner: a concave cylinder tangent to two flat walls, its axis along the same direction.
 *   findCorners(B, scope, r) -> { corners[], total, needed, rounded, skipped }
 *     B     = { mesh: { positions, indices }, triFace, faces, edges } as kernel.js bodyFaces() returns (meshfaces.js tables)
 *     scope = { faces: [face index] }  corners ending on those flat faces, along their normal (a pocket floor, the face a cut opens in)
 *           | { from: 'f3' }           corners between side walls the feature `f3` made (any direction)
 *     r     = the tool radius; a rounded corner of radius >= r is already reachable: it is counted, not relieved.
 *   corner = { sharp, o (base point), u (unit axis, away from o), len, dA, dB (unit, in the section, along each wall away from the
 *              corner: the corner is the virtual sharp one for a rounded corner), lenA, lenB (wall lengths along dA, dB), theta (radians, the
 *              empty wedge), R (fillet radius or 0), key (stable sort key) }
 * Tolerances scale with the part's size. Everything is plain 64-bit arithmetic.
 */
import * as V from './vec.js';

const dot = V.dot, sub = V.sub, add = V.add, mul = V.mul, len = V.len, norm = V.norm, cross = V.cross;

export function findCorners(B, scope, r) {
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3;
  let size = 0; for (let i = 0; i < P.length; i++) size = Math.max(size, Math.abs(P[i]));
  const tol = 1e-5 * Math.max(1, size);
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  // triangles of each face, built once
  const tris = B.faces.map(() => []);
  for (let ti = 0; ti < nt; ti++) { const fi = B.triFace[ti]; if (fi >= 0) tris[fi].push(ti); }
  const verts = (fi) => { const s = new Set(); for (const ti of tris[fi]) for (let q = 0; q < 3; q++) s.add(I[ti * 3 + q]); return [...s].map(pt); };
  // faces by name; a name can be shared, so the face is the one the point lies on
  const byName = new Map();
  B.faces.forEach((f, i) => { if (!byName.has(f.name)) byName.set(f.name, []); byName.get(f.name).push(i); });
  const onFace = (f, p) => f.type === 'plane' ? Math.abs(dot(f.n, sub(p, f.o))) <= tol * 10
    : f.type === 'cylinder' ? Math.abs(len(sub(sub(p, f.axis.o), mul(f.axis.d, dot(sub(p, f.axis.o), f.axis.d)))) - f.r) <= tol * 10 : false;
  const faceOf = (name, p) => (byName.get(name) || []).find((i) => onFace(B.faces[i], p)) ?? -1;
  // the direction into a flat face from a straight edge (a, u): along the face, square to the edge
  const into = (fi, a, u) => {
    for (const ti of tris[fi]) {
      const vs = [0, 1, 2].map((q) => pt(I[ti * 3 + q]));
      const off = vs.map((v) => { const w = sub(v, a); return len(sub(w, mul(u, dot(w, u)))); });
      if (off.filter((x) => x <= tol).length !== 2) continue;
      const far = vs[off.findIndex((x) => x > tol)], w = sub(far, a), d = sub(w, mul(u, dot(w, u)));
      if (len(d) > tol) return norm(d);
    }
    return null;
  };
  // how far a flat wall runs from the corner along d
  const reach = (fi, o, d) => { let m = 0; for (const p of verts(fi)) m = Math.max(m, dot(sub(p, o), d)); return m; };
  const span = (fi, o, u) => { let lo = Infinity, hi = -Infinity; for (const p of verts(fi)) { const s = dot(sub(p, o), u); lo = Math.min(lo, s); hi = Math.max(hi, s); } return [lo, hi]; };

  // scope tests
  let axisOf = null, scopeFaces = [], nameIn = null;
  if (scope.faces) {
    scopeFaces = scope.faces.filter((i) => B.faces[i]?.type === 'plane');
  } else if (scope.from) {
    nameIn = (name) => name.startsWith(scope.from + '.side');   // the cut's walls (its floor and caps are not corners)
  }
  // vertex sets of the scope faces: an edge counts when an end sits on one of those faces' corners
  const scopeVerts = scopeFaces.map((fi) => verts(fi));
  const touches = (p) => scopeFaces.some((fi, k) => Math.abs(dot(B.faces[fi].n, sub(p, B.faces[fi].o))) <= tol * 10 && scopeVerts[k].some((q) => len(sub(q, p)) <= tol * 10));
  void axisOf;

  const out = [], seen = new Set();
  const inScope = (a, b, u, namesOK) => {
    if (scope.faces) {
      return scopeFaces.some((fi) => { const n = B.faces[fi].n; return len(cross(u, n)) <= 1e-6 && (touches(a) || touches(b)); });
    }
    return namesOK;
  };

  // 1. sharp corners: concave straight edges between two flat walls
  for (const e of B.edges) {
    if (e.type !== 'line') continue;
    const [na, nb] = e.faces;
    const mid = e.at || mul(add(e.a, e.b), 0.5);
    const iA = faceOf(na, mid), iB = faceOf(nb, mid);
    if (iA < 0 || iB < 0 || iA === iB) continue;
    const fA = B.faces[iA], fB = B.faces[iB];
    if (fA.type !== 'plane' || fB.type !== 'plane') continue;
    const L = len(sub(e.b, e.a)); if (L <= tol) continue;
    const u = norm(sub(e.b, e.a));
    if (Math.abs(dot(u, fA.n)) > 1e-6 || Math.abs(dot(u, fB.n)) > 1e-6) continue;
    if (!inScope(e.a, e.b, u, nameIn ? nameIn(na) && nameIn(nb) : false)) continue;
    const dA = into(iA, e.a, u), dB = into(iB, e.a, u);
    if (!dA || !dB) continue;
    if (!(dot(dA, fB.n) > 1e-6 && dot(dB, fA.n) > 1e-6)) continue;   // an outside corner: the walls fold away from each other
    const theta = Math.acos(Math.max(-1, Math.min(1, dot(dA, dB))));
    if (!(theta > 1e-3 && theta < Math.PI - 1e-3)) continue;
    const key = [e.a, e.b].map((p) => p.map((x) => x.toFixed(4)).join(',')).sort().join('|');
    if (seen.has(key)) continue; seen.add(key);
    out.push({ sharp: true, o: [...e.a], u, len: L, dA, dB, lenA: reach(iA, e.a, dA), lenB: reach(iB, e.a, dB), theta, R: 0 });
  }

  // 2. rounded corners: a concave cylinder tangent to two flat walls
  const roundedAll = [];
  B.faces.forEach((c, ci) => {
    if (c.type !== 'cylinder') return;
    const d = norm(c.axis.d);
    if (scope.faces && !scopeFaces.some((fi) => len(cross(d, B.faces[fi].n)) <= 1e-6)) return;
    // concave: a triangle's normal looks at the axis
    const t0 = tris[ci][0]; if (t0 === undefined) return;
    const [p0, p1, p2] = [0, 1, 2].map((q) => pt(I[t0 * 3 + q]));
    const nrm = norm(cross(sub(p1, p0), sub(p2, p0)));
    const cp = mul(add(add(p0, p1), p2), 1 / 3), rad = sub(sub(cp, c.axis.o), mul(d, dot(sub(cp, c.axis.o), d)));
    if (!(dot(nrm, rad) < 0)) return;
    // its two flat neighbours, tangent to it
    const nb = new Set();
    for (const e of B.edges) {
      if (e.type !== 'line' || !e.faces.includes(c.name)) continue;
      const other = e.faces[0] === c.name ? e.faces[1] : e.faces[0];
      const mid = e.at || mul(add(e.a, e.b), 0.5);
      const oi = faceOf(other, mid);
      if (oi < 0 || B.faces[oi].type !== 'plane') continue;
      if (Math.abs(dot(B.faces[oi].n, d)) > 1e-6) continue;
      const rr = sub(sub(e.a, c.axis.o), mul(d, dot(sub(e.a, c.axis.o), d)));
      if (Math.abs(Math.abs(dot(norm(rr), B.faces[oi].n)) - 1) > 1e-4) continue;   // tangent: the radius runs square to the wall
      nb.add(oi);
    }
    if (nb.size !== 2) return;
    const [i1, i2] = [...nb];
    if (nameIn && !(nameIn(B.faces[i1].name) && nameIn(B.faces[i2].name))) return;   // its walls are the cut's
    const n1 = B.faces[i1].n, n2 = B.faces[i2].n;
    const tau = Math.acos(Math.max(-1, Math.min(1, dot(n1, n2))));
    if (!(tau > 1e-3 && tau < Math.PI - 1e-3)) return;
    const theta = Math.PI - tau;
    const [lo, hi] = span(ci, c.axis.o, d);
    const bis = norm(add(n1, n2));
    const base = add(c.axis.o, mul(d, lo));
    const o = sub(base, mul(bis, c.r / Math.sin(theta / 2)));   // the virtual sharp corner, behind the arc
    // the walls run away from the corner square to the axis
    const dA = norm(cross(d, n1)), dB = norm(cross(d, n2));
    const sA = dot(dA, n2) > 0 ? dA : mul(dA, -1), sB = dot(dB, n1) > 0 ? dB : mul(dB, -1);
    roundedAll.push({ sharp: false, o, u: d, len: hi - lo, dA: sA, dB: sB, lenA: reach(i1, o, sA), lenB: reach(i2, o, sB), theta, R: c.r });
  });
  const total = out.length + roundedAll.length;
  const reachable = roundedAll.filter((c) => c.R >= r * (1 - 1e-6));
  const need = [...out, ...roundedAll.filter((c) => c.R < r * (1 - 1e-6))];
  for (const c of need) c.key = c.o.map((x) => x.toFixed(3)).join(',');
  need.sort((p, q) => (p.key < q.key ? -1 : p.key > q.key ? 1 : 0));
  return { corners: need, total, needed: need.length, rounded: roundedAll.length, skipped: reachable.length };
}

/** Where the hole's centre sits, in the corner's section: dogbone on the bisector, T-bone on the longer or shorter wall. */
export function reliefCentre(c, style, side, r, clearance) {
  const d = r - clearance;
  if (style === 'dogbone') return add(c.o, mul(norm(add(c.dA, c.dB)), d));
  const useA = side === 'long' ? c.lenA >= c.lenB : c.lenA <= c.lenB;
  return add(c.o, mul(useA ? c.dA : c.dB, d / Math.sin(c.theta)));
}
