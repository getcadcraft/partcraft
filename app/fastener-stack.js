/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fastener-stack.js — pick a hole, get the screw, washers and nut sized to it and to the parts it goes through (0.12 ORS4.16).
 * DOM-free. Mesh kernel (it reads the built parts' named faces and facets; nothing here is exact).
 *
 *   roundsOf(build)                       the full round holes and shafts of a built part (part coordinates):
 *                                          [{ o (point of the axis nearest the part origin), d (unit), r, inner, t0, t1 }]
 *   holeAt(asm, builds, world, pick)      the hole a click means: pick = { inst, point (part coords), normal (part coords),
 *                                          face?, toward? (world: where the viewer is) } → { inst, o, n (world, toward the head side), r, s }
 *   measureStack(asm, builds, world, hole) → { layers: [{ inst, top, bottom, rmin, tapped }], rho, issues }  (s = mm along n)
 *   planStack(asm, builds, world, hole, opts) → { ok, sizes, size, items, length, grip, layers, notes, blocks }
 *   placeStack(asm, builds, world, plan)  → { instances, joints }   plain parts and rigid joints in asm (the caller makes it one edit)
 *
 * How the stack is measured: eight lines parallel to the hole, just outside its edge (`rho`), cross every placed part; the parts
 * they cross in an unbroken run (touching within CONTACT mm) are the stack. So a counterbore seats the head on its floor, and a
 * gap ends the stack. Sizes come from the standard-part tables only (shapes/parts.js): the thread is the largest nominal size in
 * the family that is not larger than the narrowest hole (a tapped hole: its own thread size). No clearance-hole, torque,
 * strength or engagement standard is read. `past` (thread past the nut, in pitches) and `engage` (thread in a tapped hole, in
 * diameters) are PartCraft's own defaults, the person's to change.
 */
import * as V from './vec.js';
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as P from './part.js';
import { planeFrame } from './kernel.js';
import { refForName } from './brep.js';
import { applyPartParams } from './params-part.js';
import { makeTemplate, goodClearance, MAX_CLEARANCE } from './stdparts.js';
import { DEFAULT_CLEARANCE } from './threads.js';
import { partSizes, makePart, nominalLengths } from './shapes/parts.js';

export const CONTACT = 0.01;   // mm: faces this close are touching (the facet positions are 32-bit)
export const SERIES = {
  metric: { screws: ['iso4017', 'iso4014'], nut: 'iso4032', washer: 'iso7089' },
  inch: { screws: ['asme-hex-bolt'], nut: 'asme-hex-nut', washer: null },   // no inch washer table: none is placed
};
export const DEFAULTS = { series: 'metric', screw: null, size: null, length: null, headWasher: true, nutWasher: true, past: 2, engage: 1, thread: false, clearance: DEFAULT_CLEARANCE };
const r6 = (v) => Math.round(v * 1e6) / 1e6;

// ---------------------------------------------------------------- round holes and shafts of a built part

const roundCache = new WeakMap();
export function roundsOf(build) {
  if (!build?.mesh?.triFace || !build.faces) return [];
  const had = roundCache.get(build);
  if (had) return had;
  const P0 = build.mesh.positions, I = build.mesh.indices, TF = build.mesh.triFace;
  const pt = (i) => [P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]];
  const groups = [], ofFace = new Map();
  build.faces.forEach((f, k) => {
    if ((f.type !== 'cylinder' && f.type !== 'thread') || !f.axis || !(f.r > 0)) return;
    let d = V.norm(f.axis.d);
    const lead = d.find((x) => Math.abs(x) > 1e-6);
    if (lead < 0) d = V.mul(d, -1);
    const o = V.sub(f.axis.o, V.mul(d, V.dot(f.axis.o, d)));
    let g = groups.find((q) => Math.abs(q.r - f.r) < 1e-4 && V.dot(q.d, d) > 1 - 1e-8 && V.len(V.sub(q.o, o)) < 1e-3);
    if (!g) groups.push((g = { o, d, r: f.r, tris: [] }));
    ofFace.set(k, g);
  });
  for (let t = 0; t < I.length / 3; t++) ofFace.get(TF[t])?.tris.push(t);
  const out = [];
  for (const g of groups) {
    if (!g.tris.length) continue;
    const x = V.norm(Math.abs(g.d[0]) < 0.9 ? V.cross(g.d, [1, 0, 0]) : V.cross(g.d, [0, 1, 0])), y = V.cross(g.d, x);
    // triangles that meet along the axis make one run; two holes on one line (a U's two sides) are two rounds
    const spans = g.tris.map((t) => {
      const vs = [pt(I[t * 3]), pt(I[t * 3 + 1]), pt(I[t * 3 + 2])];
      const hs = vs.map((v) => V.dot(V.sub(v, g.o), g.d));
      return { lo: Math.min(...hs), hi: Math.max(...hs), vs };
    }).sort((p, q) => p.lo - q.lo);
    const runs = [];
    for (const s of spans) {
      const last = runs[runs.length - 1];
      if (last && s.lo <= last.hi + CONTACT) { last.hi = Math.max(last.hi, s.hi); last.items.push(s); } else runs.push({ lo: s.lo, hi: s.hi, items: [s] });
    }
    for (const run of runs) {
      let side = 0;
      const angles = [];
      for (const s of run.items) {
        const [a, b, c] = s.vs;
        const n = V.cross(V.sub(b, a), V.sub(c, a));
        const cen = V.mul(V.add(V.add(a, b), c), 1 / 3);
        const w = V.sub(cen, g.o), radial = V.sub(w, V.mul(g.d, V.dot(w, g.d)));
        side += V.dot(n, V.norm(radial));
        for (const v of s.vs) { const q = V.sub(v, g.o); angles.push(Math.atan2(V.dot(q, y), V.dot(q, x))); }
      }
      angles.sort((p, q) => p - q);
      let gap = angles[0] + 2 * Math.PI - angles[angles.length - 1];
      for (let k = 1; k < angles.length; k++) gap = Math.max(gap, angles[k] - angles[k - 1]);
      if (gap > Math.PI / 3 || !(run.hi - run.lo > CONTACT)) continue;   // a part of a circle (a fillet) is neither
      out.push({ o: g.o, d: g.d, r: g.r, inner: side < 0, t0: run.lo, t1: run.hi });
    }
  }
  roundCache.set(build, out);
  return out;
}

