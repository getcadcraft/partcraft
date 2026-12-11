/* SPDX-License-Identifier: Apache-2.0 */
/**
 * socket-reach.js — 0.14 MW.121: can a socket on its extension get onto a screw head or nut? DOM-free. It reads the built
 * parts' facets (nothing here is exact) and changes nothing in the assembly.
 *
 *   fastenerAt(asm, builds, world, pick)  pick = { inst, face?, point? (part coords), normal? (part coords), toward? (world) }
 *       → { inst, o (world: the axis at the seat), n (world unit, out from the clamped parts), headTop (mm along n),
 *           af (size across the flats), from: 'standard' | 'face', kind: 'screw' | 'nut' | 'face', shape: 'hex' | 'round', notes }
 *         or { error: key }
 *   standardFasteners(asm)                → [{ inst }] every standard screw and nut, in the assembly's order
 *   toolFor(af, typed = {})               → { socketD, socketL, extD, extL, headD, headH, handle }  PartCraft's own starting
 *                                           estimate, not any standard; what is typed wins
 *   reach(asm, builds, world, f, tool, { skip }) → { reaches, tooSmall, blocks: [{ inst, name, depth, where }], clearance,
 *       beyond, at: { inst, name, where } | null, swing (degrees), tol (mm), notes }
 *   reachMany(asm, builds, world, picks | null, tool | (f → tool), { skip }) → [{ inst, name, f, tool, result } | { inst, name, error }]
 *   reachCsv(rows, words)                 words = { head: [7], yes, no, more (n → text), unknown (key → text) }
 *
 * The tool is three coaxial solid cylinders: the socket (from the head's top up), the extension, the wrench head. The socket is
 * also tried beside the head, down to the seat, because it has to come down over it. A part is in the way when one of its facets
 * is nearer the axis than the cylinder's radius within the cylinder's height. `depth` is how far above the head's top it is first
 * met (0: beside the head). `clearance` is the smallest radial gap from the tool's outside to any other part. `swing` is the
 * largest unbroken angle a bar (`handle` long from the axis, `headH` square) turns at the wrench head's height, every SWING_STEP.
 */
import * as V from './vec.js';
import { BoxTree, boxesOf } from './bvh.js';
import { roundsOf, seatedOn, CONTACT } from './fastener-stack.js';
import { partSizes } from './shapes/parts.js';

export const LOOK = 100;        // mm: how far beyond the tool's side a neighbor is looked for
export const SWING_STEP = 2;    // degrees
export const SEAT_GAP = 0.02;   // mm: the face the head sits on is not "beside the head"
const HIT = 1e-4;               // mm: nearer than the radius by more than this is in the way (positions are 32-bit)
const SCREWS = new Set(['iso4017', 'iso4014', 'asme-hex-bolt']);
const NUTS = new Set(['iso4032', 'asme-hex-nut']);
const WASHERS = new Set(['iso7089']);
export const TOOL_KEYS = ['socketD', 'socketL', 'extD', 'extL', 'headD', 'headH', 'handle'];

/** The person's own tool sizes as the app keeps them, from anything (storage): { all: {…}, byAf: { "13": { socketD, socketL } } }. */
export const AF_KEYS = ['socketD', 'socketL'];   // a socket belongs to one size across the flats; the rest of the kit to all
export function cleanSizes(raw) {
  const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && Number.isFinite(o[k]) && o[k] > 0 && o[k] <= 10000).map((k) => [k, o[k]]));
  const byAf = {};
  for (const [k, v] of Object.entries(raw?.byAf || {}).slice(-100)) if (/^\d+(\.\d+)?$/.test(k)) byAf[k] = pick(v, AF_KEYS);
  return { all: pick(raw?.all, TOOL_KEYS.filter((k) => !AF_KEYS.includes(k))), byAf };
}
export const afKey = (af) => String(+af.toFixed(3));
export const typedFor = (sizes, af) => ({ ...sizes?.all, ...sizes?.byAf?.[afKey(af)] });

export const kindOf = (family) => (SCREWS.has(family) ? 'screw' : NUTS.has(family) ? 'nut' : WASHERS.has(family) ? 'washer' : null);
const stdOf = (asm, inst) => asm.parts[inst.part]?.part?.stdPart || null;
const record = (std) => partSizes(std.family).find((z) => z.size === std.size) || null;

