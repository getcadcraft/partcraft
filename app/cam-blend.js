/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-blend.js — the Blend finishing operation (DOM-free): passes that turn gradually from the shape of one line of edges into the
 * shape of another, with lines in between to steer them.
 *
 *   gatherLines(pieces, prefs)          picked edges → lines (each a run of edges joined end to end), in the order to blend them
 *   blendPasses(lines, {stepover, along}) the passes in the plan (XY, mm)
 *   opBlend(op, ctx, P)                 the passes dropped onto the model (cam-finish.js), registered in cam-paths.js
 *
 * Method. Every line is read by the share f (0…1) of its own length in the plan. Lines are turned to run the same way (a closed
 * line is also started next to the start of the line before it); a line's Reverse tick turns it back. Between two neighboring lines
 * A and B a pass is (1 − k/n)·A(f) + (k/n)·B(f), with n the widest |B(f) − A(f)| over the stepover, rounded up: so every picked
 * line is itself a pass, and no point of a pass is farther from the same share of the next one than the stepover. Across, the passes
 * run from the first line to the last through the lines in between, one for each share f, spaced by the longest line.
 */
import { Dropper, cutLine, finishHeights, emitRuns, simplify } from './cam-finish.js';
import { edgePoints, chain } from './flow-curve.js';
import { t } from './i18n.js';

export const BLEND_MAX = { passes: 2000, points: 400000, lines: 200 };
const hyp = Math.hypot;
const flat = (p, q) => hyp(q[0] - p[0], q[1] - p[1]);

/** The points of an edge record ({type, a, b, at, circ?, pts?}) from a to b, or null when it has no shape to follow. */
export function edgePath(e) {
  const p = edgePoints(e);
  if (p) return p.map((q) => [q[0], q[1], q[2]]);
  return null;
}

/**
 * Picked edges → lines. pieces = [{i (edge index), pts}] in pick order; prefs = [{i (an edge of the line), rev}] the order and the
 * reverse ticks kept in the file. → [{pts, closed, rev, edges [i], length, error: null | 'branch'}], lines named by prefs first
 * (in that order), the others after them in pick order.
 */
export function gatherLines(pieces, prefs = []) {
  const n = pieces.length;
  const size = Math.max(1, ...pieces.flatMap((p) => p.pts.map((q) => hyp(q[0], q[1], q[2]))));
  const tol = 1e-6 * size + 1e-6;
  const up = pieces.map((_, i) => i);
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const ends = pieces.map((p) => [p.pts[0], p.pts[p.pts.length - 1]]);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (ends[i].some((a) => ends[j].some((b) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= tol))) up[root(j)] = root(i);
  }
  const groups = new Map();
  for (let i = 0; i < n; i++) { const r = root(i); (groups.get(r) || groups.set(r, []).get(r)).push(pieces[i]); }
  const lines = [...groups.values()].map((list) => {
    const c = chain(list.map((p) => ({ pts: p.pts })));
    const pts = c.error ? list.flatMap((p) => p.pts) : c.pts;
    let length = 0;
    for (const p of list) for (let k = 1; k < p.pts.length; k++) length += hyp(p.pts[k][0] - p.pts[k - 1][0], p.pts[k][1] - p.pts[k - 1][1], p.pts[k][2] - p.pts[k - 1][2]);
    return { pts, closed: !c.error && !!c.closed, rev: false, edges: list.map((p) => p.i), length, error: c.error ? 'branch' : null };
  });
  const first = [];
  for (const q of prefs) {
    const k = lines.findIndex((l) => l.edges.includes(q.i));
    if (k < 0) continue;
    const [l] = lines.splice(k, 1);
    l.rev = !!q.rev; first.push(l);
  }
  return [...first, ...lines];
}

/** Two lines of different groups whose ends nearly touch (a missed edge between them) → [i, j] or null. */
export function nearMiss(lines, gap) {
  const ends = lines.map((l) => (l.closed ? [] : [l.pts[0], l.pts[l.pts.length - 1]]));
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    for (const a of ends[i]) for (const b of ends[j]) if (hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= gap) return [i, j];
  }
  return null;
}

// ---------------------------------------------------------------- lines read by the share of their length