/** A part's round in world coordinates: { o, d, r, inner, ends: [two world points on the axis] }. */
export function worldRound(round, W) {
  const a = V.applyMat(W, V.add(round.o, V.mul(round.d, round.t0))), b = V.applyMat(W, V.add(round.o, V.mul(round.d, round.t1)));
  return { r: round.r, inner: round.inner, o: a, d: V.norm(V.applyDir(W, round.d)), ends: [a, b] };
}
const offLine = (p, o, n) => { const w = V.sub(p, o); return V.len(V.sub(w, V.mul(n, V.dot(w, n)))); };
/** The rounds of a placed part that share the line (o, n), with their extent s0–s1 measured along n from o. */
export function roundsOnLine(build, W, o, n, tol = 0.05) {
  const out = [];
  for (const q of roundsOf(build)) {
    const w = worldRound(q, W);
    if (Math.abs(V.dot(w.d, n)) < 1 - 1e-6 || offLine(w.o, o, n) > tol) continue;
    const s = w.ends.map((p) => V.dot(V.sub(p, o), n));
    out.push({ r: w.r, inner: w.inner, s0: Math.min(...s), s1: Math.max(...s) });
  }
  return out;
}

/** The cosmetic or modelled threads of a placed part on the line: [{ d (nominal), top, depth, into (+1 / −1 along n) }]. */
export function threadsOnLine(build, W, o, n, tol = 0.05) {
  const out = [];
  for (const th of build?.threads?.values?.() || []) {
    for (const z of th.list || []) {
      if (!(z.r1 > 0 || z.r > 0) || !z.o || !z.d) continue;
      const at = V.applyMat(W, z.o), d = V.norm(V.applyDir(W, z.d));
      if (Math.abs(V.dot(d, n)) < 1 - 1e-6 || offLine(at, o, n) > tol) continue;
      out.push({ d: r6(2 * (z.r1 || z.r)), top: V.dot(V.sub(at, o), n), depth: z.depth > 0 ? z.depth : Infinity, into: Math.sign(V.dot(d, n)) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- which hole a click means

/**
 * → { inst, o (world, a point of the axis), n (world unit, toward the head), r, s (a height along n inside the picked part) }
 *   or { error: key }. A click on a hole's wall takes that hole, the head toward the viewer; a click on a flat face takes the
 *   hole through that face nearest to the click, the head on that face.
 */
export function holeAt(asm, builds, world, pick) {
  const inst = asm.instances.find((i) => i.id === pick.inst);
  const build = inst && builds.get(inst.part);
  if (!build) return { error: 'asm.fasten.err.pick' };
  const rounds = roundsOf(build).filter((q) => q.inner);
  if (!rounds.length) return { error: 'asm.fasten.err.no_hole' };
  const W = world.get(inst.id);
  const face = pick.face !== undefined ? build.faces?.[pick.face] : null;
  const p = pick.point;
  if (face && face.type !== 'plane') {
    const hit = rounds.map((q) => {
      const w = V.sub(p, q.o), h = V.dot(w, q.d);
      return { q, h, miss: Math.abs(V.len(V.sub(w, V.mul(q.d, h))) - q.r) + Math.max(0, q.t0 - h, h - q.t1) };
    }).sort((a, b) => a.miss - b.miss)[0];
    if (hit.miss > Math.max(0.5, 0.15 * hit.q.r)) return { error: 'asm.fasten.err.not_wall' };
    const w = worldRound(hit.q, W);
    let n = w.d;
    const at = V.applyMat(W, p);
    if (pick.toward && V.dot(V.sub(pick.toward, at), n) < 0) n = V.mul(n, -1);
    const o = w.o;
    return { inst: inst.id, o, n, r: hit.q.r, s: V.dot(V.sub(at, o), n) };
  }
  const nl = V.norm(pick.normal);
  const near = [];
  for (const q of rounds) {
    const c = V.dot(q.d, nl);
    if (Math.abs(c) < 1 - 1e-6) continue;
    const hp = V.dot(V.sub(p, q.o), q.d);                        // the clicked face's height along the hole
    const ends = [q.t0, q.t1];
    const end = ends.find((e) => Math.abs(e - hp) < CONTACT * 5 && Math.sign(c) === (e === q.t1 ? 1 : -1));
    if (end === undefined) continue;                              // the hole does not open on this face
    near.push({ q, dist: offLine(p, q.o, q.d), c: Math.sign(c), end });
  }
  if (!near.length) return { error: 'asm.fasten.err.no_hole_face' };
  near.sort((a, b) => a.dist - b.dist || a.q.r - b.q.r);
  const best = near[0];
  const w = worldRound({ ...best.q, t0: best.end, t1: best.end }, W);
  const n = V.mul(w.d, best.c);
  return { inst: inst.id, o: w.o, n, r: best.q.r, s: -CONTACT * 2 };
}

// ---------------------------------------------------------------- the stack

const meshCache = new WeakMap();
/** The solid intervals a line parallel to n through `at` crosses in a placed mesh: [[top, bottom]] with heights along n from o. */
function crossings(tris, u, v) {
  const hits = [];
  for (const t of tris) {
    if (u < t.u0 || u > t.u1 || v < t.v0 || v > t.v1) continue;
    const [a, b, c] = t.p;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-12) continue;
    const wa = ((b[0] - u) * (c[1] - v) - (b[1] - v) * (c[0] - u)) / area;
    const wb = ((c[0] - u) * (a[1] - v) - (c[1] - v) * (a[0] - u)) / area;
    const wc = 1 - wa - wb;
    if (wa < -1e-10 || wb < -1e-10 || wc < -1e-10) continue;
    hits.push({ s: wa * a[2] + wb * b[2] + wc * c[2], up: area > 0 });
  }
  hits.sort((p, q) => q.s - p.s);
  const out = [];
  let depth = 0, top = 0, last = null;
  for (const h of hits) {
    if (last && last.up === h.up && Math.abs(last.s - h.s) < 1e-5) continue;   // a shared edge, hit twice
    last = h;
    if (h.up) { if (depth === 0) top = h.s; depth++; } else if (depth > 0) { depth--; if (depth === 0) out.push([top, h.s]); }
  }
  return out;
}
/** The triangles of a placed part near the line, in the line's frame (u, v across; s along n), or null when none can be. */
function lineTris(build, W, o, x, y, n, reach) {
  const Pm = build.mesh.positions, I = build.mesh.indices;
  let pts = meshCache.get(build);
  if (!pts) { pts = { box: null }; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < Pm.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], Pm[i + k]); hi[k] = Math.max(hi[k], Pm[i + k]); } pts.box = [lo, hi]; meshCache.set(build, pts); }
  const [lo, hi] = pts.box;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const cx of [lo[0], hi[0]]) for (const cy of [lo[1], hi[1]]) for (const cz of [lo[2], hi[2]]) {
    const w = V.sub(V.applyMat(W, [cx, cy, cz]), o), u = V.dot(w, x), v = V.dot(w, y);
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  if (u0 > reach || u1 < -reach || v0 > reach || v1 < -reach) return null;
  const local = new Array(Pm.length / 3);
  const of = (i) => local[i] || (local[i] = (() => { const w = V.sub(V.applyMat(W, [Pm[i * 3], Pm[i * 3 + 1], Pm[i * 3 + 2]]), o); return [V.dot(w, x), V.dot(w, y), V.dot(w, n)]; })());
  const out = [];
  for (let t = 0; t < I.length / 3; t++) {
    const p = [of(I[t * 3]), of(I[t * 3 + 1]), of(I[t * 3 + 2])];
    const q = { p, u0: Math.min(p[0][0], p[1][0], p[2][0]), u1: Math.max(p[0][0], p[1][0], p[2][0]), v0: Math.min(p[0][1], p[1][1], p[2][1]), v1: Math.max(p[0][1], p[1][1], p[2][1]) };
    if (q.u0 <= reach && q.u1 >= -reach && q.v0 <= reach && q.v1 >= -reach) out.push(q);
  }
  return out.length ? out : null;
}

export const RAYS = 8;
const ANGLE0 = 0.12345;   // so a ray does not run along a facet edge

/** The heights at which a line at radius `rho` about (o, n) is inside one placed part, over RAYS lines. */
export function seatedOn(build, W, o, n, rho) {
  const x = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])), y = V.cross(n, x);
  const tris = lineTris(build, W, o, x, y, n, rho * 1.01);
  if (!tris) return [];
  const all = [];
  for (let k = 0; k < RAYS; k++) {
    const a = ANGLE0 + k * 2 * Math.PI / RAYS;
    for (const [top, bottom] of crossings(tris, rho * Math.cos(a), rho * Math.sin(a))) all.push({ top, bottom, ray: k });
  }
  all.sort((p, q) => q.top - p.top);
  const runs = [];
  for (const q of all) {
    let r = runs.find((g) => q.top > g.bottom + CONTACT && q.bottom < g.top - CONTACT);
    if (!r) { runs.push((r = { top: q.top, bottom: q.bottom, lowTop: q.top, highBottom: q.bottom, rays: new Set() })); }
    r.top = Math.max(r.top, q.top); r.bottom = Math.min(r.bottom, q.bottom); r.lowTop = Math.min(r.lowTop, q.top); r.highBottom = Math.max(r.highBottom, q.bottom);
    r.rays.add(q.ray);
  }
  return runs.map((r) => ({ top: r.top, bottom: r.bottom, rays: r.rays.size, uneven: r.top - r.lowTop > CONTACT || r.highBottom - r.bottom > CONTACT }));
}

