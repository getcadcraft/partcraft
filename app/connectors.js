/* SPDX-License-Identifier: Apache-2.0 */
/**
 * connectors.js — a connector is a frame (origin, Z direction, turn about Z) kept on a part, not geometry (0.14 MW.370, lane 1 core).
 * Pure maths, no kernel: placement kinds give an origin and a Z; flip, turn (degrees) and offset (mm along Z) finish the frame;
 * a joint between two connectors is frame to frame (Z against Z for face-to-face kinds); the first part's suggested joint kind wins at a snap.
 * The part keeps them as the list `part.connectors` (file key `connectors`; no file version: an older reader ignores the key).
 * Panel, folder and marks: connectors-ui.js. Joints in assemblies do not use them yet.
 */
import * as TR from './topo-refs.js';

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

// ------------------------------------------------------------------------------------------------ on a part (DOM-free)

export const MAX_CONNECTORS = 500;
const AT = ['face', 'round', 'edge', 'vertex'];   // what a connector was placed on: a flat face, a round face, an edge, a corner
const r9 = (v) => +v.toFixed(9);
const vec = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e7);
const fin = (x, lim = 1e7) => (typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= lim ? x : 0);
const vecs = (p, keys) => keys.every((k) => vec(p[k]));
const nonZero = (a) => Math.hypot(a[0], a[1], a[2]) > 1e-9;

function cleanPlace(p) {
  if (!p || typeof p !== 'object') return null;
  if (p.kind === 'face' && vecs(p, ['o', 'n']) && nonZero(p.n)) return { kind: 'face', o: [...p.o], n: [...p.n] };
  if (p.kind === 'axis' && vecs(p, ['o', 'd']) && nonZero(p.d)) return { kind: 'axis', o: [...p.o], d: [...p.d] };
  if (p.kind === 'vertex' && vec(p.p)) return { kind: 'vertex', p: [...p.p], ...(vec(p.z) && nonZero(p.z) ? { z: [...p.z] } : {}) };
  if (p.kind === 'edge' && vecs(p, ['a', 'b'])) {
    const n = vec(p.n) && nonZero(p.n) ? [...p.n] : null;
    return n || nonZero(sub(p.b, p.a)) ? { kind: 'edge', a: [...p.a], b: [...p.b], ...(n ? { n } : {}) } : null;
  }
  if (p.kind === 'typed' && vec(p.origin)) return { kind: 'typed', origin: [...p.origin], angles: [fin(p.angles?.[0], 36000), fin(p.angles?.[1], 36000)] };
  return null;
}

/** A file's `connectors` → the clean list (a broken one is dropped, a repeated id too). */
export function cleanConnectors(raw) {
  const out = [], ids = new Set();
  for (const c of Array.isArray(raw) ? raw : []) {
    if (out.length >= MAX_CONNECTORS) break;
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !/^c\d{1,9}$/.test(c.id) || ids.has(c.id)) continue;
    const place = cleanPlace(c.place);
    if (!place) continue;
    const ref = c.ref && AT.includes(c.ref.at) ? TR.cleanRef(c.ref.at === 'round' ? 'face' : c.ref.at, c.ref.on) : null;
    ids.add(c.id);
    out.push({
      id: c.id,
      name: String(c.name ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 80) || c.id,
      ...(ref ? { ref: { at: c.ref.at, on: ref, ...(typeof c.ref.face === 'string' && c.ref.face.length <= 400 ? { face: c.ref.face } : {}) } } : {}),
      place,
      ...(c.flip === true ? { flip: true } : {}), ...(fin(c.turn, 36000) ? { turn: c.turn } : {}), ...(fin(c.offset) ? { offset: c.offset } : {}),
      ...(JOINT_KINDS.includes(c.kind) ? { kind: c.kind } : {}),
      ...(c.hidden === true ? { hidden: true } : {}), ...(c.lost === true ? { lost: true } : {}),
    });
  }
  return out;
}

export function nextId(part) {
  let n = 0;
  for (const c of part.connectors || []) n = Math.max(n, +c.id.slice(1) || 0);
  return 'c' + (n + 1);
}

/**
 * The placement a reference gives now. `tbl` = topo-refs tables() of the rebuild; `ref` = { at, on, face? }.
 * → { place, on } (on: the reference moved to where the record is now), or null when what it was on is gone.
 */
export function placeFromRef(tbl, ref) {
  const kind = ref.at === 'round' ? 'face' : ref.at;
  const rec = TR.find(kind, tbl, ref.on);
  if (!rec) return null;
  const on = TR.refOf(kind, rec);
  const faceNamed = (name) => TR.find('face', tbl, { name, at: rec.at });
  let place = null;
  if (ref.at === 'face' && rec.n) place = { kind: 'face', o: rec.at.map(r9), n: rec.n.map(r9) };
  else if (ref.at === 'round' && rec.axis) {
    const d = norm(rec.axis.d), o = add(rec.axis.o, mul(d, dot(sub(rec.at, rec.axis.o), d)));   // on the axis, level with the face
    place = { kind: 'axis', o: o.map(r9), d: d.map(r9) };
  } else if (ref.at === 'vertex') place = { kind: 'vertex', p: rec.at.map(r9) };
  else if (ref.at === 'edge' && rec.circ) {
    // a round edge: its centre, along its axis, pointing out of the flat face it lies on
    let d = norm(rec.circ.n);
    const flat = rec.faces.map(faceNamed).find((f) => f && f.type === 'plane' && f.n);
    if (flat && dot(d, flat.n) < 0) d = mul(d, -1);
    place = { kind: 'axis', o: rec.circ.c.map(r9), d: d.map(r9) };
  } else if (ref.at === 'edge') {
    const f = ref.face ? faceNamed(ref.face) : null;
    if (ref.face && !(f && f.n)) return null;
    place = { kind: 'edge', a: rec.a.map(r9), b: rec.b.map(r9), ...(f ? { n: f.n.map(r9) } : {}) };
  }
  return place ? { place, on } : null;
}

/** After a whole rebuild: every connector follows what it is on; gone → it stays where it was and is marked. → how many changed. */
export function resolveConnectors(part, regen) {
  const list = part.connectors || [];
  if (!list.length) return 0;
  const tbl = TR.tables(regen);
  if (!tbl.faces.length) return 0;
  let changed = 0;
  for (const c of list) {
    if (!c.ref) continue;
    const was = JSON.stringify([c.place, c.lost === true, c.ref.on]);
    const now = placeFromRef(tbl, c.ref);
    if (now) { c.place = now.place; c.ref.on = now.on; delete c.lost; } else c.lost = true;
    if (JSON.stringify([c.place, c.lost === true, c.ref.on]) !== was) changed++;
  }
  return changed;
}
