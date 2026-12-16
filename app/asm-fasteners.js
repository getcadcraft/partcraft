/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-fasteners.js — 0.14 MW.142: find the screws, nuts and washers of an assembly by their shape (DOM-free; Node-tested in
 * test-asm-fasteners.mjs). It reads the built mesh and the round surfaces of each distinct part (fastener-stack.js roundsOf);
 * it reads no thread and no standard, and it can be wrong. A part whose build names no round surface (a bare mesh) is not claimed.
 *
 *   classify(build) → { kind: 'screw' | 'nut' | 'washer' | null, sure: 0…1, size: { d, length?, af?, od?, t? }, why }
 *       size in mm, the part's own: screw { d (shank), length (under the head), af? (head across flats), head (head diameter) };
 *       nut { d (hole), af, t }; washer { d (hole), od, t }
 *   findFasteners(asm, builds) → rows [{ pid, name, count, kind, sure, size, known, mark, why }]  (one per part, not per copy)
 *       listed: parts shaped like a fastener, standard-part fasteners (known, sure 1) and parts already marked
 *   ticked(row) → true when the row starts ticked
 *   setFastener(asm, pid, kind, by)  kind null takes the mark off   ·   fastenerCount(asm) → placed copies of marked parts
 *
 * The mark is asm.parts[pid].fastener = { kind, by: 'found' | 'hand' } (read by bom.js readPartProps; no file version change:
 * an older PartCraft opens the assembly without the marks).
 *
 * All the shape is found about ONE line: every round surface of a fastener shares it, so a part with rounds on two lines
 * (a plate with several holes, a hinge leaf) is not claimed.
 */
import * as V from './vec.js';
import { roundsOf } from './fastener-stack.js';
import { PART_FAMILIES } from './shapes/parts.js';
import { FASTENER_KINDS } from './bom.js';

export { FASTENER_KINDS };

// ---------------------------------------------------------------- the limits (set on the standard parts; test-asm-fasteners.mjs)
export const MAYBE = 0.5;                       // under this a row is listed as "maybe" and not ticked
export const AXIS_TOL = 0.02;                   // mm (or 1 % of the radius when larger): rounds this near are on one line
export const WASHER_T_OD = 0.25;                // thickness at most this × the outside diameter
export const WASHER_T_PLAIN = 0.18;             // thicker than this × outside diameter: only "maybe" (a thin ring bearing, a collar)
export const WASHER_OD_D = [1.25, 4.5];         // outside diameter / hole diameter
export const WASHER_VOLUME = 0.15;              // volume within this of the plain ring pi/4 (od² − d²) t
export const WASHER_ROUND = 0.95;               // the full outer round is at least this × the widest point
export const NUT_H_D = [0.3, 1.5];              // height / hole diameter
export const NUT_AF_D = [1.3, 2.2];             // width across flats / hole diameter
export const NUT_VOLUME = 0.2;                  // volume within this of the flat-sided prism less the hole
export const HOLE_SPAN = 0.6;                   // the hole's round runs at least this × the height (the rest: chamfers)
export const SCREW_HEAD_D = [1.3, 2.5];         // head diameter (widest point) / shank diameter
export const SCREW_L_D = 1.5;                   // total length at least this × the shank diameter
export const SCREW_HEAD_EVEN = 0.65;            // the head's narrowest half-width / its widest (a square head: 0.707)
export const SQUARE_SURE = 0.45;                // a four-flat nut looks like any square block with a hole: "maybe"
export const SOFT = 0.05;                       // a ratio within this share of its limit lowers `sure`

const FAMILY_KIND = { 'hex-screw': 'screw', 'hex-bolt': 'screw', 'hex-nut': 'nut', washer: 'washer', 'rivet-nut': 'nut' };
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const no = (why) => ({ kind: null, sure: 0, size: {}, why });

/** 1 well inside the limits, 0.4 on a limit. lo / hi may be null (no limit on that side). */
function edge(x, lo, hi) {
  let s = 1;
  for (const [lim, inside] of [[lo, lo === null ? 0 : x - lo], [hi, hi === null ? 0 : hi - x]]) {
    if (lim !== null) s = Math.min(s, Math.max(0, Math.min(1, 0.4 + 0.6 * inside / (SOFT * Math.abs(lim)))));
  }
  return s;
}
const within = (x, [lo, hi]) => x >= lo - 1e-9 && x <= hi + 1e-9;
const done = (kind, sure, size, why) => ({ kind, sure: Math.round(Math.max(0, Math.min(1, sure)) * 100) / 100, size, why });

