/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-drag-solve.js — pose a mechanism by pulling one point of a part (0.14 MW.455; DOM-free, our own damped least-squares).
 *
 * solveDrag(asm, builds, { inst, local, target, keepDirection, pins, start, maxIter, maxMs })
 *   inst: the part pulled; local: the picked point in that part's own axes; target: where it should go (world, mm).
 *   The unknowns are the free values (JOINT_DOF) of every joint on the way from the grounded part to `inst` (less the pinned
 *   joints, those held by a group and those a coupling drives). Each step: finite-difference Jacobian of the point (and, with
 *   keepDirection, of the part's turn) against those values in radians/mm, a damped least-squares step, values clamped into
 *   their limits (a value at its limit that the step would push past is left out and the step is made again), a backtracking
 *   line search so the error never grows: the best pose found is kept. Closed loops stay closed: every trial pose goes through
 *   the loop solver (assembly.js placeAll), which moves the loop's other values as little as it can.
 *   The asm is not changed (joint values are put back); apply the answer with applyDragValues.
 * → { values: Map(joint id → { <value>: number }), err (mm left), reached, atLimit: [{ joint, key, side: 'min'|'max' }],
 *     iterations, ms, point: [x,y,z] (where the picked point ended up), closed (loops closed), unknowns }
 *
 * contactStopper(asm, builds, M) → null (no contact set is on) | { resting, stop(values) → null | { values, a, b }, dispose() }:
 *   the drag stops at the first touch of two parts of a contact set (asm-contactset.js). Made at the start of a drag (pairs in
 *   contact then are left out, `resting`); stop(values) walks from the joints' present values to the asked ones.
 *
 * solveDragOnly(asm, builds, { inst, local, target, keepDirection, from, maxIter, maxMs }) (MW.854, 'Only this part'): every other
 *   part stays where it is. The unknowns are the free values of the joints between the dragged part (with everything a rigid group or
 *   sub-assembly holds to it) and the rest; each such joint puts the part somewhere, and all of them have to put it in the same place.
 *   A step goes only along directions that keep that true (the null space of those conditions) and is then closed again. Pinned,
 *   coupled and formula values are held. → the same answer as solveDrag, plus free (ways the part can move); error 'held' (the part
 *   is grounded or tied to the grounded one), 'conflict' (the joints cannot all be met), 'no_path'.
 *
 * asm.pins = [joint id]: joints left out of the solve (view state; readPins / cleanPins).
 */
import { dofOf, VALUE_UNIT, placeAll, jointTree, jointValue, limitOf, applySolved, interference, filterClashes, jointChain, rigidInverse, rotVec } from './assembly.js';
import { heldTies } from './asm-groups.js';
import { jointWaits } from './asm-unload.js';
import { outSet, jointOut } from './asm-out.js';
import { formulaHold } from './asm-params-read.js';
import { TOUCH_TOL, activeSets, setMembers, setIgnore } from './asm-contactset.js';
import { heldJointIds } from './asm-groups.js';
import { isDriven } from './asm-couple.js';
import * as V from './vec.js';

export const DRAG_TOL = 1e-4;   // mm: reached
export const DRAG_MAX_ITER = 60;
export const DRAG_MAX_MS = 60;   // per pointer move

const D2R = Math.PI / 180;

/** The pinned joint ids a file may carry: those that exist (a text file may hold anything). */
export function readPins(raw, jointIds) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const id of raw) if (typeof id === 'string' && jointIds.has(id) && !out.includes(id)) out.push(id);
  return out;
}
export const isPinned = (asm, id) => !!asm.pins?.includes(id);
export function setPinned(asm, id, on) {
  const had = isPinned(asm, id);
  if (on && !had) asm.pins = [...(asm.pins || []), id];
  else if (!on && had) { asm.pins = asm.pins.filter((x) => x !== id); if (!asm.pins.length) delete asm.pins; }
}

/** The joints from the grounded part to `inst` (spanning tree of the placement), parents first → [joint]. */
export function pathJoints(asm, builds, world, inst) {
  const tree = jointTree(asm, builds, world);
  const byChild = new Map(tree.map((x) => [x.child, x]));
  const out = [];
  let at = inst, guard = 0;
  while (byChild.has(at) && guard++ < 10000) { const x = byChild.get(at); out.unshift(asm.joints.find((j) => j.id === x.joint)); at = x.parent; }
  return at === asm.instances[0]?.id || asm.subs?.some((g) => g.gen && g.root === at) ? out : null;   // null: no joint path to the grounded part (MW.1669: a script's sub-assembly moves from its own first part)
}

