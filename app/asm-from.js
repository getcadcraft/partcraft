/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-from.js — MW.1483: a joint's Offset X, Y or Z measured from a flat face or a straight edge of the first side's part, and the
 * catches of a joint mark dragged on its face. DOM-free; Node-tested in tools/partcraft-test/test-joints.mjs.
 *
 *   joint.from = { ox | oy | offset: { from: { at: 'face' | 'edge', on: <topo-refs reference> }, d, s, name } }
 *
 * `d` is the distance from the reference along the offset's direction, `s` the side of it (+1 or -1), `name` the feature that made it
 * (for the words when it is gone). The plain ox, oy and offset stay in the joint and are worked out again from `from` whenever the
 * assembly is placed; with the reference gone the last value is kept.
 */
import * as TR from './topo-refs.js';
import * as V from './vec.js';
import * as O from './asm-origin.js';

export const FROM_KEYS = ['ox', 'oy', 'offset'];
const AXIS = { ox: 0, oy: 1, offset: 2 };
const SQUARE_DEG = 0.5;
const col = (m, k) => [m[k * 4], m[k * 4 + 1], m[k * 4 + 2]];
const r9 = (v) => +v.toFixed(9) + 0;

/** The record of a face (by its index in the build) or an edge → the reference a joint keeps, or null. */
export function refFromPick(build, { face, edge }) {
  const tbl = TR.tables(build);
  if (edge !== undefined) {
    const e = tbl.edges.find((x) => x.index === edge);
    return e && e.type === 'line' ? { at: 'edge', on: TR.refOf('edge', e) } : null;
  }
  const f = tbl.faces.find((x) => x.index === face);
  return f && f.type === 'plane' && f.n && f.name ? { at: 'face', on: TR.refOf('face', f) } : null;
}

/** What a reference means on this build → { kind: 'face', n, q } | { kind: 'edge', a, b }, or null when it is gone. */
export function refGeometry(build, ref) {
  const tbl = TR.tables(build), rec = TR.find(ref.at, tbl, ref.on);
  if (!rec) return null;
  if (ref.at === 'face') return rec.type === 'plane' && rec.n && rec.at ? { kind: 'face', n: V.norm(rec.n), q: rec.at } : null;
  return rec.type === 'line' ? { kind: 'edge', a: rec.a, b: rec.b } : null;
}

/** The names of the features a reference belongs to, for a person ("Slot"), from the part. */
export function refName(part, ref) {
  const id = TR.featuresOf(ref.at === 'face' ? ref.on.name : ref.on.faces[0]).values().next().value;
  return part.features.find((f) => f.id === id)?.name || id || '';
}

/**
 * The value of offset `key` that lies ON the reference, the joint's other two offsets being `values`. `frame` is the first side's
 * mate frame (part coordinates, column-major). → { v, nk } (nk: the sign of the face's normal along the direction) | { square: false }
 */
export function refPosition(frame, key, values, geo) {
  const k = AXIS[key], e = col(frame, k);
  let p = col(frame, 3);
  FROM_KEYS.forEach((other, i) => { if (other !== key) p = V.add(p, V.mul(col(frame, i), values[other] || 0)); });
  if (geo.kind === 'face') {
    const along = V.dot(geo.n, e);
    if (Math.abs(along) < Math.cos(SQUARE_DEG * Math.PI / 180)) return { square: false };
    return { v: V.dot(geo.n, V.sub(geo.q, p)) / along, nk: Math.sign(along) };
  }
  if (Math.abs(V.dot(V.norm(V.sub(geo.b, geo.a)), e)) > Math.sin(SQUARE_DEG * Math.PI / 180)) return { square: false };
  return { v: V.dot(V.sub(geo.a, col(frame, 3)), e), nk: 0 };
}

/** Put a value on offset `key` (X and Y of 0 are not kept, as before). */
function put(j, key, v) { if (!v && key !== 'offset') delete j[key]; else j[key] = v; }

/** The distance and the side that mean the value `value`, the reference being at `v`. `s0`: the side to keep when on the reference. */
const sideOf = (value, v, s0) => { const gap = value - v; return Math.abs(gap) < 1e-7 ? { d: 0, s: s0 } : { d: r9(Math.abs(gap)), s: gap > 0 ? 1 : -1 }; };

/**
 * Measure offset `key` of joint `j` from the picked reference: the joint stays where it is and `d` is its distance from there.
 * → true, or false when the reference is not square to the offset's direction.
 */
export function setFrom(j, frame, build, part, key, ref) {
  const geo = refGeometry(build, ref);
  if (!geo) return false;
  const got = refPosition(frame, key, j, geo);
  if (got.square === false) return false;
  // a joint that sits on the reference: X and Y are counted into the part, Z out of it
  const inward = key === 'offset' ? (got.nk || 1) : (got.nk ? -got.nk : (got.v > (j[key] || 0) ? -1 : 1));
  (j.from ||= {})[key] = { from: ref, ...sideOf(j[key] || 0, got.v, inward), name: refName(part, ref) };
  if (j.expr) delete j.expr[key];
  return true;
}

