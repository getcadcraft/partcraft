/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: cc-brep is a standalone library; its errors and notes are codes (the app words them). */
/**
 * write.js — cc-brep: a B-rep to OpenCASCADE's text B-rep (.brep, "CASCADE Topology V3") (0.13 MW.3). Written from the published
 * "BRep Format" specification of the format and nothing else: no OpenCASCADE source code read, OpenCASCADE only a black-box oracle
 * in the tests (tools/partcraft-test/test-brep-file.mjs reads what this writes and checks it with BRepCheck). DOM-free.
 *
 *   writeBrep(model, { name }) → { text, counts, notes: [{ key, vars }] }
 *
 *   model (what step-exact.js builds with { model: true }, in the file's coordinates):
 *     vertices: [[x, y, z]]
 *     edges: Map(id → { kind: 'line' | 'circle' | 'ellipse' | 'spline', v0, v1 (vertex ids),
 *              line: p, d, len · circle / ellipse: c, x, y, a, b (a = b = r for a circle), t0, t1 · spline: deg, cvs, knots, w, t0, t1, dev })
 *     faces: [{ surf: { type: 'plane' | 'cylinder' | 'cone' | 'sphere' | 'torus', ... }, same (the face's normal is the surface's), loops: [[[edge id, forward]]] }]
 *     solids: [{ faces: [face index], voids: [[face index]] }]
 *
 * Every edge carries its pcurve on every face it bounds (a 2D line, circle, ellipse or B-spline: exact for the common cases, a fitted
 * B-spline otherwise), so the file is a valid B-rep for the reader, not just a set of surfaces. A round face closed on itself (a whole
 * cylinder, a cone to its apex, a sphere, a torus) gets its seam edge and pole edges, the way a solid made by a kernel has them: a
 * circle that is to meet a seam is split at the seam's angle (the neighbouring face then has two arcs there).
 */
import * as V from '../vec.js';
import { interpolate } from '../nurbs/fit.js';
import * as C from '../nurbs/curve.js';

const TAU = 2 * Math.PI;
export class BrepWriteError extends Error { constructor(code, detail = '') { super(code + (detail ? ': ' + detail : '')); this.code = code; this.detail = detail; } }

const real = (v) => {
  if (!Number.isFinite(v)) throw new BrepWriteError('number');
  if (v === 0) return '0';
  return String(v);
};
const rs = (a) => a.map(real).join(' ');
const wrapNear = (a, near) => a + Math.round((near - a) / TAU) * TAU;
const perpTo = (n) => { let x = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; x = V.sub(x, V.mul(n, V.dot(x, n))); return V.norm(x); };
const frameOf = (z, xHint) => {
  let x = xHint ? V.sub(xHint, V.mul(z, V.dot(xHint, z))) : null;
  if (!x || V.len(x) < 1e-9) x = perpTo(z); else x = V.norm(x);
  return { x, y: V.cross(z, x) };
};
const groupKnots = (U) => { const K = [], M = []; for (const u of U) { if (K.length && u === K[K.length - 1]) M[M.length - 1]++; else { K.push(u); M.push(1); } } return [K, M]; };

// ------------------------------------------------------------------------------------------------ edges
let edgeSeq = 0;
function mkEdge(m) {
  const E = { id: edgeSeq++, kind: m.kind, v0: m.v0, v1: m.v1, t0: m.t0 ?? 0, t1: m.t1 ?? m.len, dev: m.dev || 0, dead: false, geom: null, uses: [] };
  if (m.kind === 'line') E.geom = { kind: 'line', p: m.p, d: m.d };
  else if (m.kind === 'circle' || m.kind === 'ellipse') E.geom = { kind: m.kind, c: m.c, x: m.x, y: m.y, a: m.a, b: m.b };
  else if (m.kind === 'spline') E.geom = { kind: 'spline', curve: { deg: m.deg, cvs: m.cvs, knots: m.knots, w: m.w || null } };
  else throw new BrepWriteError('edge_kind', m.kind);
  return E;
}
const edgeAt = (E, t) => {
  const g = E.geom;
  if (g.kind === 'line') return V.add(g.p, V.mul(g.d, t));
  if (g.kind === 'circle' || g.kind === 'ellipse') return V.add(g.c, V.add(V.mul(g.x, g.a * Math.cos(t)), V.mul(g.y, g.b * Math.sin(t))));
  return C.point(g.curve, t);
};
const itemStart = (it) => (it.fwd ? it.e.v0 : it.e.v1);
const itemEnd = (it) => (it.fwd ? it.e.v1 : it.e.v0);
const reverseLoop = (l) => l.slice().reverse().map((it) => ({ e: it.e, fwd: !it.fwd }));
/** Points along an item in its traversal direction (the first and last are the edge's own ends). */
function itemPoints(it, n) {
  const E = it.e, k = n || (E.geom.kind === 'line' ? 2 : E.geom.kind === 'spline' ? 28 : Math.max(5, Math.ceil(Math.abs(E.t1 - E.t0) / (Math.PI / 8)) + 1));
  const out = [];
  for (let i = 0; i < k; i++) out.push(edgeAt(E, E.t0 + (E.t1 - E.t0) * i / (k - 1)));
  return it.fwd ? out : out.reverse();
}