/** Small dense solve of (A) x = b by Gauss with pivoting (n ≤ 6); null when singular. */
function solveSmall(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
  return x;
}

export function solveDrag(asm, builds, { inst, local = [0, 0, 0], target, keepDirection = false, pins = null, start = null, maxIter = DRAG_MAX_ITER, maxMs = DRAG_MAX_MS } = {}) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = now();
  const pinSet = new Set(pins || asm.pins || []);
  const base = placeAll(asm, builds, { solve: false });
  const path = pathJoints(asm, builds, base.world, inst);
  if (!path) return { values: new Map(), err: Infinity, reached: false, atLimit: [], iterations: 0, ms: 0, point: null, closed: true, unknowns: 0, error: 'no_path' };
  const held = heldJointIds(asm);
  // the unknowns: [{ j, k, lo, hi, sc }] (internal value u = value × sc: radians for angles)
  const vars = [];
  for (const j of path) {
    if (pinSet.has(j.id) || held.has(j.id)) continue;
    for (const k of dofOf(j)) {
      if (isDriven(asm, j.id, k)) continue;
      const lim = limitOf(j, k);
      vars.push({ j, k, sc: VALUE_UNIT[k] === 'deg' ? D2R : 1, lo: lim ? lim.min : -Infinity, hi: lim ? lim.max : Infinity });
    }
  }
  const holdSet = new Set();   // pinned joints keep their own values through the loop solve
  for (const id of pinSet) { const j = asm.joints.find((x) => x.id === id); if (j) for (const k of dofOf(j)) holdSet.add(id + '.' + k); }
  const hasLoops = (() => { try { return placeAll(asm, builds).loops?.status !== 'none'; } catch { return false; } })();

  // trial poses: write the values, place, put the values back
  const saved = new Map();
  const touched = (id) => { if (!saved.has(id)) { const j = asm.joints.find((x) => x.id === id); saved.set(id, { ...Object.fromEntries(dofOf(j).map((k) => [k, j[k]])) }); } };
  for (const v of vars) touched(v.j.id);
  let loopStart = start ? new Map(start) : null;
  let lastLoops = null;
  const place = (x) => {
    vars.forEach((v, i) => { v.j[v.k] = x[i] / v.sc; });
    const startMap = new Map();
    if (hasLoops) {
      for (const v of vars) { const o = startMap.get(v.j.id) || {}; o[v.k] = v.j[v.k]; startMap.set(v.j.id, o); }
      if (loopStart) for (const [id, o] of loopStart) if (!startMap.has(id)) startMap.set(id, o);
    }
    const r = placeAll(asm, builds, { solve: hasLoops, hold: holdSet.size ? holdSet : null, start: hasLoops ? startMap : null });
    lastLoops = r.loops;
    return r;
  };
  const sizeOf = () => { let s = 10; for (const i of asm.instances) { const b = builds.get(i.part)?.stats?.bbox; if (b) s = Math.max(s, ...b.max.map((v, k) => v - b.min[k])); } return s / 2; };
  const Lsc = sizeOf();
  let Rstart = null;
  const probe = (r) => {
    const m = r.world.get(inst);
    const p = V.applyMat(m, local);
    const res = V.sub(target, p);
    if (!keepDirection) return { p, res: [res[0], res[1], res[2]], m };
    const dR = V.matMul(Rstart, rigidInverse3(m));
    const w = [0.5 * (dR[6] - dR[9]), 0.5 * (dR[8] - dR[2]), 0.5 * (dR[1] - dR[4])];
    return { p, res: [res[0], res[1], res[2], w[0] * Lsc, w[1] * Lsc, w[2] * Lsc], m };
  };
  const errOf = (res) => Math.hypot(res[0], res[1], res[2]);
  const totalOf = (res) => Math.hypot(...res);

  try {
    let x = vars.map((v) => Math.max(v.lo * v.sc, Math.min(v.hi * v.sc, (v.j[v.k] || 0) * v.sc)));
    let cur = place(x);
    Rstart = cur.world.get(inst);
    let pr = probe(cur);
    let best = { x: [...x], pr, loops: lastLoops };
    let iterations = 0;
    if (vars.length === 0) return finish();
    // the picked point's own position when the drag began is the target with keepDirection: the direction held is the start's
    const h = 1e-4;   // finite-difference step (rad or mm)
    while (iterations < maxIter && totalOf(best.pr.res) > DRAG_TOL && now() - t0 < maxMs) {
      iterations++;
      x = best.x;
      const rows = best.pr.res.length;
      const J = vars.map((v, i) => {   // column i
        const xi = [...x]; xi[i] += h;
        if (xi[i] > v.hi * v.sc) xi[i] = x[i] - h;
        const d = xi[i] - x[i];
        const q = probe(place(xi));
        return best.pr.res.map((r, k) => (r - q.res[k]) / d);   // d(point)/d(value) = −d(res)/d(value)
      });
      let stepped = false;
      let active = vars.map(() => true);
      for (let pass = 0; pass < 2 && !stepped; pass++) {
        const idx = active.map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
        if (!idx.length) break;
        const err = totalOf(best.pr.res);
        const lam = Math.max(1e-3, Math.min(Lsc * 0.2, err * 0.3));
        const A = Array.from({ length: rows }, (_, r) => Array.from({ length: rows }, (_, c) => idx.reduce((s, i) => s + J[i][r] * J[i][c], 0) + (r === c ? lam * lam : 0)));
        const y = solveSmall(A, best.pr.res);
        if (!y) break;
        const dx = vars.map((_, i) => (active[i] ? J[i].reduce((s, jv, r) => s + jv * y[r], 0) : 0));
        // a value at its limit pushed further out leaves the step; so the others carry on
        let blocked = false;
        vars.forEach((v, i) => { if (active[i] && ((x[i] <= v.lo * v.sc + 1e-12 && dx[i] < 0) || (x[i] >= v.hi * v.sc - 1e-12 && dx[i] > 0))) { active[i] = false; blocked = true; } });
        if (blocked) continue;
        // cap one step's size (a quarter turn, or the assembly's size), then line-search
        const big = Math.max(...dx.map((d, i) => Math.abs(d) * (vars[i].sc === 1 ? 1 / Lsc : 1 / (Math.PI / 4))));
        let s = big > 1 ? 1 / big : 1;
        for (let tries = 0; tries < 8; tries++, s *= 0.5) {
          const xn = x.map((xv, i) => Math.max(vars[i].lo * vars[i].sc, Math.min(vars[i].hi * vars[i].sc, xv + dx[i] * s)));
          const rn = place(xn);
          const pn = probe(rn);
          if (totalOf(pn.res) < totalOf(best.pr.res) - 1e-12) { best = { x: xn, pr: pn, loops: lastLoops }; stepped = true; break; }
        }
      }
      if (!stepped) break;
    }
    return finish();

    function finish() {
      // the final pose, with its loop answer
      const r = place(best.x);
      const values = new Map();
      for (const v of vars) { const o = values.get(v.j.id) || {}; o[v.k] = best.x[vars.indexOf(v)] / v.sc; values.set(v.j.id, o); }
      if (r.loops?.values) for (const [id, o] of r.loops.values) values.set(id, { ...(values.get(id) || {}), ...o });
      const atLimit = [];
      vars.forEach((v, i) => {
        const val = values.get(v.j.id)?.[v.k];
        if (val === undefined) return;
        if (Number.isFinite(v.lo) && val <= v.lo + 1e-6) atLimit.push({ joint: v.j.id, key: v.k, side: 'min' });
        else if (Number.isFinite(v.hi) && val >= v.hi - 1e-6) atLimit.push({ joint: v.j.id, key: v.k, side: 'max' });
      });
      const p = V.applyMat(r.world.get(inst), local);
      const err = V.len(V.sub(target, p));
      return { values, err, reached: err <= 1e-3, atLimit, iterations, ms: now() - t0, point: p, closed: !r.loops || r.loops.closed !== false, unknowns: vars.length, world: r.world };
    }
  } finally {
    for (const [id, o] of saved) { const j = asm.joints.find((x) => x.id === id); Object.assign(j, o); }
  }
}

