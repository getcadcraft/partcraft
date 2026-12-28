/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: identifiers. */
/**
 * step-face-join.js — MW.1378: points of a file's named faces matched to a mesh (DOM-free, no imports: kernel.js reads it).
 *   seeker(positions, indices, tol) → (point, direction) → triangle or −1
 *   joinByFileName(list, positions, indices, faceID, surfs)
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Squared distance from p to triangle abc (Ericson, Real-Time Collision Detection 5.1.5). */
export function dist2(p, a, b, c) {
  const at = (u, v, k) => [u[0] + v[0] * k, u[1] + v[1] * k, u[2] + v[2] * k], d2 = (q) => { const d = sub(p, q); return dot(d, d); };
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d22 = dot(ac, ap);
  if (d1 <= 0 && d22 <= 0) return d2(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return d2(b);
  const vc = d1 * d4 - d3 * d22;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return d2(at(a, ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return d2(c);
  const vb = d5 * d22 - d1 * d6;
  if (vb <= 0 && d22 >= 0 && d6 <= 0) return d2(at(a, ac, d22 / (d22 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return d2(at(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const den = 1 / (va + vb + vc);
  return d2(at(at(a, ab, vb * den), ac, vc * den));
}

/** Nearest triangle of a mesh to each point, facing the same way (either sense), within tol: → triangle index or −1. */
export function seeker(positions, indices, tol) {
  const cell = Math.max(tol * 4, 1e-9), grid = new Map();
  const key = (x, y, z) => x + ',' + y + ',' + z;
  const tri = (t) => [0, 1, 2].map((k) => { const i = indices[t * 3 + k] * 3; return [positions[i], positions[i + 1], positions[i + 2]]; });
  const centers = new Array(indices.length / 3);
  for (let t = 0; t < centers.length; t++) {
    const v = tri(t), c = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3);
    centers[t] = c;
    const k = key(...c.map((x) => Math.floor(x / cell)));
    const l = grid.get(k); if (l) l.push(t); else grid.set(k, [t]);
  }
  return (p, d) => {
    let best = -1, bd = Infinity;
    const at = p.map((x) => Math.floor(x / cell));
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const t of grid.get(key(at[0] + i, at[1] + j, at[2] + k)) || []) {
      const q = len(sub(centers[t], p));
      if (q < bd && q <= tol * 4) { bd = q; best = t; }
    }
    if (best >= 0) return best;
    // not a triangle of its own (another tessellation): the nearest triangle that faces that way
    bd = tol * tol;
    for (let t = 0; t < centers.length; t++) {
      const v = tri(t), q = dist2(p, ...v);
      if (q <= bd && Math.abs(dot(unit(cross(sub(v[1], v[0]), sub(v[2], v[0]))), d)) > 0.9) { bd = q; best = t; }
    }
    return best;
  };
}

/**
 * A body read as facets (kernel.js meshImport): the flat surfaces that carry one file name are one face. surfs[faceID[t]] is the
 * surface of source triangle t; positions/indices are the source mesh in the file's axes (mm). Changes surfs in place: `join`
 * makes touching triangles one face, `group` marks a face whose flats do not lie in one plane (it is then not called flat).
 */
export function joinByFileName(list, positions, indices, faceID, surfs) {
  let size = 1;
  for (let i = 0; i < positions.length; i++) size = Math.max(size, Math.abs(positions[i]));
  const seek = seeker(positions, indices, Math.max(1e-3, size * 1e-4));
  const nameOfSurf = new Map();
  for (const e of list) {
    const t = seek(e.p, e.d), k = t >= 0 ? faceID[t] : -1;
    if (k < 0 || k >= surfs.length) continue;
    const had = nameOfSurf.get(k);
    nameOfSurf.set(k, had === undefined || had === e.n ? e.n : null);   // two names on one flat region: left as it is
  }
  const byName = new Map();
  for (const [k, name] of nameOfSurf) if (name !== null) { const l = byName.get(name); if (l) l.push(k); else byName.set(name, [k]); }
  for (const [name, ks] of byName) {
    if (ks.length < 2 || !ks.every((k) => surfs[k].type === 'plane')) continue;
    const n0 = surfs[ks[0]].n, bent = ks.some((k) => Math.abs(dot(unit(surfs[k].n), unit(n0))) < 1 - 1e-9);
    for (const k of ks) surfs[k] = { ...surfs[k], join: 'file:' + name, ...(bent ? { group: true } : {}) };
  }
}
