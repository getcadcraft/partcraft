/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hexmesh.js — the grid method of the curved hexahedral mesh (MW.15; DOM-free; runs in the compute worker). Our own code, Apache 2.0.
 * hexgen.js chooses between this and hexsplit.js (tetrahedra cut into hexahedra) and keeps this one only when it comes out clean.
 *
 * Method (box grid + boundary projection):
 *  1. A box grid over the part, its spacing stretched ≤ half a cell per axis so the box is a whole number of cells (planes that lie
 *     on the box then lie on grid planes and are met exactly). Plain grid (`pillow: false`): a cell is kept when its 8 corners are
 *     inside the part or on its surface (ray parity on the B-rep tessellation, tetmesh.js BVH), so a boundary node only has to move
 *     OUT onto the surface. Pillowed grid (`pillow: true`): the core keeps only cells at least `depth` × the smallest cell size
 *     below the surface and a layer of hexahedra, one per boundary quad, is added between the core and the surface.
 *  2. Boundary: every kept-cell face with no kept neighbour is a boundary quad; each takes the nearest B-rep face whose surface
 *     faces the way the quad faces. A boundary node knows the faces of its quads and is moved onto them: onto the exact surface
 *     (plane, cylinder, a surfaces.js record, else the face's tessellation), onto the intersection of two faces by alternating
 *     projection (tetmesh.js projectToFaces), in stages with smoothing between them.
 *  3. Smoothing: interior nodes to the mean of their neighbours; a node of one face slides along it, a node on a rim slides along the rim.
 *  4. Quality: scaled Jacobian at the 8 corners, corner angles, edge ratio. Poor elements: an optimisation smoother (a node moves
 *     only if the worst scaled Jacobian around it rises), for the plain grid the cells that cannot be saved are left out and the
 *     mesh made again (`hexMesh`, at most 3 passes, under 5 % of the cells, only while it helps), and what is left is pulled back
 *     part-way from the surface (`relaxed`; `maxSurfaceDeviation` says how far). A folded element stops the mesher with a message.
 *  5. Quadratic (hex20) elements: a midside node per edge; on boundary edges it goes onto the exact surface (so a curved wall is
 *     curved inside the element too); kept straight where that would give a poor or folded element (`straightKept`).
 * All elements are hexahedra (`hexPct` 100). Limits: one size (no grading); a cell the surface cuts across a corner cannot be made good
 * (the reason a strongly curved or thin part usually ends with the split method).
 *
 * Mesh { nodes: Float64Array(3n) (corners first, then midsides), hexes: Int32Array(20m) (hex-elements.js order), bquad:
 *   Int32Array(8k) (c0 c1 c2 c3 m01 m12 m23 m30, outward), bface: Int32Array(k), quality, stats }.
 */
import { buildBVH, projectToFace, projectToFaces } from './tetmesh.js';
import { SH27, HEX_EDGES, HEX_FACES, hexJacobian } from './hex-elements.js';
import { t } from './i18n.js';

const CORNER = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const NBR = CORNER.map((c, i) => {   // the three neighbours of each corner, right-handed
  const o = HEX_EDGES.filter(([a, b]) => a === i || b === i).map(([a, b]) => (a === i ? b : a));
  const e = o.map((j) => CORNER[j].map((v, k) => v - c[k]));
  const det = e[0][0] * (e[1][1] * e[2][2] - e[1][2] * e[2][1]) - e[0][1] * (e[1][0] * e[2][2] - e[1][2] * e[2][0]) + e[0][2] * (e[1][0] * e[2][1] - e[1][1] * e[2][0]);
  return det > 0 ? o : [o[1], o[0], o[2]];
});
const FACE_STEP = [[0, 0, -1], [0, 0, 1], [0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]];   // neighbour cell of HEX_FACES order

/** Corner quality of one element (corner nodes only): { sj (min scaled Jacobian), amin, amax (degrees), aspect (longest ÷ shortest edge) }. */
export function cornerQuality(P, c) {
  let sj = Infinity, amin = 180, amax = 0, lmin = Infinity, lmax = 0;
  for (let k = 0; k < 8; k++) {
    const o = 3 * c[k], v = NBR[k].map((j) => [P[3 * c[j]] - P[o], P[3 * c[j] + 1] - P[o + 1], P[3 * c[j] + 2] - P[o + 2]]), l = v.map((a) => Math.hypot(...a));
    for (const x of l) { lmin = Math.min(lmin, x); lmax = Math.max(lmax, x); }
    const det = v[0][0] * (v[1][1] * v[2][2] - v[1][2] * v[2][1]) - v[0][1] * (v[1][0] * v[2][2] - v[1][2] * v[2][0]) + v[0][2] * (v[1][0] * v[2][1] - v[1][1] * v[2][0]);
    sj = Math.min(sj, det / (l[0] * l[1] * l[2] || 1e-300));
    for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) {
      const ang = Math.acos(Math.max(-1, Math.min(1, (v[a][0] * v[b][0] + v[a][1] * v[b][1] + v[a][2] * v[b][2]) / (l[a] * l[b] || 1e-300)))) * 180 / Math.PI;
      amin = Math.min(amin, ang); amax = Math.max(amax, ang);
    }
  }
  return { sj, amin, amax, aspect: lmin > 0 ? lmax / lmin : Infinity };
}

