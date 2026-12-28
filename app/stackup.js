/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stackup.js — tolerance stack-ups in an assembly (0.6 LC.18, session `lc-make`). DOM-free.
 *
 * A chain of dimensions, measured along one direction, closes on a gap (or any result dimension). Each link is a part's
 * dimension or an interface between two parts; each has a nominal, which way it adds, and a tolerance.
 *
 *   stack = { id 's<n>', name, dir: [x, y, z] (unit, assembly coordinates), spec: { min?, max? } | null (the gap's limits, mm),
 *             links: [link] }
 *   link  = { id 'l<n>', label, inst (assembly instance id | null), sign +1 | −1 (which way it adds round the loop),
 *             nominal (mm ≥ 0), up, lo (the deviations, mm: +0.1 / −0.05; up ≥ lo), sens (sensitivity, default 1),
 *             source 'typed' | 'gdt' | 'general' | 'interface' | 'measured' | 'dim', ref? (the GD&T note id or the general text) }
 *
 *   analyze(stack) → { nominal, mean, wc: {tol, min, max}, rss: {tol, sigma, min, max}, rows (ranked), spec checks }
 *     link i: a = sign·sens, mean m = nominal + (up + lo)/2, half tolerance t = (up − lo)/2.
 *     gap nominal Σ a·nominal, gap mean Σ a·m (unequal deviations shift the mean: the textbook "mean shift").
 *     worst case ± Σ|a|t;  RSS ± √Σ(a t)², each tolerance taken as ±3σ of a normal spread round its mean (σ = t/3).
 *     contributions: worst case |a|t / Σ|a|t, RSS (a t)² / Σ(a t)²; rows ranked by their RSS share, then worst case.
 *     against spec: worst case in or out; RSS: the share of assemblies expected outside the limits (normal), in ppm.
 *   fromPicks(picks, dir) → links   picks [{inst, at: [x, y, z] (assembly coordinates), label}] in the order clicked: s = dir·at;
 *     between picks on one instance a part dimension (nominal |Δs|, sign of Δs), between instances an interface (tolerance 0)
 *   GDT_CHAR → how a feature control frame's tolerance enters a stack; fromGdt(note) → { up, lo, kind, words[] } | null
 *   generalTol(text, nominal) → { up, lo, rule } | null   "±0.1", "+0.2/-0.1", "ISO 2768-m" (f, m, c, v; Table 1 linear)
 *   readStackups(raw, instIds) → [stack]   untrusted (a file): bad links dropped, numbers range-checked, at most 50 × 100
 *   Vector stacks (0.8 STACK-DIR): a chain whose links run in different directions. stack.outputs = [{ id 'o<n>', name, dir (unit), spec? }]
 *     (the directions the gap is judged along: X, Y, Z, an angle in the XY plane, the nominal gap itself); each link may carry
 *     dir (unit, the way it runs, sign applies) and ang { axis: [x, y, z], up, lo } (degrees: the link swings about its start,
 *     a hinge or a drawing's angular tolerance). Per output d, link i enters as a 1-D link with sensitivity u_i·d, and its swing as an extra
 *     link of ℓ·((axis × u)·d)·Δθ (first order, small angles) — the same analyze() runs on it, so a collinear vector stack and a
 *     1-D stack agree to the last digit. analyzeVector(stack) → { gap: nominal gap vector, outputs: [analyze result + id, name, dir] }.
 *     fromPicks3(picks) → links straight from pick to pick (3-D lengths); directionsFor('xy' | 'xyz' | angle…) → outputs.
 *   Turn links (0.16 MW.1798): a link with turn = { axis (unit), angle, up, lo (degrees) } moves nothing itself; it turns every later
 *     link (lengths, swings and later turn axes) about its axis at the point the chain has reached. Directions of links and axes are
 *     those BEFORE the turns ahead of them. A stack with a turn link is walked exactly (chain()); ang keeps its old meaning (a swing
 *     of its own link only). analyzeChain(stack) → the end, per output (stack outputs, X, Y, Z, the nominal gap) the effect of every
 *     input (exact partial derivatives at the middle of the tolerances), the share of each, the first-order statistical range and a
 *     guaranteed range (branch and bound over the angles with interval bounds; lengths enter linearly and are bounded exactly).
 *   normalTail(z) = P(Z > z) · csv(stack, res) → text (RFC 4180, a leading ' before = + − @)
 */
import { t } from './i18n.js';
import { cross3 as cross, dot3 as dot } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { csvCell as cell } from './util.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

export const LIMITS = { stacks: 50, links: 100, mm: 1e6, tol: 1e4, label: 80, name: 60, outputs: 8 };
export const SOURCES = ['typed', 'gdt', 'general', 'interface', 'measured', 'dim'];   // 'dim' (0.16 MW.1128): tied to a drawing dimension, ref = its id (stack-follow.js); an older build reads it as typed

// ------------------------------------------------------------------------------------------------ analysis

/** P(Z > z) for a standard normal (erfc, fractional error < 1.2e-7 everywhere: Numerical Recipes' erfcc). */
export function normalTail(z) {
  const x = z / Math.SQRT2, ax = Math.abs(x);
  const k = 1 / (1 + 0.5 * ax);
  const r = k * Math.exp(-ax * ax - 1.26551223 + k * (1.00002368 + k * (0.37409196 + k * (0.09678418 + k * (-0.18628806 + k * (0.27886807 + k * (-1.13520398 + k * (1.48851587 + k * (-0.82215223 + k * 0.17087277)))))))));
  const erfc = x >= 0 ? r : 2 - r;
  return erfc / 2;
}

export function analyze(stack) {
  const rows = [];
  let nominal = 0, mean = 0, wc = 0, ss = 0;
  for (const l of stack.links || []) {
    const a = (l.sign < 0 ? -1 : 1) * (Number.isFinite(l.sens) ? l.sens : 1);
    const m = l.nominal + (l.up + l.lo) / 2, tt = (l.up - l.lo) / 2;
    nominal += a * l.nominal; mean += a * m; wc += Math.abs(a) * tt; ss += (a * tt) ** 2;
    rows.push({ link: l, a, mean: m, t: tt, wc: Math.abs(a) * tt, rss2: (a * tt) ** 2 });
  }
  const rss = Math.sqrt(ss);
  for (const r of rows) { r.wcShare = wc > 0 ? r.wc / wc : 0; r.rssShare = ss > 0 ? r.rss2 / ss : 0; }
  const ranked = rows.slice().sort((x, y) => y.rssShare - x.rssShare || y.wcShare - x.wcShare);
  ranked.forEach((r, i) => { r.rank = i + 1; });
  const out = { nominal, mean, wc: { tol: wc, min: mean - wc, max: mean + wc }, rss: { tol: rss, sigma: rss / 3, min: mean - rss, max: mean + rss }, rows: ranked };
  const sp = stack.spec;
  if (sp && (Number.isFinite(sp.min) || Number.isFinite(sp.max))) {
    const lo = Number.isFinite(sp.min) ? sp.min : -Infinity, hi = Number.isFinite(sp.max) ? sp.max : Infinity;
    const sigma = rss / 3;
    const below = Number.isFinite(lo) ? (sigma > 0 ? normalTail((mean - lo) / sigma) : (mean < lo ? 1 : 0)) : 0;
    const above = Number.isFinite(hi) ? (sigma > 0 ? normalTail((hi - mean) / sigma) : (mean > hi ? 1 : 0)) : 0;
    out.spec = {
      min: lo, max: hi,
      wcOk: out.wc.min >= lo - 1e-12 && out.wc.max <= hi + 1e-12,
      rssOk: out.rss.min >= lo - 1e-12 && out.rss.max <= hi + 1e-12,
      below, above, ppm: (below + above) * 1e6,
    };
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ building a chain

/** Picks in the order clicked → links (see the header). */
export function fromPicks(picks, dir, labels = {}) {
  const d = unit(dir);
  const links = [];
  for (let i = 0; i + 1 < picks.length; i++) {
    const a = picks[i], b = picks[i + 1];
    const ds = dot(d, b.at) - dot(d, a.at);
    const same = a.inst === b.inst;
    const nominal = round(Math.abs(ds));
    links.push({
      id: 'l' + (i + 1), label: same ? (labels.part ? labels.part(a, b) : (a.label || '') + ' → ' + (b.label || '')) : (labels.iface ? labels.iface(a, b) : ''),
      inst: same ? a.inst : null, sign: ds < 0 ? -1 : 1, nominal, up: 0, lo: 0, sens: 1, source: same ? 'measured' : 'interface',
    });
  }
  return links;
}
export const unit = (v) => { const L = Math.hypot(v[0], v[1], v[2]); return L > 1e-12 ? [v[0] / L, v[1] / L, v[2] / L] : [1, 0, 0]; };
const round = (v) => Math.round(v * 1e9) / 1e9;

// ------------------------------------------------------------------------------------------------ vector stacks (STACK-DIR)

const RAD = Math.PI / 180;
export const isVector = (stack) => !!(stack.outputs && stack.outputs.length) || (stack.links || []).some((l) => l.dir || l.turn);
export const hasTurns = (stack) => (stack?.links || []).some((l) => l.turn);
export const hasAngles = (stack) => (stack?.links || []).some((l) => l.turn || l.ang);

/** The output directions of a kind: 'x', 'xy', 'xyz', or a number (degrees from X in the XY plane), several joined by arrays. */
export function directionsFor(kind, names = {}) {
  const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const list = Array.isArray(kind) ? kind : typeof kind === 'number' ? [kind] : String(kind).split('');
  return list.map((k, i) => (typeof k === 'number'
    ? { id: 'o' + (i + 1), name: names[k] || k + '°', dir: [Math.cos(k * RAD), Math.sin(k * RAD), 0], spec: null }
    : { id: 'o' + (i + 1), name: names[k] || k.toUpperCase(), dir: AX[k], spec: null }));
}

/** Per output direction, the 1-D stack the same analyze() takes: link i has sensitivity u_i·d, a swing is an extra link. */
export function projected(stack, d) {
  const links = [];
  for (const l of stack.links || []) {
    const u0 = l.dir ? unit(l.dir) : [1, 0, 0], g = l.sign < 0 ? -1 : 1;
    const u = u0.map((v) => v * g);
    links.push({ ...l, sign: 1, sens: dot(u, d) * (Number.isFinite(l.sens) ? l.sens : 1) });
    if (l.ang && (l.ang.up || l.ang.lo)) {
      const w = cross(unit(l.ang.axis || [0, 0, 1]), u), c = l.nominal * dot(w, d);   // mm per radian along d
      const hi = c * l.ang.up * RAD, lo = c * l.ang.lo * RAD;
      links.push({ id: l.id + 'a', label: (l.label || '') + ' ∠', inst: l.inst, sign: 1, nominal: 0, up: Math.max(hi, lo), lo: Math.min(hi, lo), sens: 1, source: 'typed', swing: true });
    }
  }
  return { ...stack, dir: d, links };
}

export function analyzeVector(stack) {
  if (hasTurns(stack)) return turnResult(stack);
  const gap = [0, 0, 0];
  for (const l of stack.links || []) { const u = l.dir ? unit(l.dir) : [1, 0, 0], g = (l.sign < 0 ? -1 : 1) * l.nominal; for (let k = 0; k < 3; k++) gap[k] += g * u[k]; }
  const outs = (stack.outputs && stack.outputs.length ? stack.outputs : directionsFor('xy')).slice();
  const L = Math.hypot(...gap);
  if (L > 1e-9 && !outs.some((o) => o.id === 'gap')) outs.push({ id: 'gap', name: 'gap', dir: gap.map((v) => v / L), spec: null, resultant: true });
  return { gap, gapLength: L, outputs: outs.map((o) => ({ id: o.id, name: o.name, dir: unit(o.dir), ...analyze({ ...projected(stack, unit(o.dir)), spec: o.spec || null }) })) };
}


// ------------------------------------------------------------------------------------------------ chains with turns (MW.1798)

export const MARGIN = { def: 1, min: 0.01, max: 50 };   // percent of the guaranteed range that may be slack
const WORK = 100000;   // cap on (boxes × chain steps) for one side of one output; the bound stays guaranteed when it is hit

const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mv = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const mm = (A, B) => { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j]; return C; };
/** Rotation by q radians about the unit axis a. */
function rot(a, q) {
  const c = Math.cos(q), s = Math.sin(q), k = 1 - c, [x, y, z] = a;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
}

/**
 * The chain as numbers: steps in order and the inputs that vary. An input is { kind 'len' | 'swing' | 'turn', link, lo, hi, nom }
 * (mm for a length, radians for an angle); a step points at its inputs (or holds the fixed value).
 */
function chainModel(stack) {
  const steps = [], inputs = [];
  const add = (kind, link, nom, lo, hi) => { if (hi - lo <= 0) return -1; inputs.push({ kind, link, nom, lo, hi }); return inputs.length - 1; };
  for (const l of stack.links || []) {
    if (l.turn) {
      const q = l.turn.angle * RAD, lo = (l.turn.angle + l.turn.lo) * RAD, hi = (l.turn.angle + l.turn.up) * RAD;
      const j = add('turn', l, q, lo, hi);
      steps.push({ turn: true, axis: unit(l.turn.axis), j, fixed: lo, nom: q });
      continue;
    }
    const k = (l.sign < 0 ? -1 : 1) * (Number.isFinite(l.sens) ? l.sens : 1);
    const lo = l.nominal + l.lo, hi = l.nominal + l.up;
    const st = { turn: false, u: l.dir ? unit(l.dir) : [1, 0, 0], k, nom: l.nominal, j: add('len', l, l.nominal, lo, hi), fixed: lo, sj: -1, sfixed: 0, swing: null };
    if (l.ang && (l.ang.up || l.ang.lo)) { st.swing = unit(l.ang.axis || [0, 0, 1]); st.sj = add('swing', l, 0, l.ang.lo * RAD, l.ang.up * RAD); st.sfixed = l.ang.lo * RAD; }
    steps.push(st);
  }
  return { steps, inputs };
}

/** Walk the chain at the values x (one per input; null = nominal). Lengths are kept apart: w = the link's world vector per mm. */
function walk(M, x) {
  let R = IDENT;
  const end = [0, 0, 0], out = [];
  for (const s of M.steps) {
    if (s.turn) {
      const q = !x ? s.nom : s.j >= 0 ? x[s.j] : s.fixed;
      out.push({ turn: true, s, axis: mv(R, s.axis), at: end.slice() });
      R = mm(R, rot(s.axis, q));
      continue;
    }
    const len = !x ? s.nom : s.j >= 0 ? x[s.j] : s.fixed;
    let u = s.u, b = null;
    if (s.swing) { const q = !x ? 0 : s.sj >= 0 ? x[s.sj] : s.sfixed; u = mv(rot(s.swing, q), u); b = mv(R, s.swing); }
    const v = mv(R, u), w = [v[0] * s.k, v[1] * s.k, v[2] * s.k];
    out.push({ turn: false, s, w, b, len });
    for (let k = 0; k < 3; k++) end[k] += len * w[k];
  }
  return { end, steps: out };
}

/** The exact end point of the chain for the given values (tests and the card): values = null for the nominal chain. */
export function chainEnd(stack, values = null) { return walk(chainModel(stack), values).end; }
export function chainInputs(stack) { return chainModel(stack).inputs.map((i) => ({ kind: i.kind, id: i.link.id, lo: i.lo, hi: i.hi, nom: i.nom })); }

/** d(end)/d(input) for every input (exact): per mm for a length, per radian for an angle. */
function partials(M, W) {
  const g = M.inputs.map(() => [0, 0, 0]);
  for (const t of W.steps) {
    if (t.turn) { if (t.s.j >= 0) g[t.s.j] = cross(t.axis, [W.end[0] - t.at[0], W.end[1] - t.at[1], W.end[2] - t.at[2]]); continue; }
    if (t.s.j >= 0) g[t.s.j] = t.w;
    if (t.s.sj >= 0) g[t.s.sj] = cross(t.b, t.w).map((v) => v * t.len);
  }
  return g;
}

/**
 * The largest value d·end can take, between a value that is reached (att) and a bound that cannot be passed (bound).
 * A box is a range per angle (centre c, half width h). Over it, with the lengths at mid L and half range T:
 *   f ≤ Σ (L c_i + T|c_i|) + Σ h_k (|∂f/∂k| + Σ_after T|k_i|) + ½ Σ h_j h_k M_jk,   M_jk = Σ (length × |k_i|) of the links both turn.
 * An angle whose derivative cannot change sign over the box is put at its end. The widest contributor is cut in two.
 */
function maximize(M, d, angles, margin, width) {
  const n = M.steps.length;
  const after = new Array(n + 1).fill(0);
  let reach = 0;
  for (let i = n - 1; i >= 0; i--) {
    const s = M.steps[i];
    let a = 0;
    if (!s.turn) {
      const I = s.j >= 0 ? M.inputs[s.j] : null, lo = I ? I.lo : s.fixed, hi = I ? I.hi : s.fixed;
      a = Math.max(Math.abs(lo), Math.abs(hi)) * Math.abs(s.k); reach += a;
    }
    after[i] = after[i + 1] + a;
  }
  // rotations about d itself leave every d component alone (a planar chain judged out of its plane): no angle matters then
  const along = (v) => Math.abs(dot(d, v)) > 1 - 1e-12;
  if (M.steps.every((q) => (q.turn ? q.j < 0 && q.fixed === 0 || along(q.axis) : q.sj < 0 || along(q.swing)))) angles = [];
  const where = new Array(M.inputs.length);
  M.steps.forEach((s, i) => { if (s.turn) { if (s.j >= 0) where[s.j] = { i, turn: true }; } else if (s.sj >= 0) { const I = s.j >= 0 ? M.inputs[s.j] : null; where[s.sj] = { i, turn: false, len: Math.max(Math.abs(I ? I.lo : s.fixed), Math.abs(I ? I.hi : s.fixed)) * Math.abs(s.k) }; } });
  const x = M.inputs.map((I) => I.lo);
  /** The value reached at the angles q, the lengths each at their better end. */
  const reached = (q) => {
    angles.forEach((j, k) => { x[j] = q[k]; });
    const W = walk(M, x);
    let v = 0;
    for (const t of W.steps) {
      if (t.turn) continue;
      const c = dot(d, t.w);
      if (t.s.j >= 0) { const I = M.inputs[t.s.j]; v += Math.max(I.lo * c, I.hi * c); } else v += t.s.fixed * c;
    }
    return v;
  };
  let att = -Infinity, evals = 0;
  const cap = Math.min(8000, Math.max(60, Math.floor(WORK / Math.max(1, n))));
  const bound = (c, h) => {
    for (let pass = 0; ; pass++) {
      evals++;
      angles.forEach((j, k) => { x[j] = c[k]; });
      for (let j = 0; j < M.inputs.length; j++) if (M.inputs[j].kind === 'len') x[j] = (M.inputs[j].lo + M.inputs[j].hi) / 2;
      const W = walk(M, x), P = partials(M, W);
      let top = 0;
      for (const t of W.steps) {
        if (t.turn) continue;
        const ci = dot(d, t.w);
        if (t.s.j >= 0) { const I = M.inputs[t.s.j]; top += Math.max(I.lo * ci, I.hi * ci); } else top += t.s.fixed * ci;
      }
      // Σ_j M_kj h_j for every angle k: turns share the links after the later of the two, a swing only its own link
      const hTurn = new Array(n + 1).fill(0), swingAt = new Array(n).fill(0);
      angles.forEach((j, k) => { const w = where[j]; if (w.turn) hTurn[w.i] += h[k]; else swingAt[w.i] += h[k]; });
      const before = new Array(n + 1).fill(0);   // Σ h of the turns before step i
      for (let i = 0; i < n; i++) before[i + 1] = before[i] + hTurn[i];
      const later = new Array(n + 1).fill(0);    // Σ over the turns after step i of h × after, plus swings' own
      for (let i = n - 1; i >= 0; i--) later[i] = later[i + 1] + hTurn[i] * after[i + 1] + swingAt[i] * (M.steps[i].turn ? 0 : after[i] - after[i + 1]);
      const second = angles.map((j, k) => {
        const w = where[j];
        if (w.turn) return (before[w.i + 1]) * after[w.i + 1] + later[w.i + 1];
        return (before[w.i] + h[k]) * w.len;
      });
      const g = angles.map((j) => dot(d, P[j]));
      // Σ_i T_i |∂c_i/∂k| over the box: the value at the centre, plus what the angles can change it by (never above |k_i|)
      const axisAt = angles.map((j) => (where[j].turn ? W.steps[where[j].i].axis : W.steps[where[j].i].b));
      const slack = angles.map((j, k) => {
        const w = where[j];
        let sum = 0;
        for (let i = w.i; i < n; i++) {
          const t = W.steps[i];
          if (t.turn || t.s.j < 0) { if (!w.turn) break; continue; }
          const I = M.inputs[t.s.j], half = (I.hi - I.lo) / 2, size = Math.abs(t.s.k);
          sum += half * Math.min(size, Math.abs(dot(d, cross(axisAt[k], t.w))) + size * (before[i] + swingAt[i]));
          if (!w.turn) break;
        }
        return sum;
      });
      let moved = false;
      if (pass < 4) angles.forEach((j, k) => {
        if (h[k] > 0 && Math.abs(g[k]) - slack[k] - second[k] > 0) { c[k] += g[k] > 0 ? h[k] : -h[k]; h[k] = 0; moved = true; }
      });
      if (moved) continue;
      let u = top, best = -1, bw = 0;
      const corner = c.slice();
      angles.forEach((j, k) => {
        const part = h[k] * (Math.abs(g[k]) + slack[k]) + h[k] * second[k] / 2;
        u += part;
        if (part > bw) { bw = part; best = k; }
        corner[k] += g[k] >= 0 ? h[k] : -h[k];
      });
      att = Math.max(att, reached(c), reached(corner));
      return { u: Math.min(u, reach), c, h, split: best };
    }
  };
  // a max-heap on the bound
  const heap = [];
  const push = (b) => { let i = heap.push(b) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].u >= heap[i].u) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < heap.length && heap[a].u > heap[m].u) m = a; if (b < heap.length && heap[b].u > heap[m].u) m = b; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  push(bound(angles.map((j) => (M.inputs[j].lo + M.inputs[j].hi) / 2), angles.map((j) => (M.inputs[j].hi - M.inputs[j].lo) / 2)));
  while (evals < cap) {
    const b = heap[0];
    if (b.split < 0 || b.u - att <= margin * width() / 2 + 1e-9 * Math.max(1, Math.abs(att))) break;
    pop();
    for (const side of [-1, 1]) {
      const c = b.c.slice(), h = b.h.slice();
      h[b.split] /= 2; c[b.split] += side * h[b.split];
      push(bound(c, h));
    }
  }
  return { att, bound: Math.max(att, heap[0].u) };
}

/** A guaranteed range of d·end: { min, max, reachedMin, reachedMax, margin (the slack reached, percent), capped }. */
export function guaranteedRange(stack, dir, marginPct = MARGIN.def) {
  const M = chainModel(stack), d = unit(dir);
  const angles = M.inputs.map((I, j) => (I.kind === 'len' ? -1 : j)).filter((j) => j >= 0);
  // a first estimate of the width, from the derivatives at the middle of every tolerance
  const mid = M.inputs.map((I) => (I.lo + I.hi) / 2), P = partials(M, walk(M, mid));
  const est = 2 * M.inputs.reduce((a, I, j) => a + Math.abs(dot(d, P[j])) * (I.hi - I.lo) / 2, 0);
  const margin = Math.min(MARGIN.max, Math.max(MARGIN.min, Number.isFinite(marginPct) ? marginPct : MARGIN.def)) / 100;
  let widest = est;
  const hi = maximize(M, d, angles, margin, () => widest);
  widest = Math.max(est, 2 * (hi.att - dot(d, walk(M, mid).end)));
  const lo = maximize(M, [-d[0], -d[1], -d[2]], angles, margin, () => widest);
  const pad = 1e-12 * Math.max(1, Math.abs(hi.bound), Math.abs(lo.bound));   // rounding in 64-bit arithmetic
  const min = -lo.bound - pad, max = hi.bound + pad, reachedMin = -lo.att, reachedMax = hi.att;
  const slack = Math.max(0, max - reachedMax) + Math.max(0, reachedMin - min);
  const reachedPct = max - min > 1e-9 * Math.max(1, Math.abs(max)) ? slack / (max - min) * 100 : 0;
  return { min, max, reachedMin, reachedMax, margin: reachedPct, capped: reachedPct > margin * 100 + 1e-9 };
}

/** A chain walked exactly: see the header. outs: the output directions to judge (the stack's own, X, Y, Z and the gap). */
export function analyzeChain(stack) {
  const M = chainModel(stack);
  const nomEnd = walk(M, null).end, mid = M.inputs.map((I) => (I.lo + I.hi) / 2), W = walk(M, mid), P = partials(M, W);
  const outs = (stack.outputs || []).filter((o) => o.id !== 'gap').map((o) => ({ ...o, dir: unit(o.dir) }));
  for (const [k, dir] of [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]]) if (!outs.some((o) => dot(o.dir, dir) > 1 - 1e-12)) outs.push({ id: 'e' + k, name: k.toUpperCase(), dir, spec: null });
  const L = Math.hypot(...nomEnd);
  if (L > 1e-9) outs.push({ id: 'gap', name: 'gap', dir: nomEnd.map((v) => v / L), spec: null, resultant: true });
  const inputs = M.inputs.map((I) => ({ kind: I.kind, link: I.link, t: I.kind === 'len' ? (I.hi - I.lo) / 2 : (I.hi - I.lo) / 2 / RAD }));
  const outputs = outs.map((o) => {
    const effects = M.inputs.map((I, j) => dot(o.dir, P[j]) * (I.kind === 'len' ? 1 : RAD));   // mm per mm, mm per degree
    const parts = effects.map((e, j) => (e * inputs[j].t) ** 2), ss = parts.reduce((a, b) => a + b, 0), lin = effects.reduce((a, e, j) => a + Math.abs(e) * inputs[j].t, 0);
    const mean = dot(o.dir, W.end), tol = Math.sqrt(ss);
    const g = guaranteedRange(stack, o.dir, stack.margin);
    const res = { id: o.id, name: o.name, dir: o.dir, nominal: dot(o.dir, nomEnd), mean, rss: { tol, sigma: tol / 3, min: mean - tol, max: mean + tol }, guaranteed: g,
      effects, shares: parts.map((p) => (ss > 1e-20 ? p / ss : 0)), linShares: effects.map((e, j) => (lin > 0 ? Math.abs(e) * inputs[j].t / lin : 0)) };
    const sp = o.spec;
    if (sp && (Number.isFinite(sp.min) || Number.isFinite(sp.max))) {
      const lo = Number.isFinite(sp.min) ? sp.min : -Infinity, hi = Number.isFinite(sp.max) ? sp.max : Infinity, sigma = tol / 3;
      const below = Number.isFinite(lo) ? (sigma > 0 ? normalTail((mean - lo) / sigma) : (mean < lo ? 1 : 0)) : 0;
      const above = Number.isFinite(hi) ? (sigma > 0 ? normalTail((hi - mean) / sigma) : (mean > hi ? 1 : 0)) : 0;
      res.spec = { min: lo, max: hi, wcOk: g.min >= lo - 1e-9 && g.max <= hi + 1e-9, wcOut: g.reachedMin < lo - 1e-9 || g.reachedMax > hi + 1e-9, rssOk: res.rss.min >= lo - 1e-12 && res.rss.max <= hi + 1e-12, below, above, ppm: (below + above) * 1e6 };
    }
    return res;
  });
  return { end: nomEnd, meanEnd: W.end, gap: nomEnd, gapLength: L, inputs, outputs };
}

/** analyzeVector's shape for a chain with turns: worst case = the guaranteed range, rows by input. */
function turnResult(stack) {
  const c = analyzeChain(stack);
  return {
    turns: true, end: c.end, gap: c.gap, gapLength: c.gapLength, inputs: c.inputs,
    outputs: c.outputs.map((o) => {
      const rows = c.inputs.map((I, j) => ({ link: { ...I.link, id: I.kind === 'swing' ? I.link.id + 'a' : I.link.id }, kind: I.kind, a: o.effects[j], t: I.t, rssShare: o.shares[j], wcShare: o.linShares[j] }))
        .sort((x, y) => y.rssShare - x.rssShare || y.wcShare - x.wcShare);
      rows.forEach((r, i) => { r.rank = i + 1; });
      return { ...o, wc: { tol: (o.guaranteed.max - o.guaranteed.min) / 2, min: o.guaranteed.min, max: o.guaranteed.max }, rows };
    }),
  };
}

/** Every input of a vector result with its effect (mm per mm, or mm per degree) and share for every output. */
export function inputTable(stack, vres) {
  const out = [];
  for (const l of stack.links || []) {
    const kinds = l.turn ? ['turn'] : ['len', ...(l.ang && (l.ang.up || l.ang.lo) ? ['swing'] : [])];
    for (const kind of kinds) {
      const id = kind === 'swing' ? l.id + 'a' : l.id;
      const per = vres.outputs.map((o) => {
        const r = o.rows.find((q) => q.link.id === id);
        if (!r) return { effect: null, share: 0 };
        let effect = r.a;
        if (!vres.turns && kind === 'swing') {   // the old swing link: its range in mm along d, per degree
          const u = unit(l.dir || [1, 0, 0]).map((v) => v * (l.sign < 0 ? -1 : 1)), w = cross(unit(l.ang.axis || [0, 0, 1]), u);
          effect = l.nominal * dot(w, o.dir) * RAD;
        }
        return { effect, share: r.rssShare };
      });
      out.push({ link: l, kind, id, t: kind === 'turn' ? (l.turn.up - l.turn.lo) / 2 : kind === 'swing' ? (l.ang.up - l.ang.lo) / 2 : (l.up - l.lo) / 2, per });
    }
  }
  return out;
}

/** The turns ahead of a link at their nominal angles, as a matrix: the card turns a picked normal back into the link's own frame. */
export function unturn(stack, linkId, v) {
  let R = IDENT;
  for (const l of stack.links || []) { if (l.id === linkId) break; if (l.turn) R = mm(R, rot(unit(l.turn.axis), l.turn.angle * RAD)); }
  return unit([R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]].map((q) => Math.round(q * 1e12) / 1e12));
}

