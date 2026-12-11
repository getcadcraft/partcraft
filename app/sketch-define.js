/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-define.js: Fully define a sketch in one step (MW.233; DOM-free).
 *
 *   plan(sk, { tol, anchor, straighten, skip }) → what would be added, without touching sk:
 *     { relations: [{ key, type, refs, on, nearly }], dimensions: [{ key, type, refs, value, relation? }],
 *       dofBefore, dofAfter, anchor (point id measured from, 'O' = the origin), anchorChoices: [ids] (empty when a point lies on
 *       the origin), limited (over `limit` curves), straightenOff (too big to straighten), moved (mm the geometry would move),
 *       geometry (positions and radii to take first, when straightening moved something; else null) }
 *   apply(sk, plan, { skip }) → { relations, dimensions, made: [constraint ids] }   mutates sk (one change for the caller's undo)
 *
 * Step A: relations the geometry shows. Each candidate is kept only when every equation of it is new (not implied by what is
 * there or already chosen), so degrees of freedom go down and nothing is said twice. One that holds as the geometry is now
 * (the smallest move that would meet it is below EXACT) is "exact"; one only within the tolerances is taken when `straighten`
 * is on, and then only if the sketch still solves cleanly. Without `straighten` nothing moves.
 * Step B: dimensions for what still moves, each with the value it measures now: an anchor, then diameters, radii, line
 * lengths, ellipse axes, then horizontal / vertical distances from the anchor (a distance of nothing is said as a
 * Horizontal / Vertical relation).
 */
import * as S from './sketch.js';
import { solveSketch, rowsOf } from './solver.js';
import * as LK from './sketch-link.js';
import * as SP from './sketch-spline.js';

export const TOL = Object.freeze({ angle: 0.5, rel: 0.5, abs: 0.01, point: 0.01 });   // degrees, percent of a length, mm, mm
export const LIMIT = 2000;           // more curves than this: coincident, horizontal, vertical and tangent only
export const STRAIGHTEN_LIMIT = 300; // more curves than this: nothing that moves the geometry
const EXACT = 5e-7;                  // mm: a relation this close to true moves nothing
const CHECK_ROWS = 800;             // above this many equations the whole-sketch check at the end is left to the solver

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const keyOf = (type, refs) => type + ':' + refs.join(',');

// ---------------------------------------------------------------- running rank (sparse elimination over named variables)

class Basis {
  constructor() { this.byCol = new Map(); this.order = []; }
  get rank() { return this.order.length; }
  /** Add one equation's row. True when it says something new. */
  push(d) {
    let norm = 0;
    for (const w of d.values()) norm += w * w;
    norm = Math.sqrt(norm);
    if (!(norm > 1e-12)) return false;
    const v = new Map([...d].map(([k, w]) => [k, w / norm]));
    for (;;) {
      let best = null;
      for (const k of v.keys()) { const p = this.byCol.get(k); if (p && (!best || p.at < best.at)) best = p; }
      if (!best) break;
      const f = v.get(best.col);
      v.delete(best.col);
      for (const [k, w] of best.row) {
        const n = (v.get(k) || 0) - f * w;
        if (Math.abs(n) > 1e-12) v.set(k, n); else v.delete(k);
      }
    }
    let col = null, big = 1e-7;
    for (const [k, w] of v) if (Math.abs(w) > big) { big = Math.abs(w); col = k; }
    if (col === null) return false;
    const piv = v.get(col), row = new Map();
    for (const [k, w] of v) if (k !== col) row.set(k, w / piv);
    const p = { col, row, at: this.order.length };
    this.byCol.set(col, p); this.order.push(p);
    return true;
  }
  /** All of these rows or none. */
  pushAll(rows) {
    const mark = this.order.length;
    for (const r of rows) {
      if (this.push(r.d)) continue;
      while (this.order.length > mark) this.byCol.delete(this.order.pop().col);
      return false;
    }
    return true;
  }
}

/** The smallest move of the variables that would meet these equations (linearised): 0 when they hold already. */
function moveNeeded(rows) {
  const m = rows.length;
  const dot = (a, b) => { let s = 0; for (const [k, v] of a) s += v * (b.get(k) || 0); return s; };
  const A = rows.map((a, i) => [...rows.map((b, j) => dot(a.d, b.d) * (i === j ? 1 + 1e-12 : 1)), a.r]);
  for (let c = 0; c < m; c++) {
    if (!(Math.abs(A[c][c]) > 1e-30)) return Math.abs(A[c][m]) > EXACT ? Infinity : 0;
    for (let i = c + 1; i < m; i++) { const f = A[i][c] / A[c][c]; for (let j = c; j <= m; j++) A[i][j] -= f * A[c][j]; }
  }
  const y = new Array(m).fill(0);
  for (let i = m - 1; i >= 0; i--) { let s = A[i][m]; for (let j = i + 1; j < m; j++) s -= A[i][j] * y[j]; y[i] = s / A[i][i]; }
  return Math.sqrt(Math.abs(rows.reduce((s, r, i) => s + r.r * y[i], 0)));
}

// ---------------------------------------------------------------- the sketch as it is

/** Everything looked up often, for one state of the working sketch. */
function look(sk) {
  const byId = new Map(sk.entities.map((e) => [e.id, e]));
  byId.set(S.ORIGIN, { id: S.ORIGIN, type: 'point', x: 0, y: 0 });
  const linked = LK.copies(sk);
  const own = sk.entities.filter((e) => !linked.has(e.id));
  const curves = own.filter((e) => e.type !== 'point');
  const points = own.filter((e) => e.type === 'point');
  // points joined by point-to-point coincidences (union-find), with the relations of each group
  const up = new Map();
  const root = (a) => { let r = a; while (up.has(r)) r = up.get(r); if (r !== a) up.set(a, r); return r; };
  const pairs = new Map();
  const join = (c) => {
    const [a, b] = c.refs;
    if (byId.get(a)?.type !== 'point' || byId.get(b)?.type !== 'point') return;
    const ra = root(a), rb = root(b), list = [...(pairs.get(ra) || []), ...(ra !== rb ? pairs.get(rb) || [] : []), c];
    if (ra !== rb) { up.set(rb, ra); pairs.delete(rb); }
    pairs.set(ra, list);
  };
  for (const c of sk.constraints) if (c.type === 'coincident') join(c);
  const P = (id) => { const p = byId.get(id); return [p.x, p.y]; };
  return { sk, byId, linked, curves, points, P, root, join, pairsOf: (id) => pairs.get(root(id)) || [] };
}

/** A small sketch with only what these relations need: their entities, those entities' points, and the coincidences between them. */
function mini(W, cands, extra = []) {
  const ents = new Map();
  const take = (id) => {
    const e = W.byId.get(id);
    if (!e || id === S.ORIGIN || ents.has(id)) return;
    ents.set(id, e);
    if (e.type !== 'point') for (const p of S.pointsOf(e)) take(p);
  };
  for (const c of cands) for (const r of c.refs) take(r);
  const co = new Set(extra);
  for (const id of [...ents.keys()]) if (ents.get(id).type === 'point') for (const k of W.pairsOf(id)) co.add(k);
  for (const k of co) for (const r of k.refs) take(r);
  return { seq: 1e6, entities: [...ents.values()], constraints: [...co, ...cands] };
}

let serial = 0;
/** The rows of one candidate at the working geometry, or null when it does not apply. */
function rowsFor(W, type, refs) {
  const m = S.matchSig(W.sk, type, refs);
  if (!m) return null;
  const c = { id: 'zz' + (++serial), type, refs: m.refs };   // its own name: a point on a curve brings a variable of its own
  const scratch = mini(W, [c]);
  scratch.constraints = scratch.constraints.filter((k) => k !== c);
  const meas = S.measure(scratch, type, m.refs, m.sig);
  if (meas.sign !== undefined) c.sign = meas.sign;
  if (meas.kind !== undefined) c.kind = meas.kind;
  if (S.CONSTRAINTS[type].dim) c.value = meas.value;
  if (type === 'coincident' && m.sig === 'PS') c.u = SP.closestParam(S.curveBS(W.sk, W.byId.get(m.refs[1])), W.P(m.refs[0]));
  scratch.constraints.push(c);
  const rows = rowsOf(scratch, (cid) => cid === c.id).rows;
  return rows.length ? { c, rows, own: m.sig === 'PS' && type === 'coincident' ? 1 : 0 } : null;   // own: variables it brings
}

// ---------------------------------------------------------------- candidates for step A

/** Groups of values that agree within `tol(v)`, as chains: [[item, item, …], …] (only groups of two or more). */
function chains(items, value, tol) {
  const sorted = items.map((it) => [value(it), it]).sort((a, b) => a[0] - b[0]);
  const out = [];
  let run = [];
  for (const [v, it] of sorted) {
    if (run.length && v - run[0][0] > tol(run[0][0])) { if (run.length > 1) out.push(run.map((q) => q[1])); run = []; }
    run.push([v, it]);
  }
  if (run.length > 1) out.push(run.map((q) => q[1]));
  return out;
}

/** Points within `tol` of each other: [[ids]] (a grid of cells `tol` wide). */
function clusters(W, ids, tol) {
  const cell = Math.max(tol, 1e-9), grid = new Map(), groups = [];
  for (const id of ids) {
    const [x, y] = W.P(id), i = Math.floor(x / cell), j = Math.floor(y / cell);
    let g = null;
    for (let di = -1; di <= 1 && !g; di++) for (let dj = -1; dj <= 1 && !g; dj++) g = (grid.get((i + di) + ',' + (j + dj)) || []).find((q) => dist(W.P(q[0]), [x, y]) <= tol) || null;
    if (g) { g.push(id); continue; }
    g = [id]; groups.push(g);
    const k = i + ',' + j;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(g);
  }
  return groups.filter((g) => g.length > 1);
}

function directions(W) {
  return W.curves.filter((e) => e.type === 'line').map((e) => {
    const a = W.P(e.p1), b = W.P(e.p2), len = dist(a, b);
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) % Math.PI;
    if (ang < 0) ang += Math.PI;
    return { id: e.id, e, a, b, len, ang };
  }).filter((q) => q.len > 1e-9);
}

