/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — codes and numbers; the words for people are in print-warp-ui.js. */
/**
 * print-warp.js: Warp estimate (Check for 3D printing): the part built up in bands of layers from the bed, each band shrinking
 * as it sets, solved on a grid of cubes with the solver of Simulation (fea.js, mg.js, thermal.js). DOM-free; Node-tested.
 * It is an ESTIMATE from one shrink figure per material: linear elastic, no heat history, no creep or softening, no supports,
 * no infill (the part is solid), no slicer paths.
 *
 *   warpEstimate(mesh, { material, layer, steps, cell, bedT, roomT, hold, shrink, maxElements }, onProgress, cancelled)
 *     mesh      { positions, indices } in mm, Z up, the bed at the lowest Z
 *     material  a key of MATERIALS or { E (MPa), nu, alpha (1/K), tset (°C), bed (°C) }
 *     hold      'flat' (default): the bed keeps the bottom face down and the part may draw in across it;
 *               'stuck': the bed nodes are held in every direction
 *     shrink    (bandIndex, midHeight) → temperature drop in K, in place of the rule below (tests)
 *   → see the end of the file. Lengths and movements mm, stresses MPa, pulls MPa (N/mm²).
 *
 * Why 'flat' is the default: held in every direction, a long part cannot strain in its plane while it is built, so every
 * layer ends with the same stress and an even shrink leaves the part flat once it is off the bed — even on a cold bed, which
 * is not what printers show. Held down but free to draw in, each new band compresses the ones under it, the top ends up in
 * tension and the part lifts at its ends when the bed lets go. For two equal bands this is the two-layer strip formula
 * (S. Timoshenko, "Analysis of bi-metal thermostats", 1925): curvature = 3 ε / (2 h), h the whole thickness.
 *
 * Each new band is laid at its nominal height on one fixed grid: the cubes and the nodes only it uses start at zero
 * movement and zero stress; nodes it shares with the band below keep what they have, and only the movement and stress that
 * happen from then on are added to the new cubes. So a new band is stress-free on a part that has already moved.
 */
import * as VX from './voxel.js';
import * as FE from './fea.js';
import * as TH from './thermal.js';

/** The size limit of a simulation (sim.js LIMITS.simElements; not imported: this module runs in a worker). The test holds them equal. */
export const MAX_CUBES = 300000;
/** The next size in the 1, 1.25, 1.5, 2 … series whose cubes number about `target` (as sim.js autoSize). */
function autoSize(volume, target) {
  const raw = Math.cbrt(volume / target), e = Math.floor(Math.log10(raw)), b = raw / 10 ** e;
  const s = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x >= b - 1e-9) || 10;
  return +(s * 10 ** e).toPrecision(3);
}

/**
 * Figures per print material: typical published values; data sheets of single filaments differ by about ±20 %.
 * E (MPa) and alpha: typical tensile modulus and linear expansion of the unfilled polymer in polymer data handbooks
 * (J. E. Mark, ed., "Physical Properties of Polymers Handbook"; maker data sheets). tset: the glass transition, below which
 * the material holds stress. bed: the usual bed temperature of filament makers' print guides.
 * Left out on purpose: TPU (glass transition far below room temperature, so this rule would say it never shrinks while
 * setting) and nylon (it is set by crystallizing, well above its glass transition of about 50 °C, so the rule would say it
 * barely warps, which is wrong). A person can type their own figures for any of them.
 */