/** Picks → links straight from one pick to the next, as the vector between them (assembly coordinates, 3-D length). */
export function fromPicks3(picks, labels = {}) {
  const links = [];
  for (let i = 0; i + 1 < picks.length; i++) {
    const a = picks[i], b = picks[i + 1], v = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]], len = Math.hypot(...v);
    const same = a.inst === b.inst;
    links.push({ id: 'l' + (i + 1), label: same ? (labels.part ? labels.part(a, b) : (a.label || '') + ' → ' + (b.label || '')) : (labels.iface ? labels.iface(a, b) : ''),
      inst: same ? a.inst : null, sign: 1, nominal: round(len), dir: len > 1e-12 ? v.map((q) => round(q / len)) : [1, 0, 0], up: 0, lo: 0, sens: 1, source: same ? 'measured' : 'interface' });
  }
  return links;
}

// ------------------------------------------------------------------------------------------------ tolerances from the parts

/**
 * How each GD&T characteristic (gdt.js, ASME Y14.5) enters a one-direction stack. All give ± half the tolerance zone at the
 * controlled surface or axis; the kind decides the words shown:
 *   location / profile / runout: the surface or axis may lie anywhere in the zone — ±tol/2 (position and runout zones are
 *     round: along any one direction the axis still moves ±tol/2).
 *   orientation: the surface may tilt within the zone — ±tol/2 where the stack meets it, inside the size tolerance.
 *   form: usually inside the size tolerance already (Rule #1) — add it only when the stack meets the surface at a high point.
 * Material condition modifiers (Ⓜ, Ⓛ): the zone is taken at its stated size; the bonus a feature gains away from MMC/LMC is
 * not counted (say so). */
