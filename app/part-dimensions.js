/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-dimensions.js — size dimensions and ordinate series standing on the 3D part (0.14 MW.456; DOM-free, 64-bit maths).
 * They are annotations of part-annotations.js (part.annotations, the same list, folder, hide, delete, file key and Lost handling):
 *
 *   { id, kind:'dim', mode:'distance'|'length'|'diameter'|'radius', refs:[{ kind:'face'|'edge'|'vertex', ref, pt? }], plane:'x'|'y'|'z',
 *     gap, at:[x,y,z] (where the figure sits), val (last measured, mm), dec?, plus?, minus? | upper?, lower?, hidden?, lost? }
 *   { id, kind:'ord', origin:{ kind, ref, pt? }, dir:{ ref?:{ kind, ref }, v:[x,y,z] }, plane, gap, members:[{ kind, ref, pt?, lost? }],
 *     at, dec?, hidden?, lost? }
 *
 * `ref` is the stable reference exactly as notes keep it (topo-refs.js); `plane` names the axis the annotation plane is square to (the
 * witness lines lie in it). A value is worked out from the rebuild's records, never typed; a reference that is gone marks the item
 * `lost` (an ordinate member on its own) and it is drawn at its last known place. The ordinate figures use drawing-ordinate.js's
 * spread() for staggering and drawing-dims.js's fmtNum for the digits. Errors are codes; the app words them (annot.err.*).
 */
import * as TR from './topo-refs.js';
import { cleanOn } from './part-notes.js';
import { fmtNum, spread } from './dim-figures.js';

export const MODES = ['distance', 'length', 'diameter', 'radius'];
export const MAX_MEMBERS = 200;
const PLANES = ['z', 'y', 'x'];
const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const PLURAL = { face: 'faces', edge: 'edges', vertex: 'vertices' };
const KIND_OF_ON = { face: 'face', edge: 'edge', point: 'vertex' };

const r6 = (v) => +v.toFixed(6);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const pt3 = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => fin(x) && Math.abs(x) <= 1e7);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l < 1e-12 ? null : mul(a, 1 / l); };
const mid = (a, b) => mul(add(a, b), 0.5);
const num = (v) => (v === undefined || v === null || v === '' ? undefined : fin(v) && Math.abs(v) <= 1e6 ? v : NaN);

/** A stored reference of an untrusted file: { kind, ref, pt? } or null. */
function cleanMember(m) {
  if (!m || typeof m !== 'object') return null;
  const k = m.kind;
  if (k !== 'face' && k !== 'edge' && k !== 'vertex') return null;
  const ref = TR.cleanRef(k, m.ref);
  if (!ref) return null;
  return { kind: k, ref, ...(pt3(m.pt) ? { pt: m.pt.map(r6) } : {}), ...(m.lost === true ? { lost: true } : {}) };
}
/** What a click gave (notes-ui target: { on: { kind: 'face'|'edge'|'point', ref }, at }) → a member, or null. */
export function memberOf(target) {
  if (!target || !target.on) return null;
  const on = cleanOn(target.on);
  if (!on || on.inst || !KIND_OF_ON[on.kind]) return null;
  return { kind: KIND_OF_ON[on.kind], ref: on.ref };
}

function tolFields(src) {
  const o = {};
  for (const k of ['plus', 'minus', 'upper', 'lower']) { const v = num(src[k]); if (Number.isNaN(v)) return { error: 'annot.err.size_number' }; if (v !== undefined) o[k] = v; }
  const pm = o.plus !== undefined || o.minus !== undefined, lim = o.upper !== undefined || o.lower !== undefined;
  if (pm && lim) return { error: 'annot.err.size_both' };
  if (lim && o.upper !== undefined && o.lower !== undefined && o.upper < o.lower) return { error: 'annot.err.size_limits' };
  if (src.dec !== undefined && src.dec !== null && src.dec !== '') { if (!Number.isInteger(src.dec) || src.dec < 0 || src.dec > 4) return { error: 'annot.err.dec' }; o.dec = src.dec; }
  return { fields: o };
}
export const TOL_KEYS = ['plus', 'minus', 'upper', 'lower', 'dec'];

// ------------------------------------------------------------------------------------------------ the points and directions of records