const isStandard = (asm, inst) => !!asm.parts[inst.part]?.part?.stdPart;

/**
 * The parts a fastener on this hole goes through, head side first. → { layers: [{ inst, name, top, bottom, rmin|null, round,
 * tapped: { d, depth }|null, blind, uneven, partial }], rho, cbore: radius|null, gap: { name, mm }|null, error?: key }
 */
export function measureStack(asm, builds, world, hole) {
  const { o, n } = hole;
  const info = asm.instances.map((i) => {
    const b = builds.get(i.part);
    if (!b?.mesh || !world.get(i.id)) return null;
    return { inst: i, b, W: world.get(i.id), rounds: roundsOnLine(b, world.get(i.id), o, n), threads: threadsOnLine(b, world.get(i.id), o, n) };
  }).filter(Boolean);
  // the ring the lines run on: just outside the widest of the narrowest holes on this line (a counterbore is wider: its floor is met)
  const picked = info.find((q) => q.inst.id === hole.inst)?.rounds.filter((r) => r.inner).map((r) => r.r) || [];
  const narrowest = picked.length ? Math.min(...picked) : hole.r;
  let wide = narrowest;
  for (const q of info) {
    if (isStandard(asm, q.inst)) continue;
    const radii = q.rounds.filter((r) => r.inner).map((r) => r.r);
    if (radii.length) { const m = Math.min(...radii); if (m <= narrowest * 1.25) wide = Math.max(wide, m); }
  }
  const rho = wide + Math.min(0.4, 0.08 * wide);
  const runs = [];
  const standard = [];
  for (const q of info) {
    for (const r of seatedOn(q.b, q.W, o, n, isStandard(asm, q.inst) ? narrowest * 1.1 : rho)) (isStandard(asm, q.inst) ? standard : runs).push({ ...r, q });
  }
  // the piece of the picked part at the click: the one that holds the height clicked, else the nearest one under it (a click on the
  // top face round a counterbore starts at the counterbore's floor)
  const mine = runs.filter((r) => r.q.inst.id === hole.inst && r.bottom <= hole.s + CONTACT);
  const off = (r) => Math.max(0, hole.s - r.top);
  const start = mine.sort((a, b) => off(a) - off(b) || b.top - a.top)[0];
  if (!start) return { error: 'asm.fasten.err.no_seat' };
  const chain = [start];
  const used = new Set(chain);
  for (let cur = start; ;) {   // up: what lies on the picked part
    const next = runs.filter((r) => !used.has(r) && r.bottom <= cur.top + CONTACT && r.bottom >= cur.top - CONTACT * 20 && r.top > cur.top + CONTACT).sort((a, b) => a.bottom - b.bottom)[0];
    if (!next) break;
    chain.unshift(next); used.add(next); cur = next;
  }
  let low = start.bottom;
  const down = () => {        // down: every part that begins no lower than where the run has reached
    for (;;) {
      const next = runs.filter((r) => !used.has(r) && r.top >= low - CONTACT && r.bottom < low - CONTACT && r.top <= start.top + CONTACT).sort((a, b) => b.top - a.top || a.bottom - b.bottom)[0];
      if (!next || next.top < low - CONTACT) break;
      chain.push(next); used.add(next); low = next.bottom;
    }
  };
  down();
  if (hole.bridge) {          // MW.1082: a hollow member's far wall (the same copy, across its cavity) is part of the stack
    const last = chain[chain.length - 1];
    const far = runs.filter((r) => !used.has(r) && r.q.inst.id === last.q.inst.id && r.top < low - CONTACT).sort((p, q) => q.top - p.top)[0];
    if (far) { chain.push(far); used.add(far); low = far.bottom; down(); }
  }
  let overlap = false;
  for (let k = 1; k < chain.length; k++) if (chain[k].top > chain[k - 1].bottom + CONTACT) overlap = true;
  const below = runs.filter((r) => !used.has(r) && r.top < low - CONTACT).sort((a, b) => b.top - a.top)[0];
  const layers = [];
  let cbore = null;
  for (const r of chain) {
    const within = r.q.rounds.filter((c) => c.inner && c.s1 > r.bottom + CONTACT && c.s0 < r.top + CONTACT);
    const narrow = within.length ? within.reduce((a, b) => (b.r < a.r ? b : a)) : null;
    const th = r.q.threads.find((z) => z.top <= r.top + CONTACT * 5 && z.top >= r.bottom - CONTACT * 5) || null;
    const tapped = th ? { d: th.d, depth: Math.min(th.depth, r.top - r.bottom), top: th.top, fromHead: th.into < 0 ? Math.abs(th.top - r.top) < CONTACT * 5 : th.depth >= r.top - r.bottom - CONTACT } : null;
    layers.push({ inst: r.q.inst.id, name: r.q.inst.name, top: r.top, bottom: r.bottom, rmin: narrow ? narrow.r : null, tapped, blind: !!narrow && !tapped && narrow.s0 > r.bottom + CONTACT * 5, uneven: r.uneven, partial: r.rays < RAYS });
    if (tapped) break;   // the screw ends in it
  }
  const first = chain[0].q;
  const wider = first.rounds.filter((c) => c.inner && layers[0].rmin !== null && c.r > rho && c.s1 > layers[0].top + CONTACT);
  if (wider.length) cbore = Math.min(...wider.map((c) => c.r));
  const top = layers[0].top, bottom = layers[layers.length - 1].bottom;
  const occupied = standard.find((r) => r.bottom <= top + CONTACT && r.top >= bottom - CONTACT);
  const last = layers[layers.length - 1];
  return { layers, rho, cbore, overlap, occupied: occupied ? occupied.q.inst.name : null, gap: below && !last.tapped ? { name: below.q.inst.name, mm: last.bottom - below.top } : null };
}