// ------------------------------------------------------------------------------------------------ surfaces
/** A writer surface with a chosen frame (z the axis or normal, x the u = 0 direction). */
function mkSurf(spec, z, xHint) {
  const { x, y } = frameOf(z, xHint);
  const S = { type: spec.type, x, y, z };
  if (spec.type === 'plane') { S.o = spec.o; }
  else if (spec.type === 'cylinder') { S.o = spec.o; S.r = spec.r; }
  else if (spec.type === 'cone') { S.apex = spec.o; S.k = spec.k; S.semi = Math.atan(spec.k); S.h0 = spec.h0 > 0 ? spec.h0 : 1; S.o = V.add(spec.o, V.mul(z, S.h0)); S.r = S.h0 * spec.k; S.cs = Math.cos(S.semi); }
  else if (spec.type === 'sphere') { S.o = spec.o; S.r = spec.r; }
  else if (spec.type === 'torus') { S.o = spec.o; S.R = spec.R; S.r = spec.r; }
  S.periodic = spec.type !== 'plane';
  S.record = () => {
    const f = [...S.o, ...S.z, ...S.x, ...S.y];
    if (S.type === 'plane') return '1 ' + rs([...S.o, ...S.z, ...S.x, ...S.y]);
    if (S.type === 'cylinder') return '2 ' + rs([...f, S.r]);
    if (S.type === 'cone') return '3 ' + rs([...f, S.r, S.semi]);
    if (S.type === 'sphere') return '4 ' + rs([...f, S.r]);
    return '5 ' + rs([...f, S.R, S.r]);
  };
  /** (u, v) of a point (u within a period of `near` when given). */
  S.uv = (p, near) => {
    const d = V.sub(p, S.o), a = V.dot(d, S.x), b = V.dot(d, S.y), c = V.dot(d, S.z);
    let u, v;
    if (S.type === 'plane') return [a, b];
    u = Math.atan2(b, a);
    if (S.type === 'cylinder') v = c;
    else if (S.type === 'cone') v = c / S.cs;
    else if (S.type === 'sphere') v = Math.atan2(c, Math.hypot(a, b));
    else v = Math.atan2(c, Math.hypot(a, b) - S.R);
    if (near) { u = wrapNear(u, near[0]); if (S.type === 'torus') v = wrapNear(v, near[1]); }
    return [u, v];
  };
  return S;
}