export const GDT_CHAR = {
  position: 'location', concentricity: 'location', symmetry: 'location',
  profileSurface: 'profile', profileLine: 'profile',
  circularRunout: 'runout', totalRunout: 'runout',
  perpendicularity: 'orientation', parallelism: 'orientation', angularity: 'orientation',
  flatness: 'form', straightness: 'form', circularity: 'form', cylindricity: 'form',
};

export function fromGdt(note) {
  if (!note || note.kind !== 'fcf' || !(note.tol > 0) || !GDT_CHAR[note.char]) return null;
  const kind = GDT_CHAR[note.char], h = note.tol / 2;
  const words = [t('stack.gdt.' + kind)];
  if (note.mod === 'M' || note.mod === 'L') words.push(t('stack.gdt.bonus'));
  return { up: h, lo: -h, kind, words };
}

/** ISO 2768-1 Table 1, linear dimensions: the permissible deviation (±) per tolerance class and nominal range. */
export const ISO2768 = {
  ranges: [3, 6, 30, 120, 400, 1000, 2000, 4000],   // upper ends; the first range starts at 0.5
  f: [0.05, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5, null],
  m: [0.1, 0.1, 0.2, 0.3, 0.5, 0.8, 1.2, 2],
  c: [0.2, 0.3, 0.5, 0.8, 1.2, 2, 3, 4],
  v: [null, 0.5, 1, 1.5, 2.5, 4, 6, 8],
};