/** Our starting sizes from the size across the flats (an estimate to be measured against the person's own socket). */
export function toolFor(af, typed = {}) {
  const v = (k, d) => (Number.isFinite(typed[k]) && typed[k] > 0 ? typed[k] : d);
  const socketD = v('socketD', 1.35 * af + 3);
  return {
    socketD, socketL: v('socketL', Math.max(25, 1.6 * af)), extD: v('extD', 0.6 * socketD), extL: v('extL', 75),
    headD: v('headD', 2 * socketD), headH: v('headH', 12), handle: v('handle', 150),
  };
}

export const standardFasteners = (asm) => asm.instances.filter((i) => { const s = stdOf(asm, i); const k = s && kindOf(s.family); return k === 'screw' || k === 'nut'; }).map((i) => ({ inst: i.id }));

const across = (n) => { const x = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])); return [x, V.cross(n, x)]; };
const offLine = (p, o, n) => { const w = V.sub(p, o); return V.len(V.sub(w, V.mul(n, V.dot(w, n)))); };
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// ---------------------------------------------------------------- which fastener a click means

/** A nut's outer side: the clicked end face, else away from the face something touches. → +1 (its +Y) or −1, and whether it is a guess. */
function nutSide(asm, builds, world, inst, rec, pick) {
  if (pick.normal) { const c = V.norm(pick.normal)[1]; if (Math.abs(c) > 0.99) return { side: Math.sign(c), guess: false }; }
  const W = world.get(inst.id);
  const o = V.applyMat(W, [0, 0, 0]), y = V.norm(V.applyDir(W, [0, 1, 0]));
  let low = false, high = false;
  for (const i of asm.instances) {
    const std = stdOf(asm, i);
    if (i.id === inst.id || (std && SCREWS.has(std.family))) continue;
    const b = builds.get(i.part);
    if (!b?.mesh || !world.get(i.id)) continue;
    for (const r of seatedOn(b, world.get(i.id), o, y, rec.s * 0.45)) {
      if (Math.abs(r.top) < CONTACT * 5) low = true;
      if (Math.abs(r.bottom - rec.m) < CONTACT * 5) high = true;
    }
  }
  if (low !== high) return { side: low ? 1 : -1, guess: false };
  return { side: 1, guess: true };
}

const key3 = (p) => p.map((c) => Math.round(c * 1e4)).join(',');
const point = (build, i) => [build.mesh.positions[i * 3], build.mesh.positions[i * 3 + 1], build.mesh.positions[i * 3 + 2]];
/** A face's boundary edges (an edge only one of its triangles has), as pairs of points. */
function boundary(build, face) {
  const I = build.mesh.indices, TF = build.mesh.triFace, seen = new Map();
  for (let t = 0; t < I.length / 3; t++) {
    if (TF[t] !== face) continue;
    for (let k = 0; k < 3; k++) {
      const a = point(build, I[t * 3 + k]), b = point(build, I[t * 3 + (k + 1) % 3]);
      const ka = key3(a), kb = key3(b), id = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      if (seen.has(id)) seen.delete(id); else seen.set(id, { a, b, ka, kb, id });
    }
  }
  return [...seen.values()];
}

