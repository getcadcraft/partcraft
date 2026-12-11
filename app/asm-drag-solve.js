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
 * asm.pins = [joint id]: joints left out of the solve (view state; readPins / cleanPins).
 */
import { JOINT_DOF, VALUE_UNIT, placeAll, jointTree, jointValue, limitOf, applySolved } from './assembly.js';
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
  return at === asm.instances[0]?.id ? out : null;   // null: no joint path to the grounded part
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
    for (const k of JOINT_DOF[j.type] || []) {
      if (isDriven(asm, j.id, k)) continue;
      const lim = limitOf(j, k);
      vars.push({ j, k, sc: VALUE_UNIT[k] === 'deg' ? D2R : 1, lo: lim ? lim.min : -Infinity, hi: lim ? lim.max : Infinity });
    }
  }
  const holdSet = new Set();   // pinned joints keep their own values through the loop solve
  for (const id of pinSet) { const j = asm.joints.find((x) => x.id === id); if (j) for (const k of JOINT_DOF[j.type] || []) holdSet.add(id + '.' + k); }
  const hasLoops = (() => { try { return placeAll(asm, builds).loops?.status !== 'none'; } catch { return false; } })();

  // trial poses: write the values, place, put the values back
  const saved = new Map();
  const touched = (id) => { if (!saved.has(id)) { const j = asm.joints.find((x) => x.id === id); saved.set(id, { ...Object.fromEntries((JOINT_DOF[j.type] || []).map((k) => [k, j[k]])) }); } };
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
