/* SPDX-License-Identifier: Apache-2.0 */
/**
 * connectors.js — a connector is a frame (origin, Z direction, turn about Z) kept on a part, not geometry (0.14 MW.370, lane 1 core).
 * Pure maths, no kernel: placement kinds give an origin and a Z; flip, turn (degrees) and offset (mm along Z) finish the frame;
 * a joint between two connectors is frame to frame (Z against Z for face-to-face kinds); the first part's suggested joint kind wins at a snap.
 * Not yet wired into the feature history, tree, file or assembly (see the roadmap row).
 */
export const JOINT_KINDS = ['rigid', 'revolute', 'slider', 'cylindrical', 'ball'];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); if (!(l > 1e-12)) throw new Error('connector: zero direction'); return [a[0] / l, a[1] / l, a[2] / l]; };   // i18n-ignore: programmer guard on a bad connector record

/** Any X perpendicular to z (stable choice). */
function baseX(z) { const h = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]; return norm(cross(h, z)); }

/** Origin and Z for a placement: {kind:'face',o,n} {kind:'axis',o,d} {kind:'vertex',p,z?} {kind:'edge',a,b,n?} {kind:'typed',origin,z|angles:[rx,ry] deg}. */
export function placement(p) {
  switch (p.kind) {
    case 'face': return { o: [...p.o], z: norm(p.n) };
    case 'axis': return { o: [...p.o], z: norm(p.d) };
    case 'vertex': return { o: [...p.p], z: norm(p.z || [0, 0, 1]) };
    case 'edge': return { o: mul(add(p.a, p.b), 0.5), z: norm(p.n || sub(p.b, p.a)) };
    case 'typed': {
      if (p.z) return { o: [...p.origin], z: norm(p.z) };
      const [rx, ry] = (p.angles || [0, 0]).map((d) => d * Math.PI / 180);   // tilt about X, then about Y, from +Z
      const z1 = [0, -Math.sin(rx), Math.cos(rx)];
      return { o: [...p.origin], z: norm([z1[2] * Math.sin(ry), z1[1], z1[2] * Math.cos(ry)]) };
    }
    default: throw new Error('connector: unknown placement ' + p.kind);   // i18n-ignore: programmer guard on a bad connector record
  }
}

/** The finished frame { o, x, y, z } of a connector { place, flip, turn, offset }. Flip reverses Z (and Y, keeping a right hand). */
export function frame(c) {
  const { o, z: z0 } = placement(c.place);
  const z = c.flip ? mul(z0, -1) : z0;
  const x0 = baseX(z0);
  let x = c.flip ? mul(x0, 1) : x0;
  let y = cross(z, x);
  const t = (c.turn || 0) * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t);
  const xt = add(mul(x, ct), mul(y, st));
  y = cross(z, xt); x = xt;
  return { o: add(o, mul(z, c.offset || 0)), x, y, z };
}

/** Transform a local frame by a placed instance {R: 3 rows, t}. */
export function toWorld(f, T) {
  const rot = (v) => [dot(T.R[0], v), dot(T.R[1], v), dot(T.R[2], v)];
  return { o: add(rot(f.o), T.t), x: rot(f.x), y: rot(f.y), z: rot(f.z) };
}

/**
 * Where instance B must go so connector frame fb meets fa (world frames, B's frame in B's own place when B is at identity):
 * returns the rotation R (rows) and translation t taking fb onto fa, with Z against Z when opposed (face-to-face kinds) or Z with Z.
 */
export function align(fa, fb, opposed = true) {
  const tx = opposed ? mul(fa.x, 1) : fa.x, tz = opposed ? mul(fa.z, -1) : fa.z;
  const ty = cross(tz, tx);
  // columns of B's frame -> target axes: R = [tx ty tz] * [bx by bz]^T
  const R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => tx[i] * fb.x[j] + ty[i] * fb.y[j] + tz[i] * fb.z[j]));
  const rb = [dot(R[0], fb.o), dot(R[1], fb.o), dot(R[2], fb.o)];
  return { R, t: sub(fa.o, rb) };
}

/** Joint kind at a snap: the first part's suggestion wins; rigid if none or unknown. */
export const snapKindFirst = (a) => (JOINT_KINDS.includes(a?.kind) ? a.kind : 'rigid');

/** A lost reference keeps the last frame and is flagged. */
export function resolve(c, live) { return live ? { ...c, last: frame({ ...c, place: live }), lost: false } : { ...c, lost: true }; }
export const frameOf = (c) => (c.lost && c.last ? c.last : frame(c));