/** Jacobian determinants at the 27 Gauss points of a hex20 → { min, max }. */
function gaussJ(X, el) {
  let mn = Infinity, mx = -Infinity;
  for (let p = 0; p < 27; p++) { const d = hexJacobian(X, el, SH27[p].dN, null); if (d < mn) mn = d; if (d > mx) mx = d; }
  return { min: mn, max: mx };
}

/** Quality summary of a hex mesh from its corner nodes (first `nc` nodes of `nodes`) and element corner lists. */
export function hexQuality(nodes, hexes, nc = Infinity) {
  const m = hexes.length / 20, hist = new Array(10).fill(0), c = new Int32Array(8);
  let sjMin = Infinity, sjSum = 0, amin = 180, amax = 0, aspMax = 0, under = 0, jrMin = Infinity;
  for (let e = 0; e < m; e++) {
    for (let k = 0; k < 8; k++) c[k] = hexes[20 * e + k];
    const q = cornerQuality(nodes, c);
    sjMin = Math.min(sjMin, q.sj); sjSum += q.sj; amin = Math.min(amin, q.amin); amax = Math.max(amax, q.amax); aspMax = Math.max(aspMax, q.aspect);
    hist[Math.max(0, Math.min(9, Math.floor(q.sj * 10)))]++; if (q.sj < 0.3) under++;
    const g = gaussJ(nodes, hexes.subarray(20 * e, 20 * e + 20)); jrMin = Math.min(jrMin, g.max > 0 ? g.min / g.max : -1);
  }
  void nc;
  return { minScaledJacobian: m ? sjMin : 0, meanScaledJacobian: m ? sjSum / m : 0, minAngle: amin, maxAngle: amax, maxAspect: aspMax, minJacobianRatio: m ? jrMin : 0, under03: under, hist, hexPct: 100 };
}

/**
 * Mesh a part. mesh { positions, indices, triFace, edgeSegs? } (the tessellation), faces (B-rep face records: type, n/o, axis/r, surf),
 * opts { h (mm), bvh, depth (0.5), minCells (3), qmin (0.15), onProgress }. → Mesh (see above).
 */
