/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-stacks.js — 0.15 MW.747: every set of holes lined up through two or more parts of an assembly (DOM-free; Node-tested in
 * test-asm-fasteners.mjs). Mesh kernel: it reads the built parts' round surfaces (asm-holeset.js holesOf) and facets.
 *
 *   findStacks(asm, builds, world) → { stacks: [stack], unchecked: [{ pid, name, count, why: 'mesh' | 'not_built' }] }
 *   stack = { key, off (mm the axes miss by; 0 = in line), grip (mm), state: 'fastened' | 'hardware' | 'open', fasteners: [name],
 *             parts: [{ inst, name, d (hole, mm), cbore (mm) | null, tapped (thread size, mm) | null }]  (head side first),
 *             walls: [{ inst, o, n, r, bottom, top }] (world; the lines to draw), hole (what Fasten takes) }
 *
 * A stack is a run: holes on one line whose parts touch there (within CONTACT), measured on a ring just outside each hole's edge,
 * as Fasten a hole measures it, so a counterbore seats the head on its floor and a gap ends the run. Holes whose axes are
 * parallel but miss by up to NEAR mm are listed with the distance. A part that is a mesh without round surfaces is not checked:
 * its own holes are facets, and no hole can be told from them.
 */
import * as V from './vec.js';
import { holesOf } from './asm-holeset.js';
import { CONTACT, seatedOn, threadsOnLine, roundsOf } from './fastener-stack.js';
import { findFasteners, MAYBE } from './asm-fasteners.js';
import { outSet } from './asm-out.js';

export const NEAR = 1;            // mm: axes missing by up to this are listed, with the distance
export const WASHER_OD = 3.2;     // a part only shaped like a washer or nut is one when it is this × the screw's diameter or less
const PARALLEL = 1 - 1e-6;
const r6 = (v) => { const x = Math.round(v * 1e6) / 1e6; return x === 0 ? 0 : x; };

/** A line in its one form: the direction's first real component positive, the point the one nearest the world's origin. */
function lineOf(o, d) {
  let n = V.norm(d);
  if (n.find((x) => Math.abs(x) > 1e-6) < 0) n = V.mul(n, -1);
  return { o: V.sub(o, V.mul(n, V.dot(o, n))), d: n };
}
const miss = (a, b) => { const w = V.sub(b.o, a.o); return V.len(V.sub(w, V.mul(a.d, V.dot(w, a.d)))); };

/** Mesh geometry that carries no round surfaces: an STL, OBJ or 3MF import (a STEP import keeps its surfaces). */
export const isMeshOnly = (part) => !!part?.features?.some((f) => f.type === 'import' && !f.suppressed && f.mesh && !f.mesh.s);

/** The line a placed fastener stands on and how far it reaches along it: { line, r (widest), lo, hi } or null. */
function fastenerAxis(part, build, W) {
  const rounds = roundsOf(build), round = rounds[0];
  const shafts = rounds.filter((q) => !q.inner).map((q) => q.r);
  let line;
  if (round) line = lineOf(V.applyMat(W, round.o), V.applyDir(W, round.d));
  else if (part.part?.stdPart) line = lineOf(V.applyMat(W, [0, 0, 0]), V.applyDir(W, [0, 1, 0]));   // standard parts stand along their Y
  else return null;
  const P = build.mesh.positions;
  let lo = Infinity, hi = -Infinity, r = 0;
  for (let i = 0; i < P.length; i += 3) {
    const w = V.sub(V.applyMat(W, [P[i], P[i + 1], P[i + 2]]), line.o), h = V.dot(w, line.d);
    lo = Math.min(lo, h); hi = Math.max(hi, h); r = Math.max(r, V.len(V.sub(w, V.mul(line.d, h))));
  }
  return { line, r, lo, hi, shank: shafts.length ? Math.min(...shafts) : r };
}