export const MATERIALS = Object.freeze({
  PLA: Object.freeze({ E: 3500, nu: 0.36, alpha: 68e-6, tset: 60, bed: 60 }),    // PLA: E 3.3–3.6 GPa, α 68e-6/K, Tg 55–65 °C
  PETG: Object.freeze({ E: 2100, nu: 0.38, alpha: 68e-6, tset: 80, bed: 75 }),   // PETG: E 2.0–2.2 GPa, α 68e-6/K, Tg 78–80 °C
  ABS: Object.freeze({ E: 2200, nu: 0.35, alpha: 90e-6, tset: 105, bed: 100 }),  // ABS: E 2.0–2.4 GPa, α 70–110e-6/K, Tg 105 °C
  ASA: Object.freeze({ E: 2100, nu: 0.35, alpha: 95e-6, tset: 100, bed: 100 }),  // ASA: E 1.9–2.3 GPa, α 90–110e-6/K, Tg 100 °C
  PC: Object.freeze({ E: 2350, nu: 0.37, alpha: 68e-6, tset: 147, bed: 110 }),   // polycarbonate: E 2.3–2.4 GPa, α 65–70e-6/K, Tg 147 °C
});
export const ROOM_T = 23;
export const DEFAULT_STEPS = 12, MAX_STEPS = 40;
export const DEFAULT_LAYER = 0.2;
export const TARGET_CUBES = 10000;
/** How far up (mm) the bed's warmth reaches: a plastic wall a few mm thick losing heat to still air cools along √(k·t / 2h) ≈ 5 mm (k 0.13 W/mK, t 4 mm, h 10 W/m²K). */
export const BED_HEAT_REACH_MM = 5;
/**
 * Rule of thumb: the upward pull, averaged over a patch at a corner, above which a print is likely to come off its bed.
 * It is compared with this elastic estimate, which has no softening or creep and so overstates the pull: the value is set so
 * that a flat PLA plate on its warm bed holds and the same plate in ABS does not. It is no measured grip of a real bed.
 */
export const BED_GRIP_MPA = 2.2;
/** Radius (mm) of that patch: the pull right at an edge depends on the cube size; over a patch it does not. */
export const PULL_PATCH_MM = 5;

/** The temperature a layer at height z (mm above the bed) settles at: the bed's near the bed, the room's further up. */
export const settleTemperature = (z, bedT, roomT) => roomT + (bedT - roomT) * Math.exp(-Math.max(0, z) / BED_HEAT_REACH_MM);

export const FIGURE_LIMITS = Object.freeze({ E: [1, 100000], nu: [0, 0.49], alpha: [0, 1e-3], tset: [-60, 450], bed: [0, 200] });
/** Own figures, field by field, over a material's → a full set, or null when a field is missing or out of range. */
export function figuresOf(material, own = null) {
  const base = typeof material === 'string' ? MATERIALS[material] : material;
  const out = {};
  for (const [k, [lo, hi]] of Object.entries(FIGURE_LIMITS)) {
    const o = own?.[k], v = typeof o === 'number' && Number.isFinite(o) && o >= lo && o <= hi ? o : base?.[k];
    if (!(typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi)) return null;
    out[k] = v;
  }
  return out;
}

export class WarpError extends Error {
  constructor(code, data = {}) { super('warp:' + code + ' ' + JSON.stringify(data)); this.code = code; this.data = data; }
}

/** The cube size: about TARGET_CUBES cubes, a whole number of them through the height (at least 2). */
export function autoCell(volume, size) {
  const h0 = autoSize(volume, TARGET_CUBES), H = size[2];
  return H / Math.max(2, Math.round(H / h0));
}

export const meshVolume = (mesh) => {
  const P = mesh.positions, I = mesh.indices; let v = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
    v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return Math.abs(v) / 6;
};

/** Cubes of `on` joined by faces to the bed layer → { mask, parts: [[cube ids]] } (one list per separate piece). */
function joinedToBed(g, on) {
  const { nx, ny, nz } = g, nxy = nx * ny, mask = new Uint8Array(on.length), parts = [], stack = [];
  for (let s = 0; s < nxy; s++) {
    if (!on[s] || mask[s]) continue;
    const list = []; mask[s] = 1; stack.push(s);
    while (stack.length) {
      const e = stack.pop(), i = e % nx, j = Math.floor(e / nx) % ny, k = Math.floor(e / nxy);
      list.push(e);
      const nb = [i > 0 ? e - 1 : -1, i < nx - 1 ? e + 1 : -1, j > 0 ? e - nx : -1, j < ny - 1 ? e + nx : -1, k > 0 ? e - nxy : -1, k < nz - 1 ? e + nxy : -1];
      for (const q of nb) if (q >= 0 && on[q] && !mask[q]) { mask[q] = 1; stack.push(q); }
    }
    parts.push(list);
  }
  return { mask, parts };
}

/** Bed nodes of each separate piece (a node on two pieces stays with the first). */
function bedNodesOf(g, parts) {
  const nxy = g.nx * g.ny, off = VX.cornerOffsets(g), seen = new Set();
  return parts.map((list) => {
    const out = [];
    for (const e of list) if (e < nxy) { const n0 = VX.elemNode0(g, e); for (let c = 0; c < 4; c++) { const n = n0 + off[c]; if (!seen.has(n)) { seen.add(n); out.push(n); } } }
    return out;
  }).filter((l) => l.length);
}

