/* SPDX-License-Identifier: Apache-2.0 */
/**
 * solver.js — numerical solver and constraint analysis for sketch.js sketches (DOM-free).
 *
 * Variables: every point's x, y, every circle's radius and every ellipse's minor radius, a fit spline's end angles a0 / a1
 * where it has them (a tangent relation at that end sets one; the origin is a constant) and, for a point on a spline or conic,
 * where along the curve it is (the relation's `u`; ORS4.20). A linked pattern's copies have none: they follow the originals
 * (sketch-link.js), so a drag or a relation on a copy moves the original. Reference dimensions take their values after.
 * Solve: damped Newton with the least-norm step  dx = Jᵀ (J Jᵀ + μI)⁻¹ (−r)  plus a halving line
 * search and Levenberg–Marquardt style growth of μ when a step does not help. The least-norm
 * step moves the sketch as little as possible, so it stays near where it was.
 * Jacobian rows are central differences over each equation's own variables (sparse).
 *
 * Analysis (at the solved geometry): Gram–Schmidt over the rows in the order the relations
 * were made → rank, redundant relations (rows already implied by earlier ones), degrees of
 * freedom = variables − rank. A variable is determined when its unit vector lies in the row
 * space (Σ q_k² = 1 over the orthonormal basis), so each entity can be coloured under- or
 * fully defined. Relations still not met after solving are conflicts.
 *
 *   solveSketch(sk, { pin: Map(pointId → [x, y]), pinRadius: Map(circleId → r) })
 *     → { ok, status: 'empty'|'under'|'full'|'over', dof, conflicts: [cid], redundant: [cid],
 *         determined: Set(entityId), iterations }
 */
import { equations, pointsOf, extent, ORIGIN, byId, curveBS, refreshDriven, matchSig, measure } from './sketch.js';
import * as SP from './sketch-spline.js';
import * as LK from './sketch-link.js';
import { rebuildBlends, dependentPoints } from './sketch-blend.js';   // 0.14 MW.421
import { layoutPaths } from './sketch-text-path.js';   // 0.16 MW.1275

/** The point-on-curve relations, each with the curve it runs along. */
const onCurves = (sk) => sk.constraints.filter((c) => c.type === 'coincident' && matchSig(sk, c.type, c.refs)?.sig === 'PS');
const onCurve = (sk, c) => byId(sk, matchSig(sk, c.type, c.refs).refs[1]);

function buildVars(sk, pinned = new Set()) {
  const vars = new Map();
  const x = [];
  const linked = LK.copies(sk);
  const blendOwn = dependentPoints(sk);   // 0.14 MW.421: a blend's own control points are rebuilt from its two curves: never unknowns
  for (const e of sk.entities) {
    if (e.type === 'point' && !pinned.has(e.id) && !linked.has(e.id) && !blendOwn.has(e.id)) { vars.set(e.id, [x.length, x.length + 1]); x.push(e.x, e.y); }
  }
  for (const e of sk.entities) {
    if (linked.has(e.id)) continue;
    if ((e.type === 'circle' || e.type === 'ellipse') && !pinned.has(e.id)) { vars.set(e.id, x.length); x.push(e.r); }
    if (e.type === 'spline') for (const k of ['a0', 'a1']) if (Number.isFinite(e[k])) { vars.set(e.id + ':' + k, x.length); x.push(e[k]); }
  }
  for (const c of onCurves(sk)) {
    // where along the curve: the stored place, or the nearest one when it no longer fits the curve (its points were edited)
    let u = c.u;
    try {
      const bs = curveBS(sk, onCurve(sk, c)), [lo, hi] = SP.domain(bs);
      if (!(u >= lo && u <= hi)) u = SP.closestParam(bs, [byId(sk, c.refs[0]).x ?? 0, byId(sk, c.refs[0]).y ?? 0]);
    } catch { u = Number.isFinite(u) ? u : 0; }
    vars.set(c.id + ':u', x.length); x.push(u);
  }
  // MW.233: a driven Offset: the pieces' common distance is a variable (starting where the geometry is)
  for (const c of sk.constraints) {
    if (c.type !== 'offset' || !c.driven) continue;
    const m = matchSig(sk, c.type, c.refs);
    if (!m) continue;
    const now = measure(sk, c.type, m.refs, m.sig);
    vars.set(c.id + ':d', x.length); x.push((c.sign || 1) * (now.sign || 1) * now.value);
  }
  return { vars, x };
}

