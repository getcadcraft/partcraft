/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hexfea.js — linear static solid analysis on the curved hex20 mesh (hexmesh.js) (MW.15; DOM-free; compute worker).
 * Same pipeline as tetfea.js and the same solver parts (RCM, lower-CSR stiffness, IC(0) / AMG preconditioned CG, rigid-body check,
 * fea.js constraints), with the 20-node hexahedron (3×3×3 Gauss) and 8-node quadrilateral faces for loads and supports.
 *   makeHexModel(mesh)                 → model { X, hexes, bquad, bface, n, N, perm, rp, col, nodePtr, nodeAdj }
 *   hexAssemble(model, E, nu, {rho})   → { K, vol, nodeVolN }
 *   hexBoundaryConditions(model, bcs, { density, nodeVolN, faces })  → { f, cons, loadTotal, groups }
 *   hexPostprocess(model, K, u, f, cons, { E, nu, yieldStress, groups })
 *   solveHexStudy(job, onProgress, cancelled)   job as solveTetStudy (mesh, faces, h, material, bcs) → static result
 */
import { applyEnv } from './env/env.js';
import { readMaterial, tonnesPerMm3, G_MM } from './materials.js';
import { t } from './i18n.js';
import { elasticD, vonMises, makeConstraints, typeWord } from './fea.js';
import { rcm, entry, symMul, system, tetPCG, tetRigidCheck, principal, eqStrain, jobFaces } from './tetfea.js';
import { buildBVH } from './tetmesh.js';
import { closestOnSurface } from './surfaces.js';
import { hexAuto } from './hexgen.js';
import { SH27, GAUSS27, HEX_XI, HEX_EDGES, shape20, hexJacobian, hexStiffness } from './hex-elements.js';

// 2 × 2 × 2 Gauss points (the stress is read there) and the extrapolation of their values to the 8 corners
const G2 = 1 / Math.sqrt(3), GP8 = [], SH8 = [];
for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) GP8.push([(2 * i - 1) * G2, (2 * j - 1) * G2, (2 * k - 1) * G2]);
for (const [x, y, z] of GP8) { const N = new Float64Array(20), dN = new Float64Array(60); shape20(x, y, z, N, dN); SH8.push({ N, dN }); }
const EXT = HEX_XI.slice(0, 8).map((c) => GP8.map((g) => { let w = 1; for (let a = 0; a < 3; a++) w *= (1 + 3 * c[a] * g[a]) / 2; return w; }));

// ---------------------------------------------------------------------------------------- model
function adjacency(n, hexes) {
  const sets = Array.from({ length: n }, () => []), m = hexes.length / 20;
  for (let e = 0; e < m; e++) for (let a = 0; a < 20; a++) { const l = sets[hexes[20 * e + a]]; for (let b = 0; b < 20; b++) l.push(hexes[20 * e + b]); }
  const ptr = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) { const u = Int32Array.from(new Set(sets[i])).sort(); sets[i] = u; ptr[i + 1] = ptr[i] + u.length; }
  const adj = new Int32Array(ptr[n]);
  for (let i = 0; i < n; i++) adj.set(sets[i], ptr[i]);
  return { ptr, adj };
}