/** The step A passes, in the order they are tried. Each yields [type, refs]; a pass sees the working sketch the earlier ones left. */
function passes(tol, limited) {
  const at = tol.angle * Math.PI / 180;
  const fold = (d) => { d = Math.abs(d) % Math.PI; return Math.min(d, Math.PI - d); };
  const centreKeys = (W) => {
    const set = new Map();
    for (const e of W.curves) if (e.type === 'circle' || e.type === 'arc' || e.type === 'ellipse') if (!set.has(e.c)) set.set(e.c, e);
    return set;
  };
  const sameCurve = (W) => {
    const of = new Map();
    for (const e of W.curves) if (e.type === 'line' || e.type === 'arc') for (const p of [...S.endsOf(e), ...(e.type === 'arc' ? [e.c] : [])]) { if (!of.has(p)) of.set(p, new Set()); of.get(p).add(e.id); }
    return (a, b) => [...(of.get(a) || [])].some((id) => of.get(b)?.has(id));
  };

  function* coincident(W) {
    const centres = centreKeys(W), same = sameCurve(W);
    for (const g of clusters(W, [S.ORIGIN, ...W.points.map((p) => p.id)], tol.point)) {
      // the origin first, then ends and loose points; centres alone are said as Concentric later
      const ends = g.filter((id) => id === S.ORIGIN || !centres.has(id)), mids = g.filter((id) => id !== S.ORIGIN && centres.has(id));
      const first = ends[0] ?? mids[0];
      const rest = [...ends.slice(1), ...(ends.length ? mids.slice(0, 1) : [])];
      for (const id of rest) if (!same(first, id)) yield ['coincident', [first, id]];
    }
  }
  function* level(W) {
    for (const l of directions(W)) {
      if (fold(l.ang) <= at) yield ['horizontal', [l.id]];
      else if (fold(l.ang - Math.PI / 2) <= at) yield ['vertical', [l.id]];
    }
  }
  function* tangent(W) {
    const byRoot = new Map();
    for (const e of W.curves) if (e.type === 'line' || e.type === 'arc') for (const p of S.endsOf(e)) { const r = W.root(p); if (!byRoot.has(r)) byRoot.set(r, []); byRoot.get(r).push([e, p]); }
    const dirAt = (e, p) => {
      if (e.type === 'line') { const a = W.P(e.p1), b = W.P(e.p2); return Math.atan2(b[1] - a[1], b[0] - a[0]); }
      const c = W.P(e.c), q = W.P(p); return Math.atan2(q[1] - c[1], q[0] - c[0]) + Math.PI / 2;
    };
    for (const g of byRoot.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const [a, pa] = g[i], [b, pb] = g[j];
      if (a === b || (a.type === 'line' && b.type === 'line')) continue;
      if (fold(dirAt(a, pa) - dirAt(b, pb)) <= at) yield ['tangent', [a.id, b.id]];
    }
  }
  function* concentric(W) {
    const round = W.curves.filter((e) => e.type === 'circle' || e.type === 'arc' || e.type === 'ellipse');
    const byCentre = new Map();
    for (const e of round) if (!byCentre.has(e.c)) byCentre.set(e.c, e);
    for (const g of clusters(W, [...byCentre.keys()].filter((id) => id !== S.ORIGIN), tol.point)) {
      const es = g.map((id) => byCentre.get(id)), base = es.find((e) => e.type !== 'ellipse') || es[0];
      for (const e of es) if (e !== base) yield ['concentric', [base.id, e.id]];
    }
  }
  function* collinear(W) {
    const lines = directions(W);
    for (const g of chains(lines, (l) => (l.ang > Math.PI - at ? l.ang - Math.PI : l.ang), () => at)) {
      const ang = g[0].ang, n = [-Math.sin(ang), Math.cos(ang)];
      for (const run of chains(g, (l) => l.a[0] * n[0] + l.a[1] * n[1], () => tol.point)) for (let i = 1; i < run.length; i++) yield ['collinear', [run[0].id, run[i].id]];
    }
  }
  function* parallel(W) {
    for (const g of chains(directions(W), (l) => (l.ang > Math.PI - at ? l.ang - Math.PI : l.ang), () => at)) for (let i = 1; i < g.length; i++) yield ['parallel', [g[i - 1].id, g[i].id]];
  }
  function* perpendicular(W) {
    const lines = directions(W);
    const square = (a, b) => Math.abs(fold(a.ang - b.ang) - Math.PI / 2) <= at;
    const byRoot = new Map();
    for (const l of lines) for (const p of [l.e.p1, l.e.p2]) { const r = W.root(p); if (!byRoot.has(r)) byRoot.set(r, []); byRoot.get(r).push(l); }
    // corners first (they read best), then one line of each direction against the others
    for (const g of byRoot.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (g[i] !== g[j] && square(g[i], g[j])) yield ['perpendicular', [g[i].id, g[j].id]];
    const reps = [];
    for (const l of lines) if (reps.length < 200 && !reps.some((r) => fold(r.ang - l.ang) <= at)) reps.push(l);
    for (let i = 0; i < reps.length; i++) for (let j = i + 1; j < reps.length; j++) if (square(reps[i], reps[j])) yield ['perpendicular', [reps[i].id, reps[j].id]];
  }
  function* onCurve(W) {
    const pts = [...new Set([...W.curves.flatMap((e) => (e.type === 'circle' ? [e.c] : e.type === 'arc' ? [e.s, e.e, e.c] : e.type === 'line' ? [e.p1, e.p2] : S.endsOf(e))), ...S.loosePoints(W.sk).map((p) => p.id)])].filter((id) => !W.linked.has(id) && id !== S.ORIGIN);
    const bsCurves = W.curves.filter((e) => S.isBSCurve(e));
    const shapes = [];
    if (bsCurves.length <= 50) for (const e of bsCurves) { try { const bs = S.curveBS(W.sk, e), t = SP.tessellate(bs, 8); shapes.push({ e, bs, x0: Math.min(...t.map((p) => p[0])), x1: Math.max(...t.map((p) => p[0])), y0: Math.min(...t.map((p) => p[1])), y1: Math.max(...t.map((p) => p[1])) }); } catch { /* a curve without a shape */ } }
    for (const e of W.curves) {
      if (e.type !== 'line' && e.type !== 'circle' && e.type !== 'arc') continue;
      const own = new Set(S.pointsOf(e).map(W.root));
      const g = e.type === 'line' ? { a: W.P(e.p1), b: W.P(e.p2) } : { c: W.P(e.c), r: S.radiusOf(W.sk, e), arc: e.type === 'arc' ? S.arcAngles(W.sk, e) : null };
      for (const id of pts) {
        const p = W.P(id);
        if (g.a) {
          const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], l = Math.hypot(dx, dy);
          const t = ((p[0] - g.a[0]) * dx + (p[1] - g.a[1]) * dy) / (l * l);
          if (!(t > 0 && t < 1) || Math.abs(dx * (p[1] - g.a[1]) - dy * (p[0] - g.a[0])) / l > tol.point) continue;
        } else {
          if (Math.abs(dist(p, g.c) - g.r) > tol.point) continue;
          if (g.arc) { let a = Math.atan2(p[1] - g.c[1], p[0] - g.c[0]) - g.arc.a0; while (a < 0) a += 2 * Math.PI; if (a > g.arc.sweep) continue; }
        }
        if (!own.has(W.root(id))) yield ['coincident', [id, e.id]];
      }
    }
    for (const s of shapes) {
      const own = new Set(S.pointsOf(s.e).map(W.root));
      for (const id of pts) {
        const p = W.P(id);
        if (own.has(W.root(id)) || p[0] < s.x0 - 1 || p[0] > s.x1 + 1 || p[1] < s.y0 - 1 || p[1] > s.y1 + 1) continue;
        if (dist(SP.pointAt(s.bs, SP.closestParam(s.bs, p)), p) <= tol.point) yield ['coincident', [id, s.e.id]];
      }
    }
  }
  const sameSize = (v) => Math.max(tol.rel / 100 * v, tol.abs);
  function* equal(W) {
    for (const g of chains(directions(W), (l) => l.len, sameSize)) for (let i = 1; i < g.length; i++) yield ['equal', [g[i - 1].id, g[i].id]];
    for (const g of chains(W.curves.filter((e) => e.type === 'circle' || e.type === 'arc'), (e) => S.radiusOf(W.sk, e), sameSize)) for (let i = 1; i < g.length; i++) yield ['equal', [g[i - 1].id, g[i].id]];
  }
  return limited ? [coincident, level, tangent] : [coincident, level, tangent, concentric, collinear, parallel, perpendicular, onCurve, equal];
}

