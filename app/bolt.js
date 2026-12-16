/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bolt.js — a preloaded bolt as a link between two groups of boundary faces, for the nonlinear and contact studies (MW.420).
 * DOM-free; same units as tetfea.js (mm, N, MPa). No bolt is meshed.
 *
 * The bolt joins the area-weighted mean displacement ū of the faces under the head to that of the faces under the nut
 * (a distributing coupling: the weights are the consistent nodal weights w_i = ∫N_i dA / A of the bearing area).
 *   elongation δ = n·(ū_nut − ū_head), n the unit axis from head to nut (the outward normal of the faces under the nut);
 *   lateral    δ_1, δ_2 = t_1·(ū_nut − ū_head), t_2·(…) across the axis.
 * Axial stiffness k_a = E A / L; lateral stiffness of a beam whose ends do not rotate, with shear deformation (Timoshenko):
 * 1/k_s = L³ / (12 E I) + L / (κ G A), κ = 6(1 + ν)/(7 + 6ν) for a round section (Cowper 1966). A = πd²/4, I = πd⁴/64,
 * L = the distance along the axis between the centers of the two bearing areas; steel E = 200 000 MPa, ν = 0.3.
 * Two stages, as a bolt is used (Shigley, Mechanical Engineering Design, ch. 8, the bolt and the members as two springs):
 *   tighten — the bolt force is the preload itself (force controlled, raised with the step), whatever the parts give;
 *   load    — the bolt's unstretched length is kept: tension T = F + k_a (δ − δ₀), δ₀ the elongation when tight. The preload
 *             is therefore held exactly with no other load, and a load that pulls the parts apart raises T by the bolt's share
 *             k_a/(k_a + k_members) until the joint opens, after which the bolt carries it all.
 * Shear V = k_s (δ_1, δ_2) in both stages. No bearing of the shank on the hole and no bending moment in the head.
 *
 * The bearing area. A face with a hole bears on the washer ring round that hole (out to the larger of the bolt diameter and
 * hole radius + d/4 from the axis); of several holes the one nearest `near` (where the face was clicked) is the bolt's. A
 * face without a hole bears over all of it. The nut side takes the hole in line with the head side's.
 */
import { t } from './i18n.js';
import { t6, TRI6 } from './tetfea.js';
import { dot3 as dot } from './geom-vec.js';

export const BOLT_E = 200000, BOLT_NU = 0.3;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const across = (v, n) => { const k = dot(v, n); return [v[0] - k * n[0], v[1] - k * n[1], v[2] - k * n[2]]; };

export function boltStiffness(d, L, E = BOLT_E, nu = BOLT_NU) {
  const A = Math.PI * d * d / 4, I = Math.PI * d ** 4 / 64, G = E / (2 * (1 + nu)), kappa = 6 * (1 + nu) / (7 + 6 * nu);
  return { axial: E * A / L, lateral: 1 / (L ** 3 / (12 * E * I) + L / (kappa * G * A)) };
}

/** Points of the faces `tris` (16 sub-triangles × the 6-point rule each) → fn(N, position, area weight, outward unit normal, nodes). */
function eachPoint(X, bt, tris, fn) {
  const M = 4, subs = [];
  for (let i = 0; i < M; i++) for (let j = 0; j < M - i; j++) {
    subs.push([[i, j], [i + 1, j], [i, j + 1]]);
    if (i + j < M - 1) subs.push([[i + 1, j + 1], [i, j + 1], [i + 1, j]]);
  }
  for (const tri of tris) {
    const v = bt.subarray(6 * tri, 6 * tri + 6);
    for (const s of subs) for (const [l0, l1, l2, w] of TRI6) {
      const L1 = (l0 * s[0][0] + l1 * s[1][0] + l2 * s[2][0]) / M, L2 = (l0 * s[0][1] + l1 * s[1][1] + l2 * s[2][1]) / M;
      const { N, d1, d2 } = t6(L1, L2), a = [0, 0, 0], b = [0, 0, 0], p = [0, 0, 0];
      for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) { const x = X[3 * v[k] + c]; a[c] += d1[k] * x; b[c] += d2[k] * x; p[c] += N[k] * x; }
      const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n);
      if (l > 0) fn(N, p, w * l / 2 / (M * M), [n[0] / l, n[1] / l, n[2] / l], v);
    }
  }
}