export function makeHexModel(mesh) {
  const n = mesh.nodes.length / 3;
  let { ptr, adj } = adjacency(n, mesh.hexes);
  const perm = rcm(n, ptr, adj), X = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) { X[3 * perm[i]] = mesh.nodes[3 * i]; X[3 * perm[i] + 1] = mesh.nodes[3 * i + 1]; X[3 * perm[i] + 2] = mesh.nodes[3 * i + 2]; }
  const hexes = Int32Array.from(mesh.hexes, (v) => perm[v]), bquad = Int32Array.from(mesh.bquad, (v) => perm[v]);
  ({ ptr, adj } = adjacency(n, hexes));
  const nodePtr = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) { let c = 0; for (let k = ptr[i]; k < ptr[i + 1]; k++) if (adj[k] <= i) c++; nodePtr[i + 1] = nodePtr[i] + c; }
  const nodeAdj = new Int32Array(nodePtr[n]);
  for (let i = 0, w = 0; i < n; i++) for (let k = ptr[i]; k < ptr[i + 1]; k++) if (adj[k] <= i) nodeAdj[w++] = adj[k];
  const N = 3 * n, rp = new Int32Array(N + 1);
  for (let a = 0; a < n; a++) { const nl = nodePtr[a + 1] - nodePtr[a] - 1; for (let i = 0; i < 3; i++) rp[3 * a + i + 1] = rp[3 * a + i] + 3 * nl + i + 1; }
  const col = new Int32Array(rp[N]);
  for (let a = 0; a < n; a++) for (let i = 0; i < 3; i++) {
    let w = rp[3 * a + i];
    for (let k = nodePtr[a]; k < nodePtr[a + 1] - 1; k++) { const b = nodeAdj[k]; col[w++] = 3 * b; col[w++] = 3 * b + 1; col[w++] = 3 * b + 2; }
    for (let j = 0; j <= i; j++) col[w++] = 3 * a + j;
  }
  return { X, hexes, bquad, bface: mesh.bface, n, N, perm, rp, col, nodePtr, nodeAdj };
}

export function hexAssemble(model, E, nu, { rho = 0, onProgress = null } = {}) {
  const D = elasticD(nu), K = new Float64Array(model.col.length), m = model.hexes.length / 20, Ke = new Float64Array(3600), nodeVolN = new Float64Array(model.n);
  let vol = 0, t0 = Date.now(), dets = new Float64Array(27);
  void rho; void dets;
  for (let e = 0; e < m; e++) {
    const el = model.hexes.subarray(20 * e, 20 * e + 20);
    vol += hexStiffness(model.X, el, E, D, Ke);
    for (let p = 0; p < 27; p++) { const w = GAUSS27[p].w * hexJacobian(model.X, el, SH27[p].dN, null); for (let a = 0; a < 20; a++) nodeVolN[el[a]] += SH27[p].N[a] * w; }
    for (let a = 0; a < 20; a++) for (let b = 0; b < 20; b++) {
      const A = el[a], B = el[b];
      if (B > A) continue;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        if (B === A && j > i) continue;
        K[entry(model, A, i, B, j)] += Ke[(3 * a + i) * 60 + 3 * b + j];
      }
    }
    if (onProgress && Date.now() - t0 > 200) { t0 = Date.now(); onProgress(e / m); }
  }
  return { K, vol, nodeVolN };
}