function writeBack(sk, vars, x) {
  for (const e of sk.entities) {
    const v = vars.get(e.id);
    if (v === undefined) continue;
    if (e.type === 'point') { e.x = x[v[0]]; e.y = x[v[1]]; } else if (e.type === 'circle') e.r = x[v];
    else if (e.type === 'ellipse') e.r = Math.abs(x[v]);
  }
  for (const e of sk.entities) {
    if (e.type !== 'spline') continue;
    for (const k of ['a0', 'a1']) { const v = vars.get(e.id + ':' + k); if (v !== undefined) e[k] = Math.atan2(Math.sin(x[v]), Math.cos(x[v])); }
  }
  for (const c of sk.constraints) { const v = vars.get(c.id + ':u'); if (v !== undefined) c.u = x[v]; }
  LK.applyPatterns(sk);
}

function residuals(eqs) { return eqs.map((q) => q.f()); }
const norm2 = (r) => r.reduce((s, v) => s + v * v, 0);

/** Sparse Jacobian rows: [Map(varIndex → ∂f/∂x)] */
export function jacobian(eqs, x) {
  return eqs.map((q) => {
    const row = new Map();
    for (const k of q.deps) {
      if (row.has(k)) continue;
      const x0 = x[k], h = 1e-6 * Math.max(1, Math.abs(x0));
      x[k] = x0 + h; const fp = q.f();
      x[k] = x0 - h; const fm = q.f();
      x[k] = x0;
      const d = (fp - fm) / (2 * h);
      if (d !== 0) row.set(k, d);
    }
    return row;
  });
}

function sparseDot(a, b) {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0;
  for (const [k, v] of a) { const w = b.get(k); if (w !== undefined) s += v * w; }
  return s;
}

/** Solve the symmetric positive (semi)definite m×m system by Cholesky; null if it breaks down. */
function cholSolve(A, b) {
  const n = b.length;
  const L = A.map((r) => r.slice());
  for (let j = 0; j < n; j++) {
    let s = L[j][j];
    for (let k = 0; k < j; k++) s -= L[j][k] * L[j][k];
    if (!(s > 0)) return null;
    const d = Math.sqrt(s);
    L[j][j] = d;
    for (let i = j + 1; i < n; i++) {
      let t = L[i][j];
      for (let k = 0; k < j; k++) t -= L[i][k] * L[j][k];
      L[i][j] = t / d;
    }
  }
  const y = new Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; }
  const z = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * z[k]; z[i] = s / L[i][i]; }
  return z;
}

export function newton(eqs, x, tol, maxIter = 100) {
  let r = residuals(eqs);
  let f = norm2(r);
  let mu = 1e-12;
  let it = 0;
  for (; it < maxIter; it++) {
    if (r.every((v) => Math.abs(v) <= tol)) return { ok: true, it };
    const J = jacobian(eqs, x);
    const m = J.length;
    const A = [];
    let scale = 0;
    for (let i = 0; i < m; i++) {
      A.push(new Array(m));
      for (let j = 0; j <= i; j++) { const v = sparseDot(J[i], J[j]); A[i][j] = v; if (j < i) A[j][i] = v; }
      scale = Math.max(scale, A[i][i]);
    }
    let improved = false;
    for (let tries = 0; tries < 12 && !improved; tries++) {
      const B = A.map((row, i) => row.map((v, j) => (i === j ? v + mu * Math.max(scale, 1e-12) + 1e-300 : v)));
      const y = cholSolve(B, r.map((v) => -v));
      if (!y) { mu *= 100; continue; }
      const dx = new Array(x.length).fill(0);
      J.forEach((row, i) => { for (const [k, v] of row) dx[k] += v * y[i]; });
      const x0 = x.slice();
      let alpha = 1;
      for (let ls = 0; ls < 20; ls++) {
        for (let k = 0; k < x.length; k++) x[k] = x0[k] + alpha * dx[k];
        const r2 = residuals(eqs), f2 = norm2(r2);
        if (f2 < f) { r = r2; f = f2; improved = true; break; }
        alpha /= 2;
      }
      if (!improved) { for (let k = 0; k < x.length; k++) x[k] = x0[k]; mu *= 100; if (mu > 1e6) break; }
      else mu = Math.max(1e-12, mu / 10);
    }
    if (!improved) return { ok: r.every((v) => Math.abs(v) <= tol), it };
  }
  return { ok: r.every((v) => Math.abs(v) <= tol), it };
}