/** A flat face whose outer outline is a regular hexagon → { o (centre on the face), n, af, height } (part coords), or null. */
function hexFace(build, face) {
  const f = build.faces[face];
  if (!f || f.type !== 'plane' || !f.n) return null;
  const n = V.norm(f.n), edges = boundary(build, face);
  const at = new Map();
  for (const e of edges) for (const [k, other] of [[e.ka, e.kb], [e.kb, e.ka]]) { if (!at.has(k)) at.set(k, []); at.get(k).push(other); }
  const pts = new Map();
  for (const e of edges) { pts.set(e.ka, e.a); pts.set(e.kb, e.b); }
  const done = new Set(), loops = [];
  for (const start of at.keys()) {
    if (done.has(start)) continue;
    const loop = [];
    for (let cur = start, prev = null; cur && !done.has(cur);) {
      done.add(cur); loop.push(pts.get(cur));
      const next = at.get(cur).find((k) => k !== prev && !done.has(k));
      prev = cur; cur = next;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  if (!loops.length) return null;
  const size = (l) => { const c = V.mul(l.reduce(V.add, [0, 0, 0]), 1 / l.length); return Math.max(...l.map((p) => V.len(V.sub(p, c)))); };
  const outer = loops.sort((a, b) => size(b) - size(a))[0];
  // corners only: a point in the middle of a straight side is not one
  const corners = outer.filter((p, k) => {
    const a = V.norm(V.sub(p, outer[(k + outer.length - 1) % outer.length])), b = V.norm(V.sub(outer[(k + 1) % outer.length], p));
    return V.dot(a, b) < 1 - 1e-6;
  });
  if (corners.length !== 6) return null;
  const c = V.mul(corners.reduce(V.add, [0, 0, 0]), 1 / 6);
  const radii = corners.map((p) => V.len(V.sub(p, c)));
  const sides = corners.map((p, k) => V.len(V.sub(corners[(k + 1) % 6], p)));
  const R = radii.reduce((a, b) => a + b, 0) / 6;
  if (radii.some((r) => Math.abs(r - R) > 1e-3 * R) || sides.some((s) => Math.abs(s - R) > 1e-3 * R)) return null;
  // how far the six sides go down from this face
  const ids = new Set(edges.map((e) => e.id)), I = build.mesh.indices, TF = build.mesh.triFace;
  let height = 0;
  for (let t = 0; t < I.length / 3; t++) {
    if (TF[t] === face) continue;
    const p = [point(build, I[t * 3]), point(build, I[t * 3 + 1]), point(build, I[t * 3 + 2])], k = p.map(key3);
    if (![0, 1, 2].some((i) => { const a = k[i], b = k[(i + 1) % 3]; return ids.has(a < b ? a + '|' + b : b + '|' + a); })) continue;
    if (Math.abs(V.dot(V.norm(V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0]))), n)) > 0.01) continue;
    for (const q of p) height = Math.max(height, V.dot(V.sub(c, q), n));
  }
  return height > CONTACT ? { o: c, n, af: R * Math.sqrt(3), height } : null;
}

/** The flat faces that share an edge with this one. */
function neighbours(build, face) {
  const ids = new Set(boundary(build, face).map((e) => e.id)), I = build.mesh.indices, TF = build.mesh.triFace, out = new Set();
  for (let t = 0; t < I.length / 3; t++) {
    if (TF[t] === face) continue;
    const k = [0, 1, 2].map((i) => key3(point(build, I[t * 3 + i])));
    if ([0, 1, 2].some((i) => { const a = k[i], b = k[(i + 1) % 3]; return ids.has(a < b ? a + '|' + b : b + '|' + a); })) out.add(TF[t]);
  }
  return [...out];
}

