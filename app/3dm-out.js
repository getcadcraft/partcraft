/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: file-format text only; the app words what a person reads. */
/**
 * 3dm-out.js — a part as a .3dm file with its exact surfaces (MW.948). DOM-free: the app and the command line use it.
 *
 *   part3dm({ model, name }) → { bytes, counts: { solids, faces, edges, unsealed } }
 *       model = the B-rep the BREP export uses (step-exact.js with { model: true }, or the Exact Solids kernel's solid through
 *       brep-file/from-topo.js). brep-file/write.js works out the seams and each face's (u, v) curves; here they become the
 *       file's plane and revolved surfaces, whose (u, v) are the same numbers, so nothing is fitted again.
 *   step3dm({ text, name }) → the same, from a STEP file's text (a kernel that hands its solid over as STEP), or null when the
 *       reader found nothing to write.
 *
 *   mesh3dm({ positions, indices, name }) → { bytes } a part that has no exact surfaces, as one mesh object (positions already Z up).
 *   parts3dm({ parts: [{ name, layer, positions, indices, userText }], layers: [names], docText }) → { bytes } one mesh object each.
 *   Every one takes userText (the objects') and docText (the document's) as [{ key, value }] (MW.1340).
 *
 * Millimeters, Z up, as the STEP and BREP exports are.
 */
import { writeBrep } from './brep-file/write.js';
import { modelFromTopo } from './brep-file/from-topo.js';
import { write3dm, nestedLayers } from './3dm/write.js';
import * as C from './nurbs/curve.js';
import { readStep } from './nurbs/step.js';
import { to3dm } from './nurbs/to3dm.js';
import * as V from './vec.js';

const TAU = 2 * Math.PI;

/** An elliptic arc (axes x·a, y·b) from t0 to t1 as a rational quadratic; 2 or 3 numbers a point. */
function ellipseArc(c, x, y, a, b, t0, t1) {
  const n = Math.max(1, Math.ceil(Math.abs(t1 - t0) / (Math.PI / 2) - 1e-9)), th = (t1 - t0) / n, h = Math.cos(th / 2);
  const at = (t, k) => c.map((v, d) => v + (x[d] * a * Math.cos(t) + y[d] * b * Math.sin(t)) / k);
  const cvs = [], w = [], knots = [t0, t0, t0];
  for (let i = 0; i < n; i++) {
    const s = t0 + th * i;
    if (!i) { cvs.push(at(s, 1)); w.push(1); }
    cvs.push(at(s + th / 2, h), at(s + th, 1)); w.push(h, 1);
    const e = i === n - 1 ? t1 : t0 + th * (i + 1);
    knots.push(e, e);
  }
  knots.push(t1);
  return { kind: 'nurbs', deg: 2, knots, cvs, w };
}

/** The part of a spline between t0 and t1, as the writer's curve. */
function splinePart(deg, cvs, knots, w, t0, t1, dim) {
  let c = { deg, cvs: cvs.map((p) => [p[0], p[1], dim === 3 ? p[2] : 0]), knots: knots.slice(), ...(w ? { w: w.slice() } : {}) };
  const [a, b] = C.domain(c), eps = 1e-9 * (b - a);
  if (t0 > a + eps || t1 < b - eps) c = C.segment(c, Math.max(a, t0), Math.min(b, t1));
  return { kind: 'nurbs', deg: c.deg, knots: c.knots.slice(), cvs: c.cvs.map((p) => p.slice(0, dim)), w: c.w ? c.w.slice() : null };
}

/** The same curve walked the other way, over the same parameter range. */
function reverseCurve(c) {
  if (c.kind === 'line') return { ...c, a: c.b, b: c.a };
  const a = c.knots[0], b = c.knots[c.knots.length - 1];
  return { ...c, knots: c.knots.map((k) => a + b - k).reverse(), cvs: c.cvs.slice().reverse(), w: c.w ? c.w.slice().reverse() : null };
}

function edgeCurve(E) {
  const g = E.geom;
  if (g.kind === 'line') return { kind: 'line', a: V.add(g.p, V.mul(g.d, E.t0)), b: V.add(g.p, V.mul(g.d, E.t1)), t: [E.t0, E.t1] };
  if (g.kind === 'circle') return { kind: 'arc', o: g.c, x: g.x, y: g.y, r: g.a, t: [E.t0, E.t1] };
  if (g.kind === 'ellipse') return ellipseArc(g.c, g.x, g.y, g.a, g.b, E.t0, E.t1);
  return splinePart(g.curve.deg, g.curve.cvs, g.curve.knots, g.curve.w, E.t0, E.t1, 3);
}

