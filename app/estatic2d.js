/* SPDX-License-Identifier: Apache-2.0 */
/**
 * estatic2d.js — 2-D electrostatics on a triangle mesh (0.14 MW.429). DOM-free, SI units (m, V, C, F, J, N), no imports.
 *
 * Problem: div(eps grad V) = 0 with V fixed on conductors, eps = eps0 * eps_r per region. Linear triangles (one E per element), the weak form
 * sum_e eps_e w_e (grad N_i . grad N_k) V_k = 0, w_e = area (planar, per metre of depth) or 2 pi r_centroid * area (axisymmetric: x = r, y = z, the
 * turned part's section; the triangle's centroid radius is exact for a linear integrand). Banded Cholesky on the mesh's own numbering (the mesh
 * is Reverse Cuthill-McKee ordered by magnetmesh.js), the same pattern as magnet.js, factored once and used for every right-hand side.
 *
 * Capacitance: every conductor in turn is raised to 1 V with the others (and the outer boundary when it is grounded) at 0 V; the charge on conductor i
 * is the sum over its nodes of (K phi_j)_node, the flux through its surface in the weak sense, so C_ij = phi_i' K phi_j is exactly symmetric. The
 * energy of the real voltages is 1/2 V' C V and equals 1/2 sum eps E^2 w over the elements. A floating conductor is eliminated afterwards: its
 * potential is the one that makes its net charge zero (a Schur complement of the matrix), and the fields are superposed (the problem is linear).
 * Field at a conductor surface: the charge of a boundary node over its share of the surface, divided by eps (D_n = sigma): it converges faster
 * than E of the element beside the surface, which a linear element holds constant. The peak is the largest of both, and is mesh dependent at a corner.
 * Force: Maxwell stress T = eps (E E - 1/2 |E|^2 I) summed round the boundary of a set of elements (a path in one dielectric); axisymmetric: times 2 pi r.
 * Limits: planar or axisymmetric only, static, linear dielectrics, no space charge.
 */
export const EPS0 = 8.8541878128e-12;

/** Banded Cholesky, lower band in place: L[i*w + (j - i + bw)]. Returns a solver (rhs → x). Throws the code 'not-positive' when a node floats. */
function bandFactor(K, n, bw) {
  const w = bw + 1, L = K;
  for (let i = 0; i < n; i++) {
    const j0 = Math.max(0, i - bw);
    for (let j = j0; j <= i; j++) {
      let s = L[i * w + (j - i + bw)];
      for (let k = Math.max(j0, j - bw); k < j; k++) s -= L[i * w + (k - i + bw)] * L[j * w + (k - j + bw)];
      if (i === j) { if (!(s > 0)) throw new Error('estatic:not-positive'); L[i * w + bw] = Math.sqrt(s); } else L[i * w + (j - i + bw)] = s / L[j * w + bw];
    }
  }
  return (rhs) => {
    const y = Float64Array.from(rhs);
    for (let i = 0; i < n; i++) { let s = y[i]; for (let k = Math.max(0, i - bw); k < i; k++) s -= L[i * w + (k - i + bw)] * y[k]; y[i] = s / L[i * w + bw]; }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k <= Math.min(n - 1, i + bw); k++) s -= L[k * w + (i - k + bw)] * y[k]; y[i] = s / L[i * w + bw]; }
    return y;
  };
}