/** A head or boss on a part that is not a standard fastener, from the face clicked (part coords). */
function fromFace(build, W, pick) {
  const face = pick.face !== undefined ? build.faces?.[pick.face] : null;
  if (!face || !build.mesh.triFace) return { error: 'sreach.err.shape' };
  const p = pick.point, rounds = roundsOf(build);
  const toward = pick.toward ? V.sub(pick.toward, V.applyMat(W, p || [0, 0, 0])) : null;
  const out = (o, n, af, height, shape) => ({ o: V.applyMat(W, V.sub(o, V.mul(n, height))), n: V.norm(V.applyDir(W, n)), headTop: height, af, shape });
  if (face.type === 'cylinder' || face.type === 'thread') {
    const hit = rounds.map((q) => {
      const w = V.sub(p, q.o), h = V.dot(w, q.d);
      return { q, miss: Math.abs(V.len(V.sub(w, V.mul(q.d, h))) - q.r) + Math.max(0, q.t0 - h, h - q.t1) };
    }).sort((a, b) => a.miss - b.miss)[0];
    if (!hit || hit.miss > Math.max(0.5, 0.15 * hit.q.r)) return { error: 'sreach.err.shape' };
    const q = hit.q;
    if (q.inner) return { error: 'sreach.err.hole' };
    // the base is the end where the part goes on just outside the round; else the end away from the viewer
    let base0 = false, base1 = false;
    for (const r of seatedOn(build, IDENT, q.o, q.d, q.r + Math.min(0.5, 0.1 * q.r))) {
      if (Math.abs(r.top - q.t0) < CONTACT * 5) base0 = true;
      if (Math.abs(r.bottom - q.t1) < CONTACT * 5) base1 = true;
    }
    const up = base0 !== base1 ? (base0 ? 1 : -1) : toward && V.dot(toward, V.applyDir(W, q.d)) < 0 ? -1 : 1;
    const n = V.mul(q.d, up);
    return out(V.add(q.o, V.mul(q.d, up > 0 ? q.t1 : q.t0)), n, 2 * q.r, q.t1 - q.t0, 'round');
  }
  if (face.type !== 'plane' || !face.n) return { error: 'sreach.err.shape' };
  const hex = hexFace(build, pick.face);
  if (hex) return out(hex.o, hex.n, hex.af, hex.height, 'hex');
  // the flat end of a round boss
  const n = V.norm(face.n);
  const end = rounds.filter((q) => !q.inner && Math.abs(V.dot(q.d, n)) > 1 - 1e-6)
    .map((q) => ({ q, h: V.dot(V.sub(p, q.o), q.d), c: Math.sign(V.dot(q.d, n)) }))
    .filter((e) => Math.abs(e.h - (e.c > 0 ? e.q.t1 : e.q.t0)) < CONTACT * 5 && offLine(p, e.q.o, e.q.d) <= e.q.r + CONTACT)
    .sort((a, b) => a.q.r - b.q.r)[0];
  if (end) return out(V.add(end.q.o, V.mul(end.q.d, end.h)), n, 2 * end.q.r, end.q.t1 - end.q.t0, 'round');
  // one of the six sides: the hexagon at its end (the one on the viewer's side when both ends are hexagons)
  const ends = neighbours(build, pick.face).filter((k) => build.faces[k]?.n && Math.abs(V.dot(V.norm(build.faces[k].n), n)) < 0.01)
    .map((k) => hexFace(build, k)).filter(Boolean)
    .sort((a, b) => (toward ? V.dot(toward, V.applyDir(W, b.n)) - V.dot(toward, V.applyDir(W, a.n)) : 0));
  if (ends.length) return out(ends[0].o, ends[0].n, ends[0].af, ends[0].height, 'hex');
  return { error: 'sreach.err.shape' };
}

export function fastenerAt(asm, builds, world, pick) {
  const inst = asm.instances.find((i) => i.id === pick.inst);
  const build = inst && builds.get(inst.part);
  const W = inst && world.get(inst.id);
  if (!build?.mesh || !W) return { error: 'sreach.err.pick' };
  const std = stdOf(asm, inst);
  const kind = std && kindOf(std.family);
  if (kind === 'washer') return { error: 'sreach.err.washer' };
  const rec = kind && record(std);
  if (rec) {
    const notes = [];
    let side = 1;
    const height = kind === 'screw' ? rec.k : rec.m;
    if (kind === 'nut') {
      const s = nutSide(asm, builds, world, inst, rec, pick);
      side = s.side;
      if (s.guess) notes.push({ key: 'sreach.note.nut_side', vars: {} });
    }
    return { inst: inst.id, o: V.applyMat(W, [0, side < 0 ? height : 0, 0]), n: V.norm(V.applyDir(W, [0, side, 0])), headTop: height, af: rec.s, from: 'standard', kind, shape: 'hex', notes };
  }
  const got = fromFace(build, W, pick);
  if (got.error) return got;
  return { inst: inst.id, ...got, from: 'face', kind: 'face', notes: got.shape === 'round' ? [{ key: 'sreach.note.round', vars: {} }] : [] };
}

// ---------------------------------------------------------------- geometry in the tool's frame (u, v across, h along)

/** The part of a polygon with h0 ≤ h ≤ h1. */
function slab(poly, h0, h1) {
  let p = poly;
  for (const [limit, sign] of [[h0, 1], [h1, -1]]) {
    const out = [];
    for (let k = 0; k < p.length; k++) {
      const a = p[k], b = p[(k + 1) % p.length];
      const da = sign * (a[2] - limit), db = sign * (b[2] - limit);
      if (da >= 0) out.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]); }
    }
    p = out;
    if (!p.length) break;
  }
  return p;
}