// ---------------------------------------------------------------- sizes, lengths, the plan

/** The nominal thread size (mm) of a screw family's row. */
const nominal = (z) => z.d;
/** The screw sizes a series offers, smallest first, each with the nut and washer the tables have for it. */
export function sizesFor(series, screw) {
  const S = SERIES[series];
  const nuts = new Map(partSizes(S.nut).map((z) => [z.size, z]));
  const washers = S.washer ? new Map(partSizes(S.washer).map((z) => [z.thread, z])) : new Map();
  return partSizes(screw).filter((z) => nuts.has(z.size)).map((z) => ({ size: z.size, label: z.label, d: nominal(z), P: z.P, s: z.s, e: z.s * 2 / Math.sqrt(3), k: z.k, nut: nuts.get(z.size), washer: washers.get(z.size) || null }));
}

/** 0.16 MW.1117: the size Fasten a hole takes for a hole of this diameter: the largest nominal size (of the series' screw with a nut) that is not larger than it. → the sizesFor row | null. */
export function sizeForHole(series, screw, diameter) {
  const S = SERIES[series];
  if (!S || !(diameter > 0)) return null;
  return sizesFor(series, S.screws.includes(screw) ? screw : S.screws[0]).filter((z) => z.d <= diameter + 1e-3).pop() || null;
}