/** A title block's general tolerance → the deviations for one nominal size, or null when it says nothing usable. */
export function generalTol(text, nominal) {
  const s = String(text || '').replace(/−/g, '-').replace(/,/g, '.').trim();
  if (!s) return null;
  let m = /2768\s*[-–]?\s*([fmcv])\b/i.exec(s) || /2768\s*[-–]?\s*([fmcv])[hkl]?\b/i.exec(s);
  if (m) {
    const cls = m[1].toLowerCase(), n = Math.abs(nominal);
    if (n < 0.5 || n > 4000) return null;
    const i = ISO2768.ranges.findIndex((hi) => n <= hi);
    const dev = ISO2768[cls][i];
    return dev == null ? null : { up: dev, lo: -dev, rule: 'ISO 2768-' + cls };
  }
  m = /(?:±|\+\/-|\+-)\s*(\d*\.?\d+)/.exec(s);
  if (m) { const v = parseFloat(m[1]); return v >= 0 && v <= LIMITS.tol ? { up: v, lo: -v, rule: '±' + v } : null; }
  m = /\+\s*(\d*\.?\d+)\s*\/?\s*-\s*(\d*\.?\d+)/.exec(s);
  if (m) { const u = parseFloat(m[1]), l = parseFloat(m[2]); return u <= LIMITS.tol && l <= LIMITS.tol ? { up: u, lo: -l, rule: '+' + u + '/-' + l } : null; }
  return null;
}