/** The two points that stop a piece sliding and turning on the bed: one near its middle, the farthest one from it. */
function anchors(g, nodes) {
  let cx = 0, cy = 0; const at = nodes.map((n) => VX.nodeXYZ(g, n));
  for (const p of at) { cx += p[0] / at.length; cy += p[1] / at.length; }
  let a = 0, best = Infinity;
  at.forEach((p, i) => { const d = (p[0] - cx) ** 2 + (p[1] - cy) ** 2; if (d < best) { best = d; a = i; } });
  let b = a, far = -1;
  at.forEach((p, i) => { const d = (p[0] - at[a][0]) ** 2 + (p[1] - at[a][1]) ** 2; if (d > far) { far = d; b = i; } });
  const dx = at[b][0] - at[a][0], dy = at[b][1] - at[a][1];
  return { a: nodes[a], b: nodes[b], across: Math.abs(dx) >= Math.abs(dy) ? [0, 1, 0] : [1, 0, 0] };
}

/** hold: 'flat' | 'stuck' (on the bed) or 'free' (off it: held just enough not to float). */
function constraintsFor(g, pieces, hold) {
  const map = new Map(), X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const add = (n, ...d) => { const l = map.get(n); if (l) l.push(...d); else map.set(n, d); };
  for (const nodes of pieces) {
    if (hold !== 'free') for (const n of nodes) add(n, ...(hold === 'stuck' ? [X, Y, Z] : [Z]));
    if (hold === 'stuck') continue;
    const { a, b, across } = anchors(g, nodes);
    add(a, X, Y); add(b, across);
    if (hold === 'free') {   // three points in z: the two above and the node farthest from the line through them
      const pa = VX.nodeXYZ(g, a), ac = VX.nodeXYZ(g, b);
      let c = a, far = -1;
      for (const n of nodes) { const p = VX.nodeXYZ(g, n), d = Math.abs((p[0] - pa[0]) * (ac[1] - pa[1]) - (p[1] - pa[1]) * (ac[0] - pa[0])); if (d > far) { far = d; c = n; } }
      add(a, Z); add(b, Z); add(c, Z);
    }
  }
  return FE.makeConstraints(map);
}

/** Take the rigid movement out of u, per piece: the bottom face's best plane, its mean slide and its turn about Z. */
function levelled(g, u, pieces, parts) {
  const out = Float64Array.from(u), off = VX.cornerOffsets(g);
  const lift = new Float64Array(u.length / 3).fill(NaN);
  let k = 0;
  for (let p = 0; p < parts.length; p++) {
    const bed = pieces[k]; if (!bed || !parts[p].some((e) => e < g.nx * g.ny)) continue;
    k++;
    const at = bed.map((n) => VX.nodeXYZ(g, n));
    let cx = 0, cy = 0, tx = 0, ty = 0, tz = 0;
    bed.forEach((n, i) => { cx += at[i][0] / bed.length; cy += at[i][1] / bed.length; tx += u[3 * n] / bed.length; ty += u[3 * n + 1] / bed.length; tz += u[3 * n + 2] / bed.length; });
    let sxx = 0, syy = 0, sxy = 0, sxw = 0, syw = 0, turn = 0, rr = 0;
    bed.forEach((n, i) => {
      const x = at[i][0] - cx, y = at[i][1] - cy, w = u[3 * n + 2] - tz;
      sxx += x * x; syy += y * y; sxy += x * y; sxw += x * w; syw += y * w;
      turn += x * (u[3 * n + 1] - ty) - y * (u[3 * n] - tx); rr += x * x + y * y;
    });
    const det = sxx * syy - sxy * sxy;
    const bx = det > 1e-12 ? (sxw * syy - syw * sxy) / det : 0, by = det > 1e-12 ? (syw * sxx - sxw * sxy) / det : 0, wz = rr > 0 ? turn / rr : 0;
    const nodes = new Set();
    for (const e of parts[p]) { const n0 = VX.elemNode0(g, e); for (const o of off) nodes.add(n0 + o); }
    const z0 = g.origin[2];
    for (const n of nodes) {
      const q = VX.nodeXYZ(g, n), x = q[0] - cx, y = q[1] - cy, z = q[2] - z0;
      out[3 * n] -= tx - bx * z - wz * y; out[3 * n + 1] -= ty - by * z + wz * x; out[3 * n + 2] -= tz + bx * x + by * y;
    }
    let low = Infinity;
    for (const n of bed) low = Math.min(low, out[3 * n + 2]);
    for (const n of bed) { out[3 * n + 2] -= 0; lift[n] = out[3 * n + 2] - low; }
  }
  return { u: out, lift };
}

