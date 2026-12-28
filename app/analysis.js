/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analysis.js — surface analyses on the part's mesh for the view (DOM-free; 0.4 P21, P22).
 *
 *   draftAngle(n, pull)                       degrees: asin(n·pull) — 90 facing the pull, 0 along it (a vertical wall), −90 against
 *   draftAnalysis(mesh, pull, minDeg, colors) → { colors: Float32Array (9 per triangle: RGB per corner), areas: { positive,
 *       needs, negative, total } (mm²) }   per corner (OpenCascade's surface normals when the mesh has them, else the
 *       triangle's): positive ≥ minDeg, negative ≤ −minDeg, needs draft between. A triangle's area is shared among its corners
 *       by class (a third each). colors = { positive, needs, negative: [r, g, b] 0…1 }. With `faces` (the part's face records,
 *       mesh.triFace) a cone is read from its surface, not its facets (which lean a little less than the cone does).
 *   PULLS = { '+x': [1,0,0], … '-z': [0,0,-1] }   (Y is up in PartCraft)
 *   zebraColors(mesh, view, stripes, { dark, light }) → Float32Array (9 per triangle)   reflection stripes (surface.js zebra) of
 *       each corner's normal seen along `view`: they bend smoothly across a tangent-continuous join and jump at a crease (0.4 P22)
 *   curvatureHairs(mesh, { faces, faceSet, spacing, scale, measure, maxCount }) → { feet, ends, clipped, count, maxAbs, radius, scale, spacing, thinned, … }
 *       (0.14 MW.528) lines standing on the surface, end = foot + normal × curvature × scale: convex out, concave in; a grid about `spacing`
 *       apart, thinned to maxCount; none next to a crease sharper than 40° where the curvature is read from the mesh
 *   curvatureColors(mesh, { concave, flat, convex }) → { colors, lim }   mean curvature per vertex (surface.js curvature: the
 *       cotangent Laplacian), clamped at its 95th percentile `lim` (1/mm), blue (concave) — paper (flat) — red (convex)
 */
import { curvature, zebra } from './surface.js';
import { cornerCurvatures } from './analysis-point.js';   // 0.14 MW.528
export const PULLS = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };

const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 0 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0]; };
export const draftAngle = (n, pull) => Math.asin(Math.max(-1, Math.min(1, n[0] * pull[0] + n[1] * pull[1] + n[2] * pull[2]))) * 180 / Math.PI;

/** The normal of a cone face at a point (apex, axis towards the wider end, radius per height), turned to the facet's side; else null. */
function coneNormal(face, p, facet) {
  const k = face?.surf?.k ?? face?.k;
  if (face?.type !== 'cone' || !face.axis || !(k > 0)) return null;
  const d = unit(face.axis.d), v = [p[0] - face.axis.o[0], p[1] - face.axis.o[1], p[2] - face.axis.o[2]];
  const h = v[0] * d[0] + v[1] * d[1] + v[2] * d[2], r = unit([v[0] - h * d[0], v[1] - h * d[1], v[2] - h * d[2]]);
  const n = unit([r[0] - k * d[0], r[1] - k * d[1], r[2] - k * d[2]]);
  const side = n[0] * facet[0] + n[1] * facet[1] + n[2] * facet[2];
  if (!r[0] && !r[1] && !r[2]) return null;
  return side < 0 ? [-n[0], -n[1], -n[2]] : n;
}

export function draftAnalysis(mesh, pull, minDeg, colors, faces = null) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, CN = mesh.cornerNormals && mesh.cornerNormals.length === nt * 9 ? mesh.cornerNormals : null;
  const d = unit(pull), m = Math.abs(minDeg);
  const out = new Float32Array(nt * 9);
  const areas = { positive: 0, needs: 0, negative: 0, total: 0 };
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const area = Math.hypot(cr[0], cr[1], cr[2]) / 2, tn = unit(cr);
    areas.total += area;
    for (let k = 0; k < 3; k++) {
      const i = I[t * 3 + k] * 3;
      const n = CN ? unit([CN[t * 9 + k * 3], CN[t * 9 + k * 3 + 1], CN[t * 9 + k * 3 + 2]]) : (faces && mesh.triFace && coneNormal(faces[mesh.triFace[t]], [P[i], P[i + 1], P[i + 2]], tn)) || tn;
      const ang = draftAngle(n, d);
      const cls = ang >= m - 5e-4 ? 'positive' : ang <= -m + 5e-4 ? 'negative' : 'needs';   // mesh vertices are 32-bit: a wall drafted to exactly m can read a few 1e-5° under
      areas[cls] += area / 3;
      const col = colors[cls];
      out[t * 9 + k * 3] = col[0]; out[t * 9 + k * 3 + 1] = col[1]; out[t * 9 + k * 3 + 2] = col[2];
    }
  }
  return { colors: out, areas };
}

