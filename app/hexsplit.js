/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hexsplit.js — an all-hexahedral, body-fitted mesh from the curved tetrahedral mesh (MW.15; DOM-free; compute worker). Our own code.
 *
 * Method: tetmesh.js makes the quadratic (T10) tetrahedral mesh whose boundary lies on the exact surfaces (isosurface stuffing,
 * midside nodes moved onto planes, cylinders and the other exact surfaces). Every tetrahedron is cut into four hexahedra, one at each
 * corner: the corner, the three edge midpoints beside it, the three face centres beside it and the tetrahedron's centre (the
 * standard conforming tet-to-hex split: every face is cut into three quadrilaterals, so neighbours always agree). Each hexahedron
 * is a 20-node element: all 20 nodes are the T10 geometry map evaluated at the node's place in the tetrahedron, so a curved
 * boundary face stays curved inside every element (no straight-sided chords), and a node shared by two tetrahedra (on an edge or a
 * face) is the same node, found by its barycentric key.
 * Properties: always valid when the tetrahedra are; corner angles are those of the tetrahedra's midpoint cut (a regular tetrahedron gives
 * scaled Jacobian 0.71 at its corners), so quality is reported, not assumed; the element count is four per tetrahedron and the mesh is as
 * graded as the tetrahedral one (finer near curved faces and thin walls).
 */
import { tetMesh, toT10, buildBVH, projectToFace } from './tetmesh.js';
import { HEX_EDGES, HEX_FACES, SH27, hexJacobian } from './hex-elements.js';
import { hexQuality } from './hexmesh.js';
import { t } from './i18n.js';

const W = 48;   // barycentric weights are integers over 48 (vertex 48, edge middle 24/24, face centre 16×3, tet centre 12×4; averages of two stay whole)
const bary = (kind, ids) => {   // → [w0, w1, w2, w3] of local vertices
  const w = [0, 0, 0, 0];
  if (kind === 'V') w[ids[0]] = 48;
  else if (kind === 'E') { w[ids[0]] = 24; w[ids[1]] = 24; }
  else if (kind === 'F') { w[ids[0]] = 16; w[ids[1]] = 16; w[ids[2]] = 16; }
  else w.fill(12);
  return w;
};

/** T10 geometry at barycentric L (4) → [x, y, z]. X: node coordinates, el: the 10 node ids (corners, then midsides 01 12 02 03 13 23). */
export function t10At(X, el, L) {
  const [a, b, c, d] = L, N = [a * (2 * a - 1), b * (2 * b - 1), c * (2 * c - 1), d * (2 * d - 1), 4 * a * b, 4 * b * c, 4 * a * c, 4 * a * d, 4 * b * d, 4 * c * d];
  let x = 0, y = 0, z = 0;
  for (let k = 0; k < 10; k++) { x += N[k] * X[3 * el[k]]; y += N[k] * X[3 * el[k] + 1]; z += N[k] * X[3 * el[k] + 2]; }
  return [x, y, z];
}

/**
 * opts { h (mm: the hexahedron size; the tetrahedra are 2.5 × as large), bvh, curv, maxTets, onProgress } → Mesh as hexmesh.js.
 */