/** The placed fasteners (marked, standard, or shaped like one) and the placements that are therefore not holed parts. */
function fastenersOf(asm, builds, world, placed) {
  const rows = new Map(findFasteners(asm, builds).filter((r) => r.mark || r.known || r.sure >= MAYBE).map((r) => [r.pid, r]));
  const list = [];
  for (const i of placed) {
    const row = rows.get(i.part), b = builds.get(i.part), W = world.get(i.id);
    if (!row || !b?.mesh || !W) continue;
    const at = fastenerAxis(asm.parts[i.part], b, W);
    if (at) list.push({ inst: i.id, name: i.name, kind: row.kind, sureOfIt: !!(row.mark || row.known), ...at });
  }
  const screws = list.filter((f) => f.kind === 'screw');
  const hardware = new Set();
  for (const f of list) {
    // a ring or a hexagon that is only shaped like hardware is a clamped part unless a screw of its size goes through it
    if (f.sureOfIt || f.kind === 'screw' || screws.some((s) => Math.abs(V.dot(s.line.d, f.line.d)) > PARALLEL && miss(s.line, f.line) <= NEAR
      && s.hi > f.lo - CONTACT && s.lo < f.hi + CONTACT && f.r <= WASHER_OD * s.shank)) hardware.add(f.inst);
  }
  return { list: list.filter((f) => hardware.has(f.inst)), hardware };
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const materialCache = new WeakMap();
/** Where a part's material starts and ends round one of its holes: two points on the axis (part coordinates). It depends on the
 *  part's shape alone, so it is worked out once for each built part and hole, whatever is placed or moved. */
function materialOf(build, h) {
  let had = materialCache.get(build);
  if (!had) materialCache.set(build, (had = new Map()));
  let got = had.get(h);
  if (got) return got;
  const line = lineOf(h.o, h.d), r = h.radii[0];
  const [t0, t1] = [h.tops[1], h.tops['-1']].map((p) => V.dot(V.sub(p, line.o), line.d)).sort((a, b) => a - b);
  const run = seatedOn(build, IDENTITY, line.o, line.d, r + Math.min(0.4, 0.08 * r))
    .map((q) => ({ q, over: Math.min(q.top, t1) - Math.max(q.bottom, t0) })).filter((x) => x.over > -CONTACT).sort((a, b) => b.over - a.over)[0]?.q;
  got = [run ? run.bottom : t0, run ? run.top : t1].map((s) => V.add(line.o, V.mul(line.d, s)));
  had.set(h, got);
  return got;
}

/** One entry per hole of every placed part: its line and the run of the part's material round it. */
function holeEntries(asm, builds, world, placed) {
  const out = [];
  for (const inst of placed) {
    const b = builds.get(inst.part), W = world.get(inst.id);
    if (!b?.mesh || !W) continue;
    for (const h of holesOf(b)) {
      const line = lineOf(V.applyMat(W, h.o), V.applyDir(W, h.d));
      const r = h.radii[0];
      const [bottom, top] = materialOf(b, h).map((p) => V.dot(V.sub(V.applyMat(W, p), line.o), line.d)).sort((a, c) => a - c);
      const th = threadsOnLine(b, W, line.o, line.d).find((z) => z.top <= top + CONTACT * 5 && z.top >= bottom - CONTACT * 5);
      out.push({ inst: inst.id, name: inst.name, line, r, wide: h.radii[h.radii.length - 1], bottom, top, tapped: th ? th.d : null });
    }
  }
  return out;
}

/** Holes on one line (or nearly), then split where the material does not touch. */
function runsOf(entries) {
  const lines = [];
  for (const e of entries) {
    let g = lines.find((q) => Math.abs(V.dot(q.line.d, e.line.d)) > PARALLEL && miss(q.line, e.line) <= NEAR + 1e-6);
    if (!g) lines.push((g = { line: e.line, list: [] }));
    g.list.push(e);
  }
  const runs = [];
  for (const g of lines) {
    // heights along the group's own line (each entry's are along its own, and the two points differ by a shift along it)
    const list = g.list.map((e) => ({ ...e, lo: e.bottom, hi: e.top })).sort((a, b) => a.lo - b.lo || a.hi - b.hi);
    let run = null;
    for (const e of list) {
      if (run && e.lo <= run.hi + CONTACT) { run.list.push(e); run.hi = Math.max(run.hi, e.hi); } else runs.push((run = { line: g.line, lo: e.lo, hi: e.hi, list: [e] }));
    }
  }
  return runs.filter((r) => new Set(r.list.map((e) => e.inst)).size > 1);
}

function stackOf(run, fasteners) {
  const { line, lo, hi } = run;
  const atTop = run.list.filter((e) => e.hi >= hi - CONTACT), atBottom = run.list.filter((e) => e.lo <= lo + CONTACT);
  // the head goes opposite a tapped hole, else on the counterbored side, else on the side the line's direction points to
  const tappedTop = atTop.some((e) => e.tapped), tappedBottom = atBottom.some((e) => e.tapped);
  const bored = (list) => list.some((e) => e.wide > e.r + 1e-4);
  const up = tappedTop !== tappedBottom ? tappedBottom : !(bored(atBottom) && !bored(atTop));
  const list = [...run.list].sort((a, b) => (up ? b.hi - a.hi || b.lo - a.lo : a.lo - b.lo || a.hi - b.hi));
  const head = list[0], tail = list[list.length - 1];
  const off = Math.max(0, ...run.list.map((a) => Math.max(...run.list.map((b) => miss(a.line, b.line)))));
  const clear = tail.tapped && list.length > 1 ? (up ? hi - tail.hi : tail.lo - lo) : hi - lo;
  // the hardware on this line that reaches the run, directly or through hardware that does (a nut behind its washer)
  const near = fasteners.filter((f) => Math.abs(V.dot(f.line.d, line.d)) > PARALLEL && miss(line, f.line) <= NEAR + 1e-6);
  const on = [];
  for (let from = lo, to = hi, more = true; more;) {
    more = false;
    for (const f of near) {
      if (on.includes(f) || !(f.hi > from - CONTACT * 5 && f.lo < to + CONTACT * 5)) continue;
      on.push(f); from = Math.min(from, f.lo); to = Math.max(to, f.hi); more = true;
    }
  }
  on.sort((a, b) => fasteners.indexOf(a) - fasteners.indexOf(b));
  const n = up ? head.line.d : V.mul(head.line.d, -1);
  return {
    key: list.map((e) => e.inst).join('+') + '@' + line.o.map((v) => v.toFixed(2)).join(','),
    off: off <= CONTACT ? 0 : r6(off),
    grip: r6(clear),
    state: on.some((f) => f.kind === 'screw') ? 'fastened' : on.length ? 'hardware' : 'open',
    fasteners: on.map((f) => f.name),
    parts: list.map((e) => ({ inst: e.inst, name: e.name, d: r6(2 * e.r), cbore: e.wide > e.r + 1e-4 ? r6(2 * e.wide) : null, tapped: e.tapped })),
    walls: list.map((e) => ({ inst: e.inst, o: e.line.o, n: e.line.d, r: e.r, bottom: e.bottom, top: e.top })),
    hole: { inst: head.inst, o: V.add(head.line.o, V.mul(head.line.d, up ? head.top : head.bottom)), n, r: head.r, s: -CONTACT * 2 },
  };
}

export function findStacks(asm, builds, world) {
  const gone = outSet(asm);
  const placed = (asm?.instances || []).filter((i) => !gone.has(i.id));
  const { list: fasteners, hardware } = fastenersOf(asm, builds, world, placed);
  const holed = placed.filter((i) => !hardware.has(i.id));
  const unchecked = new Map();
  for (const i of holed) {
    const why = !builds.get(i.part)?.mesh || !world.get(i.id) ? 'not_built' : isMeshOnly(asm.parts[i.part]?.part) ? 'mesh' : null;
    if (!why) continue;
    const had = unchecked.get(i.part);
    if (had) had.count++; else unchecked.set(i.part, { pid: i.part, name: asm.parts[i.part].name, count: 1, why });
  }
  const stacks = runsOf(holeEntries(asm, builds, world, holed)).map((r) => stackOf(r, fasteners));
  stacks.sort((a, b) => a.parts.map((p) => p.name).join().localeCompare(b.parts.map((p) => p.name).join(), 'en', { numeric: true })
    || a.hole.o[0] - b.hole.o[0] || a.hole.o[1] - b.hole.o[1] || a.hole.o[2] - b.hole.o[2]);
  return { stacks, unchecked: [...unchecked.values()] };
}
