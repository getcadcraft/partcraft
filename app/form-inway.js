/* SPDX-License-Identifier: Apache-2.0 */
/**
 * form-inway.js — MW.1730: what is in the way of a form while it is edited. DOM-free.
 *
 * In the way are the faces of the form's own earlier result, and every separate solid (but the one the form belongs to)
 * that a line of sight to one of about 30 points of the cage meets before it gets there. View only: nothing is stored.
 */
import { BoxTree } from './bvh.js';
import { limitMesh } from './form.js';

export const SAMPLES = 30;

/** About `n` points spread over the smooth surface of the cage (its corner points among them). */
export function cagePoints(cage, n = SAMPLES) {
  const P = limitMesh(cage, 1).positions, count = P.length / 3, step = Math.max(1, count / n), out = [];
  for (let k = 0; k < count && out.length < n; k += step) { const i = Math.floor(k); out.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); }
  return out;
}

/** Does the ray o + t·d (unit d) meet triangle abc with 0 ≤ t < far? */
function meets(o, d, P, a, b, c, far) {
  const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
  const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-12) return false;
  const s = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]];
  const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
  if (u < -1e-9 || u > 1 + 1e-9) return false;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
  if (v < -1e-9 || u + v > 1 + 1e-9) return false;
  const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
  return t >= 0 && t < far;
}

const trees = new WeakMap();   // triangle list → its box tree
function treeOf(mesh, tris) {
  let t = trees.get(tris);
  if (t) return t;
  const boxes = new Float64Array(tris.length * 6), P = mesh.positions, I = mesh.indices;
  tris.forEach((tri, n) => {
    for (let k = 0; k < 3; k++) {
      const x = [0, 1, 2].map((j) => P[I[tri * 3 + j] * 3 + k]);
      boxes[n * 6 + k] = Math.min(...x); boxes[n * 6 + 3 + k] = Math.max(...x);
    }
  });
  t = new BoxTree(boxes);
  trees.set(tris, t);
  return t;
}

/** The first `far` along a ray at which the solid (triangle numbers) is met. rays: [{ o, d (unit), far }]. */
export function blocks(mesh, tris, rays) {
  const tree = treeOf(mesh, tris), P = mesh.positions, I = mesh.indices;
  return rays.some(({ o, d, far }) => {
    let hit = false;
    tree.ray(o, d, (n) => {
      const tri = tris[n];
      if (meets(o, d, P, I[tri * 3] * 3, I[tri * 3 + 1] * 3, I[tri * 3 + 2] * 3, far)) hit = true;
      return hit;
    }, far);
    return hit;
  });
}

/**
 * What to hide: { faces: Set, edges: Set } of the build, or null when nothing is. regen: { mesh, faces, edges }; solids:
 * [{ tris }] (listBodies); own: the prefix of the form's own face names (or ''); keep: face names of the body it belongs to.
 */
export function inWay(regen, solids, rays, { own = '', keep = [] } = {}) {
  const mesh = regen?.mesh, faces = new Set();
  if (!mesh?.triFace || !regen.faces) return null;
  const name = (f) => regen.faces[f]?.name || '';
  const mine = (f) => !!own && name(f).startsWith(own);
  if (own) regen.faces.forEach((_, f) => { if (mine(f)) faces.add(f); });
  const kept = new Set(keep);
  for (const s of solids) {
    let belongs = false;
    const of = new Set();
    for (const t of s.tris) { const f = mesh.triFace[t]; of.add(f); if (mine(f) || kept.has(name(f))) belongs = true; }
    if (!belongs && blocks(mesh, s.tris, rays)) for (const f of of) if (f >= 0) faces.add(f);
  }
  if (!faces.size) return null;
  const names = new Set([...faces].map(name));
  const edges = new Set();
  (regen.edges || []).forEach((e, i) => { if (e.faces?.length && e.faces.every((n) => names.has(n))) edges.add(i); });
  return { faces, edges };
}