// ------------------------------------------------------------------------------------------------ files

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) : '');

/** Stack-ups read from a file (untrusted). instIds: the assembly's instance ids (a link to a missing one keeps its numbers). */
export function readStackups(raw, instIds = []) {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(instIds);
  const out = [];
  for (const s of raw.slice(0, LIMITS.stacks)) {
    if (!s || typeof s !== 'object') continue;
    const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((q) => num(q, -1e6, 1e6) !== null) && Math.hypot(...v) >= 1e-9;
    const outsRaw = Array.isArray(s.outputs) ? s.outputs.slice(0, LIMITS.outputs) : [];
    if (!vec3(s.dir) && !outsRaw.length) continue;
    const links = [];
    for (const l of (Array.isArray(s.links) ? s.links : []).slice(0, LIMITS.links)) {
      if (!l || typeof l !== 'object') continue;
      if (l.turn !== undefined) {   // MW.1798: a turn link moves nothing itself
        const q = l.turn;
        if (!q || typeof q !== 'object' || !vec3(q.axis) || num(q.angle, -360, 360) === null || num(q.up, -180, 180) === null || num(q.lo, -180, 180) === null || q.up < q.lo) continue;
        links.push({ id: /^l\d{1,6}$/.test(l.id) ? l.id : 'l' + (links.length + 1), label: text(l.label, LIMITS.label), inst: typeof l.inst === 'string' && ids.has(l.inst) ? l.inst : null,
          sign: 1, nominal: 0, up: 0, lo: 0, sens: 1, source: 'typed', turn: { axis: unit(q.axis), angle: q.angle, up: q.up, lo: q.lo } });
        continue;
      }
      const nominal = num(l.nominal, 0, LIMITS.mm), up = num(l.up, -LIMITS.tol, LIMITS.tol), lo = num(l.lo, -LIMITS.tol, LIMITS.tol);
      if (nominal === null || up === null || lo === null || up < lo) continue;
      const sens = l.sens === undefined ? 1 : num(l.sens, -100, 100);
      if (sens === null) continue;
      const ang = l.ang && typeof l.ang === 'object' && num(l.ang.up, -180, 180) !== null && num(l.ang.lo, -180, 180) !== null && l.ang.up >= l.ang.lo
        ? { axis: vec3(l.ang.axis) ? unit(l.ang.axis) : [0, 0, 1], up: l.ang.up, lo: l.ang.lo } : null;
      links.push({
        id: /^l\d{1,6}$/.test(l.id) ? l.id : 'l' + (links.length + 1), label: text(l.label, LIMITS.label),
        inst: typeof l.inst === 'string' && ids.has(l.inst) ? l.inst : null, sign: l.sign === -1 ? -1 : 1, nominal, up, lo, sens,
        source: SOURCES.includes(l.source) && (l.source !== 'dim' || (typeof l.ref === 'string' && /^m[1-9]\d{0,5}$/.test(l.ref))) ? l.source : 'typed', ...(typeof l.ref === 'string' && (l.source !== 'dim' || /^m[1-9]\d{0,5}$/.test(l.ref)) ? { ref: text(l.ref, 60) } : {}),
        ...(vec3(l.dir) ? { dir: unit(l.dir) } : {}), ...(ang ? { ang } : {}),
      });
    }
    const spec = s.spec && typeof s.spec === 'object' ? { min: num(s.spec.min, -LIMITS.mm, LIMITS.mm), max: num(s.spec.max, -LIMITS.mm, LIMITS.mm) } : null;
    if (spec && spec.min !== null && spec.max !== null && spec.min > spec.max) continue;
    const outputs = [];
    for (const o of outsRaw) {
      if (!o || typeof o !== 'object' || !vec3(o.dir)) continue;
      const sp = o.spec && typeof o.spec === 'object' ? { min: num(o.spec.min, -LIMITS.mm, LIMITS.mm), max: num(o.spec.max, -LIMITS.mm, LIMITS.mm) } : null;
      if (sp && sp.min !== null && sp.max !== null && sp.min > sp.max) continue;
      outputs.push({ id: /^o\d{1,6}$/.test(o.id) || o.id === 'gap' ? o.id : 'o' + (outputs.length + 1), name: text(o.name, LIMITS.name) || 'Direction ' + (outputs.length + 1), // i18n-ignore: a fallback name in the file
        dir: unit(o.dir), spec: sp && (sp.min !== null || sp.max !== null) ? { ...(sp.min !== null ? { min: sp.min } : {}), ...(sp.max !== null ? { max: sp.max } : {}) } : null });
    }
    if (!vec3(s.dir) && !outputs.length) continue;
    out.push({
      id: /^s\d{1,6}$/.test(s.id) ? s.id : 's' + (out.length + 1), name: text(s.name, LIMITS.name) || 'Stack-up ' + (out.length + 1), // i18n-ignore: a fallback name in the file
      dir: vec3(s.dir) ? unit(s.dir) : outputs[0].dir, ...(outputs.length ? { outputs } : {}), ...(links.some((l) => l.turn) && num(s.margin, MARGIN.min, MARGIN.max) !== null ? { margin: s.margin } : {}), spec: spec && (spec.min !== null || spec.max !== null) ? { ...(spec.min !== null ? { min: spec.min } : {}), ...(spec.max !== null ? { max: spec.max } : {}) } : null, links,
    });
  }
  return out;
}

