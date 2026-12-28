/* SPDX-License-Identifier: Apache-2.0 */
/**
 * motion-trace.js — the path of a followed point of a motion study, kept as a curve (0.14 MW.262). DOM-free.
 *
 * The curve is the straight line through the recorded steps of the study (motion.js), thinned by a chord tolerance. A trace keeps what
 * it needs to be made again (the point, the study's settings, the part it is seen from), so Update replaces its points.
 *
 *   thin(pts, tol) → indices kept (ends always; a turn back along the same line is kept too)
 *   lengthOf(pts) · nearest(pts, p) → { distance, point, seg }
 *   anchorOf(build, at) → { face, off } | null   which face a clicked point lies on, and where from that face's middle
 *   anchored(build, point) → [x,y,z] | null (middle of the part) | undefined (the face is gone)
 *   missing(asm, builds, trace) → null | 'joint' | 'part' | 'relative' | 'face'
 *   runTrace(asm, builds, M, trace) → { pts, t, at, frame }   (throws motion.js's MotionError, or TraceError)
 *   makeTrace(asm, builds, M, { track: { inst, at, name }, study, relativeTo, name }) → the new trace (not yet in asm.traces)
 *   worldPoints(trace, world) → the points where they are drawn now
 *   traceCsv(trace) (the trace's own coordinates) · traceDxf(trace, axis) (DXF R2000, one 3D polyline, turned so `axis` is the drawing's Z)
 *   traceSvg(trace, axis) · axis 'x'|'y'|'z', default flatAxis(pts): the side the path is flattest on, so a flat path shows at true size
 */
import * as V from './vec.js';
import { rigidInverse } from './assembly.js';
import { motionStudy } from './motion.js';
import { pointTri } from './measure.js';
import { writeDxfScene } from './dxf2000-export.js';
import { newDoc, add as addItem } from './nurbs/doc.js';
import { polyline } from './nurbs/curve.js';
import { escXml } from './util.js';

export const CHORD_TOL = 0.01;   // mm

export class TraceError extends Error {
  constructor(code) { super(code); this.code = code; }
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const lengthOf = (pts) => pts.reduce((n, p, i) => (i ? n + dist(pts[i - 1], p) : 0), 0);

function onSegment(p, a, b) {
  const d = V.sub(b, a), l2 = V.dot(d, d);
  const s = l2 > 0 ? Math.max(0, Math.min(1, V.dot(V.sub(p, a), d) / l2)) : 0;
  return V.add(a, V.mul(d, s));
}

export function thin(pts, tol = CHORD_TOL) {
  const n = pts.length;
  if (n < 3) return pts.map((_, i) => i);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const a = pts[i], b = pts[j], len = dist(a, b);
    let worst = -1, err = tol, far = 0;
    for (let k = i + 1; k < j; k++) {
      let e = dist(pts[k], onSegment(pts[k], a, b));
      // how far the path has gone back along the chord: without this an out-and-back run would lose its turning points
      if (len > 0) { const along = V.dot(V.sub(pts[k], a), V.sub(b, a)) / len; far = Math.max(far, along); e = Math.max(e, far - along); }
      if (e > err) { err = e; worst = k; }
    }
    if (worst >= 0) { keep[worst] = 1; stack.push([i, worst], [worst, j]); }
  }
  return pts.map((_, i) => i).filter((i) => keep[i]);
}

export function nearest(pts, p) {
  let best = { distance: dist(pts[0], p), point: pts[0], seg: 0 };
  for (let i = 1; i < pts.length; i++) {
    const q = onSegment(p, pts[i - 1], pts[i]), d = dist(q, p);
    if (d < best.distance) best = { distance: d, point: q, seg: i - 1 };
  }
  return best;
}