/** Add the stress of one solved step (per cube, 8 corners × 6) → into `sig` at the cube's slot. */
function addStress(model, du, slot, sig, strain) {
  const { node0, off, S, E, nu, grid } = model, sF = E / grid.h, ue = new Float64Array(24);
  const corr = TH.stressCorrection(model.type, nu);
  for (let m = 0; m < node0.length; m++) {
    const n0 = node0[m], e = model.elems[m], at = slot[e] * 48, dT = strain ? strain[e] : 0;
    for (let c = 0; c < 8; c++) { const d = 3 * (n0 + off[c]); ue[3 * c] = du[d]; ue[3 * c + 1] = du[d + 1]; ue[3 * c + 2] = du[d + 2]; }
    for (let p = 0; p < 8; p++) for (let r = 0; r < 6; r++) {
      let s = 0; const b = p * 144 + r * 24;
      for (let j = 0; j < 24; j++) s += S[b + j] * ue[j];
      s *= sF;
      if (dT) {   // the set strain of a new cube: σ = D(ε − α ΔT I), as fea.js postprocess does it
        if (r < 3) s -= (E * model.alpha * dT) / (1 - 2 * nu);
        if (corr) { let t = 0; for (let c = 0; c < 8; c++) t += corr[p * 48 + r * 8 + c]; s += E * model.alpha * t * dT; }
      }
      sig[at + p * 6 + r] += s;
    }
  }
}

/** Von Mises per grid node, averaged over the built cubes around it (NaN where nothing is built). */
function nodalVM(model, slot, sig, nn) {
  const sum = new Float32Array(nn), cnt = new Uint16Array(nn), s = [0, 0, 0, 0, 0, 0];
  for (let m = 0; m < model.node0.length; m++) {
    const at = slot[model.elems[m]] * 48;
    for (let p = 0; p < 8; p++) {
      for (let r = 0; r < 6; r++) s[r] = sig[at + p * 6 + r];
      const n = model.node0[m] + model.off[p];
      sum[n] += FE.vonMises(s); cnt[n]++;
    }
  }
  for (let n = 0; n < nn; n++) sum[n] = cnt[n] ? sum[n] / cnt[n] : NaN;
  return sum;
}

/**
 * A thin plate is where this matters and where multigrid on cubes converges very slowly (the coarse cubes are thicker than
 * the plate), so a grid with a narrow band is factored directly instead: envelope Cholesky of the free directions, the
 * nodes numbered with the longest axis slowest. Every hold used here is along an axis, so a held direction is just left out.
 * → { u, iterations: 0 } or null when the factoring would cost more than DIRECT_WORK multiply-adds (then fea.js pcg).
 */