/** The circular holes of a face group: its boundary loops that are circles and have no face inside them → [{ center, r }]. */
function holesOf(X, bt, tris) {
  const edges = new Map();
  for (const tri of tris) for (let k = 0; k < 3; k++) {
    const a = bt[6 * tri + k], b = bt[6 * tri + (k + 1) % 3], m = bt[6 * tri + 3 + k], key = a < b ? a + ':' + b : b + ':' + a;
    if (edges.has(key)) edges.delete(key); else edges.set(key, [a, b, m]);
  }
  const at = new Map();
  for (const e of edges.values()) for (const n of [e[0], e[1]]) (at.get(n) || at.set(n, []).get(n)).push(e);
  const seen = new Set(), holes = [], pos = (n) => [X[3 * n], X[3 * n + 1], X[3 * n + 2]];
  for (const first of edges.values()) {
    if (seen.has(first)) continue;
    const loop = [], queue = [first]; seen.add(first);
    while (queue.length) { const e = queue.pop(); loop.push(e); for (const n of [e[0], e[1]]) for (const f of at.get(n)) if (!seen.has(f)) { seen.add(f); queue.push(f); } }
    if (loop.length < 6) continue;   // a triangle or a rectangle's corners are no circle
    let len = 0; const c = [0, 0, 0];
    for (const [a, b] of loop) { const p = pos(a), q = pos(b), l = Math.hypot(...sub(p, q)); len += l; for (let k = 0; k < 3; k++) c[k] += l * (p[k] + q[k]) / 2; }
    for (let k = 0; k < 3; k++) c[k] /= len;
    const radii = loop.flatMap(([a, b]) => [Math.hypot(...sub(pos(a), c)), Math.hypot(...sub(pos(b), c))]);
    const r = radii.reduce((s, v) => s + v, 0) / radii.length;
    // a coarse mesh rounds a hole only roughly (5 % off with 18 edges); a square or hexagon outline is 13 % off or more
    if (radii.every((v) => Math.abs(v - r) <= 0.08 * r)) holes.push({ center: c, r });
  }
  // an outline that is a circle has the faces inside it: it is no hole
  const inside = (h) => { let hit = false; eachPoint(X, bt, tris, (N, p) => { if (!hit && Math.hypot(...sub(p, h.center)) < 0.6 * h.r) hit = true; }); return hit; };
  return holes.filter((h) => !inside(h));
}

/** Area, center and outward normal of a face group. */
function survey(X, bt, tris) {
  let A = 0; const c = [0, 0, 0], n = [0, 0, 0];
  eachPoint(X, bt, tris, (N, p, da, nn) => { A += da; for (let k = 0; k < 3; k++) { c[k] += da * p[k]; n[k] += da * nn[k]; } });
  return { A, center: c.map((v) => v / A), normal: n.map((v) => v / A) };
}

/** Consistent weights of the bearing area: within `radius` of the line (point, axis), or all of it (radius Infinity). */
function weights(X, bt, tris, point, axis, radius) {
  const w = new Map(), c = [0, 0, 0]; let A = 0;
  eachPoint(X, bt, tris, (N, p, da, nn, v) => {
    if (radius !== Infinity && Math.hypot(...across(sub(p, point), axis)) > radius) return;
    A += da;
    for (let k = 0; k < 3; k++) c[k] += da * p[k];
    for (let k = 0; k < 6; k++) w.set(v[k], (w.get(v[k]) || 0) + N[k] * da);
  });
  if (!(A > 0)) return null;
  return { nodes: Int32Array.from(w.keys()), w: Float64Array.from(w.values(), (x) => x / A), center: c.map((v) => v / A), area: A };
}

/**
 * The bolts of a job on a model. list: [{ id, head: [btri], nut: [btri], force (N), d (mm) | null = from the hole, near?: [x, y, z] }].
 * → the bolt object nonlinear.js drives (opts.bolts). Throws a worded Error when a bolt cannot be placed.
 */