function rigidInverse3(m) {   // the rotation part only, transposed (column-major 4×4)
  return [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];
}

// ---------------------------------------------------------------- MW.854: only the dragged part moves
/** The instances a rigid group or sub-assembly holds to `inst` (it included): they count as the one part. */
export function rigidBody(asm, inst) {
  const body = new Set([inst]), ties = heldTies(asm);
  for (let grew = true; grew;) {
    grew = false;
    for (const x of ties) if (body.has(x.a) !== body.has(x.b)) { body.add(x.a); body.add(x.b); grew = true; }
  }
  return body;
}

const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
/** Orthonormal vectors spanning what `rows` span, less what `against` already does (modified Gram-Schmidt, twice). */
function orthonormal(rows, against = [], rel = 1e-6) {
  const out = [];
  const top = Math.max(1e-12, ...rows.map((r) => Math.sqrt(dot(r, r))));
  for (const row of rows) {
    const v = row.slice();
    for (let pass = 0; pass < 2; pass++) for (const q of [...against, ...out]) { const d = dot(v, q); for (let i = 0; i < v.length; i++) v[i] -= d * q[i]; }
    const len = Math.sqrt(dot(v, v));
    if (len > rel * top) out.push(v.map((x) => x / len));
  }
  return out;
}

export function solveDragOnly(asm, builds, { inst, local = [0, 0, 0], target, keepDirection = false, from = null, maxIter = DRAG_MAX_ITER, maxMs = DRAG_MAX_MS } = {}) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = now();
  const fail = (error) => ({ values: new Map(), err: Infinity, reached: false, atLimit: [], iterations: 0, ms: now() - t0, point: null, closed: true, unknowns: 0, free: 0, error });
  const base = placeAll(asm, builds);
  const world = base.world;
  if (!world.get(inst)) return fail('no_path');
  const body = rigidBody(asm, inst);
  if (body.has(asm.instances[0].id)) return fail('held');
  const held = heldJointIds(asm), outNow = outSet(asm);
  const toInst = rigidInverse(world.get(inst));
  const edges = [];   // { j, chain, bodyIsB, other: world of the still part, back: body end → dragged part }
  for (const j of asm.joints) {
    const inA = body.has(j.a.inst), inB = body.has(j.b.inst);
    if (inA === inB || held.has(j.id) || jointWaits(asm, j) || (outNow.size && jointOut(outNow, j))) continue;
    const mine = inB ? j.b.inst : j.a.inst, other = world.get(inB ? j.a.inst : j.b.inst);
    if (!other || !world.get(mine)) continue;
    let chain;
    try { chain = jointChain(asm, builds, j); } catch { continue; }   // a joint whose face is gone holds nothing (it is already reported)
    edges.push({ j, chain, bodyIsB: inB, other, back: rigidInverse(V.matMul(toInst, world.get(mine))) });
  }
  if (!edges.length) return fail('no_path');

  const pinSet = new Set(asm.pins || []);
  const coupled = new Set((asm.couplings || []).flatMap((c) => [c.driver.joint + '.' + c.driver.key, c.driven.joint + '.' + c.driven.key]));
  const formulas = formulaHold(asm, null);
  let size = 10;
  for (const i of asm.instances) { const b = builds.get(i.part)?.stats?.bbox; if (b) size = Math.max(size, ...b.max.map((v, k) => v - b.min[k])); }
  const L = size / 2;
  const start = new Map();   // joint id → the values on screen (a loop's solved ones over the stored ones)
  for (const { j } of edges) start.set(j.id, Object.fromEntries(dofOf(j).map((k) => [k, from?.get(j.id)?.[k] ?? base.loops?.values?.get(j.id)?.[k] ?? jointValue(j, k)])));
  const vars = [];
  for (const { j } of edges) {
    if (pinSet.has(j.id)) continue;
    for (const k of dofOf(j)) {
      if (coupled.has(j.id + '.' + k) || formulas?.has(j.id + '.' + k)) continue;
      const lim = limitOf(j, k), sc = VALUE_UNIT[k] === 'deg' ? D2R * L : 1;   // radians × L weigh like millimetres
      vars.push({ j, k, sc, lo: lim ? lim.min * sc : -Infinity, hi: lim ? lim.max * sc : Infinity });
    }
  }
  const n = vars.length;
  const valuesAt = (x) => { const m = new Map([...start].map(([id, o]) => [id, { ...o }])); vars.forEach((v, i) => { m.get(v.j.id)[v.k] = x[i] / v.sc; }); return m; };
  /** Where each joint puts the dragged part. */
  const poses = (x) => { const m = valuesAt(x); return edges.map((e) => { const c = e.chain(m.get(e.j.id)); return V.matMul(V.matMul(e.other, e.bodyIsB ? c : rigidInverse(c)), e.back); }); };
  const gap = (x) => {   // the conditions: every joint's pose against the first
    const [first, ...rest] = poses(x), inv = rigidInverse(first);
    return rest.flatMap((m) => { const w = rotVec(V.matMul(inv, m)); return [m[12] - first[12], m[13] - first[13], m[14] - first[14], w[0] * L, w[1] * L, w[2] * L]; });
  };
  const worst = (r) => r.reduce((s, v) => Math.max(s, Math.abs(v)), 0);
  const tol = 1e-8 * Math.max(1, L);
  const clamp = (x) => x.map((v, i) => Math.max(vars[i].lo, Math.min(vars[i].hi, v)));
  const jac = (fn, x, cols) => {   // central differences: one column for each of `cols`
    const h = 1e-6 * Math.max(1, L);
    return cols.map((i) => { const p = x.slice(), m = x.slice(); p[i] += h; m[i] -= h; const a = fn(p), b = fn(m); return a.map((v, q) => (v - b[q]) / (2 * h)); });
  };
  const rowsOf = (J) => (J.length ? J[0].map((_, q) => J.map((c) => c[q])) : []);
  const atStop = (x, i, d) => (x[i] <= vars[i].lo + 1e-12 && d < 0) || (x[i] >= vars[i].hi - 1e-12 && d > 0);

  /** Newton onto the conditions, the smallest change (values at a limit they would leave are left out). */
  const close = (x0) => {
    let x = clamp(x0), r = gap(x);
    for (let it = 0; it < 30 && worst(r) > tol && n; it++) {
      let cols = vars.map((_, i) => i), dx = null;
      for (let pass = 0; pass < n && cols.length; pass++) {
        const J = jac(gap, x, cols), rows = rowsOf(J), m = rows.length;
        const peak = Math.max(1e-12, ...rows.map((a) => dot(a, a)));
        const y = V.solveDense(rows.map((a, p) => rows.map((b, q) => dot(a, b) + (p === q ? 1e-10 * peak : 0))), r.map((v) => -v));
        if (!y || y.length !== m || !y.every(Number.isFinite)) break;
        const d = J.map((col) => dot(col, y));
        const out = cols.filter((i, c) => atStop(x, i, d[c]));
        if (out.length) { cols = cols.filter((i) => !out.includes(i)); continue; }
        dx = new Array(n).fill(0); cols.forEach((i, c) => { dx[i] = d[c]; });
        break;
      }
      if (!dx) break;
      let better = false;
      for (let s = 1, tries = 0; tries < 10 && !better; tries++, s /= 2) {
        const xn = clamp(x.map((v, i) => v + s * dx[i])), rn = gap(xn);
        if (dot(rn, rn) < dot(r, r)) { x = xn; r = rn; better = true; }
      }
      if (!better) break;
    }
    return { x, ok: worst(r) <= 1e-6 * Math.max(1, L) };
  };

  const first = close(vars.map((v) => start.get(v.j.id)[v.k] * v.sc));
  if (!first.ok) return fail('conflict');
  let x = first.x;
  const Rstart = poses(x)[0];
  const errOf = (xx) => {
    const m = poses(xx)[0], p = V.applyMat(m, local), res = V.sub(target, p);
    if (!keepDirection) return { p, res: [res[0], res[1], res[2]] };
    const w = rotVec(V.matMul(Rstart, rigidInverse(m)));
    return { p, res: [res[0], res[1], res[2], w[0] * L, w[1] * L, w[2] * L] };
  };
  /** The directions among `cols` that keep the conditions. */
  const freeDirs = (cols) => {
    const held0 = edges.length > 1 ? orthonormal(rowsOf(jac(gap, x, cols))) : [];
    return orthonormal(cols.map((_, i) => cols.map((__, j) => (i === j ? 1 : 0))), held0, 1e-4);
  };
  const free = n ? freeDirs(vars.map((_, i) => i)).length : 0;
  let e = errOf(x), iterations = 0;
  while (free && iterations < maxIter && Math.hypot(...e.res) > DRAG_TOL && now() - t0 < maxMs) {
    iterations++;
    let cols = vars.map((_, i) => i), stepped = false;
    for (let pass = 0; pass <= n && !stepped && cols.length; pass++) {
      const Z = freeDirs(cols);
      if (!Z.length) break;
      const P = rowsOf(jac((xx) => errOf(xx).res, x, cols));   // d(res)/d(value)
      const PZ = P.map((row) => Z.map((z) => dot(row, z)));   // rows: residuals, columns: free directions
      const err = Math.hypot(...e.res), lam = Math.max(1e-4, Math.min(L * 0.2, err * 0.3));
      const M = Z.map((_, a) => Z.map((__, b) => PZ.reduce((s, row) => s + row[a] * row[b], 0) + (a === b ? lam * lam : 0)));
      const y = V.solveDense(M, Z.map((_, a) => -PZ.reduce((s, row, q) => s + row[a] * e.res[q], 0)));
      if (!y || !y.every(Number.isFinite)) break;
      const dx = new Array(n).fill(0);
      cols.forEach((i, c) => { dx[i] = Z.reduce((s, z, a) => s + z[c] * y[a], 0); });
      const out = cols.filter((i) => atStop(x, i, dx[i]));
      if (out.length) { cols = cols.filter((i) => !out.includes(i)); continue; }
      const big = Math.max(...dx.map((d) => Math.abs(d) / (L * 0.4)));
      for (let s = big > 1 ? 1 / big : 1, tries = 0; tries < 8 && !stepped; tries++, s /= 2) {
        const c = close(x.map((v, i) => v + s * dx[i]));
        if (!c.ok) continue;
        const en = errOf(c.x);
        if (Math.hypot(...en.res) < Math.hypot(...e.res) - 1e-10) { x = c.x; e = en; stepped = true; }
      }
      break;
    }
    if (!stepped) break;
  }

  // the answer: the loops' solved values (so placing again starts where the screen is) and what this drag changed
  const values = new Map();
  for (const [id, o] of base.loops?.values || []) values.set(id, { ...o });
  const mine = valuesAt(x);
  for (const { j } of edges) for (const k of dofOf(j)) {
    const v = mine.get(j.id)[k];
    if (Math.abs(v - jointValue(j, k)) > 1e-7) values.set(j.id, { ...(values.get(j.id) || {}), [k]: v });
  }
  const atLimit = [];
  vars.forEach((v, i) => {
    if (Number.isFinite(v.lo) && x[i] <= v.lo + 1e-6) atLimit.push({ joint: v.j.id, key: v.k, side: 'min' });
    else if (Number.isFinite(v.hi) && x[i] >= v.hi - 1e-6) atLimit.push({ joint: v.j.id, key: v.k, side: 'max' });
  });
  const err = V.len(V.sub(target, e.p));
  return { values, err, reached: err <= 1e-3, atLimit, iterations, ms: now() - t0, point: e.p, closed: true, unknowns: n, free };
}