/** The distance from the axis to a convex polygon seen along the axis (0 when the axis passes through it). */
function radial(p) {
  let best = Infinity, pos = false, neg = false;
  for (let k = 0; k < p.length; k++) {
    const a = p[k], b = p[(k + 1) % p.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
    const t = len > 0 ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(a[0] + t * dx, a[1] + t * dy));
    const c = a[0] * b[1] - a[1] * b[0];
    if (c > 1e-9) pos = true; else if (c < -1e-9) neg = true;
  }
  let area = 0;
  for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length]; area += a[0] * b[1] - a[1] * b[0]; }
  return Math.abs(area) > 1e-9 && !(pos && neg) ? 0 : best;
}

/** The lowest height in [h0, h1] at which a triangle is inside radius r (it is somewhere in that range). */
function lowest(tri, h0, h1, r) {
  const inside = (top) => { const p = slab(tri, h0, top); return p.length > 0 && radial(p) < r - HIT; };
  const floor = Math.max(h0, Math.min(tri[0][2], tri[1][2], tri[2][2]));
  let lo = floor, hi = Math.min(h1, Math.max(tri[0][2], tri[1][2], tri[2][2]));
  if (inside(floor)) return floor;
  for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (inside(mid)) hi = mid; else lo = mid; }
  return hi;
}

/** Do a convex polygon (or a segment) and the rectangle [x0, x1] × [−w, w] turned by angle a overlap? */
function meetsBar(poly, a, x0, x1, w) {
  const c = Math.cos(a), s = Math.sin(a);
  const q = poly.map((p) => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]);
  const rect = [[x0, -w], [x1, -w], [x1, w], [x0, w]];
  const axes = [[1, 0], [0, 1]];
  for (let k = 0; k < q.length; k++) { const d = [q[(k + 1) % q.length][0] - q[k][0], q[(k + 1) % q.length][1] - q[k][1]]; const len = Math.hypot(d[0], d[1]); if (len > 1e-9) axes.push([-d[1] / len, d[0] / len]); }
  for (const [ax, ay] of axes) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const p of q) { const v = p[0] * ax + p[1] * ay; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
    for (const p of rect) { const v = p[0] * ax + p[1] * ay; b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
    if (a1 <= b0 + HIT || b1 <= a0 + HIT) return false;
  }
  return true;
}

const trees = new WeakMap();
function treeOf(build) {
  let t = trees.get(build.mesh);
  if (!t) {
    const I = build.mesh.indices;
    t = new BoxTree(boxesOf(I.length / 3, (i) => [point(build, I[i * 3]), point(build, I[i * 3 + 1]), point(build, I[i * 3 + 2])]));
    trees.set(build.mesh, t);
  }
  return t;
}