export function hexFromTets(mesh, faces = [], opts = {}) {
  const t0 = Date.now(), prog = opts.onProgress || (() => {});
  const bvh = opts.bvh || buildBVH(mesh), hTet = (opts.h > 0 ? opts.h : 1) * 2.5;
  // an automatic size may be enlarged (×1.35, up to 4 times) when the tetrahedral mesh would be over the limit; a size the person typed never is
  let tm = null, grown = 1;
  const cap = opts.maxTets || 3000;   // tetrahedra (four hexahedra each)
  for (let attempt = 0; ; attempt++) {
    try {
      // the tetrahedral mesher must run to the end (stopping its refinement early leaves the boundary off the surface), so it gets a roomy
      // limit and the count is checked afterwards
      tm = tetMesh(mesh, faces, { h: hTet * grown, curv: opts.curv ?? 0.25, thick: 1, levels: opts.levels ?? 3, maxTets: 12 * cap, bvh, onProgress: (f, tx) => prog(0.5 * f, tx) });
      if (tm.tets.length / 4 > cap) throw new Error(t('study.tet.too_many_background', { n: Math.round(tm.tets.length / 4).toLocaleString('en-US'), max: cap.toLocaleString('en-US') }));
      break;
    } catch (e) { if (!opts.coarsen || attempt >= 6) throw e; grown *= 1.35; }
  }
  const t10 = toT10(tm, mesh, faces, bvh), X10 = t10.nodes, m = t10.tets10.length / 10, tets10 = t10.tets10;
  prog(0.55, 'Splitting');
  const ids = new Map(), pos = [], faceOfNode = new Map();
  const node = (el, w, faceKey = null) => {
    const parts = []; for (let k = 0; k < 4; k++) if (w[k] > 0) parts.push([el[k], w[k]]);
    parts.sort((p, q) => p[0] - q[0]);
    const key = parts.map((p) => p[0] + ':' + p[1]).join(',');
    let id = ids.get(key);
    if (id === undefined) { id = pos.length / 3; ids.set(key, id); pos.push(...t10At(X10, el, w.map((v) => v / W))); if (faceKey) faceOfNode.set(id, faceKey); }
    return id;
  };
  const hexes = new Int32Array(20 * 4 * m);
  const ord = [[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]];
  const vol = (a, b, c, d) => {
    const ux = X10[3 * b] - X10[3 * a], uy = X10[3 * b + 1] - X10[3 * a + 1], uz = X10[3 * b + 2] - X10[3 * a + 2];
    const vx = X10[3 * c] - X10[3 * a], vy = X10[3 * c + 1] - X10[3 * a + 1], vz = X10[3 * c + 2] - X10[3 * a + 2];
    const wx = X10[3 * d] - X10[3 * a], wy = X10[3 * d + 1] - X10[3 * a + 1], wz = X10[3 * d + 2] - X10[3 * a + 2];
    return ux * (vy * wz - vz * wy) - uy * (vx * wz - vz * wx) + uz * (vx * wy - vy * wx);
  };
  const cw = new Array(8);
  for (let e = 0; e < m; e++) {
    const el = tets10.subarray(10 * e, 10 * e + 10);
    for (let i = 0; i < 4; i++) {
      let [j, k, l] = ord[i];
      if (vol(el[i], el[j], el[k], el[l]) < 0) [k, l] = [l, k];
      const fk = (a, b, c) => [el[a], el[b], el[c]].sort((p, q) => p - q).join(',');
      // hex corners 0..7: V, E_ij, F_ijk, E_ik, E_il, F_ijl, C, F_ikl
      const ws = [bary('V', [i]), bary('E', [i, j]), bary('F', [i, j, k]), bary('E', [i, k]), bary('E', [i, l]), bary('F', [i, j, l]), bary('C'), bary('F', [i, k, l])];
      const fkeys = [null, null, fk(i, j, k), null, null, fk(i, j, l), null, fk(i, k, l)];
      for (let c = 0; c < 8; c++) { cw[c] = ws[c]; hexes[20 * (4 * e + i) + c] = node(el, ws[c], fkeys[c]); }
      HEX_EDGES.forEach(([a, b], idx) => { hexes[20 * (4 * e + i) + 8 + idx] = node(el, ws[a].map((v, q) => (v + ws[b][q]) / 2)); });
    }
  }
  const X = Float64Array.from(pos), nh = 4 * m;
  // boundary faces of the hexahedra: a quadrilateral used once; its B-rep face from the tetrahedron face it lies in
  const triFace = new Map(); const nb = t10.btri6.length / 6;
  for (let q = 0; q < nb; q++) triFace.set([t10.btri6[6 * q], t10.btri6[6 * q + 1], t10.btri6[6 * q + 2]].sort((a, b) => a - b).join(','), t10.bface[q]);
  const seen = new Map();
  for (let e = 0; e < nh; e++) for (let f = 0; f < 6; f++) {
    const key = HEX_FACES[f].c.map((c) => hexes[20 * e + c]).sort((a, b) => a - b).join(',');
    const s = seen.get(key); if (s) s.n++; else seen.set(key, { n: 1, e, f });
  }
  const bq = [], bf = [];
  for (const { n, e, f } of seen.values()) {
    if (n !== 1) continue;
    const F = HEX_FACES[f], c = F.c.map((k) => hexes[20 * e + k]), mm = F.m.map((k) => hexes[20 * e + k]);
    let fi = -1; for (const v of c) { const fk = faceOfNode.get(v); if (fk !== undefined) { const b = triFace.get(fk); if (b !== undefined) fi = b; } }
    bq.push(...c, ...mm); bf.push(fi);
  }
  // checks and numbers
  let folded = 0; const g = new Float64Array(60);
  for (let e = 0; e < nh; e++) { const el = hexes.subarray(20 * e, 20 * e + 20); for (let p = 0; p < 27; p++) if (!(hexJacobian(X, el, SH27[p].dN, g) > 0)) { folded++; break; } }
  if (folded) throw new Error(t('study.hex.inverted', { n: folded, h: (opts.h || 0).toPrecision(3) }));
  const quality = hexQuality(X, hexes);
  let dev = 0, devSum = 0, devN = 0;
  const bface = Int32Array.from(bf), bquad = Int32Array.from(bq);
  for (let q = 0; q < bface.length; q++) {
    const fi = bface[q]; if (fi < 0) continue;
    for (let k = 0; k < 8; k++) { const v = bquad[8 * q + k], p = projectToFace([X[3 * v], X[3 * v + 1], X[3 * v + 2]], faces[fi], fi, bvh, mesh.triFace); const d = Math.hypot(p[0] - X[3 * v], p[1] - X[3 * v + 1], p[2] - X[3 * v + 2]); dev = Math.max(dev, d); devSum += d; devN++; }
  }
  return {
    nodes: X, hexes, bquad, bface, quality,
    stats: { method: 'split', h: (opts.h || 1) * grown, enlarged: grown > 1 ? grown : null, tets: m, elements: nh, nodes: X.length / 3, boundaryQuads: bface.length, relaxed: 0, straightKept: t10.stats.straightKept, maxSurfaceDeviation: dev, meanSurfaceDeviation: devN ? devSum / devN : 0, cells: null, ms: Date.now() - t0 },
  };
}