/** The screw length for a stack. → { length, ok, why? }. x = from under the head to the far face of the clamped parts (+ washers). */
export function pickLength(screw, size, need, { max = Infinity, nutStart = null } = {}) {
  const list = nominalLengths(screw);
  const fits = (l) => {
    const made = makePart(screw, size, { length: screw === 'asme-hex-bolt' ? l / 25.4 : l });
    if (!made.ok) return false;
    return nutStart === null || made.part.dims.l - made.part.dims.b <= nutStart + 1e-9;
  };
  const good = list.filter((l) => l >= need - 1e-9 && l <= max + 1e-9 && fits(l));
  if (good.length) return { length: good[0], ok: true };
  return { length: null, ok: false };
}

/**
 * The plan for a hole. opts: DEFAULTS. → { ok, hole, sizes: [{ size, label, fits }], size, screw, series, grip, items:
 * [{ role: 'washer-head'|'screw'|'washer-nut'|'nut', family, size, length?, h, at }] (at = height along hole.n where the item
 * seats), length, tapped, engagement, layers, notes: [{ key, vars }], blocks: [{ key, vars }] }
 */
export function planStack(asm, builds, world, hole, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const series = SERIES[o.series] ? o.series : 'metric';
  const S = SERIES[series];
  const screw = S.screws.includes(o.screw) ? o.screw : S.screws[0];
  const notes = [], blocks = [];
  const note = (key, vars = {}) => notes.push({ key, vars });
  const block = (key, vars = {}) => blocks.push({ key, vars });
  const base = { ok: false, hole, series, screw, notes, blocks, items: [], sizes: [], size: null, length: null, layers: [] };
  const m = measureStack(asm, builds, world, hole);
  if (m.error) { block(m.error); return base; }
  const layers = m.layers;
  const last = layers[layers.length - 1];
  const tapped = last.tapped ? last.tapped : null;
  const clear = tapped ? layers.slice(0, -1) : layers;
  base.layers = layers;
  if (m.occupied) block('asm.fasten.block.occupied', { name: m.occupied });
  for (const l of layers) {
    if (l.rmin === null) block('asm.fasten.block.no_hole_in', { name: l.name });
    else if (l.blind) block('asm.fasten.block.blind', { name: l.name });
    if (l.uneven) note('asm.fasten.note.uneven', { name: l.name });
    if (l.partial) note('asm.fasten.note.partial', { name: l.name });
  }
  if (m.overlap) note('asm.fasten.note.overlap');
  if (m.gap) note('asm.fasten.note.gap', { name: m.gap.name, mm: r6(+m.gap.mm.toFixed(3)) });
  if (tapped && !clear.length) block('asm.fasten.block.tapped_head', { name: last.name });
  if (tapped && !tapped.fromHead) block('asm.fasten.block.tapped_far', { name: last.name });
  const seat = layers[0].top;
  const under = tapped ? last.top : last.bottom;
  const grip = seat - under;
  const holes = clear.map((l) => l.rmin).filter((r) => r !== null).map((r) => 2 * r);
  const narrow = holes.length ? Math.min(...holes) : null;
  const all = sizesFor(series, screw);
  const sizes = all.map((z) => ({ ...z, fits: (narrow === null || z.d <= narrow + 1e-3) && (!tapped || Math.abs(z.d - tapped.d) < 0.01) }));
  base.sizes = sizes; base.grip = grip; base.narrow = narrow; base.tapped = tapped ? { d: tapped.d, depth: tapped.depth, name: last.name } : null;
  const auto = sizes.filter((z) => z.fits).pop() || null;
  const z = o.size ? sizes.find((q) => q.size === o.size) : auto;
  base.auto = auto?.size || null;
  if (!z) {
    if (tapped) block('asm.fasten.block.no_thread_size', { d: r6(tapped.d) });
    else block('asm.fasten.block.no_size', { d: narrow === null ? 0 : +narrow.toFixed(3), min: +all[0].d.toFixed(3) });
    return base;
  }
  base.size = z.size;
  if (!z.fits) {
    if (tapped && Math.abs(z.d - tapped.d) >= 0.01) block('asm.fasten.block.wrong_thread', { size: z.label, d: r6(tapped.d) });
    else block('asm.fasten.block.too_big', { size: z.label, d: +narrow.toFixed(3) });
  } else if (narrow !== null) note('asm.fasten.note.play', { size: z.label, d: +narrow.toFixed(3), play: +((narrow - z.d) / 2).toFixed(3) });
  const headWasher = !!(o.headWasher && z.washer);
  const nutWasher = !!(o.nutWasher && z.washer && !tapped);
  if (!S.washer && (o.headWasher || o.nutWasher)) note('asm.fasten.note.no_inch_washer');
  else if (!z.washer && (o.headWasher || o.nutWasher)) note('asm.fasten.note.no_washer', { size: z.label });
  const hw = headWasher ? z.washer.h : 0, fw = nutWasher ? z.washer.h : 0;
  if ((headWasher || nutWasher) && narrow !== null && z.washer.d2 <= narrow) note('asm.fasten.note.washer_small', { d2: z.washer.d2, d: +narrow.toFixed(3) });
  if (m.cbore !== null) {
    const across = Math.max(z.e, headWasher ? z.washer.d2 : 0);
    note(across > 2 * m.cbore + 1e-6 ? 'asm.fasten.note.cbore_small' : 'asm.fasten.note.cbore', { d: +(2 * m.cbore).toFixed(3), across: +across.toFixed(3) });
  }
  const past = Number.isFinite(o.past) && o.past >= 0 && o.past <= 50 ? o.past : DEFAULTS.past;
  const engage = Number.isFinite(o.engage) && o.engage > 0 && o.engage <= 10 ? o.engage : DEFAULTS.engage;
  const partly = screw === 'iso4014';
  let got, need, engagement = null;
  if (tapped) {
    const x = grip + hw;                                    // from under the head to the tapped face
    const want = Math.min(engage * z.d, tapped.depth);
    need = x + want;
    const max = x + tapped.depth;
    const nutStart = partly ? x : null;
    got = o.length ? { length: o.length, ok: true } : pickLength(screw, z.size, need, { max, nutStart });
    if (!got.ok) {   // no listed length reaches the engagement asked without bottoming: the longest that does not bottom
      const below = nominalLengths(screw).filter((l) => l > x + 1e-9 && l <= max + 1e-9 && pickLength(screw, z.size, l, { max: l, nutStart }).ok).pop();
      if (below) got = { length: below, ok: true };
    }
    if (got.ok) {
      engagement = Math.min(got.length - x, tapped.depth);
      if (got.length - x > tapped.depth + 1e-6) note('asm.fasten.note.bottoms', { mm: +(got.length - x - tapped.depth).toFixed(3) });
      if (got.length <= x) block('asm.fasten.block.too_short');
      else if (engagement < want - 1e-6) note('asm.fasten.note.short_engage', { mm: +engagement.toFixed(3), want: +want.toFixed(3) });
      else note('asm.fasten.note.engage', { mm: +engagement.toFixed(3), name: last.name });
    }
  } else {
    const x = grip + hw + fw;                               // from under the head to where the nut sits
    need = x + z.nut.m + past * z.P;
    const nutStart = partly ? x : null;
    got = o.length ? { length: o.length, ok: true } : pickLength(screw, z.size, need, { nutStart });
    if (got.ok) {
      const stick = got.length - x - z.nut.m;
      if (stick < -1e-6) block('asm.fasten.block.too_short');
      else {
        note('asm.fasten.note.past', { mm: +stick.toFixed(3), pitches: +(stick / z.P).toFixed(1) });
        if (stick < past * z.P - 1e-6) note('asm.fasten.note.less_past', { want: past });
      }
    }
  }
  if (!got.ok) { block(partly ? 'asm.fasten.block.no_length_partly' : 'asm.fasten.block.no_length', { need: +need.toFixed(3) }); return base; }
  const made = makePart(screw, z.size, { length: screw === 'asme-hex-bolt' ? got.length / 25.4 : got.length });
  if (!made.ok) { block('asm.fasten.block.bad_length', { length: got.length }); return base; }
  if (partly && made.part.dims.l - made.part.dims.b > grip + hw + fw + 1e-6) note('asm.fasten.note.unthreaded');
  base.length = got.length; base.need = need; base.engagement = engagement;
  const items = base.items;
  if (headWasher) items.push({ role: 'washer-head', family: S.washer, size: z.washer.size, h: z.washer.h, at: seat });
  items.push({ role: 'screw', family: screw, size: z.size, length: got.length, h: z.k, at: seat + hw });
  if (!tapped) {
    if (nutWasher) items.push({ role: 'washer-nut', family: S.washer, size: z.washer.size, h: z.washer.h, at: under });
    items.push({ role: 'nut', family: S.nut, size: z.size, h: z.nut.m, at: under - fw });
  }
  if (o.thread) {   // 0.14 MW.217: the screw and the nut with a modeled thread (washers have none)
    if (!goodClearance(o.clearance)) block('asm.fasten.block.clearance', { max: MAX_CLEARANCE });
    else for (const it of items) if (it.role === 'screw' || it.role === 'nut') { it.thread = 'modelled'; it.clearance = o.clearance; }
    if (tapped) note('asm.fasten.note.thread_tapped');
  }
  for (const it of items) it.name = makePart(it.family, it.size, it.length ? { length: it.family === 'asme-hex-bolt' ? it.length / 25.4 : it.length } : {}).part.designation;
  base.ok = !blocks.length;
  return base;
}