/** MW.233: the equations of some relations as Jacobian rows keyed by variable name (not by position), with their residuals:
 *  sketch-define.js keeps its own running rank with them. → { vars: count, rows: [{ cid, r, d: Map(name → ∂f) }] } */
export function rowsOf(sk, only = () => true) {
  const { vars, x } = buildVars(sk);
  const names = new Array(x.length);
  for (const [k, v] of vars) if (Array.isArray(v)) { names[v[0]] = k + '.x'; names[v[1]] = k + '.y'; } else names[v] = k;
  const eqs = equations(sk, x, vars).filter((q) => only(q.cid));
  const J = jacobian(eqs, x);
  return { vars: x.length, rows: eqs.map((q, i) => ({ cid: q.cid, r: q.f(), d: new Map([...J[i]].map(([k, v]) => [names[k], v])) })) };
}

/** MW.233: the points and radii a driven Offset's source pieces are made of: they stay put when the copy alone can move. */
function offsetSources(sk) {
  const driven = new Set(sk.constraints.filter((c) => c.type === 'offset' && c.driven).map((c) => c.id));
  const out = new Set();
  if (!driven.size) return out;
  for (const c of sk.constraints) {
    if (!((c.type === 'offset' && driven.has(c.id)) || (c.type === 'offsetlink' && driven.has(c.of)))) continue;
    const e = byId(sk, c.refs[0]);
    if (!e) continue;
    for (const p of pointsOf(e)) if (p !== ORIGIN) out.add(p);
    if (e.type === 'circle') out.add(e.id);
  }
  return out;
}

