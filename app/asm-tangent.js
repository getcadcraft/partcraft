/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-tangent.js — the Tangent joint's geometry (DOM-free, MW.82): a round face (cylinder or sphere) of part A kept touching a flat
 * face, a cylinder or a sphere of part B. The joint's free values place A against B so the distance between the two surfaces is
 * zero by construction; the radii are read from the built parts at solve time, never stored.
 *
 *   joint = { type: 'tangent', pair, inside?: true, flip?: true, a: End, b: End, <values> }
 *   End on a round face = { inst, plane: { kind: 'round', name (face name), at: [x,y,z] on it } }; a flat B end is an ordinary PlaneRef.
 *   pair (A on B)   'cp' cylinder on plane      values dx, dy, roll            set once: swing (the axis's direction in the plane)
 *                   'sp' sphere on plane        values dx, dy, angle, tiltX, tiltY
 *                   'cc' cylinder on cylinder   values around, along, roll     axes parallel (flip: A's axis runs the other way)
 *                   'sc' sphere on cylinder     values around, along, angle, tiltX, tiltY
 *                   'ss' sphere on sphere       values around, rise, angle, tiltX, tiltY
 *   inside (B round): A sits inside B, distance between axes / centres = rB − rA (rA must be smaller); else rA + rB.
 *
 *   roundFace(build, ref) → { kind: 'cyl'|'sph', face (index), r, o+d (cylinder: the face's middle on its axis) | c (sphere) }
 *   roundRef(build, faceIndex, point) → ref, or null (not a cylinder or sphere)
 *   pairOf(A, B) · geometry(j, buildA, buildB, planeB) → g (throws in words) · pose(g, j, value) → matrix A coords → B coords
 *   nearest(g, rel) → values (rel = where A stands now, in B coords) · awayOf(g, j, value) → unit direction (B coords) off B
 *   sagitta(build, round) → how far the tessellation sinks inside the true surface (mm) · shrink(round, by) → matrix (part coords)
 */
import * as V from './vec.js';
import { t } from './i18n.js';

export const PAIRS = ['cp', 'sp', 'cc', 'sc', 'ss'];
export const TANGENT_DOF = { cp: ['dx', 'dy', 'roll'], sp: ['dx', 'dy', 'angle', 'tiltX', 'tiltY'], cc: ['around', 'along', 'roll'], sc: ['around', 'along', 'angle', 'tiltX', 'tiltY'], ss: ['around', 'rise', 'angle', 'tiltX', 'tiltY'] };
export const TANGENT_SETUP = { cp: ['swing'], sp: [], cc: [], sc: [], ss: [] };
export const TANGENT_KEYS = ['roll', 'swing', 'around', 'along', 'rise'];
/** Every free value some pair has (what a check that only knows the type allows). */
export const TANGENT_ALL = ['dx', 'dy', 'roll', 'around', 'along', 'rise', 'angle', 'tiltX', 'tiltY'];
/** The pairs where A can be inside B. */
export const INSIDE_PAIRS = new Set(['cc', 'sc', 'ss']);

const D = 180 / Math.PI, R = Math.PI / 180;
const clean = (v) => { const r = Math.round(v * 1e9) / 1e9; return r === 0 ? 0 : r; };

/** The round face a reference names in a built part, or null when it is not there. Faces with one name: the one `at` lies on. */
export function roundFace(build, ref) {
  if (ref?.kind !== 'round' || !build?.faces) return null;
  let best = null, off = Infinity;
  build.faces.forEach((f, k) => {
    if (f.name !== ref.name) return;
    const q = recordOf(f, k);
    if (!q) return;
    const d = !ref.at ? 0 : Math.abs((q.kind === 'sph' ? V.len(V.sub(ref.at, q.c)) : radial(ref.at, q.o, q.d)) - q.r);
    if (d < off) { off = d; best = q; }
  });
  return best;
}

const radial = (p, o, d) => { const w = V.sub(p, o); return V.len(V.sub(w, V.mul(d, V.dot(w, d)))); };

function recordOf(f, k) {
  if (f.type === 'cylinder' && f.axis && f.r > 0) {
    let d = V.norm(f.axis.d);
    const lead = d.find((x) => Math.abs(x) > 1e-6);
    if (lead < 0) d = V.mul(d, -1);
    // the middle of the face, put on the axis: it stays in the middle when the part's sizes change
    const o = V.add(f.axis.o, V.mul(d, V.dot(V.sub(f.at || f.axis.o, f.axis.o), d)));
    return { kind: 'cyl', face: k, r: f.r, o, d };
  }
  if (f.type === 'sphere' && f.surf?.type === 'sphere' && f.surf.r > 0) return { kind: 'sph', face: k, r: f.surf.r, c: [...f.surf.c] };
  return null;
}

export function roundRef(build, faceIndex, point) {
  const f = build?.faces?.[faceIndex];
  if (!f || !f.name || !recordOf(f, faceIndex)) return null;
  return { kind: 'round', name: f.name, at: point.map((v) => +v.toFixed(9)) };
}

export function pairOf(A, B) {
  if (B.plane) return A.kind === 'cyl' ? 'cp' : 'sp';
  if (B.kind === 'cyl') return A.kind === 'cyl' ? 'cc' : 'sc';
  return A.kind === 'sph' ? 'ss' : null;
}

/** The two surfaces of a joint, checked. `planeB` = B's mate frame (matrix, z out of the face) when B is flat, else null. */
export function geometry(j, buildA, buildB, planeB) {
  const A = roundFace(buildA, j.a.plane);
  if (!A) throw new Error(t('asm.tangent.err.face_gone'));
  let B;
  if (planeB) B = { plane: planeB };
  else { B = roundFace(buildB, j.b.plane); if (!B) throw new Error(t('asm.tangent.err.face_gone')); }
  const pair = pairOf(A, B);
  if (!pair) throw new Error(t('asm.tangent.err.ball_first'));
  if (j.pair && j.pair !== pair) throw new Error(t('asm.tangent.err.kind_changed'));
  const inside = !!j.inside && INSIDE_PAIRS.has(pair);
  if (inside && !(A.r < B.r - 1e-9)) throw new Error(t('asm.tangent.err.not_smaller', { a: clean(2 * A.r), b: clean(2 * B.r) }));
  return { A, B, pair, inside, tangent: true };
}

/** Distance between the axes / centres (round B). */
const reach = (g) => (g.inside ? g.B.r - g.A.r : g.A.r + g.B.r);
const rotPart = (m) => [m[0], m[1], m[2], 0, m[4], m[5], m[6], 0, m[8], m[9], m[10], 0, 0, 0, 0, 1];
const transpose = (m) => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];
const col = (m, k) => [m[4 * k], m[4 * k + 1], m[4 * k + 2]];
const turnAbout = (d, deg, v) => V.applyDir(V.rotationAbout([0, 0, 0], d, deg), v);
const euler = (val) => V.matMul(V.rotationAbout([0, 0, 0], [1, 0, 0], val('tiltX')), V.matMul(V.rotationAbout([0, 0, 0], [0, 1, 0], val('tiltY')), V.rotationAbout([0, 0, 0], [0, 0, 1], val('angle'))));
/** The angles (degrees) that euler() turns back into the rotation m. */
function eulerOf(m) {
  const s = Math.max(-1, Math.min(1, m[8]));
  if (Math.abs(s) > 1 - 1e-12) return { tiltX: Math.atan2(m[6], m[5]) * D, tiltY: Math.asin(s) * D, angle: 0 };
  return { tiltX: Math.atan2(-m[9], m[10]) * D, tiltY: Math.asin(s) * D, angle: Math.atan2(-m[4], m[0]) * D };
}
/** A cylinder's own frame: u, v across its axis w. */
const ownFrame = (d) => { const u = V.frameFor(d, [0, 0, 0]).x; return [u, V.cross(d, u), d]; };
/** Where B's axis, or its sphere, puts angles: two directions across the axis. */
const across = (d) => { const [e1, e2] = ownFrame(d); return [e1, e2]; };
const sphereDir = (around, rise) => [Math.cos(rise * R) * Math.cos(around * R), Math.sin(rise * R), -Math.cos(rise * R) * Math.sin(around * R)];

/** A's placement in B's coordinates from the joint's values (`val(key)` = a value, held inside its limits). */
export function pose(g, j, val) {
  const { A, B, pair } = g;
  if (pair === 'cp' || pair === 'cc') {
    const [u, v, w] = ownFrame(A.d);
    let e, up, c;
    if (pair === 'cp') {
      const x = col(B.plane, 0), y = col(B.plane, 1), n = col(B.plane, 2), o = col(B.plane, 3);
      const s = val('swing') * R;
      e = V.add(V.mul(x, Math.cos(s)), V.mul(y, Math.sin(s)));
      up = turnAbout(e, val('roll'), n);
      c = V.add(o, V.add(V.add(V.mul(x, val('dx')), V.mul(y, val('dy'))), V.mul(n, A.r)));
    } else {
      const [e1, e2] = across(B.d), a = val('around') * R, k = reach(g);
      e = V.mul(B.d, j.flip ? -1 : 1);
      up = turnAbout(B.d, val('roll'), e1);
      c = V.add(V.add(B.o, V.mul(B.d, val('along'))), V.add(V.mul(e1, k * Math.cos(a)), V.mul(e2, k * Math.sin(a))));
    }
    return V.matMul(V.basisMatrix(up, V.cross(e, up), e, c), rigid(V.basisMatrix(u, v, w, A.o)));
  }
  let c, base = euler(val);
  if (pair === 'sp') {
    const x = col(B.plane, 0), y = col(B.plane, 1), n = col(B.plane, 2), o = col(B.plane, 3);
    c = V.add(o, V.add(V.add(V.mul(x, val('dx')), V.mul(y, val('dy'))), V.mul(n, A.r)));
    base = V.matMul(rotPart(B.plane), base);
  } else if (pair === 'sc') {
    const [e1, e2] = across(B.d), a = val('around') * R, k = reach(g);
    c = V.add(V.add(B.o, V.mul(B.d, val('along'))), V.add(V.mul(e1, k * Math.cos(a)), V.mul(e2, k * Math.sin(a))));
  } else c = V.add(B.c, V.mul(sphereDir(val('around'), val('rise')), reach(g)));
  return V.matMul(V.translation(c), V.matMul(base, V.translation(V.mul(A.c, -1))));
}

/** Inverse of a rotation + translation. */
function rigid(m) {
  const r = transpose(rotPart(m)), p = V.applyDir(r, col(m, 3));
  r[12] = -p[0]; r[13] = -p[1]; r[14] = -p[2];
  return r;
}

/** The values that put A nearest to where it is now (`rel` = A coords → B coords today): the shortest way to contact. */
export function nearest(g, rel) {
  const { A, B, pair } = g;
  const centre = V.applyMat(rel, pair === 'cp' || pair === 'cc' ? A.o : A.c);
  const out = {};
  const inPlane = () => { const q = V.sub(centre, col(B.plane, 3)); out.dx = V.dot(q, col(B.plane, 0)); out.dy = V.dot(q, col(B.plane, 1)); };
  const aboutAxis = () => {
    const [e1, e2] = across(B.d), q = V.sub(centre, B.o);
    out.along = V.dot(q, B.d);
    out.around = Math.atan2(V.dot(q, e2), V.dot(q, e1)) * D;
  };
  if (pair === 'cp' || pair === 'cc') {
    const u = ownFrame(A.d)[0];
    const d = V.norm(V.applyDir(rel, A.d)), uNow = V.norm(V.applyDir(rel, u));
    let e, zero;
    if (pair === 'cp') {
      const x = col(B.plane, 0), y = col(B.plane, 1), dx = V.dot(d, x), dy = V.dot(d, y);
      const s = Math.hypot(dx, dy) > 1e-6 ? Math.atan2(dy, dx) : 0;
      out.swing = s * D;
      e = V.add(V.mul(x, Math.cos(s)), V.mul(y, Math.sin(s)));
      zero = col(B.plane, 2);
      inPlane();
    } else {
      out.flip = V.dot(d, B.d) < 0;
      e = V.mul(B.d, out.flip ? -1 : 1);
      zero = across(B.d)[0];
      aboutAxis();
    }
    // tip the axis into place by the smallest turn, then read how far the part has rolled about it
    const k = V.cross(d, e), s = V.len(k), c = V.dot(d, e);
    const tipped = s > 1e-9 ? turnAbout(V.mul(k, 1 / s), Math.atan2(s, c) * D, uNow) : uNow;
    const about = pair === 'cp' ? e : B.d;
    out.roll = Math.atan2(V.dot(tipped, V.cross(about, zero)), V.dot(tipped, zero)) * D;
  } else {
    let base = rotPart(rel);
    if (pair === 'sp') { inPlane(); base = V.matMul(transpose(rotPart(B.plane)), base); }
    else if (pair === 'sc') aboutAxis();
    else {
      const q = V.sub(centre, B.c), n = V.len(q) > 1e-9 ? V.norm(q) : [0, 1, 0];
      out.rise = Math.asin(Math.max(-1, Math.min(1, n[1]))) * D;
      out.around = Math.atan2(-n[2], n[0]) * D;
    }
    Object.assign(out, eulerOf(base));
  }
  for (const k of Object.keys(out)) if (typeof out[k] === 'number') out[k] = clean(out[k]);
  return out;
}

/** The unit direction, in B's coordinates, that takes A away from B at the contact. */
export function awayOf(g, val) {
  const { B, pair } = g;
  if (B.plane) return col(B.plane, 2);
  let d;
  if (pair === 'ss') d = sphereDir(val('around'), val('rise'));
  else { const [e1, e2] = across(B.d), a = val('around') * R; d = V.add(V.mul(e1, Math.cos(a)), V.mul(e2, Math.sin(a))); }
  return g.inside ? V.mul(d, -1) : d;
}

/** How far the built mesh of a round face sinks inside the true surface, at the middles of its triangles' edges (mm). */
export function sagitta(build, round) {
  const P = build?.mesh?.positions, I = build?.mesh?.indices, TF = build?.mesh?.triFace;
  if (!P || !TF) return 0;
  let worst = 0;
  for (let k = 0; k < I.length / 3; k++) {
    if (TF[k] !== round.face) continue;
    for (let e = 0; e < 3; e++) {
      const i = I[k * 3 + e] * 3, q = I[k * 3 + (e + 1) % 3] * 3;
      const m = [(P[i] + P[q]) / 2, (P[i + 1] + P[q + 1]) / 2, (P[i + 2] + P[q + 2]) / 2];
      const dist = round.kind === 'sph' ? V.len(V.sub(m, round.c)) : radial(m, round.o, round.d);
      worst = Math.max(worst, Math.abs(round.r - dist));
    }
  }
  return worst;
}

/** A matrix (part coordinates) that draws the part in towards its round face's axis or centre so that radius falls by `by`. */
export function shrink(round, by) {
  const k = Math.max(0.5, 1 - by / round.r);
  if (round.kind === 'sph') return V.matMul(V.translation(round.c), V.matMul([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1], V.translation(V.mul(round.c, -1))));
  const [u, v, w] = ownFrame(round.d), F = V.basisMatrix(u, v, w, round.o);
  return V.matMul(F, V.matMul([k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], rigid(F)));
}