// ---------------------------------------------------------------- the plan

const snapshot = (sk) => new Map(sk.entities.filter((e) => e.type === 'point' || e.type === 'circle' || e.type === 'ellipse').map((e) => [e.id, e.type === 'point' ? [e.x, e.y] : [e.r]]));
function movedFrom(before, sk) {
  let worst = 0;
  for (const e of sk.entities) {
    const b = before.get(e.id);
    if (!b) continue;
    worst = Math.max(worst, e.type === 'point' ? Math.hypot(e.x - b[0], e.y - b[1]) : Math.abs(e.r - b[0]));
  }
  return worst;
}

/** The basis of everything the sketch says now. */
function baseOf(sk) {
  const all = rowsOf(sk), basis = new Basis();
  for (const r of all.rows) basis.push(r.d);
  return { basis, vars: all.vars, rows: all.rows.length };
}

export function plan(sk, { tol = {}, anchor = null, straighten = false, skip = new Set(), limit = LIMIT } = {}) {
  const T = { ...TOL };
  for (const [k, v] of Object.entries(tol)) if (k in TOL && Number.isFinite(v) && v >= 0) T[k] = v;
  let w = S.clone(sk);
  const before = snapshot(sk);
  let W = look(w);
  let { basis, vars, rows } = baseOf(w);
  const dofBefore = vars - basis.rank;
  const limited = W.curves.length > limit;
  const straightenOff = W.curves.length > STRAIGHTEN_LIMIT;
  const bend = straighten && !straightenOff;
  const clean = bend ? solveSketch(S.clone(w)) : null;
  const size = Math.max(1, S.extent(sk));
  const relations = [];
  let straightened = false;

  for (const pass of passes(T, limited)) {
    for (const [type, refs] of pass(W)) {
      const key = keyOf(type, refs);
      const got = rowsFor(W, type, refs);
      if (!got) continue;
      const nearly = moveNeeded(got.rows) > EXACT;
      if (nearly && !bend) continue;
      if (skip.has(key)) { relations.push({ key, type, refs, on: false, nearly }); continue; }
      if (!nearly) {
        if (!basis.pushAll(got.rows)) continue;
        let made;
        try { made = S.addConstraint(w, type, refs); } catch { continue; }   // (cannot happen for a candidate that has rows)
        if (made.type === 'coincident') W.join(made);
        rows += got.rows.length; vars += got.own;
      } else {
        const trial = S.clone(w);
        try { S.addConstraint(trial, type, refs); } catch { continue; }
        const r = solveSketch(trial);
        if (!r.ok || r.conflicts.length > clean.conflicts.length || r.redundant.length > clean.redundant.length || movedFrom(before, trial) > 0.05 * size) continue;
        w = trial; W = look(w); straightened = true;
        ({ basis, vars, rows } = baseOf(w));
      }
      relations.push({ key, type, refs, on: true, nearly });
    }
  }

  // ---- step B
  const dimensions = [];
  let from = null, anchorChoices = [];
  if (!limited) {
    const add = (type, refs, relation = false) => {
      const got = rowsFor(W, type, refs);
      if (!got || !basis.pushAll(got.rows)) return false;
      const value = relation ? undefined : got.c.value;
      dimensions.push({ key: keyOf(type, refs), type, refs, ...(relation ? { relation: true } : { value }) });
      rows += got.rows.length;
      return true;
    };
    /** A horizontal or vertical distance from a to b; none apart is said as the relation. */
    const along = (a, b, axis) => {
      const d = Math.abs(W.P(b)[axis] - W.P(a)[axis]);
      return d > EXACT ? add(axis === 0 ? 'hdistance' : 'vdistance', [a, b]) : add(axis === 0 ? 'vertical' : 'horizontal', [a, b], true);
    };
    const free = () => vars - basis.rank > 0;
    const pts = W.points.map((p) => p.id);
    const onOrigin = pts.some((id) => W.root(id) === W.root(S.ORIGIN));
    if (onOrigin || !pts.length) from = S.ORIGIN;
    else {
      anchorChoices = [...pts].sort((a, b) => W.P(a)[0] - W.P(b)[0] || W.P(a)[1] - W.P(b)[1]);
      // the lowest of the leftmost points unless the person chose one
      from = pts.includes(anchor) ? anchor : anchorChoices[0];
      if (free()) { along(S.ORIGIN, from, 0); along(S.ORIGIN, from, 1); }
    }
    for (const e of W.curves) if (free() && e.type === 'circle') add('diameter', [e.id]);
    for (const e of W.curves) if (free() && e.type === 'arc') add('radius', [e.id]);
    for (const e of W.curves) if (free() && e.type === 'line') add('distance', [e.id]);
    for (const e of W.curves) if (free() && e.type === 'ellipse') { add('major', [e.id]); add('minor', [e.id]); }
    const home = W.P(from);
    for (const id of [...pts].sort((a, b) => dist(W.P(a), home) - dist(W.P(b), home))) {
      if (!free()) break;
      if (id === from) continue;
      along(from, id, 0); along(from, id, 1);
    }
  }
  const dofAfter = vars - basis.rank;

  // the whole sketch with everything added, solved: it must not move and must not be over defined
  if (rows <= CHECK_ROWS) {
    const trial = S.clone(w);
    addItems(trial, dimensions);
    const was = solveSketch(S.clone(sk)), r = solveSketch(trial);
    if (r.redundant.length > was.redundant.length || r.conflicts.length > was.conflicts.length) {
      const bad = new Set([...r.redundant, ...r.conflicts]);
      const drop = new Set(trial.constraints.filter((c) => bad.has(c.id)).map((c) => keyOf(c.type, c.refs)));
      for (let i = dimensions.length - 1; i >= 0; i--) if (drop.has(dimensions[i].key)) dimensions.splice(i, 1);
    }
  }
  const moved = movedFrom(before, w);
  const geometry = straightened && moved > 0 ? snapshot(w) : null;
  return { relations, dimensions, dofBefore, dofAfter, anchor: from, anchorChoices, limited, straightenOff, moved, geometry, curves: W.curves.length };
}

function addItems(sk, items) {
  const made = [];
  for (const it of items) {
    try {
      const c = S.addConstraint(sk, it.type, it.refs, it.value);
      made.push(c.id);
    } catch { /* what it needs was left out (an unticked relation) */ }
  }
  return made;
}

/** Add the ticked items of a plan to the sketch it was made from. */
export function apply(sk, p, { skip = new Set() } = {}) {
  if (p.geometry) for (const e of sk.entities) {
    const g = p.geometry.get(e.id);
    if (!g) continue;
    if (e.type === 'point') [e.x, e.y] = g; else [e.r] = g;
  }
  const rels = p.relations.filter((r) => r.on && !skip.has(r.key));
  const dims = p.dimensions.filter((d) => !skip.has(d.key));
  const a = addItems(sk, rels), b = addItems(sk, dims);
  return { relations: a.length, dimensions: b.length, made: [...a, ...b] };
}