const rec = (tbl, m) => TR.find(m.kind, tbl, m.ref);
/** The measuring point of a record: a circle's center, an edge's middle, a corner, a round face's axis near its point, a flat face's point. */
function pointOf(r, m) {
  if (m.kind === 'edge') return r.circ ? [...r.circ.c] : mid(r.a, r.b);
  if (m.kind === 'face' && r.type === 'cylinder' && r.axis) { const d = unit(r.axis.d); return add(r.axis.o, mul(d, dot(sub(r.at, r.axis.o), d))); }
  return [...r.at];
}
/** The unit direction of an edge (a → b) or a flat face's normal, or null. */
function dirOf(r, m) {
  if (m.kind === 'edge' && !r.circ) return unit(sub(r.b, r.a));
  if (m.kind === 'face' && r.type === 'plane' && r.n) return unit(r.n);
  return null;
}
/** Find every member's record now → [rec|null]. */
const found = (tbl, ms) => ms.map((m) => rec(tbl, m));

// ------------------------------------------------------------------------------------------------ size dimensions

/**
 * The value of one size dimension and the points it stands on. refs resolved against tables `tbl`; a gone one falls back to its stored `pt`
 * (then `lost`). → { value, p1, p2, lost, error? } with error a code (annot.err.*) when the references do not make this kind.
 */
export function measureDim(a, tbl) {
  const rs = found(tbl, a.refs), lost = rs.some((r) => !r);
  const first = a.refs[0], r0 = rs[0];
  const back = (i) => (rs[i] ? pointOf(rs[i], a.refs[i]) : a.refs[i].pt ? [...a.refs[i].pt] : null);
  if (a.mode === 'length') {
    const p1 = r0 ? (r0.circ ? null : r0.a) : first.pt ? first.pt : null;
    if (r0 && (r0.circ || first.kind !== 'edge')) return { error: 'annot.err.dim_length' };
    const p2 = r0 ? r0.b : a.pt2 || null;
    if (!p1 || !p2) return { error: 'annot.err.dim_gone', lost: true };
    return { value: len(sub(p2, p1)), p1: [...p1], p2: [...p2], lost };
  }
  if (a.mode === 'diameter' || a.mode === 'radius') {
    if (!r0) return a.val !== undefined && first.pt ? { value: a.val, c: first.pt, r: a.mode === 'radius' ? a.val : a.val / 2, d: [0, 0, 1], lost: true } : { error: 'annot.err.dim_gone', lost: true };
    let r, c, d;
    if (first.kind === 'edge' && r0.circ) { r = r0.circ.r; c = [...r0.circ.c]; d = unit(r0.circ.n); }
    else if (first.kind === 'face' && r0.type === 'cylinder' && r0.axis && r0.r > 0) { r = r0.r; c = pointOf(r0, first); d = unit(r0.axis.d); }
    else return { error: 'annot.err.dim_round' };
    if (!d || !(r > 0)) return { error: 'annot.err.dim_round' };
    return { value: a.mode === 'radius' ? r : 2 * r, c, r, d, lost };
  }
  // distance
  if (a.refs.length !== 2) return { error: 'annot.err.dim_two' };
  const [r1, r2] = rs;
  const f1 = a.refs[0].kind === 'face' && r1 && r1.type === 'plane' && r1.n, f2 = a.refs[1].kind === 'face' && r2 && r2.type === 'plane' && r2.n;
  if (a.refs.some((m, i) => m.kind === 'face' && rs[i] && !(rs[i].type === 'plane' && rs[i].n))) return { error: 'annot.err.dim_flat' };
  if (f1 && f2) {
    const n = unit(r1.n);
    if (Math.abs(dot(n, unit(r2.n))) < 0.9999) return { error: 'annot.err.dim_parallel' };
    const s = dot(sub(r2.at, r1.at), n), p2 = [...r2.at], p1 = sub(p2, mul(n, s));
    return { value: Math.abs(s), p1, p2, lost };
  }
  if (f1 || f2) {   // a plane and a point or an edge: the distance of the point from the plane
    const fi = f1 ? 0 : 1, face = rs[fi], other = back(1 - fi);
    if (!other) return { error: 'annot.err.dim_gone', lost: true };
    const n = unit(face.n), s = dot(sub(other, face.at), n);
    const p1 = sub(other, mul(n, s));
    return fi === 0 ? { value: Math.abs(s), p1, p2: other, lost } : { value: Math.abs(s), p1: other, p2: p1, lost };
  }
  const p1 = back(0), p2 = back(1);
  if (!p1 || !p2) return { error: 'annot.err.dim_gone', lost: true };
  if (len(sub(p2, p1)) < 1e-9) return { error: 'annot.err.dim_same' };
  return { value: len(sub(p2, p1)), p1, p2, lost };
}