/** The mesh measured about the line (o, a): heights along it, distances from it, volume, and whether it crosses the mesh. */
function measure(build, o, a) {
  const P = build.mesh.positions, I = build.mesh.indices;
  const x = V.norm(Math.abs(a[0]) < 0.9 ? V.cross(a, [1, 0, 0]) : V.cross(a, [0, 1, 0])), y = V.cross(a, x);
  const n = P.length / 3, h = new Float64Array(n), u = new Float64Array(n), w = new Float64Array(n), rho = new Float64Array(n);
  const used = new Uint8Array(n);
  for (let i = 0; i < I.length; i++) used[I[i]] = 1;
  const pts = [];
  let lo = Infinity, hi = -Infinity, rmax = 0;
  for (let i = 0; i < n; i++) {
    if (!used[i]) continue;
    const q = [P[i * 3] - o[0], P[i * 3 + 1] - o[1], P[i * 3 + 2] - o[2]];
    h[i] = V.dot(q, a); u[i] = V.dot(q, x); w[i] = V.dot(q, y); rho[i] = Math.hypot(u[i], w[i]);
    pts.push(i);
    if (h[i] < lo) lo = h[i];
    if (h[i] > hi) hi = h[i];
    if (rho[i] > rmax) rmax = rho[i];
  }
  const eps = 1e-6 * Math.max(1, rmax);
  let six = 0, blocked = false;
  for (let t = 0; t < I.length; t += 3) {
    const i = I[t], j = I[t + 1], k = I[t + 2];
    six += (u[i] * (w[j] * h[k] - h[j] * w[k]) - w[i] * (u[j] * h[k] - h[j] * u[k]) + h[i] * (u[j] * w[k] - w[j] * u[k]));
    if (blocked) continue;
    const c1 = u[i] * w[j] - w[i] * u[j], c2 = u[j] * w[k] - w[j] * u[k], c3 = u[k] * w[i] - w[k] * u[i];
    const area = c1 + c2 + c3, tol = eps * rmax;
    if (Math.abs(area) <= tol) continue;   // seen edge on: a wall along the line
    const s = Math.sign(area);
    if (c1 * s >= -tol && c2 * s >= -tol && c3 * s >= -tol) blocked = true;
  }
  return { x, y, h, u, w, rho, pts, lo, hi, H: hi - lo, rmax, blocked, volume: build.stats?.volume > 0 ? build.stats.volume : Math.abs(six) / 6 };
}

/** The flat sides square to the line: [{ ang (rad, the side's outward direction), dist (from the line) }], one per direction. */
function flats(build, o, a, m) {
  const out = [];
  for (const f of build.faces) {
    if (f.type !== 'plane' || !f.n || !f.o) continue;
    const nn = V.norm(f.n);
    if (Math.abs(V.dot(nn, a)) > 0.01) continue;
    let s = V.dot(V.sub(f.o, o), nn);
    const dir = s < 0 ? V.mul(nn, -1) : nn;
    s = Math.abs(s);
    const ang = Math.atan2(V.dot(dir, m.y), V.dot(dir, m.x));
    if (!out.some((q) => Math.abs(Math.atan2(Math.sin(q.ang - ang), Math.cos(q.ang - ang))) < 0.035 && Math.abs(q.dist - s) < 0.02 * s + 1e-3)) out.push({ ang, dist: s });
  }
  return out.sort((p, q) => p.ang - q.ang);
}

/** { n: 4 | 6, af } when the sides are the flats of a square or a hexagon about the line, else null. */
function polygonOf(list) {
  const n = list.length;
  if (n !== 4 && n !== 6) return null;
  const step = 2 * Math.PI / n;
  for (let k = 1; k < n; k++) if (Math.abs(list[k].ang - list[k - 1].ang - step) > 0.05) return null;
  const mean = list.reduce((s, q) => s + q.dist, 0) / n;
  if (list.some((q) => Math.abs(q.dist - mean) > 0.02 * mean)) return null;
  return { n, af: 2 * mean };
}