export const DIRECT_WORK = 6e9, DIRECT_ENTRIES = 3e7;
function direct(model, cons, f, cancelled, onProgress) {
  const g = model.grid, dim = [g.nx + 1, g.ny + 1, g.nz + 1], order = [0, 1, 2].sort((p, q) => dim[p] - dim[q]);
  const held = new Uint8Array(3 * model.nn);
  for (let m = 0; m < cons.nodes.length; m++) for (const d of cons.dirs[m]) held[3 * cons.nodes[m] + (Math.abs(d[0]) > 0.5 ? 0 : Math.abs(d[1]) > 0.5 ? 1 : 2)] = 1;
  const id = new Int32Array(3 * model.nn).fill(-1), dofs = [];
  const c = [0, 0, 0], NX = dim[0], NXY = dim[0] * dim[1];
  for (c[order[2]] = 0; c[order[2]] < dim[order[2]]; c[order[2]]++) for (c[order[1]] = 0; c[order[1]] < dim[order[1]]; c[order[1]]++) for (c[order[0]] = 0; c[order[0]] < dim[order[0]]; c[order[0]]++) {
    const n = c[0] + NX * c[1] + NXY * c[2];
    if (model.active[n]) for (let a = 0; a < 3; a++) if (!held[3 * n + a]) { id[3 * n + a] = dofs.length; dofs.push(3 * n + a); }
  }
  const n = dofs.length, first = new Int32Array(n);
  for (let i = 0; i < n; i++) first[i] = i;
  const { node0, off, Ke, kScale } = model, local = new Int32Array(24);
  const locals = (m) => { for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) local[3 * c + a] = id[3 * (node0[m] + off[c]) + a]; };
  for (let m = 0; m < node0.length; m++) {
    locals(m);
    let lo = n;
    for (let i = 0; i < 24; i++) if (local[i] >= 0 && local[i] < lo) lo = local[i];
    for (let i = 0; i < 24; i++) if (local[i] >= 0 && lo < first[local[i]]) first[local[i]] = lo;
  }
  let work = 0, total = 0;
  for (let i = 0; i < n; i++) { const w = i - first[i] + 1; total += w; work += (w * w) / 2; }
  if (work > DIRECT_WORK || total > DIRECT_ENTRIES) return null;
  // L[at[i] + j] = K_ij; whole numbers (Int32): an index that is a float makes this loop several times slower
  const L = new Float64Array(total), at = new Int32Array(n);
  for (let i = 0, start = 0; i < n; i++) { at[i] = start - first[i]; start += i - first[i] + 1; }
  for (let m = 0; m < node0.length; m++) {
    locals(m);
    for (let i = 0; i < 24; i++) if (local[i] >= 0) for (let j = 0; j < 24; j++) if (local[j] >= 0 && local[j] <= local[i]) L[at[local[i]] + local[j]] += kScale * Ke[i * 24 + j];
  }
  let done = 0, last = Date.now();
  for (let i = 0; i < n; i++) {
    const fi = first[i], ai = at[i];
    for (let j = fi; j < i; j++) {
      const k0 = first[j] > fi ? first[j] : fi, len = j - k0;
      let s = L[ai + j], p = ai + k0, q = at[j] + k0, k = 0;
      for (; k + 3 < len; k += 4, p += 4, q += 4) s -= L[p] * L[q] + L[p + 1] * L[q + 1] + L[p + 2] * L[q + 2] + L[p + 3] * L[q + 3];
      for (; k < len; k++) s -= L[p++] * L[q++];
      L[ai + j] = s / L[at[j] + j];
    }
    let d = L[ai + i];
    for (let p = ai + fi, e = ai + i; p < e; p++) d -= L[p] * L[p];
    if (!(d > 0)) return null;
    L[ai + i] = Math.sqrt(d);
    const w = i - fi + 1; done += (w * w) / 2;
    if ((i & 511) === 0) {
      if (cancelled?.()) throw new Error('Canceled');
      if (Date.now() - last > 250) { last = Date.now(); onProgress?.(done / work); }
    }
  }
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = f[dofs[i]]; const ai = at[i]; for (let k = first[i]; k < i; k++) s -= L[ai + k] * y[k]; y[i] = s / L[ai + i]; }
  for (let i = n - 1; i >= 0; i--) { const ai = at[i], v = (y[i] /= L[ai + i]); for (let k = first[i]; k < i; k++) y[k] -= L[ai + k] * v; }
  const u = new Float64Array(3 * model.nn);
  for (let i = 0; i < n; i++) u[dofs[i]] = y[i];
  return { u, iterations: 0, residual: 0, converged: true };
}

function solve(model, cons, f, x0, onProgress, cancelled) {
  if (!f.some((v) => v !== 0)) return { u: new Float64Array(f.length), iterations: 0 };
  const d = direct(model, cons, f, cancelled, onProgress);
  if (d) return d;
  const sol = FE.pcg(model, cons, f, { x0, tol: 1e-6, onProgress, cancelled, ...FE.preconditioner(model, cons) });
  if (!sol.converged && sol.residual > 1e-3) throw new WarpError('no_converge', { res: sol.residual });
  return sol;
}