/** Which annotation planes (axis names) hold the measuring direction `d`: the ones whose axis is not along it. */
export function planesFor(d, round = false) { return round ? [...PLANES] : PLANES.filter((p) => Math.abs(dot(AX[p], d)) < 0.9999); }

/** The plane a new dimension starts in: of the planes that hold the direction, the one square to the axis that is least along it. */
export function defaultPlane(d, round = false) {
  if (round) return PLANES.slice().sort((p, q) => Math.abs(dot(AX[q], d)) - Math.abs(dot(AX[p], d)))[0];   // a hole: the plane it is seen end-on in
  const ok = planesFor(d);
  if (!ok.length) return 'z';
  return ok.slice().sort((p, q) => Math.abs(dot(AX[p], d)) - Math.abs(dot(AX[q], d)))[0];
}
/** The next plane that holds the direction (the key that cycles the plane). */
export function nextPlane(plane, d, round = false) {
  const ok = planesFor(d, round);
  if (!ok.length) return plane;
  return ok[(ok.indexOf(plane) + 1) % ok.length] ?? ok[0];
}

/** The direction a dimension measures along (for choosing and cycling its plane). */
function dimDirection(m) {
  if (m.c) return m.d;
  return unit(sub(m.p2, m.p1)) || [1, 0, 0];
}

const tolWords = (a, T) => {
  const n = (v) => String(Number(v.toFixed(4)));
  if (a.upper !== undefined || a.lower !== undefined) return [a.upper !== undefined ? T('annot.size.upper', { v: n(a.upper) }) : '', a.lower !== undefined ? T('annot.size.lower', { v: n(a.lower) }) : ''].filter(Boolean).join(' ');
  const sg = (v) => (v >= 0 ? '+' : '−') + n(Math.abs(v));
  return [a.plus !== undefined ? sg(Math.abs(a.plus)) : '', a.minus !== undefined ? sg(-Math.abs(a.minus)) : ''].filter(Boolean).join(' ');
};
/** The figure of a dimension as text: Ø or R first, the digits, then the tolerance; "(?)" when a reference is gone. T = the app's t(). */
export function dimText(a, value, lost, T) {
  const head = a.mode === 'diameter' ? 'Ø' : a.mode === 'radius' ? 'R' : '';
  return [head + fmtNum(value, a.dec), tolWords(a, T)].filter(Boolean).join(' ') + (lost ? ' (?)' : '');
}

/**
 * What to draw for one dimension, in model coordinates: { segs: [[p, q]] (witness and dimension lines), arrows: [[tip, toward]], label: { at, text },
 * value, lost, normal } or { error }. The plane is a.plane; the line stands a.gap from the measured points.
 */