function asWasher(m, d, rounds) {
  const od = 2 * m.rmax, t = m.H;
  if (!rounds.some((q) => !q.inner && 2 * q.r >= WASHER_ROUND * od)) return null;
  const ring = Math.PI / 4 * (od * od - d * d) * t, off = Math.abs(m.volume - ring) / ring;
  if (!(t / od <= WASHER_T_OD + 1e-9) || !within(od / d, WASHER_OD_D) || !(off <= WASHER_VOLUME)) return null;
  let sure = edge(t / od, null, WASHER_T_OD) * edge(od / d, ...WASHER_OD_D) * edge(off, null, WASHER_VOLUME);
  if (t / od > WASHER_T_PLAIN) sure = Math.min(sure, SQUARE_SURE);
  return done('washer', sure, { d: r6(d), od: r6(od), t: r6(t) }, 'ring');
}

function asNut(build, o, a, m, d) {
  const poly = polygonOf(flats(build, o, a, m));
  if (!poly) return null;
  const { n, af } = poly, hd = m.H / d, wd = af / d;
  if (!within(hd, NUT_H_D) || !within(wd, NUT_AF_D)) return null;
  if (m.rmax > af / 2 / Math.cos(Math.PI / n) * 1.03) return null;   // something stands past the corners (a flange, an ear)
  const prism = (n * Math.tan(Math.PI / n) * (af / 2) ** 2 - Math.PI / 4 * d * d) * m.H, off = Math.abs(m.volume - prism) / prism;
  if (!(off <= NUT_VOLUME)) return null;
  let sure = edge(hd, ...NUT_H_D) * edge(wd, ...NUT_AF_D) * edge(off, null, NUT_VOLUME);
  if (n === 4) sure = Math.min(sure, SQUARE_SURE);
  return done('nut', sure, { d: r6(d), af: r6(af), t: r6(m.H) }, n === 6 ? 'hex' : 'square');
}

function asScrew(build, o, a, m, rounds) {
  const outer = rounds.filter((q) => !q.inner);
  if (!outer.length) return no('no_shank');
  const shank = outer.reduce((p, q) => (q.t1 - q.t0 > p.t1 - p.t0 + 1e-6 ? q : p));
  const r = shank.r, d = 2 * r, wide = r * 1.05, eps = Math.max(1e-3, 1e-3 * r);
  // which end carries the head: exactly one side of the shank's round has anything wider than the shank
  let up = 0, down = 0;
  for (const i of m.pts) {
    if (m.rho[i] <= wide) continue;
    if (m.h[i] >= shank.t1 - eps) up = Math.max(up, m.rho[i]);
    else if (m.h[i] <= shank.t0 + eps) down = Math.max(down, m.rho[i]);
    else return no('collar');
  }
  if (!up === !down) return no(up ? 'two_heads' : 'no_head');
  const side = up ? 1 : -1, headR = up || down;
  let under = Infinity;   // the head begins at the first point wider than the shank, going from the tip
  for (const i of m.pts) if (m.rho[i] > wide) under = Math.min(under, side * m.h[i]);
  const tip = side > 0 ? m.lo : -m.hi, end = side > 0 ? m.hi : -m.lo;
  const length = under - tip, headH = end - under;
  // a narrower round beyond the head's underside: a collar on a stepped shaft, not a head
  if (outer.some((q) => q !== shank && q.r <= wide && (side > 0 ? q.t1 : -q.t0) > under + eps)) return no('stepped');
  const hr = headR / r, ld = m.H / d;
  if (!within(hr, SCREW_HEAD_D) || !(ld >= SCREW_L_D - 1e-9) || !(headH < length)) return no('proportions');
  // the head sits evenly about the shank: its reach in every direction is near its widest
  let least = Infinity, most = 0;
  const head = m.pts.filter((i) => side * m.h[i] >= under - eps);
  for (let k = 0; k < 36; k++) {
    const c = Math.cos(k * Math.PI / 18), s = Math.sin(k * Math.PI / 18);
    let reach = 0;
    for (const i of head) reach = Math.max(reach, m.u[i] * c + m.w[i] * s);
    least = Math.min(least, reach); most = Math.max(most, reach);
  }
  if (!(least >= SCREW_HEAD_EVEN * most)) return no('uneven_head');
  const sure = edge(hr, ...SCREW_HEAD_D) * edge(ld, SCREW_L_D, null) * edge(headH / length, null, 1);
  const poly = polygonOf(flats(build, o, a, m).filter((q) => q.dist > wide));
  return done('screw', sure, { d: r6(d), length: r6(length), head: r6(2 * headR), ...(poly ? { af: r6(poly.af) } : {}) }, 'head_and_shank');
}