/** Back to a plain offset with the value it has now. */
export function clearFrom(j, key) {
  if (!j.from) return;
  delete j.from[key];
  if (!Object.keys(j.from).length) delete j.from;
}

/** The distance typed into a measured field. */
export function setDistance(j, key, d) { if (j.from?.[key]) j.from[key].d = r9(d); }

/** An offset moved another way (a drag of the mark): a measured one keeps its reference and takes the new distance. */
export function setOffsetValue(j, frame, build, key, value) {
  put(j, key, value);
  const rec = j.from?.[key];
  if (!rec) return;
  const geo = build && refGeometry(build, rec.from), got = geo && refPosition(frame, key, j, geo);
  if (got && got.square !== false) Object.assign(rec, sideOf(value, got.v, rec.s));
}

/**
 * Work the measured offsets of every joint out again. `frameOf(end, build, part)` = assembly.js mateFrame.
 * → [{ joint, key, why: 'gone' | 'square', name, jointName }] for what could not be: those keep their last value.
 */
export function updateFrom(asm, builds, frameOf) {
  const out = [];
  for (const j of asm.joints) {
    if (!j.from) continue;
    const inst = asm.instances.find((i) => i.id === j.a.inst), p = inst && asm.parts[inst.part], build = p && builds.get(inst.part);
    if (!build) continue;   // still being built
    let frame;
    try { frame = frameOf(j.a, build, p.part); } catch { continue; }   // the joint's own face is gone: that is said already
    for (const key of FROM_KEYS) {
      const rec = j.from[key];
      if (!rec) continue;
      const geo = refGeometry(build, rec.from), got = geo && refPosition(frame, key, j, geo);
      if (!geo || got.square === false) { out.push({ joint: j.id, key, why: geo ? 'square' : 'gone', name: rec.name, jointName: j.name }); continue; }
      put(j, key, r9(got.v + rec.s * rec.d));
    }
  }
  return out;
}

/** A file's `from` (untrusted) → the clean one, or null when it is damaged. */
export function readFrom(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const key of FROM_KEYS) {
    const r = raw[key];
    if (r === undefined) continue;
    const at = r?.from?.at;
    const on = (at === 'face' || at === 'edge') ? TR.cleanRef(at, r.from.on) : null;
    if (!on || !Number.isFinite(r.d) || Math.abs(r.d) > 1e7 || (r.s !== 1 && r.s !== -1)) return null;
    out[key] = { from: { at, on }, d: r.d, s: r.s, name: typeof r.name === 'string' ? r.name.slice(0, 60) : '' };
  }
  return Object.keys(out).length ? out : null;
}

// ---------------------------------------------------------------- the mark on the face

/**
 * What a dragged mark catches on the joint's face: the corners, straight-edge middles and circle centers of the flat faces in the
 * frame's plane, and the middle of those faces. → [{ kind: 'corner' | 'middle' | 'center' | 'face', p, uv: [u, v], cand? }]
 */
export function catchList(build, frame) {
  if (!build) return [];
  const x = col(frame, 0), y = col(frame, 1), z = col(frame, 2), o = col(frame, 3);
  const uv = (p) => { const q = V.sub(p, o); return [r9(V.dot(q, x)), r9(V.dot(q, y))]; };
  const b = build.stats?.bbox, eps = 1e-5 * Math.max(1, b ? Math.max(...b.max.map((v, k) => v - b.min[k])) : 1);
  const tbl = TR.tables(build);
  const faces = tbl.faces.filter((f) => f.type === 'plane' && f.n && f.at && V.dot(V.norm(f.n), z) > 1 - 1e-6 && Math.abs(V.dot(V.sub(f.at, o), z)) < eps);
  const out = [], seen = new Set();
  const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  const grow = (p) => { const q = uv(p); for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } };
  for (const f of faces) {
    for (const c of O.originCandidates(build, f.index)) {
      const q = uv(c.p), key = c.kind + q.map((v) => v.toFixed(4)).join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ kind: c.kind, p: c.p, uv: q, cand: c });
    }
    for (const e of tbl.edges) if (e.faces.includes(f.name)) for (const p of (e.circ ? O.rimPoints(e, 16) : [e.a, e.b])) grow(p);
  }
  if (lo[0] <= hi[0]) {
    const m = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
    out.push({ kind: 'face', p: V.add(o, V.add(V.mul(x, m[0]), V.mul(y, m[1]))), uv: m.map(r9) });
  }
  return out;
}

const RANK = { corner: 0, center: 1, middle: 2, face: 3 };
/** The catch within `reach` screen pixels of the pointer, nearest first (a corner wins a tie), or null. */
export function pickCatch(list, screen, x, y, reach = O.ORIGIN_REACH) {
  let best = null, bd = Infinity;
  for (const c of list) {
    const q = screen(c.p);
    const d = q ? Math.hypot(q[0] - x, q[1] - y) : Infinity;
    if (d <= reach && (d < bd - 0.5 || (best && d <= bd + 0.5 && RANK[c.kind] < RANK[best.kind]))) { best = c; bd = d; }
  }
  return best;
}

/** Whole steps from the origin. */
export const toStep = (v, step) => (step > 0 ? r9(Math.round(v / step) * step) : r9(v));