/** Rank / redundancy / determined variables at the current geometry. */
export function analyze(sk, tolScale) {
  const { vars, x } = buildVars(sk);
  const eqs = equations(sk, x, vars);
  const tol = 1e-8 * (tolScale ?? Math.max(1, extent(sk)));
  const J = jacobian(eqs, x);
  const n = x.length;
  const Q = [];
  const redundant = new Set();
  const conflicts = new Set();
  const gave = new Set();   // relations with at least one equation of their own
  eqs.forEach((q, i) => {
    const r = q.f();
    if (Math.abs(r) > tol * 100) conflicts.add(q.cid);
    const v = new Float64Array(n);
    let vn = 0;
    for (const [k, d] of J[i]) { v[k] = d; vn += d * d; }
    vn = Math.sqrt(vn);
    if (vn < 1e-12) { redundant.add(q.cid); return; }
    for (let k = 0; k < n; k++) v[k] /= vn;
    for (let pass = 0; pass < 2; pass++) {
      for (const b of Q) {
        let d = 0;
        for (let k = 0; k < n; k++) d += b[k] * v[k];
        if (d !== 0) for (let k = 0; k < n; k++) v[k] -= d * b[k];
      }
    }
    let wn = 0;
    for (let k = 0; k < n; k++) wn += v[k] * v[k];
    wn = Math.sqrt(wn);
    if (wn < 1e-7) { redundant.add(q.cid); return; }
    for (let k = 0; k < n; k++) v[k] /= wn;
    Q.push(v);
    gave.add(q.cid);
  });
  // ORS4.20: a Fix on an arc repeats what the arc itself says (its two radii are equal): that one equation is not "too many"
  for (const c of sk.constraints) if (c.type === 'fix' && gave.has(c.id) && ['arc', 'ellipse'].includes(byId(sk, c.refs[0])?.type)) redundant.delete(c.id);
  const fixedVar = new Array(n).fill(0);
  for (const b of Q) for (let k = 0; k < n; k++) fixedVar[k] += b[k] * b[k];
  const det = (k) => fixedVar[k] > 1 - 1e-6;
  const determined = new Set([ORIGIN]);
  const linked = LK.copies(sk);
  const blendOwn = dependentPoints(sk);
  const ptDet = (id) => id === ORIGIN || blendOwn.has(id) || (vars.has(id) && vars.get(id).every(det));
  const own = (e) => {
    let ok = pointsOf(e).every(ptDet);
    if (e.type === 'circle' || e.type === 'ellipse') ok = ok && det(vars.get(e.id));
    if (e.type === 'spline') for (const k of [':a0', ':a1']) if (vars.has(e.id + k)) ok = ok && det(vars.get(e.id + k));
    return ok;
  };
  for (const e of sk.entities) if (!linked.has(e.id) && own(e)) determined.add(e.id);
  // a copy is fully defined when its originals are, and so is what places it (the pattern's centre or path)
  for (const [id, l] of linked) {
    const need = [l.src];
    if (l.pat.kind === 'circular' && typeof l.pat.center === 'string') need.push(l.pat.center);
    if (l.pat.kind === 'curve') need.push(l.pat.path, ...l.pat.items);
    if (need.every((q) => determined.has(q))) determined.add(id);
  }
  // a point "on" a curve that only fits past the curve's end is not met
  for (const c of onCurves(sk)) {
    try {
      const bs = curveBS(sk, onCurve(sk, c)), [lo, hi] = SP.domain(bs), u = x[vars.get(c.id + ':u')], eps = 1e-6 * (hi - lo);
      if (!bs.periodic && !bs.closed && (u < lo - eps || u > hi + eps)) conflicts.add(c.id);
    } catch { conflicts.add(c.id); }
  }
  // 0.14 MW.539: the points that can still move (same factorization; the origin, a projected curve's points and a copy's points never)
  const held = new Set([ORIGIN]);
  for (const e of sk.entities) if (e.proj) for (const q of pointsOf(e)) held.add(q);
  const freePts = sk.entities.filter((e) => e.type === 'point' && !held.has(e.id) && !linked.has(e.id) && vars.has(e.id) && !ptDet(e.id)).map((e) => e.id);
  const strip = (s) => [...s].filter((c) => !c.startsWith('arc:'));
  return { dof: n - Q.length, rank: Q.length, vars: n, redundant: strip(redundant), conflicts: strip(conflicts), determined, freePts };
}

/**
 * MW.1262: the targets as a starting place instead of a hold: every point goes to its target (points joined to it by a
 * point-to-point Coincident go along) and the relations then bring back only what they must, by the shortest way.
 */
function slideTo(sk, pin, tol, restore) {
  const move = new Map();
  for (const [id, to] of pin) { const p = byId(sk, id); if (p?.type === 'point') move.set(id, [to[0] - p.x, to[1] - p.y]); }
  const joins = sk.constraints.filter((c) => c.type === 'coincident' && c.refs.length === 2);
  for (let grew = true; grew;) {
    grew = false;
    for (const c of joins) {
      const [a, b] = c.refs;
      if (move.has(a) === move.has(b) || byId(sk, a)?.type !== 'point' || byId(sk, b)?.type !== 'point') continue;
      move.set(move.has(a) ? b : a, move.get(move.has(a) ? a : b)); grew = true;
    }
  }
  for (const [id, d] of move) { const p = byId(sk, id); p.x += d[0]; p.y += d[1]; }
  const { vars, x } = buildVars(sk);
  const res = newton(equations(sk, x, vars), x, tol, 100);
  if (res.ok) writeBack(sk, vars, x); else restore();
  return res;
}

/** A drag on a linked copy is a drag on its original: the same move, turned back by the copy's turn. */
function toOriginals(sk, pin, pinRadius) {
  const linked = LK.copies(sk);
  if (!linked.size) return { pin, pinRadius };
  let p = pin, pr = pinRadius;
  if (pin && [...pin.keys()].some((k) => linked.has(k))) {
    p = new Map();
    for (const [id, to] of pin) {
      const l = linked.get(id);
      if (!l) { p.set(id, to); continue; }
      const T = LK.transformOf(sk, l.pat, l.i), cur = byId(sk, id), src = byId(sk, l.src);
      const d = [to[0] - cur.x, to[1] - cur.y], co = Math.cos(-T.rot), si = Math.sin(-T.rot);
      p.set(l.src, [src.x + co * d[0] - si * d[1], src.y + si * d[0] + co * d[1]]);
    }
  }
  if (pinRadius && [...pinRadius.keys()].some((k) => linked.has(k))) pr = new Map([...pinRadius].map(([id, v]) => [linked.get(id)?.src || id, v]));
  return { pin: p, pinRadius: pr };
}