export function anchorOf(build, at) {
  const m = build?.mesh;
  if (!at || !m?.triFace || !build.faces) return null;
  const P = m.positions, I = m.indices;
  const corner = (t, k) => { const v = I[3 * t + k]; return [P[3 * v], P[3 * v + 1], P[3 * v + 2]]; };
  let best = Infinity, face = -1;
  for (let t = 0; t < m.triFace.length; t++) {
    const fi = m.triFace[t];
    if (!build.faces[fi]?.name) continue;
    const d = dist(at, pointTri(at, [corner(t, 0), corner(t, 1), corner(t, 2)]));
    // a point on an edge belongs to both faces: the flat one is the one a resize moves predictably
    if (d < best - 1e-4 || (d < best + 1e-4 && build.faces[fi].type === 'plane' && build.faces[face]?.type !== 'plane')) { best = Math.min(best, d); face = fi; }
  }
  if (face < 0 || best > 0.05) return null;
  const f = build.faces[face];
  return { face: f.name, off: V.sub(at, f.at) };
}

export function anchored(build, point) {
  if (!point.at) return null;
  if (!point.face) return point.at;
  const list = (build?.faces || []).filter((f) => f.name === point.face);
  if (!list.length) return undefined;
  // two faces of one name: the one that leaves the point closest to where it was
  const all = list.map((f) => V.add(f.at, point.off));
  return all.reduce((a, b) => (dist(b, point.at) < dist(a, point.at) ? b : a));
}

export function missing(asm, builds, trace) {
  if (!asm.joints.some((j) => j.id === trace.study.joint)) return 'joint';
  const inst = asm.instances.find((i) => i.id === trace.point.inst);
  if (!inst) return 'part';
  if (trace.relativeTo && !asm.instances.some((i) => i.id === trace.relativeTo)) return 'relative';
  const b = builds?.get(inst.part);
  if (b?.faces && anchored(b, trace.point) === undefined) return 'face';
  return null;
}

export function runTrace(asm, builds, M, trace) {
  const gone = missing(asm, builds, trace);
  if (gone) throw new TraceError(gone);
  const inst = asm.instances.find((i) => i.id === trace.point.inst);
  const at = anchored(builds.get(inst.part), trace.point);
  const rel = trace.relativeTo || null;
  const study = motionStudy(asm, builds, M, { ...trace.study, key: trace.study.key || undefined, tracks: [{ inst: inst.id, at, name: trace.name }], clashes: false, ...(rel ? { frames: [rel] } : {}) });
  const all = study.rows.map((r) => (rel ? V.applyMat(rigidInverse(r.frames[rel]), r.tracks[0].pos) : [...r.tracks[0].pos]));
  const keep = thin(all);
  return { pts: keep.map((i) => all[i]), t: keep.map((i) => study.rows[i].time), samples: all.length, at, frame: rel ? [...study.rows[0].frames[rel]] : null };
}

const apply = (trace, r) => {
  trace.pts = r.pts; trace.t = r.t; trace.samples = r.samples;   // 0.17 ORS4.43: how many steps the line was made from
  if (trace.point.at && r.at) trace.point.at = [...r.at];
  if (r.frame) trace.frame = r.frame; else delete trace.frame;
  delete trace.stale;
  return trace;
};

/** Run the trace's study again and take the new points. On failure the old points stay, marked stale, and the error is thrown on. */
export function updateTrace(asm, builds, M, trace) {
  try { return apply(trace, runTrace(asm, builds, M, trace)); } catch (e) { trace.stale = true; throw e; }
}

export function makeTrace(asm, builds, M, { track, study, relativeTo = null, name }) {
  const inst = asm.instances.find((i) => i.id === track.inst);
  if (!inst) throw new TraceError('part');
  const at = track.at ? [...track.at] : null;
  const { joint, key, from, to, duration, steps, law, stop, stopVolume, stopIgnore } = study;
  const trace = {
    id: null, name: String(name).slice(0, 80),
    point: { inst: inst.id, at, ...(at ? anchorOf(builds.get(inst.part), at) || {} : {}) },
    study: { joint, key, from, to, duration, steps, law, ...(stop ? { stop: true, stopVolume, stopIgnore: (stopIgnore || []).map((p) => [...p]) } : {}) },
    relativeTo: relativeTo || null,
  };
  apply(trace, runTrace(asm, builds, M, trace));
  trace.id = 't' + asm.seq++;
  return trace;
}