/** The pull of the part on the bed per bed node (MPa, + = the part pulls up), and its worst patch. */
function bedPull(g, mask, bedForce) {
  const h = g.h, NX = g.nx + 1, area = new Map();
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) if (mask[i + g.nx * j]) {
    for (const n of [i + NX * j, i + 1 + NX * j, i + 1 + NX * (j + 1), i + NX * (j + 1)]) area.set(n, (area.get(n) || 0) + (h * h) / 4);
  }
  const nodes = Int32Array.from(area.keys()).sort(), pull = new Float32Array(nodes.length);
  let maxPull = 0, maxAt = -1, total = 0, tense = 0;
  nodes.forEach((n, m) => {
    const up = -(bedForce.get(n) || 0), a = area.get(n);
    pull[m] = up / a; total += a; if (pull[m] > 1e-4) tense += a;
    if (pull[m] > maxPull) { maxPull = pull[m]; maxAt = n; }
  });
  // patch averages of the upward pull (the edge's pull is a spike whose size depends on the cube size)
  const r = Math.max(PULL_PATCH_MM, h), R = Math.floor(r / h + 1e-9), disc = (Math.PI * r * r) / 4;
  let patch = 0, patchAt = -1;
  for (let m = 0; m < nodes.length; m++) {
    if (!(pull[m] > 0)) continue;
    const n = nodes[m], i = n % NX, j = Math.floor(n / NX);
    let force = 0;
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
      if ((a * a + b * b) * h * h > r * r || i + a < 0 || i + a > g.nx || j + b < 0 || j + b > g.ny) continue;
      const q = i + a + NX * (j + b), ar = area.get(q);
      if (ar) force += Math.max(0, -(bedForce.get(q) || 0));
    }
    const v = force / disc;   // over a quarter disc: what a corner has
    if (v > patch) { patch = v; patchAt = n; }
  }
  return { nodes, pull, maxPull, at: maxAt >= 0 ? VX.nodeXYZ(g, maxAt) : null, tensionShare: total ? tense / total : 0, cornerPull: patch, cornerAt: patchAt >= 0 ? VX.nodeXYZ(g, patchAt) : null, limit: BED_GRIP_MPA, loose: patch > BED_GRIP_MPA };
}