// ---------------------------------------------------------------------------------------- Q8 faces
const QXI = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]];
function q8(s, tt, N, d1, d2) {
  for (let a = 0; a < 8; a++) {
    const [si, ti] = QXI[a], A = 1 + s * si, B = 1 + tt * ti;
    if (a < 4) { const w = si * s + ti * tt - 1; N[a] = A * B * w / 4; d1[a] = si * B * (w + A) / 4; d2[a] = ti * A * (w + B) / 4; }
    else if (si === 0) { N[a] = (1 - s * s) * B / 2; d1[a] = -s * B; d2[a] = (1 - s * s) * ti / 2; }
    else { N[a] = A * (1 - tt * tt) / 2; d1[a] = si * (1 - tt * tt) / 2; d2[a] = -tt * A; }
  }
}
const QG = [-Math.sqrt(0.6), 0, Math.sqrt(0.6)], QW = [5 / 9, 8 / 9, 5 / 9];
const QRULE = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) QRULE.push([QG[i], QG[j], QW[i] * QW[j]]);
/** Integrate over Q8 face q: fn(N, normal (outward, |n| = area density incl. weight), point, nodes). */
function quadIntegrate(model, q, fn) {
  const X = model.X, v = model.bquad.subarray(8 * q, 8 * q + 8), N = new Float64Array(8), d1 = new Float64Array(8), d2 = new Float64Array(8);
  for (const [s, tt, w] of QRULE) {
    q8(s, tt, N, d1, d2);
    const a = [0, 0, 0], b = [0, 0, 0], p = [0, 0, 0];
    for (let k = 0; k < 8; k++) for (let c = 0; c < 3; c++) { const x = X[3 * v[k] + c]; a[c] += d1[k] * x; b[c] += d2[k] * x; p[c] += N[k] * x; }
    fn(N, [(a[1] * b[2] - a[2] * b[1]) * w, (a[2] * b[0] - a[0] * b[2]) * w, (a[0] * b[1] - a[1] * b[0]) * w], p, v);
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Supports and loads on faces (fixed, frictionless; force, pressure, gravity) → { f, cons, loadTotal, groups } (tetBoundaryConditions' shapes). */
export function hexBoundaryConditions(model, bcs, { density = 0, nodeVolN = null, faces = null, exactArea = null } = {}) {
  const f = new Float64Array(model.N), nq = model.bquad.length / 8, nodeDirs = new Map(), groups = { constraints: [], loads: [] };
  const quadsOf = (list) => { const want = new Set(list), out = []; for (let q = 0; q < nq; q++) if (want.has(model.bface[q])) out.push(q); return out; };
  const N = new Float64Array(8), d1 = new Float64Array(8), d2 = new Float64Array(8);
  for (const c of bcs.constraints || []) {
    const qs = quadsOf(c.faces || []), normals = new Map();
    for (const q of qs) {
      const v = model.bquad.subarray(8 * q, 8 * q + 8), fi = model.bface[q], r = faces && faces[fi];
      QXI.forEach(([s, tt], k) => {
        q8(s, tt, N, d1, d2);
        const a = [0, 0, 0], b = [0, 0, 0];
        for (let i = 0; i < 8; i++) for (let cc = 0; cc < 3; cc++) { const x = model.X[3 * v[i] + cc]; a[cc] += d1[i] * x; b[cc] += d2[i] * x; }
        let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const nl = Math.hypot(...n) || 1, p = [model.X[3 * v[k]], model.X[3 * v[k] + 1], model.X[3 * v[k] + 2]];
        if (r && r.type === 'plane' && r.n) { const sg = Math.sign(n[0] * r.n[0] + n[1] * r.n[1] + n[2] * r.n[2]) || 1; n = r.n.map((x) => sg * x * nl); }
        else if (r && r.type === 'cylinder' && r.axis) {
          const o = r.axis.o, ad = r.axis.d, w = sub(p, o), tt2 = w[0] * ad[0] + w[1] * ad[1] + w[2] * ad[2], rad = [w[0] - tt2 * ad[0], w[1] - tt2 * ad[1], w[2] - tt2 * ad[2]], rl = Math.hypot(...rad) || 1;
          const sg = Math.sign(n[0] * rad[0] + n[1] * rad[1] + n[2] * rad[2]) || 1; n = rad.map((x) => sg * x / rl * nl);
        } else if (r && r.surf) { const sn = closestOnSurface(r.surf, p).n, sg = Math.sign(n[0] * sn[0] + n[1] * sn[1] + n[2] * sn[2]) || 1; n = sn.map((x) => sg * x * nl); }
        let m = normals.get(v[k]); if (!m) normals.set(v[k], (m = new Map()));
        const sm = m.get(fi) || [0, 0, 0]; m.set(fi, [sm[0] + n[0], sm[1] + n[1], sm[2] + n[2]]);
      });
    }
    const nodes = [...normals.keys()];
    if (!nodes.length) throw new Error(t('study.tet.constraint_no_nodes', { type: typeWord(c.type) }));
    for (const nd of nodes) {
      const list = nodeDirs.get(nd) || [];
      if (c.type === 'fixed') list.push(...(c.axes || [0, 1, 2]).map((a) => [0, 1, 2].map((b) => (a === b ? 1 : 0))));
      else for (const n of normals.get(nd).values()) { const l = Math.hypot(...n) || 1; list.push(n.map((x) => x / l)); }
      nodeDirs.set(nd, list);
    }
    groups.constraints.push({ type: c.type, nodes: Int32Array.from(nodes) });
  }
  const total = [0, 0, 0];
  for (const l of bcs.loads || []) {
    if (l.type === 'gravity') {
      const d = l.dir || [0, -1, 0], dl = Math.hypot(...d) || 1, g = l.g ?? G_MM;
      for (let a = 0; a < model.n; a++) for (let c = 0; c < 3; c++) { const v = density * g * nodeVolN[a] * d[c] / dl; f[3 * a + c] += v; total[c] += v; }
      groups.loads.push({ type: 'gravity', nodes: new Int32Array(0) });
      continue;
    }
    const qs = quadsOf(l.faces || []);
    if (!qs.length) throw new Error(t('study.tet.load_no_faces', { type: typeWord(l.type) }));
    let A = 0; for (const q of qs) quadIntegrate(model, q, (N_, n) => { A += Math.hypot(...n); });
    const nodes = new Set();
    let traction;
    if (l.type === 'force') {
      const vec = Array.isArray(l.dir) ? l.dir.map((v) => v / (Math.hypot(...l.dir) || 1)) : null;
      traction = (n) => { const ln = Math.hypot(...n) || 1; return vec ? vec.map((v) => v * l.total / A) : n.map((v) => -v / ln * l.total / A); };
    } else traction = (n) => { const ln = Math.hypot(...n) || 1; return n.map((v) => -v / ln * l.p); };
    for (const q of qs) quadIntegrate(model, q, (Nn, n, p, v) => {
      const tr = traction(n), da = Math.hypot(...n);
      for (let k = 0; k < 8; k++) { nodes.add(v[k]); for (let c = 0; c < 3; c++) { const val = Nn[k] * tr[c] * da; f[3 * v[k] + c] += val; total[c] += val; } }
    });
    groups.loads.push({ type: l.type, nodes: Int32Array.from(nodes), area: A, exactArea: exactArea && l.faces ? l.faces.reduce((s, fi) => s + (exactArea[fi] || 0), 0) : null });
  }
  return { f, cons: makeConstraints(nodeDirs), loadTotal: total, groups };
}

// ---------------------------------------------------------------------------------------- results
/** Nodal stresses by evaluating each element's field at its own 20 nodes and averaging the elements around a node. */
export function hexPostprocess(model, K, u, f, cons, { E, nu, yieldStress = Infinity, groups = null } = {}) {
  const D = elasticD(nu), n = model.n, m = model.hexes.length / 20, X = model.X;
  const sigN = new Float64Array(6 * n), epsN = new Float64Array(6 * n), cnt = new Float64Array(n), g = new Float64Array(60), ue = new Float64Array(60);
  let elMax = 0, elMaxAt = -1;
  const vmElem = new Float32Array(m), ep = new Float64Array(6), gs = new Float64Array(48), ge = new Float64Array(48), cs = new Float64Array(48), ce = new Float64Array(48);
  for (let e = 0; e < m; e++) {
    const el = model.hexes.subarray(20 * e, 20 * e + 20);
    for (let a = 0; a < 20; a++) for (let c = 0; c < 3; c++) ue[3 * a + c] = u[3 * el[a] + c];
    // stresses at the 2 × 2 × 2 Gauss points (where they are most accurate), extrapolated to the 8 corners; a midside node takes the mean of its edge's two corners
    let emax = 0;
    for (let p = 0; p < 8; p++) {
      hexJacobian(X, el, SH8[p].dN, g);
      ep.fill(0);
      for (let a = 0; a < 20; a++) {
        const dx = g[3 * a], dy = g[3 * a + 1], dz = g[3 * a + 2], ux = ue[3 * a], uy = ue[3 * a + 1], uz = ue[3 * a + 2];
        ep[0] += dx * ux; ep[1] += dy * uy; ep[2] += dz * uz; ep[3] += dy * ux + dx * uy; ep[4] += dz * uy + dy * uz; ep[5] += dz * ux + dx * uz;
      }
      for (let r = 0; r < 6; r++) { let v = 0; for (let c = 0; c < 6; c++) v += D[r * 6 + c] * ep[c]; gs[6 * p + r] = v * E; ge[6 * p + r] = ep[r]; }
      emax = Math.max(emax, vonMises(gs.subarray(6 * p, 6 * p + 6)));
    }
    for (let c = 0; c < 8; c++) for (let r = 0; r < 6; r++) {
      let sv = 0, ev = 0; for (let p = 0; p < 8; p++) { sv += EXT[c][p] * gs[6 * p + r]; ev += EXT[c][p] * ge[6 * p + r]; }
      cs[6 * c + r] = sv; ce[6 * c + r] = ev;
    }
    for (let q = 0; q < 20; q++) {
      const [i, j] = q < 8 ? [q, q] : HEX_EDGES[q - 8], nd = el[q];
      for (let r = 0; r < 6; r++) { sigN[6 * nd + r] += (cs[6 * i + r] + cs[6 * j + r]) / 2; epsN[6 * nd + r] += (ce[6 * i + r] + ce[6 * j + r]) / 2; }
      cnt[nd]++;
      if (q < 8) emax = Math.max(emax, vonMises(cs.subarray(6 * q, 6 * q + 6)));
    }
    vmElem[e] = emax; if (emax > elMax) { elMax = emax; elMaxAt = e; }
  }
  const vm = new Float32Array(n), s1 = new Float32Array(n), s3 = new Float32Array(n), strain = new Float32Array(n), disp = new Float32Array(n);
  let vMax = 0, vAt = -1, dMax = 0, dAt = -1, s1Max = -Infinity, s3Min = Infinity;
  for (let a = 0; a < n; a++) {
    for (let r = 0; r < 6; r++) { sigN[6 * a + r] /= cnt[a] || 1; epsN[6 * a + r] /= cnt[a] || 1; }
    const sv = sigN.subarray(6 * a, 6 * a + 6), pr = principal(sv);
    vm[a] = vonMises(sv); s1[a] = pr[0]; s3[a] = pr[2]; strain[a] = eqStrain(epsN.subarray(6 * a, 6 * a + 6));
    disp[a] = Math.hypot(u[3 * a], u[3 * a + 1], u[3 * a + 2]);
    if (vm[a] > vMax) { vMax = vm[a]; vAt = a; }
    if (disp[a] > dMax) { dMax = disp[a]; dAt = a; }
    if (pr[0] > s1Max) s1Max = pr[0]; if (pr[2] < s3Min) s3Min = pr[2];
  }
  const ku = symMul(model, K, u, new Float64Array(model.N)), reaction = [0, 0, 0], nodeR = new Map();
  for (let q = 0; q < cons.nodes.length; q++) {
    const d = 3 * cons.nodes[q], r = [ku[d] - f[d], ku[d + 1] - f[d + 1], ku[d + 2] - f[d + 2]], rr = [0, 0, 0];
    for (const dir of cons.dirs[q]) { const tt = r[0] * dir[0] + r[1] * dir[1] + r[2] * dir[2]; for (let a = 0; a < 3; a++) rr[a] += tt * dir[a]; }
    for (let a = 0; a < 3; a++) reaction[a] += rr[a];
    nodeR.set(cons.nodes[q], rr);
  }
  const groupReactions = groups ? groups.map((gr) => { const sm = [0, 0, 0]; for (const nd of gr.nodes) { const rr = nodeR.get(nd); if (rr) for (let a = 0; a < 3; a++) sm[a] += rr[a]; } return sm; }) : null;
  let compliance = 0; for (let i = 0; i < f.length; i++) compliance += f[i] * u[i];
  const at = (a) => (a >= 0 ? [X[3 * a], X[3 * a + 1], X[3 * a + 2]] : null);
  const elCentre = (e) => { if (e < 0) return null; const c = [0, 0, 0]; for (let k = 0; k < 8; k++) for (let a = 0; a < 3; a++) c[a] += X[3 * model.hexes[20 * e + k] + a] / 8; return c; };
  return {
    sigN, epsN, vm, s1, s3, strain, disp, vmElem, reaction, groupReactions, compliance, errorPct: null,
    maxVm: { value: vMax, node: vAt, at: at(vAt) }, maxVmElem: { value: elMax, at: elCentre(elMaxAt) },
    maxDisp: { value: dMax, node: dAt, at: at(dAt), vec: dAt >= 0 ? [u[3 * dAt], u[3 * dAt + 1], u[3 * dAt + 2]] : null },
    maxS1: s1Max, minS3: s3Min, minSafety: vMax > 0 ? yieldStress / vMax : Infinity,
  };
}

// ---------------------------------------------------------------------------------------- the job
/** Mesh a job's part with hexmesh.js → { hm, model, faces }. */
export function hexMeshJob(job, onProgress = () => {}) {
  const bvh = buildBVH(job.mesh), faces = jobFaces(job);
  const hm = hexAuto(job.mesh, faces, { ...(job.hexOpts || {}), h: job.h, bvh, onProgress: (f, tx) => onProgress(0.3 * f, tx) });
  return { hm, model: makeHexModel(hm), bvh, faces };
}
export function hexSummary(hm, model, rho, vol) {
  return {
    mesher: 'hex', elements: model.hexes.length / 20, nodes: model.n, dofs: model.N, h: hm.stats.h, volume: vol, mass: vol * rho * 1000,
    hexQuality: hm.quality, method: hm.stats.method, tried: hm.stats.tried || null, enlarged: hm.stats.enlarged || null, relaxed: hm.stats.relaxed, straightKept: hm.stats.straightKept, maxSurfaceDeviation: hm.stats.maxSurfaceDeviation,
    meanSurfaceDeviation: hm.stats.meanSurfaceDeviation, grid: hm.stats.cells, meshMs: hm.stats.ms,
  };
}
/** One static study on the hex mesh, start to end (pure; the worker calls it). */
export function solveHexStudy(job, onProgress = () => {}, cancelled = null) {
  return solveHexCases({ ...job, loadSets: null }, onProgress, cancelled)[0];
}
/** MW.1799: one mesh, then one solve per load set (job.loadSets [{ loads }]; without it the job's own loads). Progress: case i of n covers [i/n, (i+1)/n]. */
export function solveHexCases(job, onProgress = () => {}, cancelled = null) {
  const sets = job.loadSets || [{ loads: job.bcs.loads }], n = sets.length;
  job = applyEnv(job);
  const t0 = Date.now();
  if (job.kind && job.kind !== 'static') throw new Error(t('study.hex.static_only'));
  const span = (i) => (f, what) => onProgress((i + Math.min(f, 0.999)) / n, what);
  let report = n > 1 ? span(0) : onProgress;
  report(0, 'Meshing');
  const { hm, model } = hexMeshJob(job, report), mat = readMaterial(job.material), rho = tonnesPerMm3(mat.density);
  report(0.3, 'Assembling');
  let asm;
  try { asm = hexAssemble(model, mat.E, mat.nu, { onProgress: (f) => report(0.3 + 0.1 * f, 'Assembling') }); }
  catch (e) { if (/inverted element/.test(e.message)) throw new Error(t('study.hex.inverted', { n: 1, h: hm.stats.h.toPrecision(3) })); throw e; }
  const exactArea = job.faces ? job.faces.map((f) => f.area || 0) : null;
  const summary = hexSummary(hm, model, rho, asm.vol);
  return sets.map((set, i) => {
    if (n > 1) report = span(i);
    const t1 = i ? Date.now() : t0;
    const bcs = applyEnv({ ...job, bcs: { ...job.bcs, loads: set.loads } }).bcs;
    const bc = hexBoundaryConditions(model, bcs, { density: rho, nodeVolN: asm.nodeVolN, faces: jobFaces(job), exactArea });
    const free = tetRigidCheck(model, bc.cons);
    if (free) throw new Error(t('study.fea.not_held', { free: free.join(', ') }));
    report(0.42, 'Preconditioner');
    const sys = system(model, asm.K, bc.cons);
    const sol = tetPCG(model, sys, bc.f, { tol: job.tol || 1e-8, onProgress: (f, tx) => report(0.45 + 0.5 * f, tx), cancelled });
    if (!sol.converged) throw new Error(t('study.fea.no_converge', { res: sol.residual.toExponential(1), n: sol.iterations }));
    report(0.97, 'Stresses');
    const res = hexPostprocess(model, asm.K, sol.u, bc.f, bc.cons, { E: mat.E, nu: mat.nu, yieldStress: mat.yield, groups: bc.groups.constraints });
    return { kind: 'static', summary, material: mat, u: sol.u, iterations: sol.iterations, residual: sol.residual, loadTotal: bc.loadTotal, groups: bc.groups, ...res, model, hm, K: asm.K, f: bc.f, ms: Date.now() - t1 };
  });
}