// ---------------------------------------------------------------- the parts

/** The part for one item of a plan: the standard-part template at that size (and, for the screw, that length), marked stdPart. */
export function stackPart(item) {
  if (item.thread === 'modelled') {   // 0.14 MW.217: the template makes the whole part at this length, thread and lead-ins
    const m = makeTemplate(item.family, item.size, { thread: 'modelled', clearance: item.clearance, length: item.length });
    m.name = t('std.thread.name', { name: item.name });
    return m;
  }
  const part = makeTemplate(item.family, item.size);
  if (item.length) {
    const v = part.params.vars.find((x) => x.name === 'l');
    v.expr = String(Number(item.length.toFixed(4)));
    delete part.configs;   // the template's rows are its default lengths; this part is one length
    const res = applyPartParams(part);
    if (res && res.ok === false) throw new Error('The screw does not solve at ' + item.length);   // i18n-ignore (developer message)
  }
  // a metric screw carries its cosmetic thread (a Thread feature on the shank, threads.js), so a clash check reads a screw in a
  // tapped hole as a threaded fit; the inch screws have none (the thread tables here are metric)
  if (item.family === 'iso4017' || item.family === 'iso4014') {
    const shankSketch = part.features[2], shank = part.features[3];
    const circle = shankSketch.sketch.entities.find((e) => e.type === 'circle');
    const dims = makePart(item.family, item.size, { length: item.length }).part.dims;
    P.addFeature(part, 'thread', { faces: [{ name: shank.id + '.side:' + circle.id }], form: 'iso', size: item.size, length: item.family === 'iso4014' ? dims.b : null, flip: false, modelled: false, clearance: 0.1, hand: 'right' });   // i18n-ignore: a face name (identifier)
  }
  part.name = item.name;
  part.stdPart = { family: item.family, size: item.size, ...(item.length ? { length: item.length } : {}) };
  return part;
}