/** Gauss–Jordan inverse of a small dense matrix (rows of numbers); null when singular. */
function invert(M) {
  const n = M.length, A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (!(Math.abs(A[p][c]) > 1e-300)) return null;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c]; for (let k = 0; k < 2 * n; k++) A[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; if (f) for (let k = 0; k < 2 * n; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((r) => r.slice(n));
}

/**
 * Solve. mesh { nodes, tris, region? }; spec:
 *   region: Int32Array per element (default mesh.region) · epsr: { id → relative permittivity } (region 0 = the ambient: epsr[0], default 1)
 *   conductors: [{ region, volts | null (null = floating) }] · outer: 'ground' | 'insulated' (the box's edge: V = 0, or no condition = zero normal field)
 *   axisym: bool (x = r ≥ 0; the axis, x = 0, takes no condition)
 * → { phi: [Float64Array per conductor + (none for ground)], V (nodal, the real voltages), Ex, Ey, Emag (per element), C (n×n Maxwell matrix of the
 *     conductors with the floating ones eliminated, F or F/m), Cfull, floating: [{ region, volts }], energy (J or J/m), peak { value, at, region, where: 'surface'|'bulk' },
 *     elementPeak, geom, region, charge: [per conductor C], surfaceE: Float64Array per node (V/m, 0 off the conductors) }
 */
export function solveElectrostatic(mesh, spec) {
  const n = mesh.nodes.length / 2, m = mesh.tris.length / 3, X = mesh.nodes, T = mesh.tris;
  const region = spec.region || mesh.region, epsr = spec.epsr || {}, axi = !!spec.axisym;
  const conds = spec.conductors || [];
  if (!conds.length) throw new Error('estatic:no-conductor');
  const condOf = new Map(conds.map((c, i) => [c.region, i]));
  const gx = new Float64Array(3 * m), gy = new Float64Array(3 * m), area = new Float64Array(m), wt = new Float64Array(m), cx = new Float64Array(m), cy = new Float64Array(m), er = new Float64Array(m);
  for (let e = 0; e < m; e++) {
    const a = T[3 * e], b = T[3 * e + 1], c = T[3 * e + 2];
    const x = [X[2 * a], X[2 * b], X[2 * c]], y = [X[2 * a + 1], X[2 * b + 1], X[2 * c + 1]];
    const d = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
    area[e] = Math.abs(d) / 2; cx[e] = (x[0] + x[1] + x[2]) / 3; cy[e] = (y[0] + y[1] + y[2]) / 3;
    wt[e] = axi ? 2 * Math.PI * cx[e] * area[e] : area[e];
    const bI = [y[1] - y[2], y[2] - y[0], y[0] - y[1]], cI = [x[2] - x[1], x[0] - x[2], x[1] - x[0]];
    for (let i = 0; i < 3; i++) { gx[3 * e + i] = bI[i] / d; gy[3 * e + i] = cI[i] / d; }
    const r = epsr[region[e]]; er[e] = Number.isFinite(r) && r > 0 ? r : 1;
  }
  // which nodes are conductor nodes (any element of a conductor region), and which belong to dielectric elements
  const nodeCond = new Int32Array(n).fill(-1), inDiel = new Uint8Array(n);
  for (let e = 0; e < m; e++) {
    const ci = condOf.get(region[e]);
    for (let i = 0; i < 3; i++) { const v = T[3 * e + i]; if (ci !== undefined) { if (nodeCond[v] < 0) nodeCond[v] = ci; } else inDiel[v] = 1; }
  }
  // conductor nodes shared by two conductors (touching bodies) keep the first; that is a modelling error the study words
  for (let e = 0; e < m; e++) { const ci = condOf.get(region[e]); if (ci === undefined) continue; for (let i = 0; i < 3; i++) if (nodeCond[T[3 * e + i]] !== ci) throw new Error('estatic:conductors-touch'); }
  // the outer boundary
  const fixedGround = new Uint8Array(n);
  let xl = Infinity, xh = -Infinity, yl = Infinity, yh = -Infinity;
  for (let i = 0; i < n; i++) { xl = Math.min(xl, X[2 * i]); xh = Math.max(xh, X[2 * i]); yl = Math.min(yl, X[2 * i + 1]); yh = Math.max(yh, X[2 * i + 1]); }
  if (spec.outer === 'ground') {
    const tx = 1e-9 * (xh - xl), ty = 1e-9 * (yh - yl);
    for (let i = 0; i < n; i++) { const x = X[2 * i], y = X[2 * i + 1]; if ((!axi && x - xl < tx) || xh - x < tx || y - yl < ty || yh - y < ty) if (nodeCond[i] < 0) fixedGround[i] = 1; }
  }
  let bw = 0; for (let e = 0; e < m; e++) { const a = T[3 * e], b = T[3 * e + 1], c = T[3 * e + 2]; bw = Math.max(bw, Math.abs(a - b), Math.abs(b - c), Math.abs(a - c)); }
  const w = bw + 1;
  // stiffness (dielectric elements only; conductor interiors carry no field)
  const K0 = new Float64Array(n * w);
  const addK = (K, e, scale) => {
    const nd = [T[3 * e], T[3 * e + 1], T[3 * e + 2]];
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { if (nd[k] > nd[i]) continue; K[nd[i] * w + (nd[k] - nd[i] + bw)] += scale * (gx[3 * e + i] * gx[3 * e + k] + gy[3 * e + i] * gy[3 * e + k]); }
  };
  for (let e = 0; e < m; e++) if (!condOf.has(region[e])) addK(K0, e, EPS0 * er[e] * wt[e]);
  // node → incident dielectric elements, for the charge of a node
  const inc = Array.from({ length: n }, () => []);
  for (let e = 0; e < m; e++) if (!condOf.has(region[e])) for (let i = 0; i < 3; i++) inc[T[3 * e + i]].push(e);
  const chargeAt = (V, node) => {   // flux out of the conductor at a node: sum over dielectric elements of eps w grad V . grad N_node
    let s = 0;
    for (const e of inc[node]) {
      const idx = T[3 * e] === node ? 0 : T[3 * e + 1] === node ? 1 : 2;
      let ax = 0, ay = 0; for (let i = 0; i < 3; i++) { const v = V[T[3 * e + i]]; ax += gx[3 * e + i] * v; ay += gy[3 * e + i] * v; }
      s += EPS0 * er[e] * wt[e] * (gx[3 * e + idx] * ax + gy[3 * e + idx] * ay);
    }
    return s;
  };
  // unknowns: nodes of dielectric elements that are neither conductor nor grounded; others carry the prescribed value
  const isFixed = (i) => nodeCond[i] >= 0 || fixedGround[i] || !inDiel[i];
  const K = Float64Array.from(K0);
  for (let i = 0; i < n; i++) {
    if (!isFixed(i)) continue;
    for (let j = Math.max(0, i - bw); j <= Math.min(n - 1, i + bw); j++) { if (j === i) continue; const hi = Math.max(i, j), lo = Math.min(i, j); K[hi * w + (lo - hi + bw)] = 0; }
    K[i * w + bw] = 1;
  }
  let solveWith;
  try { solveWith = bandFactor(K, n, bw); } catch (e) { throw new Error('estatic:no-ground'); }   // a region with nothing fixed: add a ground or a conductor
  const nc = conds.length, phi = [];
  for (let j = 0; j < nc; j++) {
    const rhs = new Float64Array(n);
    // the rhs of a free node is -K0[free, fixed] * V_fixed: build it from the elements (a fixed node at 1 V)
    const V0 = new Float64Array(n); for (let i = 0; i < n; i++) if (nodeCond[i] === j) V0[i] = 1;
    for (let e = 0; e < m; e++) {
      if (condOf.has(region[e])) continue;
      const nd = [T[3 * e], T[3 * e + 1], T[3 * e + 2]], s = EPS0 * er[e] * wt[e];
      for (let i = 0; i < 3; i++) { if (isFixed(nd[i])) continue; for (let k = 0; k < 3; k++) if (V0[nd[k]] !== 0) rhs[nd[i]] -= s * (gx[3 * e + i] * gx[3 * e + k] + gy[3 * e + i] * gy[3 * e + k]) * V0[nd[k]]; }
    }
    for (let i = 0; i < n; i++) if (isFixed(i)) rhs[i] = V0[i];
    phi.push(solveWith(rhs));
  }
  const Cfull = Array.from({ length: nc }, () => new Array(nc).fill(0));
  const nodesOf = Array.from({ length: nc }, () => []);
  for (let i = 0; i < n; i++) if (nodeCond[i] >= 0 && inDiel[i]) nodesOf[nodeCond[i]].push(i);
  for (let j = 0; j < nc; j++) for (let i = 0; i < nc; i++) { let q = 0; for (const a of nodesOf[i]) q += chargeAt(phi[j], a); Cfull[i][j] = q; }
  for (let i = 0; i < nc; i++) for (let j = i + 1; j < nc; j++) { const s = 0.5 * (Cfull[i][j] + Cfull[j][i]); Cfull[i][j] = Cfull[j][i] = s; }   // equal to rounding
  // the potentials: driven ones given, floating ones from zero net charge
  const driven = [], floating = [];
  conds.forEach((c, i) => (c.volts === null || c.volts === undefined ? floating : driven).push(i));
  const Vc = new Array(nc).fill(0); for (const i of driven) Vc[i] = Number(conds[i].volts) || 0;
  if (floating.length) {
    const Cff = floating.map((i) => floating.map((j) => Cfull[i][j])), inv = invert(Cff);
    if (!inv) throw new Error('estatic:floating-isolated');
    const rhs = floating.map((i) => -driven.reduce((s, j) => s + Cfull[i][j] * Vc[j], 0));
    floating.forEach((fi, a) => { Vc[fi] = inv[a].reduce((s, v, b) => s + v * rhs[b], 0); });
  }
  const V = new Float64Array(n); for (let j = 0; j < nc; j++) if (Vc[j] !== 0) for (let i = 0; i < n; i++) V[i] += Vc[j] * phi[j][i];
  // the matrix of the driven conductors with the floating ones eliminated (Schur)
  let Cred = Cfull.map((r) => r.slice()), idxOf = conds.map((_, i) => i);
  if (floating.length) {
    const inv = invert(floating.map((i) => floating.map((j) => Cfull[i][j])));
    Cred = driven.map((i) => driven.map((j) => {
      let s = Cfull[i][j];
      floating.forEach((fa, a) => floating.forEach((fb, b) => { s -= Cfull[i][fa] * inv[a][b] * Cfull[fb][j]; }));
      return s;
    }));
    idxOf = driven;
  }
  // element fields and energy
  const Ex = new Float64Array(m), Ey = new Float64Array(m), Emag = new Float64Array(m);
  let energy = 0, ep = -1, epe = -1;
  for (let e = 0; e < m; e++) {
    if (condOf.has(region[e])) continue;
    let ax = 0, ay = 0; for (let i = 0; i < 3; i++) { const v = V[T[3 * e + i]]; ax += gx[3 * e + i] * v; ay += gy[3 * e + i] * v; }
    Ex[e] = -ax; Ey[e] = -ay; Emag[e] = Math.hypot(ax, ay);
    energy += 0.5 * EPS0 * er[e] * Emag[e] ** 2 * wt[e];
    if (Emag[e] > ep) { ep = Emag[e]; epe = e; }
  }
  // the field at a conductor surface from the charge of its nodes: node charge over its share of the surface
  const surfaceE = new Float64Array(n);
  const surfList = [];   // node, signed surface field, region (three numbers a node) of the nodes on a conductor surface
  let best = { value: ep, at: epe >= 0 ? [cx[epe], cy[epe]] : [0, 0], region: epe >= 0 ? region[epe] : 0, where: 'bulk' };
  const bound = new Float64Array(n), eAt = new Float64Array(n), eCnt = new Float64Array(n);
  for (let e = 0; e < m; e++) {
    if (condOf.has(region[e])) continue;
    for (let k = 0; k < 3; k++) {
      const a = T[3 * e + k], b = T[3 * e + (k + 1) % 3];
      if (nodeCond[a] < 0 || nodeCond[a] !== nodeCond[b]) continue;   // an edge lying on a conductor
      const dl = Math.hypot(X[2 * b] - X[2 * a], X[2 * b + 1] - X[2 * a + 1]);
      for (const v of [a, b]) { bound[v] += 0.5 * dl * (axi ? 2 * Math.PI * X[2 * v] : 1); eAt[v] += EPS0 * er[e]; eCnt[v]++; }
    }
  }
  const qOfNode = (node) => { let q = 0; for (let j = 0; j < nc; j++) if (Vc[j] !== 0) q += Vc[j] * chargeAt(phi[j], node); return q; };
  for (let i = 0; i < n; i++) {
    if (!(nodeCond[i] >= 0) || !(bound[i] > 0) || !eCnt[i]) continue;
    const E = Math.abs(qOfNode(i)) / bound[i] / (eAt[i] / eCnt[i]);
    surfaceE[i] = E;
    surfList.push(i, qOfNode(i) / bound[i] / (eAt[i] / eCnt[i]), inc[i][0] !== undefined ? region[inc[i][0]] : 0);   // the signed value too (phased studies combine two solves)
    if (E > best.value) {
      const e0 = inc[i][0];
      best = { value: E, at: [X[2 * i], X[2 * i + 1]], region: e0 !== undefined ? region[e0] : 0, where: 'surface' };
    }
  }
  const charge = conds.map((_, i) => { let s = 0; for (let j = 0; j < nc; j++) s += Cfull[i][j] * Vc[j]; return s; });
  return { V, Ex, Ey, Emag, C: Cred, Cindex: idxOf, Cfull, floating: floating.map((i) => ({ index: i, region: conds[i].region, volts: Vc[i] })), volts: Vc, energy, peak: best, elementPeak: { value: ep, at: epe >= 0 ? [cx[epe], cy[epe]] : [0, 0] },
    surfList, geom: { area, wt, cx, cy, gx, gy, er }, region, charge, surfaceE, nodeCond, iterations: 1 };
}

/**
 * Force and (planar) per metre of depth on what lies inside the set `inside(cx, cy)`: the Maxwell stress T = eps (E E - 1/2 E^2 I) on the boundary
 * of the element set, E on an edge the mean of the two elements that share it. { fx, fy (N/m planar, N axisymmetric), edges }. The set must be
 * surrounded by one dielectric; the path crossing two media gives the mean of their stresses.
 */
export function maxwellForce(mesh, res, inside, axisym = false) {
  const m = mesh.tris.length / 3, G = res.geom, X = mesh.nodes, side = new Uint8Array(m);
  for (let e = 0; e < m; e++) side[e] = inside(G.cx[e], G.cy[e]) ? 1 : 0;
  const edges = new Map();
  for (let e = 0; e < m; e++) for (let k = 0; k < 3; k++) {
    const a = mesh.tris[3 * e + k], b = mesh.tris[3 * e + (k + 1) % 3], key = a < b ? a * 4194304 + b : b * 4194304 + a;
    const o = edges.get(key); if (o) o.push(e); else edges.set(key, [e]);
  }
  let fx = 0, fy = 0, cnt = 0;
  for (const [key, es] of edges) {
    if (es.length !== 2 || side[es[0]] === side[es[1]]) continue;
    const a = Math.floor(key / 4194304), b = key % 4194304, ein = side[es[0]] ? es[0] : es[1], eout = ein === es[0] ? es[1] : es[0];
    const x1 = X[2 * a], y1 = X[2 * a + 1], x2 = X[2 * b], y2 = X[2 * b + 1], dl = Math.hypot(x2 - x1, y2 - y1);
    let nx = (y2 - y1) / dl, ny = -(x2 - x1) / dl;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    if (nx * (mx - G.cx[ein]) + ny * (my - G.cy[ein]) < 0) { nx = -nx; ny = -ny; }
    const ex = (res.Ex[es[0]] + res.Ex[es[1]]) / 2, ey = (res.Ey[es[0]] + res.Ey[es[1]]) / 2, e2 = ex * ex + ey * ey, eps = EPS0 * G.er[eout];
    const tx = eps * ((ex * ex - 0.5 * e2) * nx + ex * ey * ny), ty = eps * (ex * ey * nx + (ey * ey - 0.5 * e2) * ny), f = dl * (axisym ? 2 * Math.PI * mx : 1);
    fx += tx * f; fy += ty * f; cnt++;
  }
  return { fx, fy, edges: cnt };
}