/**
 * 0.17 ORS4.43: the path as reference geometry of a part: a copy of the part whose Surfaces curves hold it as a straight-piece curve, in the
 * part's own axes (`m` = where the chosen copy of the part stands). Sweeps and path patterns can follow it. Throws TraceError('short').
 * → { part, id }
 */
export function partWithCurve(part, trace, world, m, name) {
  const back = rigidInverse(m);
  const pts = [];
  for (const p of worldPoints(trace, world)) {
    const q = V.applyMat(back, p);
    if (!pts.length || dist(pts[pts.length - 1], q) > 1e-7) pts.push(q);
  }
  if (pts.length < 2) throw new TraceError('short');
  const doc = part.studies?.nurbs || newDoc();
  const made = addItem(doc, 'curve', polyline(pts), { name });
  return { part: { ...part, studies: { ...part.studies, nurbs: made.doc } }, id: made.id };
}

export function worldPoints(trace, world) {
  if (!trace.relativeTo) return trace.pts;
  const m = world?.get(trace.relativeTo) || trace.frame;
  return m ? trace.pts.map((p) => V.applyMat(m, p)) : trace.pts;
}

// ------------------------------------------------------------------------------------------------ files
const n15 = (v) => String(Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(15)));

export const traceCsv = (trace) => '﻿' + ['t (s),x (mm),y (mm),z (mm)', ...trace.pts.map((p, i) => [trace.t[i], ...p].map(n15).join(','))].join('\r\n') + '\r\n';   // i18n-ignore: column names of a data file

// PartCraft's world is Y up. Each turns the world so that the named axis comes toward the viewer: a rotation, never a squash.
// z: the front view as it stands · y: the top view · x: the side view
const TURN = { x: (p) => [-p[2], p[1], p[0]], y: (p) => [p[0], -p[2], p[1]], z: (p) => [p[0], p[1], p[2]] };

export function flatAxis(pts) {
  const size = [0, 1, 2].map((k) => pts.reduce((a, p) => [Math.min(a[0], p[k]), Math.max(a[1], p[k])], [Infinity, -Infinity])).map(([lo, hi]) => hi - lo);
  // a straight run along one axis is flat on two sides: take the one it does not lie along, the front view first
  return ['z', 'y', 'x'].reduce((best, a) => (size['xyz'.indexOf(a)] < size['xyz'.indexOf(best)] - 1e-9 ? a : best), 'z');
}

export function traceDxf(trace, axis = null) {
  let pts = trace.pts.map(TURN[axis] || TURN[flatAxis(trace.pts)]);
  const closed = pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < 1e-6;
  if (closed) pts = pts.slice(0, -1);
  const xyz = (w, p) => { w(10, n15(p[0])); w(20, n15(p[1])); w(30, n15(p[2])); };
  const polyline = (w, put) => {
    const own = put('POLYLINE', 'TRACE', 'AcDb3dPolyline'); w(66, 1); xyz(w, [0, 0, 0]); w(70, closed ? 9 : 8);
    for (const p of pts) { put('VERTEX', 'TRACE', 'AcDbVertex', own); w(100, 'AcDb3dPolylineVertex'); xyz(w, p); w(70, 32); }
    put('SEQEND', 'TRACE', null, own);
  };
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return writeDxfScene({ layers: [['0', 7], ['TRACE', 6]], dashed: false, ext: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, entities: [polyline] });
}

export function traceSvg(trace, axis = null) {
  const q = trace.pts.map(TURN[axis] || TURN[flatAxis(trace.pts)]);
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(1, 0.02 * Math.max(x1 - x0, y1 - y0)), w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
  const d = q.map((p, i) => (i ? 'L' : 'M') + n15(+(p[0] - x0 + pad).toFixed(6)) + ' ' + n15(+(y1 - p[1] + pad).toFixed(6))).join(' ');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n15(w)}mm" height="${n15(h)}mm" viewBox="0 0 ${n15(w)} ${n15(h)}">\n`
    + `<title>${escXml(trace.name)}</title>\n<path d="${d}" fill="none" stroke="#000" stroke-width="${n15(Math.max(w, h) / 500)}"/>\n</svg>\n`;
}
