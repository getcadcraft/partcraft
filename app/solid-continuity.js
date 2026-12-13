/* SPDX-License-Identifier: Apache-2.0 */
/**
 * solid-continuity.js — Evaluate › Check continuity of the part (0.15 MW.641; DOM-free). The same measure the Surfaces workspace has
 * for loose surfaces (nurbs/continuity.js: gap, angle, curvature jump, `classify`), run over the edges where two faces of a solid
 * part meet. It reads a build ({ mesh, faces, edges, exact }) and never changes it.
 *
 *   solidEdgeReport(build, { tol, sharpDeg = 30, want = 'G1', samples = 9 }) → {
 *     faceted, want, tol, sharpDeg, edges: [{ edge, faces: [a, b], at, len, gap, angle, dk (1/mm, or null), rel, cls, miss: null | 'g0' | 'g1' | 'g2' }],
 *     misses: [edge row, …], checked, sharp (edges left out: their angle is above sharpDeg), skipped (no face data), unmeasured (G2 asked, not read) }
 *   continuityProblems(report) → problems in the shell's shape (docs/0.8-PROBLEMS-SPEC.md § 1), source 'partcraft.continuity'
 *
 * What is measured, honestly:
 *   - Exact build (build.exact, or the Exact Solids add-on's, stats.method 'exact'; faces with their true normals where the kernel gives
 *     them per corner, else the plane or cylinder each face is): at the edge's points the angle between the two faces' own
 *     normals; the gap from a point of the edge to a plane or cylinder face's surface (0 for faces the shared edge defines); G2 only
 *     where both faces are planes, cylinders (the normal curvature across the edge, as nurbs/continuity.js does for surfaces).
 *   - Faceted build (the default kernel, or a mesh): the normals are those of the plane or cylinder the face is known to be, else the
 *     average of the face's triangles at the edge point; the report says `faceted: true` and G2 is never reported.
 *   - An edge whose angle is above `sharpDeg` is an intended corner: left out and counted.
 *   - `want` 'G1' (default) asks for tangency (gap, angle); 'G2' also asks for the curvature to match. A fillet joins tangent (G1), so
 *     with the default want it is not a miss; asked for G2 it is, by the jump from the round's curvature to the flat's.
 */
import { TOL, classify } from './nurbs/continuity.js';

const RANK = { none: 0, G0: 1, G1: 2, G2: 3 };
const DEG = 180 / Math.PI;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l > 1e-300 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
const angleOf = (a, b) => Math.atan2(len(cross(a, b)), dot(a, b)) * DEG;
const r4 = (x) => +x.toPrecision(4);

/** The words of a rec's surface needed for gap and curvature (plane, cylinder), else null. */
function analytic(rec) {
  if (!rec) return null;
  if (rec.type === 'plane' && rec.n && rec.o) return { kind: 'plane', n: unit(rec.n), o: rec.o };
  if (rec.type === 'cylinder' && rec.axis && rec.r > 0) return { kind: 'cylinder', o: rec.axis.o, d: unit(rec.axis.d), r: rec.r, outside: rec.outside };
  return null;
}
/** Outward unit normal of an analytic face at p; `hint` (triangle normal) sets the sign when the record does not. */
function analyticNormal(a, p, hint) {
  let n;
  if (a.kind === 'plane') n = a.n;
  else { const q = sub(p, a.o), ax = dot(q, a.d), rad = unit([q[0] - a.d[0] * ax, q[1] - a.d[1] * ax, q[2] - a.d[2] * ax]); n = rad; }
  if (hint && dot(n, hint) < 0) n = [-n[0], -n[1], -n[2]];
  return n;
}
const gapTo = (a, p) => {
  if (a.kind === 'plane') return Math.abs(dot(a.n, sub(p, a.o)));
  const q = sub(p, a.o), ax = dot(q, a.d);
  return Math.abs(Math.hypot(q[0] - a.d[0] * ax, q[1] - a.d[1] * ax, q[2] - a.d[2] * ax) - a.r);
};
/** Normal curvature (1/mm, convex positive) of an analytic face along the unit direction d (in its tangent plane) at p. */
function curvatureAlong(a, p, d, nOut) {
  if (a.kind === 'plane') return 0;
  const q = sub(p, a.o), ax = dot(q, a.d), rad = unit([q[0] - a.d[0] * ax, q[1] - a.d[1] * ax, q[2] - a.d[2] * ax]);
  const circ = unit(cross(a.d, rad)), c = dot(d, circ);
  return (dot(nOut, rad) >= 0 ? 1 : -1) * c * c / a.r;
}