// ------------------------------------------------------------------------------------------------ the writer
export function writeBrep(model, { name = 'part', topology = false } = {}) {   // (name: a BREP file holds none; kept so callers pass the part's) topology: the
  // faces, wires and pcurves as worked out here, as plain data and no text (MW.948: the .3dm writer's B-reps, ../3dm-out.js)
  if (!model || !model.solids || !model.solids.length) throw new BrepWriteError('no_solid');
  edgeSeq = 0;
  const notes = [];
  const note = (key, vars = {}) => { const n = notes.find((x) => x.key === key); if (n) n.vars.n++; else notes.push({ key, vars: { n: 1, ...vars } }); };
  const counts = { solids: 0, faces: 0, edges: 0, vertices: 0, seams: 0, splits: 0, fitted: 0, unsealed: 0 };
  const verts = model.vertices.map((p) => ({ p: [...p] }));
  const addVert = (p) => { verts.push({ p: [...p] }); return verts.length - 1; };
  const edges = [];
  const emap = new Map();
  for (const [ci, m] of model.edges) { if (!m) throw new BrepWriteError('edge_kind', 'unreadable edge'); const E = mkEdge(m); edges.push(E); emap.set(ci, E); }
  const mdlFaces = model.faces.map((f) => {
    let loops = f.loops.map((l) => l.map(([ci, fwd]) => ({ e: emap.get(ci), fwd })));
    if (loops.some((l) => l.some((it) => !it.e))) throw new BrepWriteError('edge_kind', 'a face edge is missing');
    if (!f.same) loops = loops.map(reverseLoop);   // against the surface's own normal: the loops run the other way round for the surface
    return { spec: f.surf, same: f.same, loops, wires: null, surf: null, id: 0 };
  });

  // ---- splitting an edge in two (a circle that has to meet a seam; every loop that uses it is told)
  const replaceEdge = (E, E1, E2) => {
    for (const F of mdlFaces) F.loops = F.loops.map((l) => l.flatMap((it) => (it.e !== E ? [it] : it.fwd ? [{ e: E1, fwd: true }, { e: E2, fwd: true }] : [{ e: E2, fwd: false }, { e: E1, fwd: false }])));
  };
  const splitEdge = (E, ts) => {
    const mid = edgeAt(E, ts), vm = addVert(mid);
    const E1 = { ...E, id: edgeSeq++, v1: vm, uses: [] }, E2 = { ...E, id: edgeSeq++, v0: vm, uses: [] };
    if (E.geom.kind === 'spline') {
      const [a, b] = C.split(E.geom.curve, ts);
      E1.geom = { kind: 'spline', curve: a }; E1.t0 = C.domain(a)[0]; E1.t1 = C.domain(a)[1];
      E2.geom = { kind: 'spline', curve: b }; E2.t0 = C.domain(b)[0]; E2.t1 = C.domain(b)[1];
    } else { E1.t0 = E.t0; E1.t1 = ts; E2.t0 = ts; E2.t1 = E.t1; }
    E.dead = true;
    edges.push(E1, E2);
    replaceEdge(E, E1, E2);
    counts.splits++;
    return [E1, E2];
  };

  // ---- the surfaces and the wires of each face
  const pcs = [];   // pcurve records: { rec: string builder }
  const addPc = (pc) => { pcs.push(pc); return pcs.length; };
  const surfaces = [];
  const addSurf = (S) => { surfaces.push(S); return surfaces.length; };

  /** The unwrapped (u, v) polyline of a loop's samples and its turns round each period. */
  const traceLoop = (S, loop) => {
    const uv = [];
    let prev = null;
    for (const it of loop) {
      const pts = itemPoints(it);
      for (let i = it === loop[0] ? 0 : 1; i < pts.length; i++) {
        const q = S.uv(pts[i], prev);
        uv.push(q); prev = q;
      }
    }
    const first = uv[0], last = uv[uv.length - 1];
    const wu = S.periodic ? Math.round((last[0] - first[0]) / TAU) : 0;
    const wv = S.type === 'torus' ? Math.round((last[1] - first[1]) / TAU) : 0;
    return { uv, wu, wv };
  };
  const areaOf = (uv) => { let a = 0; for (let i = 0; i < uv.length; i++) { const p = uv[i], q = uv[(i + 1) % uv.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

  /** A pcurve record for edge item `it` on surface S: { kind, ... } in the edge's own parameter, with the start of the traversal (u, v) near `cur`. */
  const pcurveFor = (S, it, cur) => {
    const E = it.e, g = E.geom, a = E.t0, b = E.t1;
    const pA = edgeAt(E, a), pB = edgeAt(E, b);
    // (u, v) of the natural start, unwrapped near what the loop expects there (the traversal start if forward, the traversal end if not)
    const uvOf = (p, near) => S.uv(p, near);
    let uvA = uvOf(pA, it.fwd ? cur : null), shiftU = 0, shiftV = 0;
    let rec = null, uvB = null;
    const line = (P, D) => ({ kind: 'line', P, D });
    if (S.type === 'plane') {
      const to2 = (p) => [V.dot(V.sub(p, S.o), S.x), V.dot(V.sub(p, S.o), S.y)];
      const dir2 = (d) => [V.dot(d, S.x), V.dot(d, S.y)];
      if (g.kind === 'line') rec = line(to2(g.p), dir2(g.d));
      else if (g.kind === 'circle' || g.kind === 'ellipse') {
        const c2 = to2(g.c), x2 = dir2(g.x), y2 = dir2(g.y);
        rec = g.kind === 'circle' ? { kind: 'circle', c: c2, x: x2, y: y2, r: g.a } : { kind: 'ellipse', c: c2, x: x2, y: y2, a: g.a, b: g.b };
        if (Math.abs(V.dot(g.x, S.z)) > 1e-6 || Math.abs(V.dot(g.y, S.z)) > 1e-6) rec = null;
      } else if (g.kind === 'spline') {
        const cv = g.curve;
        rec = { kind: 'bspline', deg: cv.deg, poles: cv.cvs.map(to2), w: cv.w, knots: cv.knots };
      }
    } else if (S.type === 'cylinder' || S.type === 'cone') {
      const ax = S.z;
      if ((g.kind === 'circle') && Math.abs(Math.abs(V.dot(V.cross(g.x, g.y), ax)) - 1) < 1e-9 && V.len(V.sub(V.sub(g.c, S.o), V.mul(ax, V.dot(V.sub(g.c, S.o), ax)))) < 1e-7 * (1 + g.a)) {
        const s = V.dot(V.cross(g.x, g.y), ax) > 0 ? 1 : -1;
        rec = line([0, uvA[1]], [s, 0]);   // P set below from uvA
        rec.fromUvA = true;
      } else if (g.kind === 'line' && Math.abs(Math.abs(V.dot(g.d, ax)) - 1) < 1e-9 && S.type === 'cylinder') {
        const s = V.dot(g.d, ax) > 0 ? 1 : -1;
        rec = line([uvA[0], 0], [0, s]); rec.fromUvA = true; rec.vline = true;
      } else if (g.kind === 'line' && S.type === 'cone') {
        // a ruling of the cone: along it u stays, v runs at unit speed (v is the slant length)
        const d = V.sub(S.apex, g.p), cr = V.len(V.cross(V.norm(g.d), V.sub(S.apex, g.p)));
        if (cr < 1e-7 * (1 + V.len(d))) { const s = V.dot(g.d, S.z) > 0 ? 1 : -1; rec = line([uvA[0], 0], [0, s]); rec.fromUvA = true; rec.vline = true; }
      }
    } else if (S.type === 'sphere') {
      if (g.kind === 'circle' && Math.abs(Math.abs(V.dot(V.cross(g.x, g.y), S.z)) - 1) < 1e-9 && V.len(V.sub(V.sub(g.c, S.o), V.mul(S.z, V.dot(V.sub(g.c, S.o), S.z)))) < 1e-7 * (1 + g.a)) {
        const s = V.dot(V.cross(g.x, g.y), S.z) > 0 ? 1 : -1;
        rec = line([0, uvA[1]], [s, 0]); rec.fromUvA = true;
      }
    } else if (S.type === 'torus') {
      if (g.kind === 'circle' && Math.abs(Math.abs(V.dot(V.cross(g.x, g.y), S.z)) - 1) < 1e-9 && V.len(V.sub(V.sub(g.c, S.o), V.mul(S.z, V.dot(V.sub(g.c, S.o), S.z)))) < 1e-7 * (1 + g.a)) {
        const s = V.dot(V.cross(g.x, g.y), S.z) > 0 ? 1 : -1;
        rec = line([0, uvA[1]], [s, 0]); rec.fromUvA = true;
      }
    }
    if (rec && rec.fromUvA) {
      // the line through (u, v) at the natural start with its direction; P is its value at the parameter a
      rec.P = [uvA[0] - rec.D[0] * a, uvA[1] - rec.D[1] * a];
      delete rec.fromUvA;
      uvB = [rec.P[0] + rec.D[0] * b, rec.P[1] + rec.D[1] * b];
    } else if (rec && rec.kind === 'line') { rec.P = [rec.P[0], rec.P[1]]; uvB = [rec.P[0] + rec.D[0] * b, rec.P[1] + rec.D[1] * b]; uvA = [rec.P[0] + rec.D[0] * a, rec.P[1] + rec.D[1] * a]; }
    else if (rec) {
      // planar circle / ellipse / spline: evaluate the ends from the record
      uvA = pcPoint(rec, a); uvB = pcPoint(rec, b);
    }
    if (!rec) {
      // fitted: the edge's points projected onto the surface, unwrapped one after the other, interpolated by a cubic
      const fitted = fitPcurve(S, E, uvA);
      rec = fitted.rec; uvA = fitted.uvA; uvB = fitted.uvB;
      counts.fitted++; counts.fitDev = Math.max(counts.fitDev || 0, fitted.dev); counts.fitN = Math.max(counts.fitN || 0, fitted.n);
      E.dev = Math.max(E.dev, fitted.dev);
    }
    // move the whole pcurve by whole periods so the traversal begins (or, reversed, ends) where the loop is
    if (S.periodic) {
      const at = it.fwd ? uvA : uvB;
      if (cur) { shiftU = Math.round((cur[0] - at[0]) / TAU) * TAU; if (S.type === 'torus') shiftV = Math.round((cur[1] - at[1]) / TAU) * TAU; }
    }
    if (shiftU || shiftV) { shiftPc(rec, shiftU, shiftV); uvA = [uvA[0] + shiftU, uvA[1] + shiftV]; uvB = [uvB[0] + shiftU, uvB[1] + shiftV]; }
    return { rec, uvA, uvB, a, b };
  };
  const pcPoint = (rec, t) => {
    if (rec.kind === 'line') return [rec.P[0] + rec.D[0] * t, rec.P[1] + rec.D[1] * t];
    if (rec.kind === 'circle') return [rec.c[0] + rec.r * (Math.cos(t) * rec.x[0] + Math.sin(t) * rec.y[0]), rec.c[1] + rec.r * (Math.cos(t) * rec.x[1] + Math.sin(t) * rec.y[1])];
    if (rec.kind === 'ellipse') return [rec.c[0] + rec.a * Math.cos(t) * rec.x[0] + rec.b * Math.sin(t) * rec.y[0], rec.c[1] + rec.a * Math.cos(t) * rec.x[1] + rec.b * Math.sin(t) * rec.y[1]];
    const p = C.point({ deg: rec.deg, knots: rec.knots, cvs: rec.poles.map((q) => [q[0], q[1], 0]), w: rec.w }, t);
    return [p[0], p[1]];
  };
  const shiftPc = (rec, du, dv) => {
    if (rec.kind === 'line') rec.P = [rec.P[0] + du, rec.P[1] + dv];
    else if (rec.kind === 'circle' || rec.kind === 'ellipse') rec.c = [rec.c[0] + du, rec.c[1] + dv];
    else rec.poles = rec.poles.map((q) => [q[0] + du, q[1] + dv]);
  };
  /** A 2D B-spline through the edge's points on the surface, in the edge's own parameter. */
  const fitPcurve = (S, E, uvA0) => {
    let n = 40, best = null, prevDev = null, keep = null;
    for (let round = 0; round < 5; round++, n *= 2) {
      const ts = [], Q = [];
      let prev = uvA0;
      for (let i = 0; i < n; i++) {
        const t = E.t0 + (E.t1 - E.t0) * i / (n - 1), q = S.uv(edgeAt(E, t), prev);
        prev = q; ts.push(t); Q.push([q[0], q[1], 0]);
      }
      let cv;
      try { cv = interpolate(Q, 3, { params: ts.map((t) => (t - E.t0) / (E.t1 - E.t0)) }); } catch { continue; }
      // the knots run over [0, 1]: moved to the edge's own parameter
      const knots = cv.knots.map((k) => E.t0 + k * (E.t1 - E.t0));
      // how far the pcurve's points are from the edge, between the samples
      let dev = 0;
      for (let i = 0; i + 1 < n; i++) {
        const t = (ts[i] + ts[i + 1]) / 2, q = C.point({ deg: cv.deg, knots, cvs: cv.cvs, w: null }, t);
        const p3 = pointOnSurf(S, [q[0], q[1]]);
        dev = Math.max(dev, V.len(V.sub(p3, edgeAt(E, t))));
      }
      best = { n, rec: { kind: 'bspline', deg: cv.deg, poles: cv.cvs.map((q) => [q[0], q[1]]), w: null, knots }, uvA: [Q[0][0], Q[0][1]], uvB: [Q[n - 1][0], Q[n - 1][1]], dev };
      // done at 2e-8, or when more points no longer help (the edge itself stands that far off its surface: a fitted curve between two round surfaces is within 1e-5 of them)
      if (dev <= 2e-8 || n >= 640 || (prevDev !== null && dev > 0.7 * prevDev)) { if (prevDev !== null && dev > prevDev && keep) best = keep; break; }
      prevDev = dev; keep = best;
    }
    if (!best) throw new BrepWriteError('fit', 'a pcurve could not be fitted');
    return best;
  };
  const pointOnSurf = (S, q) => {
    const [u, v] = q, cu = Math.cos(u), su = Math.sin(u);
    if (S.type === 'plane') return V.add(S.o, V.add(V.mul(S.x, u), V.mul(S.y, v)));
    const radial = V.add(V.mul(S.x, cu), V.mul(S.y, su));
    if (S.type === 'cylinder') return V.add(S.o, V.add(V.mul(radial, S.r), V.mul(S.z, v)));
    if (S.type === 'cone') return V.add(S.o, V.add(V.mul(radial, S.r + v * Math.sin(S.semi)), V.mul(S.z, v * S.cs)));
    if (S.type === 'sphere') return V.add(S.o, V.add(V.mul(radial, S.r * Math.cos(v)), V.mul(S.z, S.r * Math.sin(v))));
    return V.add(S.o, V.add(V.mul(radial, S.R + S.r * Math.cos(v)), V.mul(S.z, S.r * Math.sin(v))));
  };

  /** A new edge (a seam or a pole edge) from plain data. */
  const newEdge = (m) => { const E = mkEdge(m); edges.push(E); return E; };
  const degenEdge = (vp) => { const E = { id: edgeSeq++, kind: 'degenerate', v0: vp, v1: vp, t0: 0, t1: TAU, dev: 0, dead: false, geom: null, uses: [] }; edges.push(E); return E; };
  /** The seam edge from vertex a to vertex b (same u): a line, or for the sphere a meridian arc. */
  const seamEdge = (S, a, b) => {
    const pa = verts[a].p, pb = verts[b].p;
    if (S.type !== 'sphere') { const d = V.sub(pb, pa), L = V.len(d); return newEdge({ kind: 'line', v0: a, v1: b, p: pa, d: V.mul(d, 1 / L), len: L }); }
    const x = V.norm(V.sub(pa, S.o));
    let yy = V.sub(V.sub(pb, S.o), V.mul(x, V.dot(V.sub(pb, S.o), x)));
    yy = V.len(yy) < 1e-9 * S.r ? V.sub(S.z, V.mul(x, V.dot(S.z, x))) : V.norm(yy);
    const tb = Math.atan2(V.dot(V.sub(pb, S.o), yy), V.dot(V.sub(pb, S.o), x));
    return newEdge({ kind: 'circle', v0: a, v1: b, c: S.o, x, y: yy, a: S.r, b: S.r, t0: 0, t1: tb > 1e-12 ? tb : tb + TAU });
  };

  /** Rotate a closed loop so it starts at a vertex; null when the vertex is not on it. */
  const rotateTo = (loop, v) => { const k = loop.findIndex((it) => itemStart(it) === v); return k < 0 ? null : loop.slice(k).concat(loop.slice(0, k)); };
  /** A vertex of the loop at u = 0 (a multiple of a period), splitting the edge that crosses it when there is none; the vertex id, or null. */
  const vertexAtSeam = (S, loop) => {
    const near = (p) => { const q = S.uv(p); const d = ((q[0] % TAU) + TAU) % TAU; return Math.min(d, TAU - d); };
    for (const it of loop) { const v = itemStart(it); if (near(verts[v].p) < 1e-9) return v; }
    for (const it of loop) {
      const E = it.e;
      if (E.geom.kind === 'line') continue;
      const N = 128;
      let prev = null, lo = null, hi = null, target = 0, side = 0;
      for (let i = 0; i <= N; i++) {
        const t = E.t0 + (E.t1 - E.t0) * i / N, u = S.uv(edgeAt(E, t), prev ? [prev.u, 0] : null)[0];
        if (prev && Math.floor(prev.u / TAU) !== Math.floor(u / TAU)) { target = Math.max(Math.floor(prev.u / TAU), Math.floor(u / TAU)) * TAU; lo = prev.t; hi = t; side = Math.sign(prev.u - target) || -1; break; }
        prev = { t, u };
      }
      if (lo === null) continue;
      const u0 = prev.u;
      for (let i = 0; i < 80 && hi - lo > 1e-15 * (1 + Math.abs(hi)); i++) {
        const m = (lo + hi) / 2, um = S.uv(edgeAt(E, m), [u0, 0])[0];
        if (Math.sign(um - target) === side) lo = m; else hi = m;
      }
      const ts = (lo + hi) / 2;
      if (!(ts > E.t0 + 1e-9 * (E.t1 - E.t0) && ts < E.t1 - 1e-9 * (E.t1 - E.t0))) continue;
      const [E1] = splitEdge(E, ts);
      return E1.v1;
    }
    return null;
  };

  // ---- pass 1: each face's surface, how it is closed, and where the seam goes (splitting the edges that have to meet it)
  const unseal = (F, why) => { note('brep.note.unsealed', { why }); counts.unsealed++; F.plan = { kind: 'plain' }; };
  for (const F of mdlFaces) {
    const spec = F.spec;
    const loops = F.loops;
    let z = spec.type === 'plane' ? spec.n : spec.type === 'sphere' ? null : spec.d;
    if (spec.type === 'sphere') {
      // the axis of a sphere is free: through the face's pole when one loop or two bound it (a cap or a zone), across it when the face is a small patch
      if (!loops.length) z = [0, 0, 1];
      else {
        const pts = loops.map((l) => l.flatMap((it) => itemPoints(it, 6)));
        const newell = (P) => { const n = [0, 0, 0]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return V.norm(n); };
        const m = V.norm(pts[0].reduce((s, p) => V.add(s, V.sub(p, spec.o)), [0, 0, 0]));
        const nw = newell(pts[0]);
        const maxAng = Math.max(...pts[0].map((p) => Math.acos(Math.max(-1, Math.min(1, V.dot(V.norm(V.sub(p, spec.o)), m))))));
        z = loops.length === 1 && V.dot(nw, m) > 0 && maxAng < 1.4 ? perpTo(m) : nw;
      }
    }
    let S = mkSurf(spec, z, null);
    const traces = loops.map((l) => traceLoop(S, l));
    const wrapIdx = traces.map((t, i) => (t.wu || t.wv ? i : -1)).filter((i) => i >= 0);
    F.traces = traces;
    if (spec.type === 'plane' || (wrapIdx.length === 0 && !(loops.length === 0 && (spec.type === 'sphere' || spec.type === 'torus')))) {
      F.surf = S; F.plan = { kind: 'plain' };
      if (loops.length >= 2 && wrapIdx.length === 0) {
        // a face of the mesh kernel can be several patches on one surface (one end face of a weldment of tubes): a B-rep face is one connected piece,
        // so each outer loop (counter-clockwise in the surface) takes the holes inside it as a face of its own
        const areas = traces.map((t) => (t.uv.length > 2 ? areaOf(t.uv) : 0));
        const outers = areas.map((a, i) => (a > 0 ? i : -1)).filter((i) => i >= 0);
        if (outers.length >= 2) {
          const inside = (poly, p) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > p[1]) !== (poly[j][1] > p[1]) && p[0] < (poly[j][0] - poly[i][0]) * (p[1] - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; return c; };
          const groups = outers.map((i) => ({ i, area: areas[i], loops: [loops[i]] }));
          loops.forEach((l, h) => { if (areas[h] > 0) return; const own = groups.filter((g) => inside(traces[g.i].uv, traces[h].uv[0])).sort((a, b) => a.area - b.area)[0]; (own || groups[0]).loops.push(l); });
          F.loops = groups[0].loops;
          F.extra = groups.slice(1).map((g) => ({ spec: F.spec, same: F.same, loops: g.loops, wires: null, surf: null, id: 0 }));
          for (const x of F.extra) mdlFaces.push(x);
          counts.splitFaces = (counts.splitFaces || 0) + F.extra.length;
        }
      }
      continue;
    }
    if (spec.type === 'torus') {
      if (loops.length) { F.surf = S; unseal(F, 'torus'); continue; }
      S = mkSurf(spec, spec.d, null); F.surf = S; F.plan = { kind: 'torus' }; continue;
    }
    if (spec.type === 'sphere' && !loops.length) { S = mkSurf(spec, [0, 0, 1], null); F.surf = S; F.plan = { kind: 'sphere' }; continue; }
    const ws = wrapIdx.map((i) => ({ w: traces[i].wu, loop: loops[i] }));
    F.surf = S;
    if (traces.some((t) => t.wv) || ws.some((x) => Math.abs(x.w) !== 1) || ws.length > 2 || (ws.length === 2 && ws[0].w === ws[1].w)) { unseal(F, spec.type + ' wrap'); continue; }
    const low = ws.length === 2 ? ws.find((x) => x.w === 1) : ws[0], up = ws.length === 2 ? ws.find((x) => x.w === -1) : null;
    const kind = ws.length === 2 ? 'B' : spec.type === 'cone' && ws[0].w === -1 ? 'A-' : spec.type === 'sphere' && ws[0].w === 1 ? 'A+' : null;
    if (!kind) { unseal(F, spec.type + ' one loop'); continue; }
    // the seam is at a vertex of the first wrapping loop: the surface's x axis points to it, so that is u = 0
    const v1 = itemStart(ws[0].loop[0]);
    const axisFoot = spec.type === 'sphere' ? spec.o : V.add(spec.o, V.mul(S.z, V.dot(V.sub(verts[v1].p, spec.o), S.z)));
    S = mkSurf(spec, S.z, V.sub(verts[v1].p, axisFoot));
    F.surf = S;
    const lowV = vertexAtSeam(S, low.loop), upV = up ? vertexAtSeam(S, up.loop) : null;
    if (lowV === null || (up && upV === null)) { unseal(F, 'no seam vertex'); continue; }
    F.plan = { kind, lowV, upV };
  }

  // ---- pass 2: the wires (the loops as they are now, after every split)
  for (const F of mdlFaces) {
    const S = F.surf, plan = F.plan, spec = F.spec, cl = F.loops;
    const wireOf = (l) => ({ items: l.map((it) => ({ ...it })) });
    if (plan.kind === 'plain') {
      const tr = cl.map((l) => traceLoop(S, l));
      F.wires = cl.map((l, i) => ({ l, area: tr[i].uv.length > 2 ? areaOf(tr[i].uv) : 0 })).sort((a, b) => b.area - a.area).map((o) => wireOf(o.l));
    } else if (plan.kind === 'torus') {
      const x = S.x, v = addVert(V.add(S.o, V.mul(x, S.R + S.r)));
      const eA = newEdge({ kind: 'circle', v0: v, v1: v, c: S.o, x, y: S.y, a: S.R + S.r, b: S.R + S.r, t0: 0, t1: TAU });
      const eB = newEdge({ kind: 'circle', v0: v, v1: v, c: V.add(S.o, V.mul(x, S.R)), x, y: S.z, a: S.r, b: S.r, t0: 0, t1: TAU });
      F.wires = [{ items: [{ e: eA, fwd: true }, { e: eB, fwd: true }, { e: eA, fwd: false }, { e: eB, fwd: false }], explicit: { kind: 'torus' } }];
      counts.seams += 2;
    } else if (plan.kind === 'sphere') {
      const south = addVert(V.sub(S.o, V.mul(S.z, S.r))), north = addVert(V.add(S.o, V.mul(S.z, S.r)));
      const seamE = newEdge({ kind: 'circle', v0: south, v1: north, c: S.o, x: V.mul(S.z, -1), y: S.x, a: S.r, b: S.r, t0: 0, t1: Math.PI });
      const dS = degenEdge(south), dN = degenEdge(north);
      F.wires = [{ items: [{ e: dS, fwd: true }, { e: seamE, fwd: true }, { e: dN, fwd: false }, { e: seamE, fwd: false }], explicit: { kind: 'sphere' } }];
      counts.seams++;
    } else {
      const findLoop = (v) => cl.find((l) => l.some((it) => itemStart(it) === v));
      const La = findLoop(plan.lowV), Lb = plan.upV !== null ? findLoop(plan.upV) : null;
      const L1 = La && rotateTo(La, plan.lowV), L2 = Lb && rotateTo(Lb, plan.upV);
      if (!L1 || (plan.upV !== null && !L2)) { unseal(F, 'seam loop'); F.wires = cl.map(wireOf); continue; }
      let items, explicit;
      if (plan.kind === 'B') {
        const se = seamEdge(S, plan.lowV, plan.upV);
        items = [...L1, { e: se, fwd: true }, ...L2, { e: se, fwd: false }]; explicit = { kind: 'B', se, lowN: L1.length, upN: L2.length };
      } else if (plan.kind === 'A-') {
        const ap = addVert(spec.o), se = seamEdge(S, ap, plan.lowV), de = degenEdge(ap);
        items = [...L1, { e: se, fwd: false }, { e: de, fwd: true }, { e: se, fwd: true }]; explicit = { kind: 'A-', se, pole: ap, lowN: L1.length, upN: 0 };
      } else {
        const pv = addVert(V.add(S.o, V.mul(S.z, S.r))), se = seamEdge(S, plan.lowV, pv), de = degenEdge(pv);
        items = [...L1, { e: se, fwd: true }, { e: de, fwd: false }, { e: se, fwd: false }]; explicit = { kind: 'A+', se, pole: pv, lowN: L1.length, upN: 0 };
      }
      counts.seams++;
      F.wires = [{ items, explicit }, ...cl.filter((l) => l !== La && l !== Lb).map(wireOf)];
    }
  }

  // ---- pcurves along every wire
  for (const F of mdlFaces) {
    const S = F.surf;
    F.surfIdx = addSurf(S);
    for (const w of F.wires) {
      if (w.explicit) { explicitPcurves(S, F, w); continue; }
      let cur = null;
      for (const it of w.items) {
        const pc = pcurveFor(S, it, cur);
        it.pc = pc;
        cur = it.fwd ? pc.uvB : pc.uvA;
      }
      if (S.periodic && F.wires[0].explicit && S.type !== 'torus') {
        // a hole in a face that has a seam sits inside the strip [0, 2 pi]
        const mean = w.items.reduce((s, it) => s + (it.pc.uvA[0] + it.pc.uvB[0]) / 2, 0) / w.items.length, k = -Math.floor(mean / TAU) * TAU;
        if (k) for (const it of w.items) { shiftPc(it.pc.rec, k, 0); it.pc.uvA = [it.pc.uvA[0] + k, it.pc.uvA[1]]; it.pc.uvB = [it.pc.uvB[0] + k, it.pc.uvB[1]]; }
      }
    }
  }
  /** The wires with a seam or poles: the loops' pcurves chained from their first corner, the seam, pole edges and torus edges explicit. */
  function explicitPcurves(S, F, w) {
    const ex = w.explicit, items = w.items;
    const lineRec = (P, D) => ({ kind: 'line', P, D });
    const vOf = (v) => S.uv(verts[v].p)[1];
    const give = (it, rec, a, b, uvA, uvB) => { it.pc = { rec, a, b, uvA, uvB }; };
    if (ex.kind === 'torus') {
      // the unit square: bottom (the outer equator forward, v = 0), right (the meridian forward, u = 2 pi), top (the equator reversed, v = 2 pi), left (the meridian reversed, u = 0)
      give(items[0], lineRec([0, 0], [1, 0]), 0, TAU, [0, 0], [TAU, 0]);
      give(items[1], lineRec([TAU, 0], [0, 1]), 0, TAU, [TAU, 0], [TAU, TAU]);
      give(items[2], lineRec([0, TAU], [1, 0]), 0, TAU, [0, TAU], [TAU, TAU]);
      give(items[3], lineRec([0, 0], [0, 1]), 0, TAU, [0, 0], [0, TAU]);
      return;
    }
    if (ex.kind === 'sphere') {
      const h = Math.PI / 2;
      give(items[0], lineRec([0, -h], [1, 0]), 0, TAU, [0, -h], [TAU, -h]);
      give(items[1], lineRec([TAU, -h], [0, 1]), 0, Math.PI, [TAU, -h], [TAU, h]);
      give(items[2], lineRec([0, h], [1, 0]), 0, TAU, [0, h], [TAU, h]);
      give(items[3], lineRec([0, -h], [0, 1]), 0, Math.PI, [0, -h], [0, h]);
      return;
    }
    const lowN = ex.lowN, upN = ex.upN, se = ex.se, L = se.t1 - se.t0;
    // the lower loop (running +u) starts at u = 0; a loop running -u (a cone's base) starts at u = 2 pi
    const v1 = ex.kind === 'A-' ? vOf(itemStart(items[0])) : vOf(itemStart(items[0]));
    let cur = [ex.kind === 'A-' ? TAU : 0, v1];
    for (let k = 0; k < lowN; k++) { const pc = pcurveFor(S, items[k], cur); items[k].pc = pc; cur = items[k].fwd ? pc.uvB : pc.uvA; }
    if (ex.kind === 'B') {
      give(items[lowN], lineRec([TAU, v1], [0, 1]), se.t0, se.t1, [TAU, v1], [TAU, v1 + L]);
      give(items[lowN + upN + 1], lineRec([0, v1], [0, 1]), se.t0, se.t1, [0, v1], [0, v1 + L]);
      let c2 = [TAU, v1 + L];
      for (let k = 0; k < upN; k++) { const it = items[lowN + 1 + k]; const pc = pcurveFor(S, it, c2); it.pc = pc; c2 = it.fwd ? pc.uvB : pc.uvA; }
    } else if (ex.kind === 'A-') {
      // the seam runs from the apex (low v) up to the loop: reversed going down at u = 0, forward going up at u = 2 pi
      const vp = vOf(ex.pole);
      give(items[lowN], lineRec([0, vp], [0, 1]), se.t0, se.t1, [0, vp], [0, vp + L]);
      give(items[lowN + 1], lineRec([0, vp], [1, 0]), 0, TAU, [0, vp], [TAU, vp]);
      give(items[lowN + 2], lineRec([TAU, vp], [0, 1]), se.t0, se.t1, [TAU, vp], [TAU, vp + L]);
    } else {
      const vTop = v1 + L;
      give(items[lowN], lineRec([TAU, v1], [0, 1]), se.t0, se.t1, [TAU, v1], [TAU, vTop]);
      give(items[lowN + 1], lineRec([0, vTop], [1, 0]), 0, TAU, [0, vTop], [TAU, vTop]);
      give(items[lowN + 2], lineRec([0, v1], [0, 1]), se.t0, se.t1, [0, v1], [0, vTop]);
    }
  }

  if (topology) return { vertices: verts, faces: mdlFaces, solids: model.solids, counts, notes };

  // ---- the records
  const curves3 = [], curveOf = new Map();
  const curve3Index = (E) => {
    const key = E.geom;
    let i = curveOf.get(key);
    if (i) return i;
    const g = E.geom;
    let s;
    if (g.kind === 'line') s = '1 ' + rs([...g.p, ...g.d]);
    else if (g.kind === 'circle') s = '2 ' + rs([...g.c, ...V.cross(g.x, g.y), ...g.x, ...g.y, g.a]);
    else if (g.kind === 'ellipse') s = '3 ' + rs([...g.c, ...V.cross(g.x, g.y), ...g.x, ...g.y, g.a, g.b]);
    else {
      const c = g.curve, rat = !!c.w, [K, M] = groupKnots(c.knots);
      s = `7 ${rat ? 1 : 0} 0 ${c.deg} ${c.cvs.length} ${K.length}` + c.cvs.map((p, k) => ' ' + rs(p) + (rat ? ' ' + real(c.w[k]) : '')).join('') + '\n' + K.map((u, k) => real(u) + ' ' + M[k]).join(' ');
    }
    curves3.push(s); i = curves3.length; curveOf.set(key, i);
    return i;
  };
  const pc2String = (rec) => {
    if (rec.kind === 'line') { const l = Math.hypot(rec.D[0], rec.D[1]); return '1 ' + rs([rec.P[0], rec.P[1], rec.D[0] / l, rec.D[1] / l]); }
    if (rec.kind === 'circle') { const x = norm2(rec.x), y = norm2(rec.y); return '2 ' + rs([rec.c[0], rec.c[1], x[0], x[1], y[0], y[1], rec.r]); }
    if (rec.kind === 'ellipse') { const x = norm2(rec.x), y = norm2(rec.y); return '3 ' + rs([rec.c[0], rec.c[1], x[0], x[1], y[0], y[1], rec.a, rec.b]); }
    const rat = !!rec.w, [K, M] = groupKnots(rec.knots);
    return `7 ${rat ? 1 : 0} 0 ${rec.deg} ${rec.poles.length} ${K.length}` + rec.poles.map((p, k) => ' ' + rs(p) + (rat ? ' ' + real(rec.w[k]) : '')).join('') + '\n' + K.map((u, k) => real(u) + ' ' + M[k]).join(' ');
  };
  const norm2 = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

  // ---- shapes, children before parents
  const shapes = [];
  const push = (s) => { shapes.push(s); return shapes.length; };   // the record's place (1-based, from the start)
  const vref = new Map();
  const vertexRec = (i) => { let r = vref.get(i); if (!r) { r = push({ t: 'Ve', p: verts[i].p, tol: 1e-7 }); vref.set(i, r); counts.vertices++; } return r; };
  const eref = new Map();
  // the uses of each edge by faces
  for (const F of mdlFaces) for (const w of F.wires) for (const it of w.items) { it.e.uses.push({ F, it }); }
  const edgeRec = (E) => {
    let r = eref.get(E);
    if (r) return r;
    const reps = [];
    if (E.kind !== 'degenerate') reps.push('1 ' + curve3Index(E) + ' 0 ' + real(E.t0) + ' ' + real(E.t1));
    const byFace = new Map();
    for (const u of E.uses) { const l = byFace.get(u.F); if (l) l.push(u); else byFace.set(u.F, [u]); }
    let tol = Math.max(1e-7, E.dev * 1.5);
    for (const [F, us] of byFace) {
      const fwdUse = us.find((x) => x.it.fwd), revUse = us.find((x) => !x.it.fwd);
      if (us.length >= 2 && fwdUse && revUse) {
        const i1 = addPc(pc2String(fwdUse.it.pc.rec)), i2 = addPc(pc2String(revUse.it.pc.rec));
        reps.push(`3 ${i1} ${i2}CN ${F.surfIdx} 0 ${real(E.t0)} ${real(E.t1)}`);
      } else {
        const u = us[0];
        const i1 = addPc(pc2String(u.it.pc.rec));
        reps.push(`2 ${i1} ${F.surfIdx} 0 ${real(E.t0)} ${real(E.t1)}`);
      }
    }
    const ve = vertexRec(E.v0), vf = vertexRec(E.v1);
    r = push({ t: 'Ed', tol, degen: E.kind === 'degenerate', reps, kids: [['+', ve], ['-', vf]] });
    eref.set(E, r); counts.edges++;
    return r;
  };
  // surfaces are numbered in the order faces were planned; their records are written below
  const faceRefs = [];
  for (const F of mdlFaces) {
    const wireRefs = [];
    for (const w of F.wires) {
      const kids = w.items.map((it) => [it.fwd ? '+' : '-', edgeRec(it.e)]);
      wireRefs.push(push({ t: 'Wi', kids }));
    }
    const fr = push({ t: 'Fa', tol: 1e-7, surf: F.surfIdx, kids: wireRefs.map((r) => ['+', r]) });
    F.ref = fr; counts.faces++;
    faceRefs.push(fr);
  }
  const solidRefs = [];
  for (const so of model.solids) {
    const shellOf = (list) => push({ t: 'Sh', kids: list.flatMap((fi) => [mdlFaces[fi], ...(mdlFaces[fi].extra || [])].map((F) => [F.same ? '+' : '-', F.ref])) });
    const outer = shellOf(so.faces);
    const inner = so.voids.map(shellOf);
    solidRefs.push(push({ t: 'So', kids: [['+', outer], ...inner.map((r) => ['+', r])] }));
    counts.solids++;
  }
  const top = solidRefs.length === 1 ? solidRefs[0] : push({ t: 'Co', kids: solidRefs.map((r) => ['+', r]) });

  // ---- text
  const N = shapes.length;
  const num = (r) => N - r + 1;   // numbering is backward from the last record
  const out = [];
  out.push('DBRep_DrawableShape\n', 'CASCADE Topology V3, (c) Open Cascade', 'Locations 0');
  // pcurve records were numbered as the edges were written
  const many = (list) => { for (const x of list) out.push(x); };   // (never push(...list): a long list overflows the stack)
  out.push(`Curve2ds ${pcs.length}`); many(pcs);
  out.push(`Curves ${curves3.length}`); many(curves3);
  out.push('Polygon3D 0', 'PolygonOnTriangulations 0');
  out.push(`Surfaces ${surfaces.length}`); many(surfaces.map((S) => S.record()));
  out.push('Triangulations 0', '', `TShapes ${N}`);
  for (const s of shapes) {
    if (s.t === 'Ve') out.push('Ve', real(s.tol), rs(s.p), '0 0', '', '0101101', '*');
    else if (s.t === 'Ed') { out.push('Ed', ' ' + real(s.tol) + ' 1 1 ' + (s.degen ? 1 : 0)); many(s.reps); out.push('0', '', '0101000', s.kids.map(([o, r]) => `${o}${num(r)} 0`).join(' ') + ' *'); }
    else if (s.t === 'Wi') out.push('Wi', '', '0101100', s.kids.map(([o, r]) => `${o}${num(r)} 0`).join(' ') + ' *');
    else if (s.t === 'Fa') out.push('Fa', `0  ${real(s.tol)} ${s.surf} 0`, '', '0111000', s.kids.map(([o, r]) => `${o}${num(r)} 0`).join(' ') + ' *');
    else if (s.t === 'Sh') out.push('Sh', '', '0101100', s.kids.map(([o, r]) => `${o}${num(r)} 0`).join(' ') + ' *');
    else if (s.t === 'So') out.push('So', '', '0100000', s.kids.map(([o, r]) => `${o}${num(r)} 0`).join(' ') + ' *');
    else out.push('Co', '', '1100000', s.kids.map(([o, r]) => `${o}${num(r)} 0`).join(' ') + ' *');
  }
  out.push('', `+${num(top)} 0 `, '');
  return { text: out.join('\n'), counts, notes };
}