const f4 = (v) => (Number.isFinite(v) ? String(+v.toFixed(4)) : '');

/** The stack-up as CSV: one row per link (ranked), then the results. */
export function csv(stack, res, instName = (id) => id || '') {
  const head = [t('stack.csv.rank'), t('stack.csv.link'), t('stack.csv.part'), t('stack.csv.sign'), t('stack.csv.nominal'), t('stack.csv.up'), t('stack.csv.lo'), t('stack.csv.mean'), t('stack.csv.tol'), t('stack.csv.wc'), t('stack.csv.rss'), t('stack.csv.source'), t('stack.csv.effect')];
  const lines = [head.map(cell).join(',')];
  for (const r of res.rows) lines.push([r.rank, r.link.label, instName(r.link.inst), r.a > 0 ? '+' : '-', f4(r.link.nominal), f4(r.link.up), f4(r.link.lo), f4(r.mean), f4(r.t), f4(r.wcShare * 100), f4(r.rssShare * 100), t('stack.source.' + r.link.source), f4(r.a)].map(cell).join(','));
  lines.push('');
  lines.push([t('stack.csv.result'), t('stack.csv.nominal'), t('stack.csv.mean'), t('stack.csv.tol'), t('stack.csv.min'), t('stack.csv.max')].map(cell).join(','));
  lines.push([t('stack.r.wc'), f4(res.nominal), f4(res.mean), f4(res.wc.tol), f4(res.wc.min), f4(res.wc.max)].map(cell).join(','));
  lines.push([t('stack.r.rss'), f4(res.nominal), f4(res.mean), f4(res.rss.tol), f4(res.rss.min), f4(res.rss.max)].map(cell).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

/** A vector stack-up as CSV: one row per link, one per input with its effect and share for every direction, then the results. */
export function csvVector(stack, vres, instName = (id) => id || '') {
  const turns = hasTurns(stack), nameOf = (o) => (o.id === 'gap' ? t('stack.out.gap') : o.name);
  const head = [t('stack.csv.link'), t('stack.csv.part'), t('stack.csv.sign'), 'dx', 'dy', 'dz', t('stack.csv.nominal'), t('stack.csv.up'), t('stack.csv.lo'), t('stack.col.swing'), t('stack.csv.source'), ...(turns ? [t('stack.csv.kind')] : [])];
  const lines = [head.map(cell).join(',')];
  for (const l of stack.links) {
    const u = l.turn ? l.turn.axis : l.dir || [1, 0, 0];
    lines.push([l.label, instName(l.inst), l.sign < 0 ? '-' : '+', f4(u[0]), f4(u[1]), f4(u[2]), f4(l.turn ? l.turn.angle : l.nominal), f4(l.turn ? l.turn.up : l.up), f4(l.turn ? l.turn.lo : l.lo), l.ang ? f4((l.ang.up - l.ang.lo) / 2) : '', t('stack.source.' + l.source), ...(turns ? [t(l.turn ? 'stack.kind.turn' : 'stack.kind.len')] : [])].map(cell).join(','));
  }
  lines.push('');
  lines.push([t('stack.csv.link'), t('stack.csv.input'), t('stack.csv.tol'), ...vres.outputs.flatMap((o) => [t('stack.csv.effect_of', { name: nameOf(o) }), t('stack.csv.share_of', { name: nameOf(o) })])].map(cell).join(','));
  for (const r of inputTable(stack, vres)) lines.push([r.link.label, t('stack.kind.' + r.kind), f4(r.t), ...r.per.flatMap((p) => [p.effect === null ? '' : f4(p.effect), f4(p.share * 100)])].map(cell).join(','));
  lines.push('');
  if (vres.turns) lines.push([t('stack.r.end'), 'X', f4(vres.end[0]), 'Y', f4(vres.end[1]), 'Z', f4(vres.end[2])].map(cell).join(','));
  lines.push([t('stack.csv.dir'), t('stack.csv.result'), t('stack.csv.nominal'), t('stack.csv.mean'), t('stack.csv.tol'), t('stack.csv.min'), t('stack.csv.max'), ...(vres.turns ? [t('stack.csv.margin')] : [])].map(cell).join(','));
  const ranged = !vres.turns && hasAngles(stack);
  for (const o of vres.outputs) {
    const name = nameOf(o);
    lines.push([name, t(vres.turns ? 'stack.r.guaranteed' : 'stack.r.wc'), f4(o.nominal), f4(o.mean), f4(o.wc.tol), f4(o.wc.min), f4(o.wc.max), ...(vres.turns ? [f4(o.guaranteed.margin)] : [])].map(cell).join(','));
    lines.push([name, t(vres.turns ? 'stack.r.rss_first' : 'stack.r.rss'), f4(o.nominal), f4(o.mean), f4(o.rss.tol), f4(o.rss.min), f4(o.rss.max)].map(cell).join(','));
    if (ranged) { const g = guaranteedRange(stack, o.dir); lines.push([name, t('stack.r.guaranteed'), f4(o.nominal), f4(o.mean), f4((g.max - g.min) / 2), f4(g.min), f4(g.max)].map(cell).join(',')); }
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}