/** A face's (u, v) curve over the edge's own parameter, running the way the loop goes. */
function trimCurve(pc, fwd) {
  const { rec, a, b } = pc;
  let c;
  if (rec.kind === 'line') c = { kind: 'line', a: [rec.P[0] + rec.D[0] * a, rec.P[1] + rec.D[1] * a], b: [rec.P[0] + rec.D[0] * b, rec.P[1] + rec.D[1] * b], t: [a, b], dim: 2 };
  else if (rec.kind === 'circle') c = ellipseArc(rec.c, rec.x, rec.y, rec.r, rec.r, a, b);
  else if (rec.kind === 'ellipse') c = ellipseArc(rec.c, rec.x, rec.y, rec.a, rec.b, a, b);
  else c = splinePart(rec.deg, rec.poles, rec.knots, rec.w, a, b, 2);
  return fwd ? c : reverseCurve(c);
}

/** The points that bound a (u, v) curve (a line's ends, a spline's control points). */
const hull = (c) => (c.kind === 'line' ? [c.a, c.b] : c.cvs);

/** The surface of one face, sized to its (u, v) curves' box [[u0, u1], [v0, v1]]. */
function faceSurface(S, box) {
  const [u, v] = box;
  if (S.type === 'plane') return { kind: 'plane', o: S.o, x: S.x, y: S.y, u, v };
  const at = (r, h) => V.add(S.o, V.add(V.mul(S.x, r), V.mul(S.z, h)));
  let profile;
  if (S.type === 'cylinder') profile = { kind: 'line', a: at(S.r, v[0]), b: at(S.r, v[1]), t: v };
  else if (S.type === 'cone') profile = { kind: 'line', a: at(S.r + v[0] * Math.sin(S.semi), v[0] * S.cs), b: at(S.r + v[1] * Math.sin(S.semi), v[1] * S.cs), t: v };
  else if (S.type === 'sphere') profile = { kind: 'arc', o: S.o, x: S.x, y: S.z, r: S.r, t: v };
  else profile = { kind: 'arc', o: at(S.R, 0), x: S.x, y: S.z, r: S.r, t: v };
  return { kind: 'rev', o: S.o, z: S.z, x: S.x, angle: u, profile };
}

/** Which side or line of the surface a (u, v) curve runs along (the format's numbers: 0 none, 1 u constant, 2 v constant, 3 west … 6 north). */
function isoOf(c, box) {
  if (c.kind !== 'line') return 0;
  const [u, v] = box, eu = 1e-9 * Math.max(1, u[1] - u[0]), ev = 1e-9 * Math.max(1, v[1] - v[0]);
  if (Math.abs(c.a[0] - c.b[0]) <= eu) return Math.abs(c.a[0] - u[0]) <= eu ? 3 : Math.abs(c.a[0] - u[1]) <= eu ? 5 : 1;
  if (Math.abs(c.a[1] - c.b[1]) <= ev) return Math.abs(c.a[1] - v[0]) <= ev ? 4 : Math.abs(c.a[1] - v[1]) <= ev ? 6 : 2;
  return 0;
}

/** One solid's faces (brep-file/write.js's) → the writer's B-rep. */
function brepOf(faces, verts) {
  const vmap = new Map(), vertices = [];
  const vertex = (i, tol) => {
    let k = vmap.get(i);
    if (k === undefined) { k = vertices.push({ p: verts[i].p, tol: 1e-7 }) - 1; vmap.set(i, k); }
    if (tol > vertices[k].tol) vertices[k].tol = tol;
    return k;
  };
  const emap = new Map(), edges = [];
  const edge = (E) => {
    let k = emap.get(E);
    if (k === undefined) {
      const tol = Math.max(1e-7, E.dev * 1.5);
      k = edges.push({ curve: edgeCurve(E), vi: [vertex(E.v0, tol), vertex(E.v1, tol)], tol }) - 1;
      emap.set(E, k);
    }
    return k;
  };
  const surfaces = [], out = [];
  for (const F of faces) {
    const S = F.surf;
    const loops = F.wires.map((w, wi) => ({ outer: wi === 0, items: w.items.map((it) => ({ it, c: trimCurve(it.pc, it.fwd) })) }));
    // a hole on a round surface may have come out a whole turn away from the outer loop
    const mid = (l, k) => { const p = l.items.flatMap((x) => hull(x.c)).map((q) => q[k]); return (Math.min(...p) + Math.max(...p)) / 2; };
    for (let k = 0; k < 2; k++) {
      if (!S.periodic || (k === 1 && S.type !== 'torus')) continue;
      for (const l of loops.slice(1)) {
        const d = Math.round((mid(loops[0], k) - mid(l, k)) / TAU) * TAU;
        if (!d) continue;
        const move = (p) => p.map((x, i) => (i === k ? x + d : x));
        for (const x of l.items) x.c = x.c.kind === 'line' ? { ...x.c, a: move(x.c.a), b: move(x.c.b) } : { ...x.c, cvs: x.c.cvs.map(move) };
      }
    }
    const pts = loops.flatMap((l) => l.items.flatMap((x) => hull(x.c)));
    const box = [0, 1].map((k) => {
      let lo = Math.min(...pts.map((p) => p[k])), hi = Math.max(...pts.map((p) => p[k]));
      if (S.periodic && (k === 0 || S.type === 'torus')) {
        if (Math.abs(lo) < 1e-9) lo = 0;
        if (hi - lo > TAU - 1e-9) hi = lo + TAU;
      }
      if (!(hi - lo > 1e-12)) hi = lo + 1;   // a face of no width in this direction: any range holds it
      return [lo, hi];
    });
    const si = surfaces.push(faceSurface(S, box)) - 1;
    out.push({
      surface: si, rev: !F.same,
      loops: loops.map((l) => ({
        outer: l.outer,
        trims: l.items.map(({ it, c }) => {
          const E = it.e, iso = isoOf(c, box);
          if (E.kind === 'degenerate') { const v = vertex(E.v0, 1e-7); return { curve: c, edge: -1, vertices: [v, v], rev: false, iso, tol: 1e-7 }; }
          const k = edge(E), [a, b] = edges[k].vi;
          return { curve: c, edge: k, vertices: it.fwd ? [a, b] : [b, a], rev: !it.fwd, iso, tol: edges[k].tol };
        }),
      })),
    });
  }
  return { vertices, edges, surfaces, faces: out };
}