/** The mate end on a placed part's flat face at the point P (world) whose outward normal is dir (world), centred on P. */
export function faceEnd(asm, builds, world, instId, Pw, dirW) {
  const inst = asm.instances.find((i) => i.id === instId);
  const build = builds.get(inst.part), part = asm.parts[inst.part].part;
  const inv = A.rigidInverse(world.get(instId));
  const p = V.applyMat(inv, Pw).map(r6), n = V.norm(V.applyDir(inv, dirW)).map((c) => (Math.abs(c) < 1e-12 ? 0 : c));
  const flats = (build.faces || []).filter((f) => f.type === 'plane' && f.n && V.dot(f.n, n) > 1 - 1e-6 && Math.abs(V.dot(V.sub(f.o, p), n)) < CONTACT * 5)
    .sort((a, b) => V.len(V.sub(a.at, p)) - V.len(V.sub(b.at, p)));
  let plane = { kind: 'fixed', o: [...p], n: [...n] };
  for (const f of flats) {
    if (!f.name) continue;
    const ref = refForName(f.name);
    if (ref.face === 'named') continue;   // the mesh kernel cannot find a named face again
    const fr = planeFrame(ref, build, part);
    if (fr && V.dot(fr.n, n) > 1 - 1e-6 && Math.abs(V.dot(V.sub(fr.o, p), n)) < CONTACT * 5) { plane = ref; break; }
  }
  const end = { inst: instId, plane };
  const axis = A.axesOf(build, part).find((a) => {
    const c = V.dot(V.norm(a.d), n);
    if (Math.abs(c) < 1 - 1e-6) return false;
    const w = V.sub(p, a.o);
    return V.len(V.sub(w, V.mul(a.d, V.dot(w, a.d) / V.dot(a.d, a.d)))) < 1e-3;
  });
  if (axis) end.axis = { feature: axis.feature, ...(axis.index !== undefined ? { index: axis.index } : {}) };
  else end.at = [...p];
  return end;
}

/** The world matrix of a standard part whose own +Y runs along n with its origin at `at`. */
export function alongY(n, at) {
  const x = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, V.cross([1, 0, 0], n)) : V.cross(n, [0, 0, 1]));
  return V.basisMatrix(x, n, V.cross(x, n), at);
}
const flatEnd = (inst, y, up) => ({ inst, plane: { kind: 'fixed', o: [0, y, 0], n: [0, up ? 1 : -1, 0] } });

