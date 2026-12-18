/* SPDX-License-Identifier: Apache-2.0 */
/**
 * history-imported.js — the history another program's file stores, kept with the part to read (DOM-free). It builds
 * nothing: the bodies come from the file's shapes. The steps are read-only; a read sketch can be copied, or used as a
 * new sketch of this part on the plane it was drawn on.
 *
 *   part.imported = { from: 'sldprt', steps: [{ name, type, dims: ['D1 = 3'], sketch: index | null }],
 *                     sketches: [{ name, plane: PlaneRef, sketch }] }
 *   fromSldprt(features, got) → { imported | null, rows }     got: doc.sketches() of sldprt/read.js, may be null
 *     rows: what the Open report says: [{ name, read, lines, circles, arcs, splines }], one per sketch of the tree
 *   readImported(raw) → a clean copy, or null                 (the part file is untrusted)
 */
import * as S from './sketch.js';
import * as V from './vec.js';

export const MAX_STEPS = 5000, MAX_SKETCHES = 500, MAX_CURVES = 2000;

const round = (v) => { const r = Math.round(v * 1e9) / 1e9; return Object.is(r, -0) ? 0 : r; };
const word = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n);

/** A base plane when the sketch lies on one and faces the same way; else the plane itself, fixed where it is. */
export function planeFor(frame) {
  for (const [name, b] of Object.entries(V.BASE_PLANES)) {
    if (V.dot(b.n, frame.n) > 1 - 1e-9 && Math.abs(V.dot(frame.o, b.n)) < 1e-6) return { kind: 'base', name };
  }
  return { kind: 'fixed', o: frame.o.map(round), n: frame.n.map((v) => +v.toFixed(12)) };
}

/** The read curves as a PartCraft sketch on the plane, ends that meet tied together. */
export function sketchData(curves, frame, plane) {
  const to = plane.kind === 'base' ? V.BASE_PLANES[plane.name] : V.frameFor(plane.n, plane.o);
  const at = (p) => V.toPlane(to, V.toWorld(frame, p[0], p[1])).map(round);
  const sk = S.newSketch();
  const points = new Map();                                   // 'x,y' → the first point there
  const key = (p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
  const end = (p) => points.get(key(p)) || p;
  const keep = (p, id) => { if (!points.has(key(p))) points.set(key(p), id); };
  for (const c of curves.slice(0, MAX_CURVES)) {
    const opts = c.construction ? { construction: true } : {};
    if (c.kind === 'line') {
      const a = at(c.a), b = at(c.b), l = S.addLine(sk, end(a), end(b), opts);
      keep(a, l.p1); keep(b, l.p2);
    } else if (c.kind === 'circle') {
      const o = at(c.c), made = S.addCircle(sk, end(o), round(c.r), opts);
      keep(o, made.c);
    } else if (c.kind === 'spline') {
      const poles = c.poles.map(at), a = poles[0], b = poles[poles.length - 1];
      const made = S.addSpline(sk, [end(a), ...poles.slice(1, -1), end(b)], { ...opts, kind: 'control', deg: c.deg, knots: c.knots });
      keep(a, made.pts[0]); keep(b, made.pts[made.pts.length - 1]);
    } else {
      const o = at(c.c);
      const [a, b] = (c.ccw ? [c.a, c.b] : [c.b, c.a]).map(at);   // a sketch arc runs counter-clockwise from its start
      const made = S.addArc(sk, end(o), end(a), end(b), opts);
      keep(o, made.c); keep(a, made.s); keep(b, made.e);
    }
  }
  return sk;
}

export function fromSldprt(features, got) {
  const found = new Map((got?.sketches || []).map((s) => [s.name, s]));
  const sketches = [], rows = [], steps = [];
  for (const f of features.slice(0, MAX_STEPS)) {
    let index = null;
    if (f.type === 'Sketch') {
      const s = found.get(f.name);
      const curves = s?.curves || [];
      const n = (kind) => curves.filter((c) => c.kind === kind).length;
      if (curves.length && sketches.length < MAX_SKETCHES) {
        const plane = planeFor(s.frame);
        index = sketches.push({ name: f.name, plane, sketch: sketchData(curves, s.frame, plane) }) - 1;
      }
      rows.push({ name: f.name, read: index !== null, lines: n('line'), circles: n('circle'), arcs: n('arc'), splines: n('spline') });
    }
    steps.push({ name: f.name, type: f.type, dims: f.dims.map((d) => `${d.name} = ${d.value}`), sketch: index });
  }
  return { imported: steps.length ? { from: 'sldprt', steps, sketches } : null, rows };
}

export function readImported(raw) {
  if (!raw || raw.from !== 'sldprt' || !Array.isArray(raw.steps) || !Array.isArray(raw.sketches)) return null;
  const sketches = [], moved = new Map();
  raw.sketches.slice(0, MAX_SKETCHES).forEach((s, i) => {
    const p = s?.plane;
    const nums = (a) => Array.isArray(a) && a.length === 3 && a.every((v) => Number.isFinite(v) && Math.abs(v) < 1e9);
    const plane = p?.kind === 'base' && Object.hasOwn(V.BASE_PLANES, p.name) ? { kind: 'base', name: p.name }
      : p?.kind === 'fixed' && nums(p.o) && nums(p.n) && V.len(p.n) > 1e-9 ? { kind: 'fixed', o: [...p.o], n: [...p.n] } : null;
    if (!plane) return;
    try { moved.set(i, sketches.push({ name: word(s.name, 120), plane, sketch: S.readSketch(s.sketch) }) - 1); } catch { /* a damaged sketch is left out; its step stays */ }
  });
  const steps = raw.steps.slice(0, MAX_STEPS).filter((s) => s && typeof s === 'object').map((s) => ({
    name: word(s.name, 120), type: word(s.type, 80), dims: (Array.isArray(s.dims) ? s.dims : []).slice(0, 200).map((d) => word(d, 130)),
    sketch: moved.has(s.sketch) ? moved.get(s.sketch) : null,
  }));
  return steps.length ? { from: 'sldprt', steps, sketches } : null;
}