export function geometryDim(a, tbl, T = (k) => k) {
  const m = measureDim(a, tbl);
  if (m.error) return { error: m.error, lost: !!m.lost };
  const d = dimDirection(m);
  let n = AX[a.plane] || AX.z;
  if (!m.c && Math.abs(dot(n, d)) > 0.9999) n = AX[defaultPlane(d)];
  const text = dimText(a, m.value, m.lost, T);
  const segs = [], arrows = [];
  if (m.c) {   // a circle: a line through the center across the round, along the plane
    let u = unit(cross(n, m.d));
    if (!u) { const w = Math.abs(m.d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; u = unit(cross(m.d, w)); }
    const e1 = sub(m.c, mul(u, m.r)), e2 = add(m.c, mul(u, m.r));
    segs.push([e1, e2]);
    arrows.push([e1, e2], [e2, e1]);
    const outer = add(e2, mul(u, a.gap));
    segs.push([e2, outer]);
    return { segs, arrows, label: { at: outer, text }, value: m.value, lost: m.lost, normal: n, center: m.c };
  }
  const o = unit(cross(n, d)) || [0, 0, 1];
  const q1 = add(m.p1, mul(o, a.gap)), q2 = add(m.p2, mul(o, a.gap));
  const over = (p) => add(p, mul(o, a.gap * 1.15));
  segs.push([m.p1, over(m.p1)], [m.p2, over(m.p2)], [q1, q2]);
  arrows.push([q1, q2], [q2, q1]);
  return { segs, arrows, label: { at: mid(q1, q2), text }, value: m.value, lost: m.lost, normal: n, p1: m.p1, p2: m.p2 };
}

// ------------------------------------------------------------------------------------------------ ordinate series

/** The direction of a series now: { v, lost } (from the edge or face it was taken from while that stands, else its stored vector). */
export function ordDirection(a, tbl) {
  if (a.dir.ref) {
    const r = rec(tbl, a.dir.ref), v = r && dirOf(r, a.dir.ref);
    if (v) return { v, lost: false };
    return { v: a.dir.v ? unit(a.dir.v) : null, lost: true };
  }
  return { v: a.dir.v ? unit(a.dir.v) : null, lost: false };
}

/**
 * The numbers of a series → { origin: point, axis, values: [{ pt, value, lost }], lost } or { error }. The origin reads 0; a member's value is
 * its distance from the origin along the direction, never signed. A member gone is marked lost and keeps its last point.
 */
export function measureOrd(a, tbl) {
  const dir = ordDirection(a, tbl);
  if (!dir.v) return { error: 'annot.err.ord_dir' };
  const ro = rec(tbl, a.origin);
  const o = ro ? pointOf(ro, a.origin) : a.origin.pt ? [...a.origin.pt] : null;
  if (!o) return { error: 'annot.err.dim_gone', lost: true };
  const values = [{ pt: o, value: 0, lost: !ro }];
  for (const m of a.members) {
    const r = rec(tbl, m), p = r ? pointOf(r, m) : m.pt ? [...m.pt] : null;
    if (!p) { values.push({ pt: null, value: NaN, lost: true }); continue; }
    values.push({ pt: p, value: Math.abs(dot(sub(p, o), dir.v)), lost: !r });
  }
  return { origin: o, axis: dir.v, values, lost: !ro || dir.lost || values.some((x) => x.lost) };
}

/**
 * What to draw for a series: witness lines from each point to a row of figures a.gap beyond the farthest point, along the plane. Figures that
 * would touch are moved apart along the row by `place(items)` (default: drawing-ordinate.js's spread() in model units at `gapMm`).
 * → { segs, items: [{ i, at (the point), row (where the figure sits), text, value, lost }], axis, row, lost } or { error }.
 */
export function geometryOrd(a, tbl, { textGap = 0, T = (k) => k } = {}) {
  const m = measureOrd(a, tbl);
  if (m.error) return { error: m.error, lost: !!m.lost };
  let n = AX[a.plane] || AX.z;
  if (Math.abs(dot(n, m.axis)) > 0.9999) n = AX[defaultPlane(m.axis)];
  const o = unit(cross(n, m.axis)) || [0, 0, 1];   // the way the witness lines run: in the plane, square to the direction
  const pts = m.values.filter((x) => x.pt);
  const far = pts.length ? Math.max(...pts.map((x) => dot(x.pt, o))) : 0;
  const rowAt = far + a.gap;
  const along = pts.map((x) => dot(x.pt, m.axis));
  const spreadAt = textGap > 0 ? spread(along.map((s) => ({ at: s })), textGap) : along;
  const segs = [], items = [];
  let k = 0;
  m.values.forEach((x, i) => {
    if (!x.pt) { items.push({ i, text: '?', value: NaN, lost: true, at: null, row: null }); return; }
    const row = add(x.pt, mul(o, rowAt - dot(x.pt, o)));
    const shifted = add(row, mul(m.axis, spreadAt[k] - along[k]));
    segs.push([x.pt, row]);
    if (len(sub(shifted, row)) > 1e-9) segs.push([row, shifted]);
    items.push({ i, at: x.pt, row: shifted, text: fmtNum(x.value, a.dec) + (x.lost ? ' (?)' : ''), value: x.value, lost: x.lost });
    k++;
  });
  return { segs, items, axis: m.axis, side: o, rowAt, lost: m.lost, normal: n };
}

// ------------------------------------------------------------------------------------------------ the list: clean, add, edit, resolve

/** An untrusted file's dim or ord item → the clean one (without its id; the list gives it) or null. */
export function cleanItem(r) {
  if (!r || typeof r !== 'object') return null;
  const plane = AX[r.plane] ? r.plane : 'z';
  const gap = fin(r.gap) && r.gap > 0 && r.gap <= 1e6 ? r6(r.gap) : null;
  if (!gap || !pt3(r.at)) return null;
  const hid = r.hidden === true ? { hidden: true } : {}, lost = r.lost === true ? { lost: true } : {};
  if (r.kind === 'dim') {
    if (!MODES.includes(r.mode) || !Array.isArray(r.refs) || r.refs.length < 1 || r.refs.length > 2) return null;
    const refs = r.refs.map(cleanMember);
    if (refs.some((x) => !x) || (r.mode === 'distance') !== (refs.length === 2)) return null;
    const tol = tolFields(r);
    if (tol.error) return null;
    return { kind: 'dim', mode: r.mode, refs, plane, gap, at: r.at.map(r6), ...(fin(r.val) ? { val: r6(r.val) } : {}), ...(pt3(r.pt2) ? { pt2: r.pt2.map(r6) } : {}), ...hid, ...lost, ...tol.fields };
  }
  if (r.kind === 'ord') {
    const origin = cleanMember(r.origin);
    if (!origin || !r.dir || typeof r.dir !== 'object') return null;
    const dref = r.dir.ref ? cleanMember(r.dir.ref) : null;
    const v = pt3(r.dir.v) && len(r.dir.v) > 1e-9 ? unit(r.dir.v).map(r6) : null;
    if (!dref && !v) return null;
    if (!Array.isArray(r.members)) return null;
    const members = r.members.slice(0, MAX_MEMBERS).map(cleanMember).filter(Boolean);
    const tol = tolFields({ dec: r.dec });
    if (tol.error) return null;
    return { kind: 'ord', origin, dir: { ...(dref ? { ref: dref } : {}), ...(v ? { v } : {}) }, plane, gap, members, at: r.at.map(r6), ...hid, ...lost, ...tol.fields };
  }
  return null;
}

const ptOfMember = (tbl, m) => { const r = rec(tbl, m); return r ? pointOf(r, m) : null; };
const withPt = (tbl, m) => { const p = ptOfMember(tbl, m); return { kind: m.kind, ref: m.ref, ...(p ? { pt: p.map(r6) } : {}) }; };

/** Make a dimension: spec = { mode, refs: [member], plane?, gap?, plus… } → the clean item (no id) or { error } (a code). Needs the rebuild's tables. */
export function makeDim(spec, tbl) {
  if (!MODES.includes(spec.mode)) return { error: 'annot.err.kind' };
  const refs = (spec.refs || []).map((m) => { const c = cleanMember(m); return c ? withPt(tbl, c) : null; });
  if (refs.some((x) => !x) || !refs.length) return { error: 'annot.err.where' };
  if ((spec.mode === 'distance') !== (refs.length === 2)) return { error: 'annot.err.dim_two' };
  const tol = tolFields(spec);
  if (tol.error) return { error: tol.error };
  const item = { kind: 'dim', mode: spec.mode, refs, plane: 'z', gap: 1, at: [0, 0, 0], ...tol.fields };
  const m = measureDim({ ...item, refs }, tbl);
  if (m.error) return { error: m.error };
  const d = dimDirection(m);
  item.plane = AX[spec.plane] && planesFor(d, !!m.c).includes(spec.plane) ? spec.plane : defaultPlane(d, !!m.c);
  const size = m.c ? m.r : m.value;
  item.gap = fin(spec.gap) && spec.gap > 0 ? r6(spec.gap) : r6(Math.max(1, size * (m.c ? 0.6 : 0.25)));
  item.val = r6(m.value);
  if (spec.mode === 'length') item.pt2 = m.p2.map(r6);
  const g = geometryDim(item, tbl);
  item.at = (g.label ? g.label.at : m.p1 || m.c).map(r6);
  return item;
}

/** The plane a new series starts in: square to the normal of the face the origin and the direction share (the face the features are on), else the plane least along the direction. */
function seenPlane(origin, dir, tbl, axis) {
  const names = (m) => (m && m.kind === 'edge' ? m.ref.faces : m && m.kind === 'face' ? [m.ref.name] : []);
  const shared = names(origin).filter((n) => dir.ref && names(dir.ref).includes(n));
  const faceN = (n) => { const f = tbl.faces.find((x) => x.name === n); return f && f.type === 'plane' && f.n ? unit(f.n) : null; };
  const pref = (shared.length ? faceN(shared[0]) : null) || (origin.kind === 'face' ? faceN(origin.ref.name) : null);
  if (pref) {
    const best = planesFor(axis).sort((p, q) => Math.abs(dot(AX[q], pref)) - Math.abs(dot(AX[p], pref)))[0];
    if (best) return best;
  }
  return defaultPlane(axis);
}

/** Make an ordinate series: spec = { origin, dir: member (an edge or a flat face) | { v }, members?: [member], plane?, gap? } → item or { error }. */
export function makeOrd(spec, tbl) {
  const oc = cleanMember(spec.origin);
  if (!oc || !rec(tbl, oc)) return { error: 'annot.err.where' };
  const origin = withPt(tbl, oc);
  let dir;
  if (spec.dir && spec.dir.v) {
    const v = pt3(spec.dir.v) && unit(spec.dir.v);
    if (!v) return { error: 'annot.err.ord_dir' };
    dir = { v: v.map(r6) };
  } else {
    const dc = cleanMember(spec.dir), r = dc && rec(tbl, dc), v = r && dirOf(r, dc);
    if (!v) return { error: 'annot.err.ord_dir' };
    dir = { ref: { kind: dc.kind, ref: dc.ref }, v: v.map(r6) };
  }
  const members = [];
  for (const m of spec.members || []) { const c = cleanMember(m); if (c && rec(tbl, c)) members.push(withPt(tbl, c)); }
  const item = { kind: 'ord', origin, dir, plane: 'z', gap: 1, members, at: [0, 0, 0], ...(spec.dec !== undefined ? { dec: spec.dec } : {}) };
  const m = measureOrd(item, tbl);
  if (m.error) return { error: m.error };
  item.plane = AX[spec.plane] && planesFor(m.axis).includes(spec.plane) ? spec.plane : seenPlane(origin, dir, tbl, m.axis);
  item.gap = fin(spec.gap) && spec.gap > 0 ? r6(spec.gap) : 10;
  item.at = origin.pt ? origin.pt : [0, 0, 0];
  return item;
}

/** Add one more member to a series (a click with the series selected). → true, or { error }. A reference already there is not added twice. */
export function addMember(a, member, tbl) {
  const c = cleanMember(member);
  if (!c || !rec(tbl, c)) return { error: 'annot.err.where' };
  if (a.members.length >= MAX_MEMBERS) return { error: 'annot.err.many' };
  const r = rec(tbl, c);
  if (a.members.some((x) => x.kind === c.kind && x.ref.name === c.ref.name && Math.hypot(...sub(x.ref.at, r.at)) < 1e-6)) return { error: 'annot.err.ord_twice' };
  a.members = [...a.members, withPt(tbl, c)];
  return true;
}
/** Take member n (0-based) out of a series. */
export function removeMember(a, n) { if (n >= 0 && n < a.members.length) a.members = a.members.filter((_, i) => i !== n); }

/** The same origin in the perpendicular direction, in the same plane (a new series with no members) → item or { error }. */
export function otherDirection(a, tbl) {
  const m = measureOrd(a, tbl);
  if (m.error) return m;
  let n = AX[a.plane] || AX.z;
  if (Math.abs(dot(n, m.axis)) > 0.9999) n = AX[defaultPlane(m.axis)];
  const v = unit(cross(n, m.axis));
  if (!v) return { error: 'annot.err.ord_dir' };
  const next = makeOrd({ origin: a.origin, dir: { v }, plane: a.plane, gap: a.gap, ...(a.dec !== undefined ? { dec: a.dec } : {}) }, tbl);
  return next;
}

/** Change the figure's tolerance, digits, plane or gap. The change is checked whole and refused whole. → the item or { error }. */
export function editItem(a, patch = {}, tbl = null) {
  if (a.kind === 'dim') {
    const merged = { ...a };
    for (const k of TOL_KEYS) if (k in patch) { if (patch[k] === undefined || patch[k] === null || patch[k] === '') delete merged[k]; else merged[k] = patch[k]; }
    const tol = tolFields(merged);
    if (tol.error) return { error: tol.error };
    for (const k of TOL_KEYS) delete a[k];
    Object.assign(a, tol.fields);
  } else if ('dec' in patch) {
    const tol = tolFields({ dec: patch.dec === '' ? undefined : patch.dec });
    if (tol.error) return { error: tol.error };
    delete a.dec; Object.assign(a, tol.fields);
  }
  if (patch.mode !== undefined && a.kind === 'dim') {
    const round = (m) => m === 'diameter' || m === 'radius';
    if (!round(a.mode) || !round(patch.mode)) return { error: 'annot.err.kind' };
    if (patch.mode !== a.mode && a.val !== undefined) a.val = r6(patch.mode === 'radius' ? a.val / 2 : a.val * 2);
    a.mode = patch.mode;
  }
  if (patch.plane !== undefined) { if (!AX[patch.plane]) return { error: 'annot.err.where' }; a.plane = patch.plane; }
  if (patch.gap !== undefined) { if (!fin(patch.gap) || patch.gap <= 0 || patch.gap > 1e6) return { error: 'annot.err.where' }; a.gap = r6(patch.gap); }
  return a;
}

/** After a rebuild: every reference found moves its stored point; the item is `lost` when its main references are gone (an ordinate member on its own). */
export function resolveItem(a, tbl) {
  let changed = 0;
  const upd = (m) => {
    const r = rec(tbl, m);
    if (!r) return false;
    const p = pointOf(r, m).map(r6);
    if (!m.pt || Math.hypot(...sub(m.pt, p)) > 1e-9) changed++;
    m.pt = p; m.ref = { ...m.ref, at: [...r.at] };
    return true;
  };
  let lost;
  if (a.kind === 'dim') {
    lost = a.refs.map(upd).includes(false);
    const m = measureDim(a, tbl);
    if (!m.error && !lost) { a.val = r6(m.value); const g = geometryDim(a, tbl); if (g.label) a.at = g.label.at.map(r6); if (m.p2 && a.mode === 'length') a.pt2 = m.p2.map(r6); }
  } else {
    const og = upd(a.origin);
    const dirOk = a.dir.ref ? (() => { const r = rec(tbl, a.dir.ref), v = r && dirOf(r, a.dir.ref); if (v) { a.dir.v = v.map(r6); a.dir.ref.ref = { ...a.dir.ref.ref, at: [...r.at] }; } return !!v; })() : true;
    for (const m of a.members) { const ok = upd(m); if (ok !== !m.lost) { changed++; } if (ok) delete m.lost; else m.lost = true; }
    lost = !og || !dirOk || a.members.some((m) => m.lost);
    if (og) a.at = [...a.origin.pt];
  }
  if (lost !== !!a.lost) { changed++; if (lost) a.lost = true; else delete a.lost; }
  return changed;
}

/** Words for a list row. T = the app's t(). */
export function describeItem(a, T) {
  if (a.kind === 'dim') {
    const m = a.val;
    return (m === undefined ? '' : dimText(a, m, a.lost, T)) || T('annot.dim.' + a.mode);
  }
  return T('annot.ord.row', { n: a.members.length + 1 });
}

// ------------------------------------------------------------------------------------------------ onto a drawing view

/** A drawing anchor (drawing-anchors.js) for a record, or null when the record has no stable one. */
function anchorOf(kind, r) {
  if (kind === 'edge') {
    if (r.circ) return { k: 'c', faces: [...r.faces], p: [...r.at], o: [...r.circ.c], n: [...r.circ.n], r: r.circ.r };
    return { k: 'l', faces: [...r.faces], p: [...r.at], a: [...r.a], b: [...r.b] };
  }
  if (kind === 'vertex') return r.faces.length >= 3 ? { k: 'v', faces: [...r.faces], p: [...r.at] } : null;
  if (kind === 'face' && r.type === 'cylinder' && r.axis && r.r > 0) return { k: 'axis', face: r.name, p: [...r.at], o: [...r.axis.o], d: [...r.axis.d], r: r.r };
  return null;
}
/** A corner of the model on one flat face (a drawing anchor), the one nearest `near`; null when the face has none. */
function cornerOn(tbl, r, near) {
  let best = null, bd = Infinity;
  for (const v of tbl.vertices) {
    if (!v.faces.includes(r.name) || v.faces.length < 3) continue;
    const d = len(sub(v.at, near));
    if (d < bd) { bd = d; best = v; }
  }
  return best ? { k: 'v', faces: [...best.faces], p: [...best.at] } : null;
}

/**
 * Which dimensions and series go onto a drawing view (the plane faces the viewer). view = { id, basis: { right, up, dir } }; the drawing's
 * existing `dims` and `ordinates` carry `src` (a symbol is not made twice).
 * → { dims: [{ src, def }], ords: [{ src, def }], why: { plane, again, lost, anchor } } with def ready for drawing-dim-store addDim / addOrdinate.
 */
export function forDrawingView(part, tbl, view, drawing = {}) {
  const why = { plane: 0, again: 0, lost: 0, anchor: 0 }, dims = [], ords = [];
  const { right, up, dir } = view.basis;
  const had = new Set([...(drawing.dims || []), ...(drawing.ordinates || [])].filter((x) => x.src && x.view === view.id).map((x) => x.src));
  for (const a of part.annotations || []) {
    if (a.kind !== 'dim' && a.kind !== 'ord') continue;
    if (had.has(a.id)) { why.again++; continue; }
    if (a.lost) { why.lost++; continue; }
    const n = AX[a.plane] || AX.z;
    if (Math.abs(dot(n, dir)) < 0.97) { why.plane++; continue; }
    if (a.kind === 'dim') {
      const rs = found(tbl, a.refs);
      if (rs.some((r) => !r)) { why.lost++; continue; }
      let def = null;
      if (a.mode === 'diameter' || a.mode === 'radius') {
        const an = anchorOf(a.refs[0].kind, rs[0]);
        if (an && (an.k === 'c' || an.k === 'axis')) def = { view: view.id, type: a.mode, refs: [an], src: a.id };
      } else if (a.mode === 'length') {
        const an = anchorOf('edge', rs[0]);
        if (an && an.k === 'l') def = { view: view.id, type: 'aligned', refs: [an], src: a.id };
      } else {
        const m = measureDim(a, tbl);
        const ends = a.refs.map((x, i) => (x.kind === 'face' ? cornerOn(tbl, rs[i], i === 0 ? m.p1 : m.p2) : anchorOf(x.kind, rs[i])));
        if (!m.error && ends.every(Boolean) && ends.every((e) => e.k !== 'axis')) {
          const dm = sub(m.p2, m.p1), x = Math.abs(dot(dm, right)), y = Math.abs(dot(dm, up));
          def = { view: view.id, type: x >= y ? 'h' : 'v', refs: ends, src: a.id };
        }
      }
      if (!def) { why.anchor++; continue; }
      if (a.upper !== undefined || a.lower !== undefined) def.tol = { kind: 'limits', plus: a.upper !== undefined ? r6(a.upper - a.val) : 0, minus: a.lower !== undefined ? r6(a.lower - a.val) : 0 };
      else if (a.plus !== undefined || a.minus !== undefined) def.tol = { kind: 'dev', plus: Math.abs(a.plus || 0), minus: -Math.abs(a.minus || 0) };
      if (a.dec !== undefined) def.dec = a.dec;
      dims.push({ src: a.id, def });
    } else {
      const ro = rec(tbl, a.origin), dr = ordDirection(a, tbl);
      const o = ro && anchorOf(a.origin.kind, ro);
      const oAnchor = o || (ro && a.origin.kind === 'face' ? cornerOn(tbl, ro, pointOf(ro, a.origin)) : null);
      if (!ro || !dr.v || !oAnchor) { why.anchor++; continue; }
      const ax = Math.abs(dot(dr.v, right)) >= Math.abs(dot(dr.v, up)) ? 'x' : 'y';
      const pts = [];
      for (const m of a.members) {
        const r = rec(tbl, m), an = r && anchorOf(m.kind, r);
        if (an) pts.push(an);
      }
      if (!pts.length) { why.anchor++; continue; }
      const def = { view: view.id, axis: ax, origin: oAnchor, points: pts, side: 1, offset: 10, src: a.id, ...(a.dec !== undefined ? { dec: a.dec } : {}) };
      ords.push({ src: a.id, def });
    }
  }
  return { dims, ords, why, skipped: why.plane + why.again + why.lost + why.anchor };
}
