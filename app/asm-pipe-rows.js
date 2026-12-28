/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-pipe-rows.js (0.16): what the parts list says about a part with Pipe features. DOM-free, no kernel.
 *
 *   pipesOf(part, build) → [{ d, wall, length (mm, center line), bends }] for each Pipe that adds material. The Pipe's own
 *                          result where the build has one; else (an assembly's parts are built on the mesh engine, which does not
 *                          build a Pipe) the center line worked out again from the part's sketches with pipe-path(3).js. A path
 *                          along model edges or a Surfaces curve needs the exact engine: such a Pipe is not listed.
 *   pipeFields(part, build, asm) → {} or { kind: 'pipe', size, length (mm, one copy), lengthText (in the assembly's unit),
 *                          bends, pipes, tubes }
 *   listable(part, build)  has a mesh, or is a pipe the list can still name
 *   sizeText(tube, asm)    outside diameter x wall in the assembly's unit
 *   pipeLength(mm, asm)    a length, in the assembly's unit
 *   pipeTotals(rows, asm)  → [{ size, length (mm over all copies) }] one for each pipe size, smallest diameter first
 *
 * The length is along the center line as the Pipe was drawn: what later features cut off is not taken away.
 */
import * as PU from './part-units.js';
import * as V from './vec.js';
import * as SPL from './sketch-spline.js';
import { curveBS, pointXY } from './sketch.js';
import { pathSegments } from './sketch3d.js';
import { pipeLine } from './pipe-path.js';
import { pipeLine3, crossCheck } from './pipe-path3.js';
import { t } from './i18n.js';

const num = (v) => String(+v.toFixed(3));
const unitOf = (asm) => (asm?.sizeUnits && asm.sizeUnits.unit !== 'mm' ? asm.sizeUnits : null);

// ---------------------------------------------------------------- the path, from the sketches (as krn-build.js reads it)
const PI = Math.PI, TAU = 2 * PI;
const wrap = (x) => x - TAU * Math.floor(x / TAU);
const turnAbout = (v, n, ang) => V.add(V.add(V.mul(v, Math.cos(ang)), V.mul(V.cross(n, v), Math.sin(ang))), V.mul(n, V.dot(n, v) * (1 - Math.cos(ang))));
const arc = (c, n, a, b) => {
  const va = V.sub(a, c), vb = V.sub(b, c), u = V.norm(n);
  return { kind: 'arc', a, b, c, r: V.len(va), n: u, sweep: wrap(Math.atan2(V.dot(V.cross(va, vb), u), V.dot(va, vb))) || TAU };
};
const circleHalves = (c, n, a) => { const m = V.add(c, V.sub(c, a)); return [arc(c, n, a, m), arc(c, n, m, a)]; };
const curve = (bs, frame) => { const [lo, hi] = SPL.domain(bs), W = (q) => V.toWorld(frame, q[0], q[1]); return { kind: 'curve', bs, frame, a: W(SPL.pointAt(bs, lo)), b: W(SPL.pointAt(bs, hi)) }; };
const flip = (s) => (s.kind === 'line' ? { kind: 'line', a: s.b, b: s.a } : s.kind === 'arc' ? { ...s, a: s.b, b: s.a, n: V.mul(s.n, -1) } : { ...s, a: s.b, b: s.a, bs: SPL.reverse(s.bs) });

/** The path's pieces in order, or null when this module cannot read the path (or it branches or has a gap). */
function pathOf(part, build, items) {
  const raw = [];
  let space = false;
  for (const it of items) {
    if (it.edge || typeof it.curve === 'string') return null;
    const f = part.features.find((x) => x.id === it.sketch);
    if (!f) return null;
    if (f.type === 'sketch3d') {
      space = true;
      for (const s of pathSegments(build.results.get(f.id)?.sketch3d || f.sketch3d, it.entities || null)) raw.push({ kind: 'line', a: s.a, b: s.b });
      continue;
    }
    const frame = build.frames?.get(f.id), sk = f.sketch;
    if (f.type !== 'sketch' || !frame) return null;
    const want = it.entities ? new Set(it.entities) : null, W = (q) => V.toWorld(frame, q[0], q[1]);
    for (const e of sk.entities) {
      if (want ? !want.has(e.id) : e.construction || e.type === 'point') continue;
      if (e.type === 'line') raw.push({ kind: 'line', a: W(pointXY(sk, e.p1)), b: W(pointXY(sk, e.p2)) });
      else if (e.type === 'arc') raw.push(arc(W(pointXY(sk, e.c)), frame.n, W(pointXY(sk, e.s)), W(pointXY(sk, e.e))));
      else if (e.type === 'circle') { const c = pointXY(sk, e.c); raw.push(...circleHalves(W(c), frame.n, W([c[0] + e.r, c[1]]))); }
      else if (e.type === 'spline' || e.type === 'ellipse' || e.type === 'conic') {
        const bs = curveBS(sk, e), [lo, hi] = SPL.domain(bs), closed = (e.type === 'spline' && !!e.closed) || (e.type === 'ellipse' && !e.s) || !!bs.periodic;
        if (closed) { const mid = (lo + hi) / 2; raw.push(curve(SPL.segment(bs, lo, mid), frame), curve(SPL.segment(bs, mid, hi), frame)); }
        else raw.push(curve(SPL.segment(bs, lo, hi), frame));
      }
    }
  }
  if (!raw.length) return null;
  const sc = Math.max(1, ...raw.flatMap((s) => [V.len(s.a), V.len(s.b)])), tol = 1e-6 * sc, same = (p, q) => V.len(V.sub(p, q)) <= tol;
  const degree = (p) => raw.reduce((k, s) => k + (same(s.a, p) ? 1 : 0) + (same(s.b, p) ? 1 : 0), 0);
  if (raw.some((s) => degree(s.a) > 2 || degree(s.b) > 2)) return null;
  const free = [];
  raw.forEach((s, i) => { if (degree(s.a) === 1) free.push([i, false]); if (degree(s.b) === 1) free.push([i, true]); });
  const [first, rev] = free.length ? free[0] : [0, false];
  const order = [rev ? flip(raw[first]) : raw[first]], used = new Set([first]);
  while (order.length < raw.length) {
    const tip = order[order.length - 1].b, k = raw.findIndex((s, i) => !used.has(i) && (same(s.a, tip) || same(s.b, tip)));
    if (k < 0) return null;
    used.add(k); order.push(same(raw[k].a, tip) ? raw[k] : flip(raw[k]));
  }
  return { pieces: order, closed: !free.length, space, sc };
}

/** → { length, bends: n } of the center line, or null when the Pipe would not build (corner does not fit, unread path …). */
export function workedOut(part, build, f) {
  try {
    const path = pathOf(part, build, f.path);
    if (!path) return null;
    const { pieces, closed, space, sc } = path, opts = { d: f.d, bend: f.bend || 0 };
    // one plane, open, lines and arcs only: the planar rules (they alone allow a mitered corner)
    let n = null;
    if (!space && !closed && pieces.every((s) => s.kind !== 'curve')) {
      for (const s of pieces) if (s.kind === 'arc' && !n) n = s.n;
      for (let i = 0; i + 1 < pieces.length && !n; i++) { const c = V.cross(V.sub(pieces[i].b, pieces[i].a), V.sub(pieces[i + 1].b, pieces[i + 1].a)); if (V.len(c) > 1e-9 * sc * sc) n = V.norm(c); }
      const flat = !n || pieces.every((s) => [s.a, s.b, s.c].filter(Boolean).every((p) => Math.abs(V.dot(V.sub(p, pieces[0].a), n)) <= 1e-7 * sc));
      if (flat) {
        const line = pipeLine(pieces.map((s) => (s.kind === 'line' ? s : { kind: 'arc', a: s.a, b: s.b, c: s.c, r: s.r, ccw: !n || V.dot(s.n, n) > 0 })), n || [0, 0, 1], opts);
        return line.error ? null : { length: line.length, bends: line.bends.length };
      }
    }
    const line = pipeLine3(pieces, { ...opts, closed });
    return line.error || crossCheck(line.segs, f.d, closed) ? null : { length: line.length, bends: line.bends.length };
  } catch { return null; }   // a sketch this cannot read: the part stays an ordinary part
}

const cache = new WeakMap();   // a build → its pipes worked out (the list is drawn often)
export function pipesOf(part, build) {
  const out = [];
  if (!build?.results) return out;
  for (const f of part?.features || []) {
    if (f.type !== 'pipe' || f.op === 'cut' || !(f.d > 0) || (f.wall || 0) >= f.d / 2) continue;
    const r = build.results.get(f.id);
    if (!r || r.status === 'suppressed' || r.status === 'rolled') continue;   // 'skipped' is what the mesh engine says of every Pipe
    let got = r.status === 'ok' && r.pipe ? { length: r.pipe.length, bends: r.pipe.bends.length } : null;
    if (!got) {
      let mine = cache.get(build);
      if (!mine) cache.set(build, mine = new Map());
      if (!mine.has(f.id)) mine.set(f.id, workedOut(part, build, f));
      got = mine.get(f.id);
    }
    if (got && Number.isFinite(got.length)) out.push({ d: f.d, wall: f.wall || 0, ...got });
  }
  return out;
}

/** Is a part's build enough to list and draw the assembly? A solid, or pipes (a pipe-only part has no mesh on the mesh engine). */
export const listable = (part, build) => !!build?.mesh || pipesOf(part, build).length > 0;

export const pipeLength = (mm, asm) => { const u = unitOf(asm); return u ? PU.label(mm, u) : num(mm) + ' mm'; };

export function sizeText({ d, wall }, asm) {
  const u = unitOf(asm), one = (v) => (u ? String(PU.show(v, 'length', u)) : num(v));
  const mark = u ? PU.label(d, u).slice(one(d).length) : ' mm';
  return (wall > 0 ? one(d) + ' x ' + one(wall) : t('pipelist.solid', { d: one(d) })) + mark;
}

export function pipeFields(part, build, asm) {
  const tubes = pipesOf(part, build);
  if (!tubes.length) return {};
  const length = tubes.reduce((s, x) => s + x.length, 0);
  return { kind: 'pipe', size: [...new Set(tubes.map((x) => sizeText(x, asm)))].join(', '), length, lengthText: pipeLength(length, asm), bends: tubes.reduce((s, x) => s + x.bends, 0), pipes: tubes.length, tubes };
}

export function pipeTotals(rows, asm) {
  const by = new Map();
  for (const r of rows) for (const x of r.tubes || []) {
    const size = sizeText(x, asm), have = by.get(size) || { size, d: x.d, wall: x.wall, length: 0 };
    have.length += x.length * r.qty; by.set(size, have);
  }
  return [...by.values()].sort((a, b) => a.d - b.d || a.wall - b.wall).map(({ size, length }) => ({ size, length }));
}