/** Lookups over the build: mesh vertex cells, and the corners of each face at each vertex. */
function indexBuild(build) {
  const { mesh } = build, P = mesh.positions, I = mesh.indices, tf = mesh.triFace, nv = P.length / 3;
  const CELL = 0.02, cell = (x) => Math.round(x / CELL);
  const byCell = new Map();
  for (let v = 0; v < nv; v++) {
    const k = cell(P[v * 3]) + ',' + cell(P[v * 3 + 1]) + ',' + cell(P[v * 3 + 2]);
    const l = byCell.get(k); if (l) l.push(v); else byCell.set(k, [v]);
  }
  const corners = new Map();
  for (let t = 0; t < I.length / 3; t++) {
    const f = tf[t]; if (f < 0) continue;
    for (let k = 0; k < 3; k++) { const key = f * nv + I[t * 3 + k]; const l = corners.get(key); if (l) l.push(t * 3 + k); else corners.set(key, [t * 3 + k]); }
  }
  const near = (p) => {
    const out = [], cx = cell(p[0]), cy = cell(p[1]), cz = cell(p[2]);
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const l = byCell.get((cx + x) + ',' + (cy + y) + ',' + (cz + z));
      if (l) for (const v of l) if (Math.hypot(P[v * 3] - p[0], P[v * 3 + 1] - p[1], P[v * 3 + 2] - p[2]) <= CELL * 1.5) out.push(v);
    }
    return out;
  };
  const triNormal = (t) => {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const A = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], B = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], C = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
    return unit(cross(sub(B, A), sub(C, A)));
  };
  return { nv, near, corners, triNormal };
}

/** Points along an edge's polyline (the kernel's own edge lines), at most `samples`, ends included. */
function edgePoints(mesh, edgeIndexSegs, samples) {
  const S = mesh.edgeSegs, pts = [];
  for (const k of edgeIndexSegs) { if (!pts.length) pts.push([S[k * 6], S[k * 6 + 1], S[k * 6 + 2]]); pts.push([S[k * 6 + 3], S[k * 6 + 4], S[k * 6 + 5]]); }
  if (pts.length <= samples) return pts;
  const out = []; for (let i = 0; i < samples; i++) out.push(pts[Math.round(i * (pts.length - 1) / (samples - 1))]);
  return out;
}

export function solidEdgeReport(build, { tol = TOL, sharpDeg = 30, want = 'G1', samples = 9 } = {}) {
  const mesh = build?.mesh, faces = build?.faces || [], edges = build?.edges || [];
  const out = { faceted: !(build && (build.exact || build.stats?.method === 'exact') && mesh), want, tol: { ...TOL, ...tol }, sharpDeg, edges: [], misses: [], checked: 0, sharp: 0, skipped: 0, unmeasured: 0 };
  if (!mesh || !mesh.triFace || !mesh.edgeSegs || !mesh.segEdge || !edges.length) return out;
  const T = out.tol, faceted = out.faceted;
  const ix = indexBuild(build);
  const faceOf = new Map(); faces.forEach((f, i) => { if (f.name) { const l = faceOf.get(f.name); if (l) l.push(i); else faceOf.set(f.name, [i]); } });
  const segsOf = new Map(); for (let k = 0; k < mesh.segEdge.length; k++) { const e = mesh.segEdge[k]; if (e < 0) continue; const l = segsOf.get(e); if (l) l.push(k); else segsOf.set(e, [k]); }

  /** The unit normal of face index fi at point p (null when the mesh has no triangle of it there); sets `ok.rec` to its analytic form. */
  const normalAt = (fi, p) => {
    const cs = [];
    for (const v of ix.near(p)) { const l = ix.corners.get(fi * ix.nv + v); if (l) cs.push(...l); }
    if (!cs.length) return null;
    let n = [0, 0, 0];
    if (mesh.cornerNormals && !faceted) for (const c of cs) { const q = mesh.cornerNormals.subarray(c * 3, c * 3 + 3); n = [n[0] + q[0], n[1] + q[1], n[2] + q[2]]; }
    else for (const c of cs) { const q = ix.triNormal(Math.floor(c / 3)); n = [n[0] + q[0], n[1] + q[1], n[2] + q[2]]; }
    n = unit(n);
    if (!mesh.cornerNormals || faceted) { const a = analytic(faces[fi]); if (a) n = analyticNormal(a, p, n); }
    return n;
  };

  edges.forEach((e, ei) => {
    const [na, nb] = e.faces || [];
    const A = faceOf.get(na), B = faceOf.get(nb), segs = segsOf.get(ei);
    if (!na || !nb || na === nb || na === '?' || nb === '?' || !A || !B || !segs) { out.skipped++; return; }
    const pts = edgePoints(mesh, segs, samples);
    // two faces may share a name (a pattern's copies): the pair whose triangles reach the edge's first point
    let fa = -1, fb = -1;
    for (const a of A) for (const b of B) if (fa < 0 && normalAt(a, pts[0]) && normalAt(b, pts[0])) { fa = a; fb = b; }
    if (fa < 0) { out.skipped++; return; }
    const aA = analytic(faces[fa]), aB = analytic(faces[fb]);
    let gap = 0, angle = 0, dkMax = 0, relMax = 0, dkOk = !faceted && !!aA && !!aB, rows = 0, worst = null;
    for (const p of pts) {
      const nA = normalAt(fa, p), nB = normalAt(fb, p);
      if (!nA || !nB) continue;
      rows++;
      let g = 0; if (aA) g = Math.max(g, gapTo(aA, p)); if (aB) g = Math.max(g, gapTo(aB, p));
      const ang = angleOf(nA, nB);
      gap = Math.max(gap, g);
      if (ang >= angle) { angle = ang; worst = p; }
      if (dkOk) {
        // the direction that crosses the edge, in A's tangent plane: the edge's own direction comes from its two ends
        const te = unit(sub(pts[pts.length - 1], pts[0]));
        let d = unit(cross(nA, te)); if (!len(d)) d = unit(cross(nA, [0, 1, 0]));
        const kA = curvatureAlong(aA, p, d, nA), kB = curvatureAlong(aB, p, d, nB);
        const dk = Math.abs(kA - kB), big = Math.max(Math.abs(kA), Math.abs(kB));
        if (dk > dkMax) { dkMax = dk; relMax = big > 1e-300 ? dk / big : 0; }
      }
    }
    if (!rows) { out.skipped++; return; }
    const at = e.at || pts[Math.floor(pts.length / 2)];
    if (angle > sharpDeg) { out.sharp++; return; }
    out.checked++;
    const dk = dkOk ? dkMax : null;
    let cls = classify({ gap, angle, dk: dk ?? 0, rel: relMax }, T);
    if (dk === null && cls === 'G2') cls = 'G1';
    const row = { edge: ei, faces: [na, nb], at, len: e.len, gap, angle, dk, rel: relMax, cls, miss: null, worstAt: worst || at };
    if (RANK[cls] < RANK[want === 'G2' ? 'G2' : 'G1']) {
      if (cls === 'none') row.miss = 'g0'; else if (cls === 'G0') row.miss = 'g1'; else row.miss = 'g2';
      if (row.miss === 'g2' && dk === null) { row.miss = null; out.unmeasured++; }
    }
    out.edges.push(row);
    if (row.miss) out.misses.push(row);
  });
  out.misses.sort((x, y) => y.angle - x.angle || y.gap - x.gap);
  return out;
}