/** The part definition of the assembly that is this standard part already, or null. */
function samePart(asm, part) {
  const key = JSON.stringify(part.stdPart);
  return Object.entries(asm.parts).find(([, p]) => JSON.stringify(p.part.stdPart || null) === key && p.name === part.name)?.[0] || null;
}

/**
 * Two modeled threads are helices: a nut fits the screw only when it is turned to its place along it, one turn to a pitch
 * from the screw's tip (both threads start the same way round their own axis; stdparts.js). The nut is turned about the
 * screw's axis by that angle: the angle of the rigid joint that holds it, or its own place when no joint reaches it.
 */
function turnNut(asm, builds, nut, screw, joint) {
  const b = new Map(builds);   // the new parts are not built yet: their joint ends are fixed planes, which need no geometry
  for (const x of [nut, screw]) if (!b.has(x.inst.part)) b.set(x.inst.part, { results: new Map(), candidates: new Map() });
  for (const i of asm.instances) if (!b.has(i.part)) b.set(i.part, { results: new Map(), candidates: new Map() });
  const P0 = makePart(screw.item.family, screw.item.size, { length: screw.item.family === 'asme-hex-bolt' ? screw.item.length / 25.4 : screw.item.length }).part.dims.P;
  const where = () => A.placeAll(asm, b, { solve: false }).world;
  const off = (w) => {   // how far (degrees, about the screw's axis) the nut still has to turn
    const S = w.get(screw.inst.id), N = w.get(nut.inst.id);
    const axis = V.norm(V.applyDir(S, [0, 1, 0]));
    const along = V.dot(V.sub(V.applyMat(N, [0, 0, 0]), V.applyMat(S, [0, -screw.item.length, 0])), axis);
    const turn = 360 * (along / P0 - Math.floor(along / P0));
    const want = V.applyDir(V.rotationAbout([0, 0, 0], axis, turn), V.norm(V.applyDir(S, [1, 0, 0])));
    const have = V.norm(V.applyDir(N, [1, 0, 0]));
    return { axis, o: V.applyMat(N, [0, 0, 0]), deg: Math.atan2(V.dot(V.cross(have, want), axis), V.dot(have, want)) * 180 / Math.PI };
  };
  const first = off(where());
  if (Math.abs(first.deg) < 1e-7) return;
  for (const sign of [1, -1]) {   // which way the joint counts depends on the face it hangs from
    joint.angle = +((((sign * first.deg) % 360) + 360) % 360).toFixed(9);
    if (Math.abs(off(where()).deg) < 1e-5) return;
  }
  joint.angle = 0;   // no joint reaches the nut from the grounded part: turn it where it stands
  nut.inst.place = V.matMul(V.rotationAbout(first.o, first.axis, first.deg), nut.inst.place);
}

/**
 * Put a plan's parts into the assembly: plain parts (no sub-assembly), copies of one size sharing one part, held by rigid
 * joints: the washer on the seat, the screw on the washer, the far washer on the far face, the nut on the washer. `plan` must
 * be ok. → { instances, joints }
 */
export function placeStack(asm, builds, world, plan) {
  if (!plan.ok) throw new Error('The plan is not complete.');   // i18n-ignore (developer message: the page offers only a complete plan)
  const { o, n } = plan.hole;
  const at = (s) => V.add(o, V.mul(n, s));
  const made = {}, instances = [], joints = [];
  for (const item of plan.items) {
    const part = stackPart(item);
    const pid = samePart(asm, part);
    // where the part's own origin goes: its underside seat for a head-side part, below the face it touches for the far side
    const far = item.role === 'washer-nut' || item.role === 'nut';
    const place = alongY(n, at(far ? item.at - item.h : item.at));
    const inst = A.insertPart(asm, pid ? null : part, { pid, place });
    if (!pid) {
      const rec = asm.parts[inst.part];
      rec.number = item.name.slice(0, 40);
      rec.material = { name: 'Steel', density: 7.85 };   // i18n-ignore: a material name stored in the file (stdparts.js)
    }
    made[item.role] = { inst, item };
    instances.push(inst);
  }
  const first = plan.layers[0], last = plan.layers[plan.layers.length - 1];
  const join = (a, b) => { const j = A.addJoint(asm, 'rigid', a, b); joints.push(j); return j; };
  const { 'washer-head': wh, screw: sc, 'washer-nut': wn, nut } = made;
  const seatEnd = faceEnd(asm, builds, world, first.inst, at(first.top), n);
  if (wh) { join(seatEnd, flatEnd(wh.inst.id, 0, false)); join(flatEnd(wh.inst.id, wh.item.h, true), flatEnd(sc.inst.id, 0, false)); }
  else join(seatEnd, flatEnd(sc.inst.id, 0, false));
  if (nut) {
    const farEnd = faceEnd(asm, builds, world, last.inst, at(last.bottom), V.mul(n, -1));
    let held;
    if (wn) { join(farEnd, flatEnd(wn.inst.id, wn.item.h, true)); held = join(flatEnd(wn.inst.id, 0, false), flatEnd(nut.inst.id, nut.item.h, true)); }
    else held = join(farEnd, flatEnd(nut.inst.id, nut.item.h, true));
    if (nut.item.thread && sc.item.thread) turnNut(asm, builds, nut, sc, held);
  }
  return { instances, joints };
}