function hexMeshOnce(mesh, faces = [], opts = {}) {
  const t0 = Date.now(), prog = opts.onProgress || (() => {});
  const bvh = opts.bvh || buildBVH(mesh), triFace = mesh.triFace || null, bb = bvh.bbox;
  if (!bb) throw new Error(t('study.hex.empty'));
  const lo = bb.min, L = [0, 1, 2].map((a) => bb.max[a] - lo[a]);
  const h = opts.h > 0 ? opts.h : Math.cbrt(L[0] * L[1] * L[2] / 3000);
  const pillow = opts.pillow !== false, n = L.map((l) => Math.max(opts.minCells ?? (pillow ? 3 : 1), Math.round(l / h))), hs = L.map((l, a) => l / n[a]), hMax = Math.max(...hs), hMin = Math.min(...hs);
  const cellCount = n[0] * n[1] * n[2], cap = opts.maxCells || 40000;
  if (cellCount > cap) throw new Error(t('study.hex.too_many', { n: cellCount.toLocaleString('en-US'), max: cap.toLocaleString('en-US') }));
  const ci = (i, j, k) => i + n[0] * (j + n[1] * k);
  // 1. the core: cells whose 8 corners are all inside the part and at least `depth` × the smallest cell size below its surface
  const need = (opts.depth ?? 0.5) * hMin, onSurf = 1e-7 * (bvh.diag || 1), nin = new Int8Array((n[0] + 1) * (n[1] + 1) * (n[2] + 1)).fill(-1);
  const nodeIn = (i, j, k) => {
    const q = i + (n[0] + 1) * (j + (n[1] + 1) * k); if (nin[q] >= 0) return nin[q];
    const p = [lo[0] + i * hs[0], lo[1] + j * hs[1], lo[2] + k * hs[2]], cl = bvh.closest(p);
    if (!pillow) return (nin[q] = cl.tri >= 0 && Math.sqrt(cl.d2) < onSurf || bvh.inside(p) ? 1 : 0);   // plain grid: a corner on the surface counts as inside
    return (nin[q] = cl.tri >= 0 && Math.sqrt(cl.d2) < need ? 0 : bvh.inside(p) ? 1 : 0);
  };
  const keep = new Uint8Array(cellCount); let nk0 = 0;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    let all = true; for (let m = 0; m < 8 && all; m++) all = nodeIn(i + CORNER[m][0], j + CORNER[m][1], k + CORNER[m][2]) === 1;
    if (all && !(opts.excluded && opts.excluded.has(ci(i, j, k)))) { keep[ci(i, j, k)] = 1; nk0++; }
  }
  if (!nk0) throw new Error(t('study.hex.no_cells', { h: h.toPrecision(3) }));
  prog(0.2, 'Hex grid');   // i18n-ignore: progress label
  const gi = (i, j, k) => i + (n[0] + 1) * (j + (n[1] + 1) * k), gmap = new Int32Array((n[0] + 1) * (n[1] + 1) * (n[2] + 1)).fill(-1);
  const G = [], core = new Int32Array(8 * nk0), cellIdx = new Int32Array(nk0);
  let e = 0;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    if (!keep[ci(i, j, k)]) continue;
    for (let c = 0; c < 8; c++) {
      const a = i + CORNER[c][0], b = j + CORNER[c][1], d = k + CORNER[c][2], q = gi(a, b, d);
      if (gmap[q] < 0) { gmap[q] = G.length / 3; G.push(lo[0] + a * hs[0], lo[1] + b * hs[1], lo[2] + d * hs[2]); }
      core[8 * e + c] = gmap[q];
    }
    cellIdx[e] = ci(i, j, k); e++;
  }
  const nc0 = G.length / 3;
  // 2. the core's boundary quads, each with its B-rep face (the nearest one whose surface faces the way the quad faces)
  const quads0 = [];
  for (let el = 0, cell = 0; cell < cellCount; cell++) {
    if (!keep[cell]) continue;
    const i = cell % n[0], j = Math.floor(cell / n[0]) % n[1], k = Math.floor(cell / (n[0] * n[1]));
    for (let f = 0; f < 6; f++) {
      const a = i + FACE_STEP[f][0], b = j + FACE_STEP[f][1], c = k + FACE_STEP[f][2];
      if (a >= 0 && b >= 0 && c >= 0 && a < n[0] && b < n[1] && c < n[2] && keep[ci(a, b, c)]) continue;
      const q = HEX_FACES[f].c.map((v) => core[8 * el + v]), ctr = [0, 1, 2].map((ax) => (G[3 * q[0] + ax] + G[3 * q[1] + ax] + G[3 * q[2] + ax] + G[3 * q[3] + ax]) / 4);
      const qn = FACE_STEP[f], cl = bvh.closest(ctr), cf = bvh.closest(ctr, (tr) => { const nn = bvh.triN(tr); return nn[0] * qn[0] + nn[1] * qn[1] + nn[2] * qn[2] > 0.35; });
      const pick = cf.tri >= 0 && Math.sqrt(cf.d2) < Math.sqrt(cl.d2) + hMax ? cf : cl;
      quads0.push({ q, fi: pick.tri >= 0 && triFace ? triFace[pick.tri] : -1 });
    }
    el++;
  }
  // 3. pillow: every boundary node gets a copy (the new surface node) and every boundary quad a hex between it and its copy, so the
  //    layer between the core and the surface is made of hexes whatever the staircase looks like; the copies are moved onto the surface
  const copyOf = new Map(); let nc = nc0;
  for (const { q } of quads0) for (const v of q) if (!copyOf.has(v)) copyOf.set(v, pillow ? nc++ : v);
  const g0 = new Float64Array(3 * nc); g0.set(G);
  for (const [v, c] of copyOf) { g0[3 * c] = G[3 * v]; g0[3 * c + 1] = G[3 * v + 1]; g0[3 * c + 2] = G[3 * v + 2]; }
  const P = Float64Array.from(g0), nk = nk0 + (pillow ? quads0.length : 0), hexC = new Int32Array(8 * nk);
  hexC.set(core);
  const quads = quads0.map(({ q, fi }, i) => {
    const qc = q.map((v) => copyOf.get(v)); if (pillow) hexC.set([...q, ...qc], 8 * (nk0 + i));
    return { q: qc, fi };
  });
  const isB = new Uint8Array(nc), nodeFaces = new Map();
  for (const { q, fi } of quads) for (const v of q) { isB[v] = 1; if (fi >= 0) { let s = nodeFaces.get(v); if (!s) nodeFaces.set(v, (s = new Set())); s.add(fi); } }
  prog(0.35, 'Projecting');
  const nbr = Array.from({ length: nc }, () => new Set()), bnbr = Array.from({ length: nc }, () => new Set());
  for (let el = 0; el < nk; el++) for (const [a, b] of HEX_EDGES) { const u = hexC[8 * el + a], v = hexC[8 * el + b]; nbr[u].add(v); nbr[v].add(u); }
  for (const { q } of quads) for (let k = 0; k < 4; k++) { const u = q[k], v = q[(k + 1) % 4]; bnbr[u].add(v); bnbr[v].add(u); }
  const faceList = new Map();
  for (const [v, s] of nodeFaces) faceList.set(v, [...s]);
  const relaxed = new Uint8Array(nc);
  const smooth = (iters) => {
    for (let it = 0; it < iters; it++) {
      for (let v = 0; v < nc; v++) {
        if (!isB[v]) {
          let x = 0, y = 0, z = 0; const s = nbr[v]; for (const w of s) { x += P[3 * w]; y += P[3 * w + 1]; z += P[3 * w + 2]; }
          P[3 * v] = x / s.size; P[3 * v + 1] = y / s.size; P[3 * v + 2] = z / s.size;
        } else if (!relaxed[v] && faceList.has(v)) {
          // a node of one face slides along it; a node on a rim (two faces) slides along the rim, with the neighbours of the same rim
          const list = faceList.get(v); let x = 0, y = 0, z = 0, c = 0;
          for (const w of bnbr[v]) { const lw = faceList.get(w); if (lw && (list.length === 1 || list.every((f) => lw.includes(f)))) { x += P[3 * w]; y += P[3 * w + 1]; z += P[3 * w + 2]; c++; } }
          if (list.length > 2 || c < 2) continue;   // a corner of three faces, or a rim end, stays
          const m = [0.5 * P[3 * v] + 0.5 * x / c, 0.5 * P[3 * v + 1] + 0.5 * y / c, 0.5 * P[3 * v + 2] + 0.5 * z / c];
          const p = projectToFaces(m, list, faces, bvh, triFace);
          P[3 * v] = p[0]; P[3 * v + 1] = p[1]; P[3 * v + 2] = p[2];
        }
      }
    }
  };
  // staged projection: the surface nodes go onto the surface in steps, the mesh smoothed in between, so the nodes slide into an even
  // spread instead of piling up where the grid steps meet the surface
  const stages = opts.stages ?? 6, reach = 3 * hMax;
  for (let st = 1; st <= stages; st++) {
    const a = 1 / (stages - st + 1);
    for (const [v, list] of faceList) {
      const cur = [P[3 * v], P[3 * v + 1], P[3 * v + 2]], p = projectToFaces(cur, list, faces, bvh, triFace);
      const d = Math.hypot(p[0] - cur[0], p[1] - cur[1], p[2] - cur[2]), sc = (d > reach ? reach / d : 1) * a;
      for (let k = 0; k < 3; k++) P[3 * v + k] = cur[k] + sc * (p[k] - cur[k]);
    }
    smooth(st === stages ? (opts.smooth ?? 12) : 3);
  }
  // 4. quality: a surface node of an element below the limit is pulled part-way back towards the core (and then no longer slides);
  //    an element that stays folded stops the mesher with a plain message
  const qmin = opts.qmin ?? 0.15, c8 = new Int32Array(8);
  const badElems = () => { const out = []; for (let el = 0; el < nk; el++) { for (let k = 0; k < 8; k++) c8[k] = hexC[8 * el + k]; if (cornerQuality(P, c8).sj < qmin) out.push(el); } return out; };
  let bad = badElems(), rounds = 0;
  // optimisation smoothing around the poor elements: a node moves (to the mean of its neighbours, or along its face/rim) only when that
  // raises the worst scaled Jacobian of the elements around it
  const nodeEls = Array.from({ length: nc }, () => []);
  for (let el = 0; el < nk; el++) for (let k = 0; k < 8; k++) nodeEls[hexC[8 * el + k]].push(el);
  const worst = (v) => { let m = Infinity; for (const el of nodeEls[v]) { for (let k = 0; k < 8; k++) c8[k] = hexC[8 * el + k]; m = Math.min(m, cornerQuality(P, c8).sj); } return m; };
  const target = (v) => {
    if (!isB[v]) { let x = 0, y = 0, z = 0; const s = nbr[v]; for (const w of s) { x += P[3 * w]; y += P[3 * w + 1]; z += P[3 * w + 2]; } return [x / s.size, y / s.size, z / s.size]; }
    const list = faceList.get(v); if (!list || list.length > 2 || relaxed[v]) return null;
    let x = 0, y = 0, z = 0, c = 0;
    for (const w of bnbr[v]) { const lw = faceList.get(w); if (lw && (list.length === 1 || list.every((f) => lw.includes(f)))) { x += P[3 * w]; y += P[3 * w + 1]; z += P[3 * w + 2]; c++; } }
    return c < 2 ? null : projectToFaces([x / c, y / c, z / c], list, faces, bvh, triFace);
  };
  const smartSmooth = (els, iters) => {
    const set = new Set(); for (const el of els) for (let k = 0; k < 8; k++) { const v = hexC[8 * el + k]; set.add(v); for (const w of nbr[v]) set.add(w); }
    for (let it = 0; it < iters; it++) for (const v of set) {
      const tg = target(v); if (!tg) continue;
      const cur = [P[3 * v], P[3 * v + 1], P[3 * v + 2]], q0 = worst(v);
      for (const f of [1, 0.5, 0.25]) {
        const cand = cur.map((c, a) => (isB[v] ? c + f * (tg[a] - c) : c + f * (tg[a] - c)));
        const p = isB[v] ? projectToFaces(cand, faceList.get(v), faces, bvh, triFace) : cand;
        P[3 * v] = p[0]; P[3 * v + 1] = p[1]; P[3 * v + 2] = p[2];
        if (worst(v) > q0 + 1e-9) { cur[0] = NaN; break; }
        P[3 * v] = cur[0]; P[3 * v + 1] = cur[1]; P[3 * v + 2] = cur[2];
      }
    }
  };
  let badCells = [];
  if (bad.length) { smartSmooth(bad, opts.smartIters ?? 40); bad = badElems(); badCells = bad.filter((el) => el < nk0).map((el) => cellIdx[el]); }
  while (bad.length && rounds < 14) {
    for (const el of bad) for (let k = 0; k < 8; k++) {
      const v = hexC[8 * el + k]; if (!isB[v]) continue;
      for (let a = 0; a < 3; a++) P[3 * v + a] += 0.3 * (g0[3 * v + a] - P[3 * v + a]);
      relaxed[v] = 1;
    }
    smooth(4); bad = badElems(); rounds++;
  }
  let inverted = 0; for (let el = 0; el < nk; el++) { for (let k = 0; k < 8; k++) c8[k] = hexC[8 * el + k]; if (cornerQuality(P, c8).sj <= 0) inverted++; }
  if (inverted) throw new Error(t('study.hex.inverted', { n: inverted, h: h.toPrecision(3) }));
  prog(0.6, 'Midside nodes');   // i18n-ignore: progress label
  // 5. midside nodes
  const edgeMid = new Map(), edgeFaces = new Map(), unused = null;
  const ek = (a, b) => (a < b ? a * nc + b : b * nc + a);
  for (const { q, fi } of quads) for (let k = 0; k < 4; k++) { const key = ek(q[k], q[(k + 1) % 4]); let s = edgeFaces.get(key); if (!s) edgeFaces.set(key, (s = new Set())); if (fi >= 0) s.add(fi); }
  const hexes = new Int32Array(20 * nk), mids = [];   // mids: [a, b, key, boundary list | null]
  for (let el = 0; el < nk; el++) {
    for (let k = 0; k < 8; k++) hexes[20 * el + k] = hexC[8 * el + k];
    HEX_EDGES.forEach(([a, b], idx) => {
      const u = hexC[8 * el + a], v = hexC[8 * el + b], key = ek(u, v);
      let m = edgeMid.get(key);
      if (m === undefined) { m = nc + mids.length; edgeMid.set(key, m); const fs = edgeFaces.get(key); mids.push([u, v, key, fs && fs.size ? [...fs] : null]); }
      hexes[20 * el + 8 + idx] = m;
    });
  }
  const X = new Float64Array(3 * (nc + mids.length)); X.set(P.subarray(0, 3 * nc));
  const straight = (u, v, out, o) => { for (let a = 0; a < 3; a++) out[o + a] = (P[3 * u + a] + P[3 * v + a]) / 2; };
  mids.forEach(([u, v, , fs], i) => {
    const o = 3 * (nc + i); straight(u, v, X, o);
    if (fs && !relaxed[u] && !relaxed[v]) { const p = projectToFaces([X[o], X[o + 1], X[o + 2]], fs, faces, bvh, triFace); X[o] = p[0]; X[o + 1] = p[1]; X[o + 2] = p[2]; }
  });
  // elements whose Jacobian at the Gauss points is poor: their curved midsides go back to straight
  let straightKept = 0;
  const midIdx = new Map(mids.map((m, i) => [nc + i, i]));
  const jrOk = (g) => g.min > 0 && g.min / g.max > 0.05;
  for (let pass = 0; pass < 3; pass++) {
    let changed = 0;
    for (let el = 0; el < nk; el++) {
      const sub = hexes.subarray(20 * el, 20 * el + 20);
      if (jrOk(gaussJ(X, sub))) continue;
      for (let k = 8; k < 20; k++) { const m = sub[k], i = midIdx.get(m), [u, v] = mids[i], o = 3 * m; const old = [X[o], X[o + 1], X[o + 2]]; straight(u, v, X, o); if (Math.hypot(old[0] - X[o], old[1] - X[o + 1], old[2] - X[o + 2]) > 1e-12 * hMax) { straightKept++; changed++; } }
    }
    if (!changed) break;
  }
  let folded = 0; for (let el = 0; el < nk; el++) if (!(gaussJ(X, hexes.subarray(20 * el, 20 * el + 20)).min > 0)) folded++;
  if (folded) throw new Error(t('study.hex.inverted', { n: folded, h: h.toPrecision(3) }));
  // boundary quads (Q8) and their faces
  const bquad = new Int32Array(8 * quads.length), bface = new Int32Array(quads.length);
  quads.forEach(({ q, fi }, i) => {
    for (let k = 0; k < 4; k++) { bquad[8 * i + k] = q[k]; bquad[8 * i + 4 + k] = edgeMid.get(ek(q[k], q[(k + 1) % 4])); }
    bface[i] = fi;
  });
  // geometry error: how far the boundary nodes sit from their exact faces
  let dev = 0, devSum = 0, devN = 0, nrelax = 0;
  for (let v = 0; v < nc; v++) {
    if (relaxed[v]) nrelax++;
    const l = faceList.get(v); if (!l) continue;
    let d = 0; for (const fi of l) { const p = projectToFace([X[3 * v], X[3 * v + 1], X[3 * v + 2]], faces[fi], fi, bvh, triFace); d = Math.max(d, Math.hypot(p[0] - X[3 * v], p[1] - X[3 * v + 1], p[2] - X[3 * v + 2])); }
    dev = Math.max(dev, d); devSum += d; devN++;
  }
  const quality = hexQuality(X, hexes);
  return {
    nodes: X, hexes, bquad, bface, quality, badCells,
    stats: { pillow, h: hMax, cells: n, elements: nk, cornerNodes: nc, nodes: X.length / 3, boundaryQuads: quads.length, relaxed: nrelax, relaxRounds: rounds, straightKept, maxSurfaceDeviation: dev, meanSurfaceDeviation: devN ? devSum / devN : 0, ms: Date.now() - t0 },
  };
}

/**
 * hexMeshOnce with erosion for the plain grid: a cell squeezed flat where the surface cuts across its corner cannot be made good by
 * moving nodes, so the cells of the poor elements are left out and the mesh is made again (at most `erosion` times, only while it
 * helps and while under 5 % of the cells go); whatever is still poor is pulled back as in hexMeshOnce.
 */
export function hexMesh(mesh, faces = [], opts = {}) {
  const bvh = opts.bvh || buildBVH(mesh);
  let best = hexMeshOnce(mesh, faces, { ...opts, bvh }), removed = 0;
  const excluded = new Set(opts.excluded || []), total = best.stats.elements;
  for (let pass = 0; pass < (opts.erosion ?? 3) && opts.pillow === false && best.badCells.length && best.stats.relaxed > 0 && removed + best.badCells.length <= 0.05 * total; pass++) {
    const add = best.badCells; for (const c of add) excluded.add(c);
    let r2; try { r2 = hexMeshOnce(mesh, faces, { ...opts, bvh, excluded }); } catch (e) { break; }
    if (r2.stats.relaxed >= best.stats.relaxed && r2.badCells.length >= best.badCells.length) break;
    removed += add.length; best = r2;
  }
  best.stats.removedCells = removed;
  return best;
}