/** A polyline in the plan as {pts, f (share of the length at each point), length}; points on top of each other are dropped. */
function measured(pts) {
  const out = [[pts[0][0], pts[0][1]]], s = [0];
  for (let k = 1; k < pts.length; k++) {
    const d = flat(out[out.length - 1], pts[k]);
    if (d > 1e-9) { out.push([pts[k][0], pts[k][1]]); s.push(s[s.length - 1] + d); }
  }
  const length = s[s.length - 1];
  return { pts: out, f: s.map((v) => (length > 0 ? v / length : 0)), length };
}
function at(line, u) {
  const { pts, f } = line;
  if (u <= 0) return pts[0];
  if (u >= 1) return pts[pts.length - 1];
  let lo = 0, hi = f.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (f[m] <= u) lo = m; else hi = m; }
  const q = (u - f[lo]) / (f[hi] - f[lo] || 1);
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * q, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * q];
}
const wrap = (u) => u - Math.floor(u);
/** The place on a line for share u, for a line that is turned (dir −1) and, when closed, started at `off`. */
const place = (l, u) => at(l.m, l.closed ? wrap(l.off + l.dir * u) : l.dir > 0 ? u : 1 - u);
const sample = (l, n) => Array.from({ length: n }, (_, k) => place(l, l.closed ? k / n : k / (n - 1)));
const apart = (a, b) => a.reduce((s, p, k) => s + flat(p, b[k]), 0);
const area = (pts) => pts.reduce((s, p, k) => { const q = pts[(k + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const COARSE = 96;

/** Where a closed line should start so that it lies next to `ref` share for share. */
function startNear(l, ref) {
  let best = 0, bd = Infinity;
  const tryAt = (off) => { l.off = off; const d = apart(ref, sample(l, COARSE)); if (d < bd) { bd = d; best = off; } };
  for (let k = 0; k < 256; k++) tryAt(k / 256);
  let step = 1 / 256;
  for (let it = 0; it < 12; it++) { step /= 2; const b = best; tryAt(wrap(b - step)); tryAt(wrap(b + step)); }
  l.off = best;
}

/**
 * The passes of a blend. lines = [{pts, closed, rev}] (2 or more, in blending order), stepover in mm, along = the passes run like
 * the lines (false: from the first line to the last). → {passes [[x, y]…] (a closed pass repeats its first point), closed,
 * spacing (the widest asked-for gap between neighbors, mm), twisted [line numbers from 0 that run the wrong way], error null |
 * 'few' | 'mixed' | 'point' | 'stacked' | 'cap'}
 */
export function blendPasses(input, { stepover, along = true, ds = 1 } = {}) {
  const fail = (error, extra = {}) => ({ passes: [], closed: false, spacing: 0, twisted: [], error, ...extra });
  if (!Array.isArray(input) || input.length < 2 || input.length > BLEND_MAX.lines || !(stepover > 0)) return fail('few');
  const closed = !!input[0].closed;
  if (input.some((l) => !!l.closed !== closed)) return fail('mixed');
  const L = input.map((l) => ({ m: measured(l.pts), closed, dir: 1, off: 0 }));
  if (L.some((l) => l.m.pts.length < 2)) return fail('point');
  // turn every line to run like the one before it, then apply its Reverse tick
  const twisted = [];
  const n0 = COARSE;
  for (let i = 0; i < L.length; i++) {
    const l = L[i], rev = !!input[i].rev;
    if (i === 0) { if (rev) l.dir = -1; continue; }
    const prev = sample(L[i - 1], n0);
    if (closed) {
      const turnOf = (line) => Math.sign(area(sample(line, n0))) || 1;
      l.dir = 1;
      if (turnOf(l) !== turnOf(L[i - 1])) l.dir = -1;
      if (input[i - 1].rev) l.dir = -l.dir;   // the ticked line before it is turned on its own
      if (rev) l.dir = -l.dir;
      startNear(l, prev);
      if (turnOf(l) !== turnOf(L[i - 1])) twisted.push([i - 1, i]);
    } else {
      // the automatic way is read against the line before as it lies without its own tick
      const plain = input[i - 1].rev ? prev.slice().reverse() : prev;
      l.dir = 1; const straight = apart(plain, sample(l, n0));
      l.dir = -1; const back = apart(plain, sample(l, n0));
      l.dir = straight <= back ? 1 : -1;
      if (rev) l.dir = -l.dir;
      const s = sample(l, n0), now = apart(prev, s), other = apart(prev.slice().reverse(), s);
      if (now > other * (1 + 1e-9) + 1e-6) twisted.push([i - 1, i]);
    }
  }
  const culprits = [...new Set(twisted.map(([a, b]) => (input[b].rev !== input[a].rev && input[a].rev ? a : b)))];
  // the shares where any line has a point of its own (so no corner of a picked line is cut), and no step longer than ds
  const longest = Math.max(...L.map((l) => l.m.length));
  const even = Math.min(2000, Math.max(8, Math.ceil(longest / ds)));
  const shares = [];
  for (let k = 0; k <= even; k++) shares.push(k / even);
  for (const l of L) for (const f of l.m.f) {
    const u = closed ? wrap((f - l.off) * l.dir) : l.dir > 0 ? f : 1 - f;
    shares.push(u);
  }
  shares.sort((a, b) => a - b);
  const F = shares.filter((u, k) => !k || u - shares[k - 1] > 1e-9);
  if (F.length * L.length > BLEND_MAX.points) return fail('cap');
  const R = L.map((l) => F.map((u) => place(l, u)));
  const gaps = [];
  for (let i = 0; i + 1 < R.length; i++) {
    const g = Math.max(...R[i].map((p, k) => flat(p, R[i + 1][k])));
    if (g < 0.01) return fail('stacked', { lines: [i, i + 1] });
    gaps.push(g);
  }
  const passes = [];
  let spacing = 0;
  if (along) {
    const counts = gaps.map((g) => Math.max(1, Math.ceil(g / stepover - 1e-9)));
    const total = counts.reduce((a, b) => a + b, 1);
    if (total > BLEND_MAX.passes || total * F.length > BLEND_MAX.points) return fail('cap', { count: total });
    for (let i = 0; i < counts.length; i++) {
      spacing = Math.max(spacing, gaps[i] / counts[i]);
      for (let k = i ? 1 : 0; k <= counts[i]; k++) {
        const w = k / counts[i];
        passes.push(R[i].map((p, j) => [p[0] * (1 - w) + R[i + 1][j][0] * w, p[1] * (1 - w) + R[i + 1][j][1] * w]));
      }
    }
  } else {
    const steps = Math.max(1, Math.ceil(longest / stepover - 1e-9)), count = closed ? Math.max(3, steps) : steps + 1;
    if (count > BLEND_MAX.passes || count * L.length > BLEND_MAX.points) return fail('cap', { count });
    for (let k = 0; k < count; k++) {
      const u = closed ? k / count : k / (count - 1);
      passes.push(L.map((l) => place(l, u)));
    }
    spacing = longest / (closed ? count : count - 1);
  }
  return { passes, closed: closed && along, spacing, twisted: culprits, error: null };
}

/** The sentence for an error of blendPasses (or a branched line). */
export function blendProblem(error, info = {}) {
  switch (error) {
    case 'few': return t('mfg.blend.few');
    case 'mixed': return t('mfg.blend.mixed');
    case 'point': return t('mfg.blend.point');
    case 'stacked': return t('mfg.blend.stacked', { a: (info.lines?.[0] ?? 0) + 1, b: (info.lines?.[1] ?? 1) + 1 });
    case 'cap': return t('mfg.blend.cap', { max: BLEND_MAX.passes });
    case 'branch': return t('mfg.blend.branch', { n: (info.line ?? 0) + 1 });
    default: return String(error);
  }
}

// ---------------------------------------------------------------- the operation

/**
 * One pass (a polyline in the plan) dropped onto the model: the pieces that can be finished, joined where they meet.
 */
export function cutPass(dr, pts, tol) {
  const out = [];
  let cur = null;
  const close = () => { if (cur && cur.length > 1) out.push(simplify(cur, tol * 0.25)); cur = null; };
  for (let k = 1; k < pts.length; k++) {
    if (flat(pts[k - 1], pts[k]) < 1e-7) continue;
    for (const piece of cutLine(dr, pts[k - 1], pts[k], { tol })) {
      const s = piece[0];
      if (cur && flat(cur[cur.length - 1], s) <= Math.max(1e-3, tol * 0.1)) for (let q = 1; q < piece.length; q++) cur.push(piece[q]);
      else { close(); cur = piece.slice(); }
    }
  }
  close();
  return out;
}

/** The picked edges of an operation, seen from the machine → pieces and prefs for gatherLines. */
function picked(op, model) {
  if (!op.geo.edges.length) throw new Error(t('mfg.blend.few'));
  const index = (r) => { const k = model.edgeIndex(r); if (k < 0) throw new Error(t('mfg.err.edge_gone')); return k; };
  const pieces = [...new Set(op.geo.edges.map(index))].map((i) => {
    const pts = model.edgePath(i);
    if (!pts) throw new Error(t('mfg.blend.no_shape'));
    return { i, pts };
  });
  const prefs = (op.geo.lines || []).map((r) => ({ i: model.edgeIndex(r), rev: !!r.rev })).filter((r) => r.i >= 0);
  return { pieces, prefs };
}

export function opBlend(op, ctx, P) {
  const { model, tool } = ctx;
  const p = op.params;
  const { pieces, prefs } = picked(op, model);
  const lines = gatherLines(pieces, prefs);
  const bad = lines.findIndex((l) => l.error);
  if (bad >= 0) throw new Error(blendProblem('branch', { line: bad }));
  ctx.h = finishHeights(op, ctx);
  const dr = new Dropper(model, tool, { leave: p.leave, floor: ctx.h.floor });
  const s = p.stepover * tool.d;
  const B = blendPasses(lines, { stepover: s, along: p.along });
  if (B.error) throw new Error(blendProblem(B.error, B));
  for (const i of B.twisted) ctx.warn(t(lines[i].rev ? 'mfg.blend.twist_ticked' : 'mfg.blend.twist', { n: i + 1 }));
  // a picked line can lie on the part's own outline, where "is there surface here" falls either way: move its pass a hair inwards
  const passes = B.passes.slice();
  if (p.along && passes.length > 1) {
    const inward = (a, b) => a.map((q, j) => { const d = flat(q, b[j]); return d > 1e-6 ? [q[0] + ((b[j][0] - q[0]) * 1e-4) / d, q[1] + ((b[j][1] - q[1]) * 1e-4) / d] : q; });
    const n = passes.length;
    passes[0] = inward(B.passes[0], B.passes[1]);
    passes[n - 1] = inward(B.passes[n - 1], B.passes[n - 2]);
  } else if (!p.along) {
    for (let i = 0; i < passes.length; i++) {
      const q = passes[i].map((v) => v.slice()), m = q.length - 1;
      for (const [a, b] of [[0, 1], [m, m - 1]]) { const d = flat(q[a], q[b]); if (d > 1e-3) q[a] = [q[a][0] + ((q[b][0] - q[a][0]) * 1e-4) / d, q[a][1] + ((q[b][1] - q[a][1]) * 1e-4) / d]; }
      passes[i] = q;
    }
  }
  const runs = [];
  let flip = false, cutShort = 0;
  for (const pass of passes) {
    let parts = cutPass(dr, pass, p.tolerance);
    if (parts.length !== 1) cutShort++;
    else {
      const a = parts[0][0], b = parts[0][parts[0].length - 1];
      if (flat(a, pass[0]) > 0.05 || flat(b, pass[pass.length - 1]) > 0.05) cutShort++;
    }
    if (flip) parts = parts.reverse().map((r) => r.slice().reverse());
    for (const r of parts) runs.push(r);
    if (p.zigzag) flip = !flip;
  }
  if (cutShort) ctx.warn(t('mfg.blend.cut_short', { n: cutShort }));
  if (!runs.length) { ctx.warn(t('mfg.finish.nothing')); return; }
  emitRuns(runs, ctx, P, dr, p.tolerance, 2.5 * Math.max(s, B.spacing));
  ctx.info.lines = passes.length; ctx.info.pieces = runs.length; ctx.info.stepover = B.spacing;
}
