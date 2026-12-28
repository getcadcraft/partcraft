/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-face-middle.js — 0.16 MW.1592: the middle of a flat face (the centroid of its outline, holes counted), for a joint end with
 * Center the faces. Worked out each time the assembly is solved, so it follows an edited face. DOM-free.
 *
 *   faceIslands(build, end, frame) → [{ c: [x,y,z], area }]   the connected pieces of the face in the part's coordinates
 *   faceMiddle(build, end, frame)  → [x,y,z] | null           one piece; of several, the one nearest the end's point `at`, else the largest
 */
import * as V from './vec.js';
import { refName } from './brep.js';

const PLANE_TOL = 1e-3;   // mm: the mesh keeps single-precision positions

function exactIslands(build, end, frame) {
  if (!build.faces?.length || end.plane.kind !== 'face') return [];
  const name = refName(end.plane);
  return build.faces.filter((f) => f.type === 'plane' && f.name === name && f.area > 0 && f.at
    && Math.abs(V.dot(V.sub(f.at, frame.o), frame.n)) < PLANE_TOL).map((f) => ({ c: [...f.at], area: f.area }));
}

function meshIslands(build, frame) {
  const P = build.mesh?.positions, I = build.mesh?.indices;
  if (!P || !I) return [];
  const at = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const parent = new Map(), tris = [];
  const root = (k) => { let r = k; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(k) !== r) { const n = parent.get(k); parent.set(k, r); k = n; } return r; };
  for (let i = 0; i < I.length; i += 3) {
    const p = [at(I[i]), at(I[i + 1]), at(I[i + 2])];
    if (p.some((q) => Math.abs(V.dot(V.sub(q, frame.o), frame.n)) > PLANE_TOL)) continue;
    const n = V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])), a = V.len(n) / 2;
    if (!(a > 1e-12) || Math.abs(V.dot(n, frame.n)) / (2 * a) < 0.9999) continue;
    const keys = p.map((q) => q.map((v) => Math.round(v * 1e4)).join(','));
    for (const k of keys) if (!parent.has(k)) parent.set(k, k);
    parent.set(root(keys[1]), root(keys[0])); parent.set(root(keys[2]), root(keys[0]));
    tris.push({ key: keys[0], a, c: [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3 - frame.o[k]) });   // about the frame: exact far from the origin
  }
  const sums = new Map();
  for (const tri of tris) {
    const r = root(tri.key), s = sums.get(r) || { area: 0, m: [0, 0, 0] };
    s.area += tri.a; for (let k = 0; k < 3; k++) s.m[k] += tri.c[k] * tri.a;
    sums.set(r, s);
  }
  return [...sums.values()].map((s) => ({ area: s.area, c: [0, 1, 2].map((k) => frame.o[k] + s.m[k] / s.area) }));
}

export function faceIslands(build, end, frame) {
  if (!build) return [];
  const exact = build.exact ? exactIslands(build, end, frame) : [];
  return exact.length ? exact : meshIslands(build, frame);
}

export function faceMiddle(build, end, frame) {
  const list = faceIslands(build, end, frame);
  if (!list.length) return null;
  const far = (x) => (end.at ? V.len(V.sub(x.c, end.at)) : -x.area);
  return list.reduce((best, x) => (far(x) < far(best) ? x : best)).c;
}