/** Write a drag's values into the joints (the loop stays closed as solved) → the joints that changed. */
export function applyDragValues(asm, answer) {
  const changed = [];
  for (const [id, o] of answer.values) {
    const j = asm.joints.find((x) => x.id === id);
    if (!j) continue;
    let diff = false;
    for (const [k, v] of Object.entries(o)) { const n = Math.round(v * 1e9) / 1e9; if (Math.abs((j[k] || 0) - n) > 1e-9) diff = true; j[k] = n; }
    if (diff) changed.push(id);
  }
  applySolved(asm, { values: new Map() });   // couplings follow
  return changed;
}

export const STOP_BUDGET_MS = 400;   // a search longer than this is replaced by one test of the asked pose

export function contactStopper(asm, builds, M, { budgetMs = STOP_BUDGET_MS } = {}) {
  const act = activeSets(asm);
  if (!M || !act.length) return null;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const pk = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const skip = new Set(setIgnore(asm).map(([a, b]) => pk(a, b)));
  const inSets = new Set(act.flatMap((s) => setMembers(asm, s)));
  const sub = { ...asm, instances: asm.instances.filter((i) => inSets.has(i.id)) };
  const cache = new Map();   // each part's solid is made once for the whole drag
  const hasLoops = (() => { try { return placeAll(asm, builds).loops?.status !== 'none'; } catch { return false; } })();
  const joint = (id) => asm.joints.find((j) => j.id === id);
  const keys = () => asm.joints.flatMap((j) => dofOf(j).map((k) => [j, k]));

  /** The pairs in contact at a fraction s of the way, and the values there (the loop solver's included); the joints are put back. */
  function look(from, to, s) {
    const all = keys().map(([j, k]) => [j, k, j[k]]);
    const values = new Map();
    for (const [id, o] of to) {
      const j = joint(id);
      if (!j) continue;
      const v = {};
      for (const [k, t1] of Object.entries(o)) { const t0 = from.get(id)?.[k] ?? 0; v[k] = j[k] = s === 1 ? t1 : t0 + (t1 - t0) * s; }
      values.set(id, v);
    }
    try {
      applySolved(asm, { values: new Map() });   // couplings follow
      const start = hasLoops ? new Map([...values].map(([id, o]) => [id, { ...o }])) : null;
      const { world, loops } = placeAll(asm, builds, { solve: hasLoops, start });
      for (const [id, o] of loops?.values || []) values.set(id, { ...(values.get(id) || {}), ...o });
      const list = filterClashes(asm, interference(sub, builds, world, M, { touch: true, touchTol: TOUCH_TOL, cache })).shown
        .filter((c) => c.kind !== 'thread' && !skip.has(pk(c.a, c.b)));
      return { list, values };
    } finally { for (const [j, k, v] of all) { if (v === undefined) delete j[k]; else j[k] = v; } }
  }
  const present = () => { const m = new Map(); for (const [j, k] of keys()) m.set(j.id, { ...(m.get(j.id) || {}), [k]: j[k] || 0 }); return m; };

  const rest = look(present(), present(), 1).list;
  for (const c of rest) skip.add(pk(c.a, c.b));

  function stop(to) {
    const from = present();
    let far = 0;   // degrees or mm: sets how finely the way is walked
    for (const [id, o] of to) for (const [k, v] of Object.entries(o)) far = Math.max(far, Math.abs(v - (from.get(id)?.[k] ?? 0)));
    if (far < 1e-9) return null;
    const t0 = now(), steps = Math.max(1, Math.min(24, Math.ceil(far / 4)));
    const stay = () => ({ values: new Map([...to.keys()].map((id) => [id, { ...from.get(id) }])), a: null, b: null });
    let lo = 0, hi = 0, hit = null, good = null;
    for (let n = 1; n <= steps && !hit; n++) {
      if (now() - t0 > budgetMs) { const end = look(from, to, 1).list[0]; return end ? { values: good || stay().values, a: end.a, b: end.b } : null; }
      const r = look(from, to, n / steps);
      if (r.list.length) { hit = r.list[0]; hi = n / steps; } else { lo = n / steps; good = r.values; }
    }
    if (!hit) return null;
    for (let n = 0; n < 12 && now() - t0 <= budgetMs; n++) {
      const mid = (lo + hi) / 2, r = look(from, to, mid);
      if (r.list.length) { hi = mid; hit = r.list[0]; } else { lo = mid; good = r.values; }
    }
    return { values: good || stay().values, a: hit.a, b: hit.b };
  }
  return { resting: rest.map((c) => [c.a, c.b]), stop, dispose() { for (const m of cache.values()) { try { m.delete(); } catch { /* gone */ } } cache.clear(); } };
}

/** Move a picked point to typed coordinates: the same solve, more tries from the answer; says how far off when it cannot. */
export function movePointTo(asm, builds, { inst, local, target, pins = null }) {
  let ans = solveDrag(asm, builds, { inst, local, target, pins, maxMs: 400, maxIter: 200 });
  // a few more rounds from where it got to (a single call may stop at its time limit)
  for (let n = 0; n < 4 && !ans.reached && ans.values.size && !ans.error; n++) {
    const start = new Map(ans.values);
    const keep = new Map();
    for (const [id, o] of start) { const j = asm.joints.find((x) => x.id === id); keep.set(id, Object.fromEntries(Object.keys(o).map((k) => [k, j[k]]))); }
    applyDragValues(asm, ans);
    const next = solveDrag(asm, builds, { inst, local, target, pins, maxMs: 400, maxIter: 200 });
    for (const [id, o] of keep) Object.assign(asm.joints.find((x) => x.id === id), o);   // put back; the caller applies the final answer
    if (next.err >= ans.err - 1e-9) break;
    ans = next;
  }
  return ans;
}