export function warpEstimate(mesh, opts = {}, onProgress = () => {}, cancelled = null) {
  const t0 = Date.now();
  const { material = 'PLA', layer = DEFAULT_LAYER, roomT = ROOM_T, hold = 'flat', shrink = null, maxElements = MAX_CUBES } = opts;
  const fig = figuresOf(material, opts.figures);
  if (!fig) throw new WarpError('no_material', { material: typeof material === 'string' ? material : '' });
  const bedT = Number.isFinite(opts.bedT) ? opts.bedT : fig.bed;
  const steps = Math.max(1, Math.min(MAX_STEPS, Math.round(opts.steps || DEFAULT_STEPS)));
  if (!mesh?.indices?.length) throw new WarpError('empty');
  const box = VX.meshBBox(mesh), size = [0, 1, 2].map((a) => box.max[a] - box.min[a]);
  if (!(size[2] > 0)) throw new WarpError('empty');
  const volume = meshVolume(mesh);
  const h = opts.cell > 0 ? opts.cell : autoCell(volume, size);
  const dims = VX.gridDims(box, h);
  const est = Math.round(volume / h ** 3);
  if (est > maxElements || dims.nx * dims.ny * dims.nz > 8e6) {
    throw new WarpError('too_large', { n: est, max: maxElements, cell: +autoCell(volume, size).toPrecision(3) });
  }
  // the grid starts at the bed (not centred on the height), so the bottom face is a face of the cubes
  const top = box.min[2] + dims.nz * h;
  const grid = VX.voxelize(mesh, { h, surface: false, bbox: { min: box.min, max: [box.max[0], box.max[1], top] } });
  if (!grid.count) throw new WarpError('no_cubes', { cell: h });
  const { nx, ny, nz } = grid, nxy = nx * ny, nn = (nx + 1) * (ny + 1) * (nz + 1);
  const bands = Math.min(steps, nz);
  const bandOfLayer = (k) => Math.min(bands - 1, Math.floor((k * bands) / nz));
  const slot = new Int32Array(grid.solid.length).fill(-1);
  let ns = 0; for (let e = 0; e < grid.solid.length; e++) if (grid.solid[e]) slot[e] = ns++;
  const sig = new Float64Array(ns * 48);
  const u = new Float64Array(3 * nn), bedForce = new Map(), bandOf = new Int8Array(grid.solid.length).fill(-1);
  const out = [];
  let prevDu = null, prevOff = null, floating = 0, lastBed = null, iterations = 0;
  const report = (i, f) => onProgress(Math.min(0.999, (i + f) / (2 * bands)));
  for (let band = 0; band < bands; band++) {
    if (cancelled?.()) throw new Error('Canceled');
    let zTop = 0, zLo = Infinity;
    const on = new Uint8Array(grid.solid.length);
    for (let k = 0; k < nz; k++) if (bandOfLayer(k) <= band) {
      zTop = (k + 1) * h; if (bandOfLayer(k) === band) zLo = Math.min(zLo, k * h);
      for (let e = k * nxy; e < (k + 1) * nxy; e++) on[e] = grid.solid[e];
    }
    const { mask, parts } = joinedToBed(grid, on);
    let built = 0; floating = 0;
    for (let e = 0; e < on.length; e++) if (on[e]) { if (mask[e]) built++; else floating++; }
    if (!built) { if (band === bands - 1) throw new WarpError('not_on_bed'); continue; }
    const fresh = new Uint8Array(on.length);
    let nFresh = 0;
    for (let e = 0; e < on.length; e++) if (mask[e] && bandOf[e] < 0) { fresh[e] = 1; bandOf[e] = band; nFresh++; }
    const zMid = (zLo + zTop) / 2;
    const drop = Math.max(0, shrink ? shrink(band, zMid) : fig.tset - settleTemperature(zMid, bedT, roomT));
    const isSolid = (e) => mask[e] === 1;
    const model = FE.makeModel(grid, { E: fig.E, nu: fig.nu, isSolid });
    model.alpha = fig.alpha;
    const pieces = bedNodesOf(grid, parts);
    const cons = constraintsFor(grid, pieces, hold);
    let f = new Float64Array(3 * nn);
    const strain = new Float64Array(on.length);
    if (nFresh && drop > 0) {
      const vm = TH.voxelMesh(grid, { isSolid: (e) => fresh[e] === 1 });
      f = TH.thermalLoadVector(vm, fig, new Float64Array(nn).fill(-drop));
      for (let e = 0; e < on.length; e++) if (fresh[e]) strain[e] = -drop;
    }
    // warm start: the last band's step, carried up by the height of one band
    let x0 = null;
    if (prevDu) {
      const lift = Math.round(nz / bands) * (nx + 1) * (ny + 1);
      x0 = new Float64Array(3 * nn);
      for (let n = lift; n < nn; n++) for (let a = 0; a < 3; a++) x0[3 * n + a] = prevDu[3 * (n - lift) + a];
      for (let n = 0; n < lift && n < nn; n++) for (let a = 0; a < 3; a++) x0[3 * n + a] = prevDu[3 * n + a];
    }
    const sol = solve(model, cons, f, x0, (p) => report(2 * band, p), cancelled);
    const du = sol.u; prevDu = du; iterations += sol.iterations;
    for (let n = 0; n < nn; n++) if (!model.active[n]) du[3 * n] = du[3 * n + 1] = du[3 * n + 2] = 0;
    for (let i = 0; i < u.length; i++) u[i] += du[i];
    addStress(model, du, slot, sig, strain);
    const ku = FE.applyK(model, du, new Float64Array(3 * nn));
    for (const nodes of pieces) for (const n of nodes) bedForce.set(n, (bedForce.get(n) || 0) + ku[3 * n + 2] - f[3 * n + 2]);
    const vmOn = nodalVM(model, slot, sig, nn);
    // off the bed, were the print stopped here: the bed's forces are given back, the part held only so it cannot float
    const fr = new Float64Array(3 * nn);
    for (const [n, v] of bedForce) fr[3 * n + 2] = -v;
    if (hold === 'stuck') {   // every direction was held: give back the in-plane forces too
      for (const nodes of pieces) for (const n of nodes) for (let a = 0; a < 2; a++) { const key = n * 2 + a; const v = (lastBed?.get(key) || 0) + ku[3 * n + a] - f[3 * n + a]; (lastBed ||= new Map()).set(key, v); fr[3 * n + a] = -v; }
    }
    const rel = solve(model, constraintsFor(grid, pieces, 'free'), fr, prevOff, (p) => report(2 * band + 1, p), cancelled);
    prevOff = rel.u; iterations += rel.iterations;
    const total = new Float64Array(3 * nn);
    for (let n = 0; n < nn; n++) if (model.active[n]) for (let a = 0; a < 3; a++) total[3 * n + a] = u[3 * n + a] + rel.u[3 * n + a];
    const lev = levelled(grid, total, pieces, parts);
    const offSig = Float64Array.from(sig);
    addStress(model, rel.u, slot, offSig, null);
    const vmOff = nodalVM(model, slot, offSig, nn);
    let bend = 0, bendAt = -1;
    for (const nodes of pieces) for (const n of nodes) if (lev.lift[n] > bend) { bend = lev.lift[n]; bendAt = n; }
    let move = 0, peakOn = 0, peakOff = 0;
    for (let n = 0; n < nn; n++) if (model.active[n]) {
      move = Math.max(move, Math.hypot(lev.u[3 * n], lev.u[3 * n + 1], lev.u[3 * n + 2]));
      peakOn = Math.max(peakOn, vmOn[n]); peakOff = Math.max(peakOff, vmOff[n]);
    }
    out.push({
      band, z: Math.min(zTop, size[2]), drop, cubes: built, bend, bendAt: bendAt >= 0 ? VX.nodeXYZ(grid, bendAt) : null, move, maxStressOn: peakOn, maxStressOff: peakOff,
      on: { u: Float32Array.from(u), stress: vmOn }, off: { u: Float32Array.from(lev.u), stress: vmOff },
    });
    if (band === bands - 1) {
      const pull = bedPull(grid, mask, bedForce);
      const last = out[out.length - 1];
      const longest = Math.max(...size);
      let maxAt = -1, peak = 0;
      for (let n = 0; n < nn; n++) if (model.active[n] && vmOff[n] > peak) { peak = vmOff[n]; maxAt = n; }
      onProgress(1);
      return {
        estimate: true, material: typeof material === 'string' ? material : 'own', figures: fig, bedT, roomT, hold,
        cell: h, bands, layer, layersPerBand: Math.max(1, Math.round((nz / bands) * h / layer)),
        cubes: built, nodes: model.active.reduce((s, a) => s + a, 0), floating, size, longest,
        bend: last.bend, bendShare: last.bend / longest, bendAt: last.bendAt, flatness: last.bend, move: last.move,
        maxStressOn: last.maxStressOn, maxStressOff: last.maxStressOff, maxStressAt: maxAt >= 0 ? VX.nodeXYZ(grid, maxAt) : null,
        bed: pull, steps: out, iterations, grid: { h, nx, ny, nz, origin: grid.origin }, bandOf, ms: Date.now() - t0,
      };
    }
  }
  throw new WarpError('not_on_bed');
}