export function makeBolts(model, list) {
  const X = model.X, bt = model.btri6;
  const bolts = list.map((b) => {
    const name = t('study.nl.bolt.name', { n: String(b.id).replace(/\D/g, '') });
    const fail = (key, vars = {}) => { throw new Error(t(key, { name, ...vars })); };
    const H = survey(X, bt, b.head), N = survey(X, bt, b.nut);
    let axis = sub(N.normal, H.normal);
    if (!(Math.hypot(...axis) > 0.5)) axis = sub(N.center, H.center);
    axis = unit(axis);
    const headHoles = holesOf(X, bt, b.head), nutHoles = holesOf(X, bt, b.nut);
    let hole = null;
    if (headHoles.length === 1) hole = headHoles[0];
    else if (headHoles.length > 1) {
      if (!b.near) fail('study.nl.bolt.err.holes');
      const dist = (h) => Math.hypot(...across(sub(b.near, h.center), axis));
      hole = headHoles.reduce((best, h) => (dist(h) < dist(best) ? h : best));
    }
    const d = b.d ?? (hole ? Math.round(2 * hole.r / 1.05 * 10) / 10 : null);
    if (!(d > 0)) fail('study.nl.bolt.err.diameter');
    const point = hole ? hole.center : H.center;
    const off = (p) => Math.hypot(...across(sub(p, point), axis));
    const mate = nutHoles.filter((h) => off(h.center) <= 0.25 * d).sort((p, q) => off(p.center) - off(q.center))[0] || null;
    const ring = (h) => (h ? Math.max(d, h.r + d / 4) : Infinity);
    const head = weights(X, bt, b.head, point, axis, ring(hole));
    const nut = weights(X, bt, b.nut, mate ? mate.center : point, axis, ring(mate || (nutHoles.length ? hole : null)));
    if (!head || !nut) fail('study.nl.bolt.err.apart', { off: +off(N.center).toPrecision(3) });
    const L = dot(sub(nut.center, head.center), axis);
    if (!(L > 1e-6)) fail('study.nl.bolt.err.faces');
    const skew = Math.hypot(...across(sub(nut.center, head.center), axis));
    if (skew > 0.25 * d) fail('study.nl.bolt.err.apart', { off: +skew.toPrecision(3) });
    const shared = new Set(head.nodes);
    if (nut.nodes.some((n) => shared.has(n))) fail('study.nl.bolt.err.faces');
    const t1 = unit(across(Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], axis));
    const t2 = [axis[1] * t1[2] - axis[2] * t1[1], axis[2] * t1[0] - axis[0] * t1[2], axis[0] * t1[1] - axis[1] * t1[0]];
    const k = boltStiffness(d, L);
    const nodes = Int32Array.from([...head.nodes, ...nut.nodes]), w = Float64Array.from([...Array.from(head.w, (v) => -v), ...nut.w]);
    return { id: b.id, F: b.force, d, L, axis, dirs: [axis, t1, t2], k: [k.axial, k.lateral, k.lateral], nodes, w, head, nut, d0: 0 };
  });
  let phase = 'tighten';
  /** v_j = dir_j · Σ w u over the bolt's nodes. */
  const rel = (b, u) => {
    const m = [0, 0, 0];
    for (let i = 0; i < b.nodes.length; i++) { const n = b.nodes[i]; for (let c = 0; c < 3; c++) m[c] += b.w[i] * u[3 * n + c]; }
    return b.dirs.map((dir) => dot(dir, m));
  };
  const spread = (b, vec, out, sign) => { for (let i = 0; i < b.nodes.length; i++) { const n = b.nodes[i]; for (let c = 0; c < 3; c++) out[3 * n + c] += sign * b.w[i] * vec[c]; } };
  const forces = (b, u, lambda) => {
    const [a, s1, s2] = rel(b, u);
    return { T: phase === 'tighten' ? lambda * b.F : b.F + b.k[0] * (a - b.d0), V: [b.k[1] * s1, b.k[2] * s2] };
  };
  const vector = (b, f) => [0, 1, 2].map((c) => f.T * b.dirs[0][c] + f.V[0] * b.dirs[1][c] + f.V[1] * b.dirs[2][c]);
  /** The stiffness terms in force now: the axial one only when the length is held. */
  const stiff = (b) => [0, 1, 2].filter((j) => j > 0 || phase === 'load');
  return {
    list: bolts,
    get phase() { return phase; },
    /** The reference load of the tightening stage (N, for the residual's scale). */
    scale: () => Math.hypot(...bolts.map((b) => b.F * Math.hypot(...b.w))),
    /** Adds the bolts' forces to the residual r at displacement u. */
    apply(u, r, lambda) { for (const b of bolts) spread(b, vector(b, forces(b, u, lambda)), r, -1); },
    /** y += K_bolts x (a rank-1 term per spring, kept out of the sparse matrix). */
    mul(x, y) {
      for (const b of bolts) {
        const v = rel(b, x), f = [0, 0, 0];
        for (const j of stiff(b)) for (let c = 0; c < 3; c++) f[c] += b.k[j] * v[j] * b.dirs[j][c];
        spread(b, f, y, 1);
      }
    },
    /** The diagonal of K_bolts, for the preconditioner: fn(dof, value). */
    diagonal(fn) {
      for (const b of bolts) for (let i = 0; i < b.nodes.length; i++) for (let c = 0; c < 3; c++) {
        let v = 0; for (const j of stiff(b)) v += b.k[j] * (b.w[i] * b.dirs[j][c]) ** 2;
        if (v > 0) fn(3 * b.nodes[i] + c, v);
      }
    },
    /** The bolts are tight: keep their length from here on. */
    hold(u) { for (const b of bolts) b.d0 = rel(b, u)[0]; phase = 'load'; },
    /** The forces the bolts put on the nodes at u (to take out of the support reactions). */
    nodal(u, N) { const out = new Float64Array(N); for (const b of bolts) spread(b, vector(b, forces(b, u, 1)), out, -1); return out; },
    report(u, lambda = 1) {
      return bolts.map((b) => { const f = forces(b, u, lambda); return { id: b.id, preload: b.F, tension: f.T, change: f.T - b.F, shear: Math.hypot(...f.V), d: b.d, L: b.L, axis: b.axis, stiffness: b.k[0] }; });
    },
  };
}