/** color: '#rrggbb' of the part's material or finish, or nothing (the other program's layer color). */
const tinted = (objects, color) => (/^#[0-9a-f]{6}$/i.test(color || '') ? objects.map((o) => ({ ...o, color: [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) })) : objects);

/** 0.16 MW.1340: the user text on every object written. */
const withText = (objects, userText) => (userText && userText.length ? objects.map((o) => ({ ...o, userText })) : objects);

export function part3dm({ model, name = 'part', color, userText, docText }) {
  const top = writeBrep(model, { topology: true });
  const counts = { solids: 0, faces: 0, edges: 0, unsealed: top.counts.unsealed || 0 };
  const objects = top.solids.map((so, i) => {
    const list = [...so.faces, ...so.voids.flat()].flatMap((fi) => [top.faces[fi], ...(top.faces[fi].extra || [])]);
    const brep = brepOf(list, top.vertices);
    counts.solids++; counts.faces += brep.faces.length; counts.edges += brep.edges.length;
    return { type: 'brep', name: top.solids.length > 1 ? name + ' ' + (i + 1) : name, brep };
  });
  return { bytes: write3dm({ application: 'PartCraft', objects: withText(tinted(objects, color), userText), userText: docText }), counts };
}

/** The STEP's solids from their exact topology (the reader keeps it), when every face in the file belongs to such a solid. */
function fromTopology(doc, name, color, text) {
  const solids = doc.solids || [];
  if (!solids.length || !solids.every((b) => b.brep) || solids.reduce((n, b) => n + b.faces.length, 0) !== doc.items.length) return null;
  const vertices = [], edges = [], faces = [], groups = [];
  try {
    for (const b of solids) {
      const br = b.brep, m = modelFromTopo({ vertices: br.vertices, edges: br.edges, faces: br.faces.map((f) => ({ s: br.surfaces[f.s], out: f.out, loops: f.loops })) });
      const v0 = vertices.length, e0 = edges.length, f0 = faces.length;
      vertices.push(...m.vertices);
      for (const [i, e] of m.edges) edges.push([e0 + i, { ...e, v0: e.v0 + v0, v1: e.v1 + v0 }]);
      for (const f of m.faces) faces.push({ ...f, loops: f.loops.map((l) => l.map(([ei, fwd]) => [ei + e0, fwd])) });
      for (const g of m.solids) groups.push({ faces: g.faces.map((i) => i + f0), voids: g.voids });
    }
    return part3dm({ model: { vertices, edges: new Map(edges), faces, solids: groups }, name, color, ...text });
  } catch { return null; }   // a curve or surface the topology writer does not take: the faces go one by one
}

export function step3dm({ text, name = 'part', color, userText, docText }) {
  const doc = readStep(text);
  const exact = fromTopology(doc, name, color, { userText, docText });
  if (exact) return exact;
  const { objects, report } = to3dm(doc);
  if (!objects.length) return null;
  const faces = objects.reduce((n, x) => n + (x.brep ? x.brep.faces.length : 1), 0);
  for (const x of objects) if (x.type === 'brep' && objects.length === 1) x.name = name;
  return { bytes: write3dm({ application: 'PartCraft', objects: withText(tinted(objects, color), userText), userText: docText }), counts: { solids: report.solids, faces, edges: 0, unsealed: report.openEdges } };
}

export function mesh3dm({ positions, indices, name = 'part', color, userText, docText }) {
  return { bytes: write3dm({ application: 'PartCraft', objects: withText(tinted([{ type: 'mesh', name, positions, indices }], color), userText), userText: docText }) };
}

export function parts3dm({ parts, layers = [], color, docText }) {
  const names = ['Default', ...layers.filter((n) => n && n !== 'Default')];
  const tree = nestedLayers(names.map((name) => ({ name })));
  const objects = parts.map((p) => ({ type: 'mesh', name: p.name, layer: tree.map[Math.max(0, names.indexOf(p.layer))], positions: p.positions, indices: p.indices, userText: p.userText }));
  return { bytes: write3dm({ application: 'PartCraft', layers: tree.layers, objects: tinted(objects, color), userText: docText }) };
}
