/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fill-surfaces.js — 0.15: surfaces of the part's Surfaces set (part.studies.nurbs) as boundaries of a Boundary fill (DOM-free;
 * both kernels). A feature names them in `surfaces: [{ surface: id, key?, name? }]`; `key` is a mark kept on the surface itself
 * (nurbs/doc.js), so a new surface that is given a deleted one's id is never taken for it.
 *
 * The cells are found from the surfaces' triangles: each surface becomes a very thin closed sheet, grown a little past its rim so
 * surfaces that meet edge to edge close, and the sheets are taken from the box like bodies. Afterwards the corners of a cell that
 * lie on a flat or a cylindrical surface are put back on the true surface. The exact kernel (krn-build.js) cuts with the true
 * planes and cylinders, and uses the cells found here to say which spaces are closed.
 */
import * as TR from './nurbs/trim.js';
import * as A from './nurbs/analytic.js';
import { itemHidden } from './nurbs/doc.js';
import * as V from './vec.js';

export const FILL_MAX_SURFACES = 30;

export const usesFillSurfaces = (part) => part.features.some((f) => f.type === 'boundaryfill' && f.surfaces?.length);

export const surfaceItems = (part) => (part.studies?.nurbs?.items || []).filter((i) => i && i.kind === 'surface' && i.surface);
/** MW.1742: the surfaces that show (not hidden, and on no layer that is off): what a new Boundary fill starts with. */
export const shownSurfaces = (part) => surfaceItems(part).filter((i) => !itemHidden(part.studies.nurbs, i));

/** The surface a reference names, or null when it is gone. */
export function findSurface(part, ref) {
  const list = surfaceItems(part);
  return (ref.key !== undefined ? list.find((i) => i.key === ref.key) : list.find((i) => i.id === ref.surface)) || null;
}

/** A reference to a surface item; gives the item its mark when it has none. */
export function surfaceRef(item, name) {
  item.key ||= 'b' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
  return { surface: item.id, key: item.key, ...(name ? { name: String(name).slice(0, 200) } : {}) };
}

/** A reference from an untrusted file → a clean copy, or null when it is bad. */
export function readSurfaceRef(r) {
  const str = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
  if (!r || typeof r !== 'object' || !str(r.surface, 64) || (r.key !== undefined && !/^[A-Za-z0-9]{1,40}$/.test(r.key)) || (r.name !== undefined && !str(r.name, 200))) return null;
  return { surface: r.surface, ...(r.key !== undefined ? { key: r.key } : {}), ...(r.name !== undefined ? { name: r.name } : {}) };
}

/** What a rebuild depends on besides the feature's own text: the surfaces' geometry and trim. */
export const surfacesKey = (part, refs) => (refs || []).map((r) => { const i = findSurface(part, r); return i ? JSON.stringify([i.surface, i.trim || null]) : '-'; }).join(';');

const boxOf = (P) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < min[k]) min[k] = P[i]; if (P[i] > max[k]) max[k] = P[i]; }
  return { min, max };
};

/** One vertex for points closer than `tol`; triangles that collapse are left out. → { pts: [[x,y,z]], tris: [[a,b,c]] } */
function welded(positions, indices, tol) {
  const cell = 4 * tol, grid = new Map(), pts = [];
  const map = [];
  for (let i = 0; i < positions.length; i += 3) {
    const p = [positions[i], positions[i + 1], positions[i + 2]], c = p.map((x) => Math.floor(x / cell));
    let hit = -1;
    for (let a = -1; a <= 1 && hit < 0; a++) for (let b = -1; b <= 1 && hit < 0; b++) for (let d = -1; d <= 1 && hit < 0; d++) {
      for (const q of grid.get(`${c[0] + a},${c[1] + b},${c[2] + d}`) || []) if (V.len(V.sub(pts[q], p)) <= tol) { hit = q; break; }
    }
    if (hit < 0) { hit = pts.push(p) - 1; const k = c.join(); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(hit); }
    map.push(hit);
  }
  const tris = [];
  for (let i = 0; i < indices.length; i += 3) {
    const t = [map[indices[i]], map[indices[i + 1]], map[indices[i + 2]]];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    if (V.len(V.cross(V.sub(pts[t[1]], pts[t[0]]), V.sub(pts[t[2]], pts[t[0]]))) <= tol * tol) continue;
    tris.push(t);
  }
  return { pts, tris };
}