const classCache = new WeakMap();
export function classify(build) {
  if (!build?.mesh?.indices?.length || !build.faces) return no('no_mesh');
  const had = classCache.get(build);
  if (had) return had;
  const out = classifyNow(build);
  classCache.set(build, out);
  return out;
}

function classifyNow(build) {
  const rounds = roundsOf(build);
  if (!rounds.length) return no('no_round');
  const { o, d: a } = rounds[0];
  if (rounds.some((q) => Math.abs(V.dot(q.d, a)) < 1 - 1e-6 || V.len(V.sub(q.o, o)) > Math.max(AXIS_TOL, 0.01 * q.r))) return no('rounds_apart');
  const m = measure(build, o, a);
  if (m.blocked) return asScrew(build, o, a, m, rounds);
  const holes = rounds.filter((q) => q.inner);
  if (!holes.length) return no('no_hole');
  const r = holes[0].r;
  if (holes.some((q) => Math.abs(q.r - r) > 1e-4 * Math.max(1, r))) return no('stepped_hole');
  if (holes.reduce((s, q) => s + q.t1 - q.t0, 0) < HOLE_SPAN * m.H) return no('hole_short');
  return asWasher(m, 2 * r, rounds) || asNut(build, o, a, m, 2 * r) || no('ring_or_block');
}

// ---------------------------------------------------------------- over an assembly

/** The standard-part family a part says it is: its stdPart mark (Fasten a hole), else the name File › Standard part gave it. */
function familyOf(p) {
  const id = p.part?.stdPart?.family;
  if (id === 'rivet-nut') return { family: { type: id }, marked: true };   // 0.15 MW.734: PartCraft's own family, counted as a nut
  if (id) { const f = PART_FAMILIES.find((x) => x.id === id); return f ? { family: f, marked: true } : null; }
  const f = PART_FAMILIES.find((x) => p.name === x.name + ' ' + x.standard);
  return f ? { family: f, marked: false } : null;
}

const KIND_ORDER = { screw: 0, nut: 1, washer: 2 };
export function findFasteners(asm, builds) {
  const count = new Map();
  for (const i of asm?.instances || []) count.set(i.part, (count.get(i.part) || 0) + 1);
  const rows = [];
  for (const [pid, p] of Object.entries(asm?.parts || {})) {
    if (!count.has(pid)) continue;
    const shape = classify(builds?.get?.(pid));
    const std = familyOf(p), stdKind = std ? FAMILY_KIND[std.family.type] || null : null;
    // known: placed by Fasten a hole, or still named and shaped as File › Standard part made it
    const known = !!stdKind && (std.marked || shape.kind === stdKind);
    // a standard pin, bearing, key or gear is not a fastener here, whatever its outline looks like
    const found = std && !stdKind ? null : shape.kind;
    const mark = p.fastener || null;
    const kind = mark?.kind || (known ? stdKind : found);
    if (!kind) continue;
    const same = shape.kind === kind;
    rows.push({ pid, name: p.name, count: count.get(pid), kind, sure: known || mark?.by === 'hand' ? 1 : same ? shape.sure : mark ? 1 : 0, size: same ? shape.size : {}, known, mark, why: known ? 'standard' : same ? shape.why : 'marked' });
  }
  return rows.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || String(a.name).localeCompare(String(b.name), 'en', { numeric: true }));
}

export const ticked = (row) => !row.mark && row.sure >= MAYBE;

export function setFastener(asm, pid, kind, by = 'hand') {
  const p = asm?.parts?.[pid];
  if (!p) return false;
  if (!kind) { delete p.fastener; return true; }
  if (!FASTENER_KINDS.includes(kind)) return false;
  p.fastener = { kind, by: by === 'found' ? 'found' : 'hand' };
  return true;
}

export const fastenerCount = (asm) => (asm?.instances || []).reduce((n, i) => n + (asm.parts[i.part]?.fastener ? 1 : 0), 0);