/**
 * Solve the sketch in place. Pinned points/radii are held at the given values (dragging);
 * when that cannot be met the drag is dropped and the sketch solved where it was. When the
 * relations cannot all be met the geometry is left exactly as it was and the conflicts named.
 */
export function solveSketch(sk, { pin = null, pinRadius = null, slide = false, tight = false } = {}) {
  LK.applyPatterns(sk);   // ORS4.20: copies start where their originals put them
  ({ pin, pinRadius } = toOriginals(sk, pin, pinRadius));
  const snapU = sk.constraints.map((c) => c.u);
  const snap = sk.entities.map((e) => (e.type === 'point' ? [e.x, e.y] : e.type === 'circle' || e.type === 'ellipse' ? e.r : e.type === 'spline' ? [e.a0, e.a1] : null));
  const restore = () => {
    sk.entities.forEach((e, i) => {
      if (e.type === 'point') { e.x = snap[i][0]; e.y = snap[i][1]; } else if (e.type === 'circle' || e.type === 'ellipse') e.r = snap[i];
      else if (e.type === 'spline') for (const [j, k] of [[0, 'a0'], [1, 'a1']]) if (snap[i][j] !== undefined) e[k] = snap[i][j];
    });
    sk.constraints.forEach((c, i) => { if (snapU[i] !== undefined) c.u = snapU[i]; });
    LK.applyPatterns(sk);
  };
  const tolScale = Math.max(1, extent(sk));
  const tol = (tight ? 1e-12 : 1e-9) * tolScale;   // MW.1441: a reshaped smooth join agrees to the last figures
  let res = { ok: false, it: 0 };
  let pinnedOk = false;
  if ((pin && pin.size) || (pinRadius && pinRadius.size)) {
    const pinned = new Set([...(pin?.keys() || []), ...(pinRadius?.keys() || [])]);
    for (const e of sk.entities) {
      if (pin?.has(e.id)) { [e.x, e.y] = pin.get(e.id); }
      if (pinRadius?.has(e.id)) e.r = Math.max(1e-9, pinRadius.get(e.id));
    }
    const { vars, x } = buildVars(sk, pinned);
    res = newton(equations(sk, x, vars), x, tol, 60);
    if (res.ok) { writeBack(sk, vars, x); pinnedOk = true; } else restore();
    if (!res.ok && slide && pin?.size) res = slideTo(sk, pin, tol, restore);   // MW.1262: as far as the relations allow
    if (res.ok) pinnedOk = true;
  }
  if (!pinnedOk) {
    // MW.233: with a driven Offset, a size set between the source and its copy moves the copy; only if that cannot work, both
    const held = offsetSources(sk);
    res = { ok: false, it: 0 };
    if (held.size) {
      const { vars, x } = buildVars(sk, held);
      res = newton(equations(sk, x, vars), x, tol, 60);
      if (res.ok) writeBack(sk, vars, x); else restore();
    }
    if (!res.ok) {
      const { vars, x } = buildVars(sk);
      res = newton(equations(sk, x, vars), x, tol, 100);
      if (res.ok) writeBack(sk, vars, x); else restore();
    }
  }
  rebuildBlends(sk);   // 0.14 MW.421: the blends follow their curves, held to the ends again
  refreshDriven(sk);
  layoutPaths(sk);   // 0.16 MW.1275: text along a curve follows its curve
  const a = analyze(sk, tolScale);
  const geometry = sk.entities.some((e) => e.type !== 'point') || sk.entities.length > 0;
  let status = !geometry ? 'empty' : a.conflicts.length || a.redundant.length ? 'over' : a.dof === 0 ? 'full' : 'under';
  return { ok: res.ok, dragged: pinnedOk, status, dof: a.dof, conflicts: a.conflicts, redundant: a.redundant, determined: a.determined, iterations: res.it };
}