/* ------------------------------------------------- the last result, for the print report and the assistant tool */
/** The same solid however it lies: its triangles and volume. */
export const warpSignature = (mesh) => mesh.indices.length / 3 + ':' + Math.round(meshVolume(mesh));
/** The figures of a result, without the fields' arrays. */
export function warpSummary(r) {
  const at = (p) => (p ? p.map((v) => +v.toFixed(3)) : null), n = (v) => +v.toPrecision(4);
  return {
    estimate: true, material: r.material, figures: { ...r.figures }, bedT: r.bedT, roomT: r.roomT, cubeMm: n(r.cell), buildSteps: r.bands, layersPerStep: r.layersPerBand,
    cubes: r.cubes, floatingCubes: r.floating, longestMm: n(r.longest), bendMm: n(r.bend), bendShare: n(r.bendShare), bendAt: at(r.bendAt),
    cornerLoose: r.bed.loose, cornerPullMPa: n(r.bed.cornerPull), pullLimitMPa: r.bed.limit, maxPullMPa: n(r.bed.maxPull), maxPullAt: at(r.bed.at),
    tensionShare: n(r.bed.tensionShare), maxStressOnBedMPa: n(r.maxStressOn), maxStressOffBedMPa: n(r.maxStressOff), maxStressAt: at(r.maxStressAt),
  };
}
const remembered = new Map();
export const rememberWarp = (key, summary, signature) => { remembered.set(String(key), { summary, signature }); if (remembered.size > 40) remembered.delete(remembered.keys().next().value); };
export const recallWarp = (key, signature) => { const r = remembered.get(String(key)); return r && r.signature === signature ? r.summary : null; };