/** The triangles of a placed part that can come within `R` of the axis between h0 and h1, each in the tool's frame. */
function nearTris(build, W, o, x, y, n, R, h0, h1, cb) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const det = [W[0], W[1], W[2], W[4], W[5], W[6], W[8], W[9], W[10]];   // a placement is rigid: its transpose undoes the turn
  const back = (p) => { const w = [p[0] - W[12], p[1] - W[13], p[2] - W[14]]; return [det[0] * w[0] + det[1] * w[1] + det[2] * w[2], det[3] * w[0] + det[4] * w[1] + det[5] * w[2], det[6] * w[0] + det[7] * w[1] + det[8] * w[2]]; };
  const ext = n.map((c) => R * Math.sqrt(Math.max(0, 1 - c * c)));
  const a = V.add(o, V.mul(n, h0)), b = V.add(o, V.mul(n, h1));
  const box = [0, 1, 2].map((k) => [Math.min(a[k], b[k]) - ext[k], Math.max(a[k], b[k]) + ext[k]]);
  for (const cx of box[0]) for (const cy of box[1]) for (const cz of box[2]) { const q = back([cx, cy, cz]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
  const I = build.mesh.indices;
  const to = (i) => { const w = V.sub(V.applyMat(W, point(build, i)), o); return [V.dot(w, x), V.dot(w, y), V.dot(w, n)]; };
  treeOf(build).box(lo, hi, (t) => {
    const tri = [to(I[t * 3]), to(I[t * 3 + 1]), to(I[t * 3 + 2])];
    if (Math.max(tri[0][2], tri[1][2], tri[2][2]) >= h0 && Math.min(tri[0][2], tri[1][2], tri[2][2]) <= h1) cb(tri, t);
    return false;
  });
}

/** How far a facet of a round face lies inside the true round (mm). */
function sag(build, t) {
  const f = build.faces?.[build.mesh.triFace?.[t]];
  if (!f || (f.type !== 'cylinder' && f.type !== 'thread') || !f.axis || !(f.r > 0)) return 0;
  const d = V.norm(f.axis.d), I = build.mesh.indices;
  const p = [0, 1, 2].map((k) => point(build, I[t * 3 + k]));
  let worst = 0;
  for (let k = 0; k < 3; k++) {
    const a = p[k], b = p[(k + 1) % 3];
    if (Math.abs(offLine(a, f.axis.o, d) - f.r) > 1e-2 || Math.abs(offLine(b, f.axis.o, d) - f.r) > 1e-2) continue;
    worst = Math.max(worst, f.r - offLine(V.mul(V.add(a, b), 0.5), f.axis.o, d));
  }
  return worst;
}

// ---------------------------------------------------------------- does it reach?

/** Parts that belong to the fastener: itself, the washers under it and, for a nut, the screw through it. */
function ownParts(asm, builds, world, f) {
  const skip = new Set(f.from === 'standard' ? [f.inst] : []);
  let past = null;
  for (const i of asm.instances) {
    const std = stdOf(asm, i), W = world.get(i.id), b = builds.get(i.part);
    if (!std || i.id === f.inst || !W || !b?.mesh) continue;
    const kind = kindOf(std.family);
    if (kind !== 'washer' && !(kind === 'screw' && f.kind === 'nut')) continue;
    const at = V.applyMat(W, [0, 0, 0]), dir = V.norm(V.applyDir(W, [0, 1, 0]));
    if (Math.abs(V.dot(dir, f.n)) < 1 - 1e-6 || offLine(at, f.o, f.n) > 0.6) continue;
    const h = V.dot(V.sub(at, f.o), f.n);
    if (kind === 'washer') {
      const z = record(std);
      const top = h + (V.dot(dir, f.n) > 0 ? z?.h || 0 : 0);
      if (top <= CONTACT * 5 && top >= -3 * (z?.h || 1)) skip.add(i.id);
    } else {
      // the screw of this nut: its head is behind the seat and it runs out along n
      const l = std.length ?? 0, end = h + V.dot(dir, f.n) * -l;
      if (V.dot(dir, f.n) < 0 && h < CONTACT && end > -CONTACT) { skip.add(i.id); past = Math.max(past ?? 0, end - f.headTop); }
    }
  }
  return { skip, past };
}

export function reach(asm, builds, world, f, tool, { skip = [] } = {}) {
  const [x, y] = across(f.n);
  const rs = tool.socketD / 2, re = tool.extD / 2, rh = tool.headD / 2;
  const top = f.headTop, z1 = top + tool.socketL, z2 = z1 + tool.extL, z3 = z2 + tool.headH;
  const segs = [{ where: 'socket', r: rs, h0: SEAT_GAP, h1: z1 }, { where: 'extension', r: re, h0: z1, h1: z2 }, { where: 'head', r: rh, h0: z2, h1: z3 }];
  const headR = f.shape === 'hex' ? f.af / Math.sqrt(3) : f.af / 2;   // the head's own reach from the axis
  const own = ownParts(asm, builds, world, f);
  for (const id of skip) own.skip.add(id);
  const notes = [...(f.notes || [])];
  if (own.past !== null && own.past > CONTACT) notes.push({ key: 'sreach.note.past', vars: { mm: +own.past.toFixed(2) } });
  const R = Math.max(...segs.map((s) => s.r)) + LOOK;
  const far = Math.max(R, tool.handle + tool.headH);
  const blocked = new Uint8Array(360 / SWING_STEP);
  const blocks = [];
  let clearance = LOOK, at = null, tol = CONTACT, unbuilt = 0;
  for (const inst of asm.instances) {
    if (own.skip.has(inst.id)) continue;
    const b = builds.get(inst.part), W = world.get(inst.id);
    if (!b?.mesh || !W) { unbuilt++; continue; }
    let hit = null;
    nearTris(b, W, f.o, x, y, f.n, far, SEAT_GAP, z3, (tri, t) => {
      // the head or boss that was picked, when it is a face of a larger part
      if (f.from === 'face' && inst.id === f.inst && tri.every((p) => p[2] <= top + 0.05 && Math.hypot(p[0], p[1]) <= headR + 0.05)) return;
      for (const s of segs) {
        const poly = slab(tri, s.h0, s.h1);
        if (!poly.length) continue;
        // a face that only meets the cylinder's end (a roof exactly at the top of a segment) belongs to the next one
        if (poly.every((p) => Math.abs(p[2] - s.h1) < 1e-6) && s.where !== 'head') continue;
        const d = radial(poly), gap = d - s.r;
        if (gap < 2) tol = Math.max(tol, sag(b, t));
        if (gap < clearance - 1e-9) { clearance = gap; at = { inst: inst.id, name: inst.name, where: s.where }; }
        if (gap < -HIT) {
          const depth = Math.max(0, lowest(tri, s.h0, s.h1, s.r) - top);
          if (!hit || depth < hit.depth) hit = { inst: inst.id, name: inst.name, depth, where: s.where };
        }
      }
      if (tool.handle > rh) {
        const poly = slab(tri, z2 + HIT, z3 - HIT);
        if (poly.length && radial(poly) <= tool.handle + tool.headH) {
          for (let k = 0; k < blocked.length; k++) if (!blocked[k] && meetsBar(poly, k * SWING_STEP * Math.PI / 180, rh, tool.handle, tool.headH / 2)) blocked[k] = 1;
        }
      }
    });
    // a part that holds the whole tool inside it has no facet near it
    if (!hit) {
      const run = seatedOn(b, W, f.o, f.n, rs * 0.5).find((r) => r.top >= z3 && r.bottom <= SEAT_GAP && r.rays >= 8);
      if (run) { hit = { inst: inst.id, name: inst.name, depth: 0, where: 'socket' }; clearance = -rs; at = { inst: inst.id, name: inst.name, where: 'socket' }; }
    }
    if (hit) blocks.push(hit);
  }
  if (unbuilt) notes.push({ key: 'sreach.note.unbuilt', vars: { n: unbuilt } });
  blocks.sort((a, b) => a.depth - b.depth || a.name.localeCompare(b.name));
  const tooSmall = tool.socketD <= 2 * headR + HIT;
  let swing = 360;
  if (blocked.some((v) => v)) {
    let run = 0, best = 0;
    for (let k = 0; k < blocked.length * 2; k++) { run = blocked[k % blocked.length] ? 0 : run + 1; best = Math.max(best, Math.min(run, blocked.length)); }
    swing = Math.max(0, (best - 1) * SWING_STEP);
  }
  return { reaches: !blocks.length && !tooSmall, tooSmall, headAcross: 2 * headR, blocks, clearance, beyond: !at, at, swing, tol, notes };
}

export function reachMany(asm, builds, world, picks, tool, opts = {}) {
  return (picks || standardFasteners(asm)).map((pick) => {
    const name = asm.instances.find((i) => i.id === pick.inst)?.name || pick.inst;
    const f = fastenerAt(asm, builds, world, pick);
    if (f.error) return { inst: pick.inst, name, error: f.error };
    const size = typeof tool === 'function' ? tool(f) : toolFor(f.af, tool || {});
    return { inst: pick.inst, name, f, tool: size, result: reach(asm, builds, world, f, size, opts) };
  });
}

const cell = (v) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const num = (v) => String(+(+v).toFixed(2));

/** One line of the table: [fastener, across flats, result, in the way, clearance, swing, socket diameter]. */
export function rowCells(row, words) {
  if (row.error) return [row.name, '', words.unknown(row.error), '', '', '', ''];
  const r = row.result;
  return [row.name, num(row.f.af), r.reaches ? words.yes : words.no, r.blocks.map((b) => b.name).join('; '),
    !r.reaches ? '' : r.beyond ? words.more(LOOK) : num(r.clearance), r.reaches ? String(r.swing) : '', num(row.tool.socketD)];
}
export const reachCsv = (rows, words) => [words.head, ...rows.map((r) => rowCells(r, words))].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