export function zebraColors(mesh, view, stripes, { dark, light }) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, CN = mesh.cornerNormals && mesh.cornerNormals.length === nt * 9 ? mesh.cornerNormals : null;
  const out = new Float32Array(nt * 9);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const tn = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    for (let k = 0; k < 3; k++) {
      const n = CN ? unit([CN[t * 9 + k * 3], CN[t * 9 + k * 3 + 1], CN[t * 9 + k * 3 + 2]]) : tn;
      const col = zebra(n, view, stripes) ? light : dark;
      out[t * 9 + k * 3] = col[0]; out[t * 9 + k * 3 + 1] = col[1]; out[t * 9 + k * 3 + 2] = col[2];
    }
  }
  return out;
}

export function curvatureColors(mesh, { concave, flat, convex }) {
  const { mean } = curvature(mesh);
  const abs = Array.from(mean, Math.abs).sort((x, y) => x - y);
  const lim = abs[Math.floor(abs.length * 0.95)] || 1;
  const n = mesh.positions.length / 3, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = Math.max(-1, Math.min(1, mean[i] / lim)), to = t < 0 ? concave : convex, w = Math.abs(t);
    for (let k = 0; k < 3; k++) out[i * 3 + k] = flat[k] + (to[k] - flat[k]) * w;
  }
  return { colors: out, lim };
}

/**
 * Curvature hairs (0.14 MW.528). faces: the face records (exact curvature where known); faceSet: a Set of face indices or null (all).
 * The grid is thinned (spacing grows) until at most maxCount hairs are left; `thinned` says so.
 */