/** A sheet of triangles → a closed mesh of thickness `d` round it, its rim moved outwards by `grow`. */
function slab({ pts, tris }, d, grow) {
  const n = pts.length, normals = pts.map(() => [0, 0, 0]), faceN = [], edges = new Set();
  for (const [a, b, c] of tris) {
    const w = V.cross(V.sub(pts[b], pts[a]), V.sub(pts[c], pts[a]));
    for (const v of [a, b, c]) normals[v] = V.add(normals[v], w);
    faceN.push(V.norm(w));
    for (const [u, v] of [[a, b], [b, c], [c, a]]) edges.add(u * n + v);
  }
  const rim = [], out = new Map();
  tris.forEach((t, k) => {
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3];
      if (edges.has(b * n + a)) continue;
      rim.push([a, b]);
      const o = V.norm(V.cross(V.sub(pts[b], pts[a]), faceN[k]));
      for (const v of [a, b]) { if (!out.has(v)) out.set(v, []); out.get(v).push(o); }
    }
  });
  const moved = pts.map((p, v) => {
    const o = out.get(v);
    if (!o) return p;
    const m = V.norm(o.reduce((s, x) => V.add(s, x), [0, 0, 0]));
    return V.add(p, V.mul(m, grow / Math.max(0.5, V.dot(m, o[0]))));
  });
  const positions = new Float64Array(n * 6);
  for (let v = 0; v < n; v++) {
    const nn = V.len(normals[v]) > 0 ? V.norm(normals[v]) : [0, 0, 1];
    positions.set(V.add(moved[v], V.mul(nn, d / 2)), v * 3);
    positions.set(V.add(moved[v], V.mul(nn, -d / 2)), (n + v) * 3);
  }
  const indices = [];
  for (const [a, b, c] of tris) indices.push(a, b, c, n + a, n + c, n + b);
  for (const [a, b] of rim) indices.push(b, a, n + a, b, n + a, n + b);
  // vertices no triangle uses (a collapsed row at a pole) are left out
  const used = new Map(), P = [];
  const I = Uint32Array.from(indices, (i) => { let m = used.get(i); if (m === undefined) { m = used.size; used.set(i, m); P.push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]); } return m; });
  return { positions: Float64Array.from(P), indices: I, box: boxOf(P) };
}

/** The surface a cutter or a snap can use exactly: a plane or a cylinder; null for any other shape. */
export function trueShape(item) {
  const r = A.recognise({ ...item.surface });   // a fresh look: recognise remembers its answer per object
  if (r.kind === 'plane') return { kind: 'plane', o: r.rec.o, n: r.rec.n };
  if (r.kind === 'cylinder') return { kind: 'cylinder', o: r.rec.o, z: r.rec.z, r: r.rec.r };
  return null;
}

/**
 * The named surfaces ready for the cell search. → { missing: [names] } or { items, shapes, slabs, box, snap(v) }.
 * `near` = the coarsest tolerance of the bodies' own triangles (the rim is grown past it too).
 */
export function fillSheets(part, refs, near = 0) {
  const items = [], missing = [];
  for (const r of refs) { const i = findSurface(part, r); if (i) items.push(i); else missing.push(r.name || r.surface); }
  if (missing.length) return { missing };
  const raw = items.map((i) => boxOf(i.surface.cvs.flat(2)));
  const min = [0, 1, 2].map((k) => Math.min(...raw.map((b) => b.min[k]))), max = [0, 1, 2].map((k) => Math.max(...raw.map((b) => b.max[k])));
  const diag = Math.max(1e-6, V.len(V.sub(max, min)));
  const tol = Math.max(0.001, Math.min(0.02, 5e-5 * diag)), d = Math.max(1e-4, 2e-6 * diag), grow = 2 * Math.max(tol, near) + d;
  const slabs = [], snaps = [], shapes = items.map(trueShape);
  items.forEach((item, k) => {
    const m = TR.tessellate(item.surface, item.trim || null, { tol });
    const s = slab(welded(m.positions, m.indices, 1e-7 * diag), d, grow);
    slabs.push(s);
    if (shapes[k]) snaps.push({ ...shapes[k], box: s.box });
  });
  const reach = d / 2 + 1e-6 * Math.max(1, diag);
  /** Put a corner that lies on a sheet's face back on the true surface (in place). */
  const snap = (v) => {
    for (const s of snaps) {
      if ([0, 1, 2].some((k) => v[k] < s.box.min[k] - reach || v[k] > s.box.max[k] + reach)) continue;
      const q = V.sub([v[0], v[1], v[2]], s.o);
      let dir, off;
      if (s.kind === 'plane') { dir = s.n; off = V.dot(q, s.n); }
      else { const rad = V.sub(q, V.mul(s.z, V.dot(q, s.z))), l = V.len(rad); if (!l) continue; dir = V.mul(rad, 1 / l); off = l - s.r; }
      if (Math.abs(off) <= reach) for (let k = 0; k < 3; k++) v[k] -= dir[k] * off;
    }
  };
  return { items, shapes, slabs, box: boxOf(slabs.flatMap((s) => [...s.box.min, ...s.box.max])), snap };
}