/** Problems for the shell: one per miss. msg.key → the language file; `text` is the English line for a reader without it. */
export function continuityProblems(report, { source = 'partcraft.continuity' } = {}) {
  return report.misses.map((m) => {
    const tol = report.tol, vars = { a: m.faces[0], b: m.faces[1], faceted: report.faceted ? 1 : 0 };
    let req, found, text;
    if (m.miss === 'g0') { req = { op: '<=', value: tol.g0, unit: 'mm' }; found = { value: r4(m.gap), unit: 'mm' }; vars.gap = r4(m.gap); text = `Gap of ${vars.gap} mm between ${m.faces[0]} and ${m.faces[1]}`; }   // i18n-ignore: English fallback line; the Problems panel shows msg.key (cont.prob.*)
    else if (m.miss === 'g1') { req = { op: '<=', value: tol.g1, unit: 'deg' }; found = { value: +m.angle.toFixed(1), unit: 'deg' }; vars.angle = +m.angle.toFixed(1); text = `Kink of ${vars.angle}° between ${m.faces[0]} and ${m.faces[1]}`; }   // i18n-ignore: English fallback line; the Problems panel shows msg.key (cont.prob.*)
    else { req = { op: '<=', value: tol.g2, unit: '1/mm' }; found = { value: r4(m.dk), unit: '1/mm' }; vars.dk = r4(m.dk); text = `Curvature jump of ${vars.dk} 1/mm between ${m.faces[0]} and ${m.faces[1]}`; }   // i18n-ignore: English fallback line; the Problems panel shows msg.key (cont.prob.*)
    if (report.faceted) text += ' (measured on faceted faces)';   // i18n-ignore: English fallback line; the Problems panel shows msg.key (cont.prob.*)
    return {
      id: source + ':' + m.miss + ':' + m.faces.join('|') + ':' + m.edge, code: 'pc.cont.' + m.miss, severity: 'warning',
      msg: { key: 'cont.prob.' + m.miss + (report.faceted ? '.f' : ''), vars }, text,
      about: [{ kind: 'edge', id: String(m.edge), label: m.faces.join(' / ') }, ...m.faces.map((f) => ({ kind: 'face', id: f, label: f }))],
      where: { space: '3d', at: m.at.slice() }, source: { kind: 'check', name: source }, req, found,
    };
  });
}