export function curvatureHairs(mesh, { faces = null, faceSet = null, spacing, across = 25, scale = 'auto', measure = 'mean', maxCount = 20000 } = {}) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const CN = mesh.cornerNormals && mesh.cornerNormals.length === nt * 9 ? mesh.cornerNormals : null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const a = i % 3; if (P[i] < lo[a]) lo[a] = P[i]; if (P[i] > hi[a]) hi[a] = P[i]; }
  const diag = nt ? Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : 1;
  const kind = measure === 'max' ? 'big' : 'mean';
  const A = cornerCurvatures(mesh, faces, kind, true).val, B = kind === 'big' ? A : cornerCurvatures(mesh, faces, 'big', true).val;
  const want = (t) => !faceSet || (mesh.triFace ? faceSet.has(mesh.triFace[t]) : true);
  let sp = spacing > 0 ? spacing : diag / across, thinned = false, pts = [], skipped = 0;
  const sample = (step) => {
    const out = [], cells = new Map(); let skip = 0;   // cell → index in out: the sample nearest the cell's centre stays
    for (let t = 0; t < nt; t++) {
      if (!want(t)) continue;
      const ia = I[t * 3] * 3, ib = I[t * 3 + 1] * 3, ic = I[t * 3 + 2] * 3;
      const e1 = [P[ib] - P[ia], P[ib + 1] - P[ia + 1], P[ib + 2] - P[ia + 2]], e2 = [P[ic] - P[ia], P[ic + 1] - P[ia + 1], P[ic + 2] - P[ia + 2]];
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], tn = unit(cr);
      if (!(Math.hypot(cr[0], cr[1], cr[2]) > 0)) continue;
      const m = Math.max(1, Math.min(160, Math.ceil(Math.max(Math.hypot(...e1), Math.hypot(...e2), Math.hypot(e2[0] - e1[0], e2[1] - e1[1], e2[2] - e1[2])) / (step * 0.5))));
      const fi = mesh.triFace ? mesh.triFace[t] : 0;
      for (let i = 0; i < m; i++) for (let j = 0; i + j < m; j++) {
        // the centre of each small triangle of an m × m lattice (one centre for an up and one for a down triangle)
        for (const [u, v] of (i + j < m - 1 ? [[(i + 1 / 3) / m, (j + 1 / 3) / m], [(i + 2 / 3) / m, (j + 2 / 3) / m]] : [[(i + 1 / 3) / m, (j + 1 / 3) / m]])) {
          const w = [1 - u - v, u, v];
          const q = [P[ia] + e1[0] * u + e2[0] * v, P[ia + 1] + e1[1] * u + e2[1] * v, P[ia + 2] + e1[2] * u + e2[2] * v];
          const key = fi + ':' + Math.floor(q[0] / step) + ',' + Math.floor(q[1] / step) + ',' + Math.floor(q[2] / step);
          const cx = (Math.floor(q[0] / step) + 0.5) * step, cy = (Math.floor(q[1] / step) + 0.5) * step, cz = (Math.floor(q[2] / step) + 0.5) * step;
          const dist = (q[0] - cx) ** 2 + (q[1] - cy) ** 2 + (q[2] - cz) ** 2, held = cells.get(key);
          if (held && held.dist <= dist) continue;
          const mix = (X) => { let s = 0, ws = 0; for (let k = 0; k < 3; k++) { const x = X[t * 3 + k]; if (x === x) { s += w[k] * x; ws += w[k]; } } return ws > 1e-9 ? s / ws : NaN; };
          const a = mix(A), b = mix(B);
          if (a !== a || b !== b) { skip++; continue; }
          let n = tn;
          if (CN) { n = unit([0, 1, 2].map((c) => w[0] * CN[t * 9 + c] + w[1] * CN[t * 9 + 3 + c] + w[2] * CN[t * 9 + 6 + c])); if (n[0] * tn[0] + n[1] * tn[1] + n[2] * tn[2] <= 0) n = tn; }
          const rec = { q, n, k: a, big: b };
          if (held) out[held.at] = rec; else { cells.set(key, { dist, at: out.length }); out.push(rec); continue; }
          held.dist = dist;
        }
      }
    }
    return { out, skip };
  };
  let r = sample(sp);
  for (let pass = 0; r.out.length > maxCount && pass < 6; pass++) { sp *= Math.max(1.1, Math.sqrt(r.out.length / maxCount)); thinned = true; r = sample(sp); }
  pts = r.out; skipped = r.skip;
  if (pts.length > maxCount) { thinned = true; const f = pts.length / maxCount; pts = Array.from({ length: maxCount }, (_, i) => pts[Math.floor(i * f)]); }
  const sizes = pts.map((p) => Math.abs(p.k)).filter((x) => x > 0).sort((x, y) => x - y);
  const p95 = sizes.length ? sizes[Math.min(sizes.length - 1, Math.floor(sizes.length * 0.95))] : 0;
  const sc = scale === 'auto' || !(scale > 0) ? (p95 > 0 ? 0.08 * diag / p95 : 1) : scale;
  const limit = 0.16 * diag;
  const feet = new Float32Array(pts.length * 3), ends = new Float32Array(pts.length * 3), clipped = new Uint8Array(pts.length);
  let maxAbs = 0, maxBig = 0, clippedCount = 0;
  pts.forEach((p, i) => {
    let len = p.k * sc;
    if (Math.abs(len) > limit) { len = Math.sign(len) * limit; clipped[i] = 1; clippedCount++; }
    for (let c = 0; c < 3; c++) { feet[i * 3 + c] = p.q[c]; ends[i * 3 + c] = p.q[c] + p.n[c] * len; }
    if (Math.abs(p.k) > maxAbs) maxAbs = Math.abs(p.k);
    if (Math.abs(p.big) > maxBig) maxBig = Math.abs(p.big);
  });
  return { feet, ends, clipped, count: pts.length, maxAbs, radius: maxBig > 0 ? 1 / maxBig : Infinity, scale: sc, spacing: sp, thinned, skipped, clippedCount, diag };
}
