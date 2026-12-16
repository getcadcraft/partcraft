/* SPDX-License-Identifier: Apache-2.0 */
/**
 * body-shells.js — the bodies of a built part (0.15 MW.743, moved here by MW.798 so that the mass code can find them without the
 * copy and paste code; DOM-free). fixedbody.js passes listBodies on.
 *
 *   listBodies(part, regen)   the exact build's bodies; else the separate solids of the mesh: [{ id, name, tris, volume, bbox }]
 *   makerOf(part, mesh, tris) the earliest step of the history among these triangles, or null
 */
import { bodyLabel, autoBodyLabel } from './bodies.js';

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const pt = (m, i) => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];

function measure(m, tris) {
  let v = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const o = tris.length ? pt(m, m.indices[tris[0] * 3]) : [0, 0, 0];   // about a point of the body: no loss far from the origin
  for (const t of tris) {
    const p = [0, 1, 2].map((k) => pt(m, m.indices[t * 3 + k]));
    for (const q of p) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
    v += dot(sub(p[0], o), cross(sub(p[1], o), sub(p[2], o))) / 6;
  }
  return { volume: v, bbox: { min: lo, max: hi } };
}

/** Is p inside the closed shell `tris`? (Ray along a skew direction; odd number of hits.) */
function inside(m, tris, p) {
  const d = [0.5377, 0.6216, 0.5693];
  let n = 0;
  for (const t of tris) {
    const a = pt(m, m.indices[t * 3]), e1 = sub(pt(m, m.indices[t * 3 + 1]), a), e2 = sub(pt(m, m.indices[t * 3 + 2]), a);
    const h = cross(d, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-14) continue;
    const s = sub(p, a), u = dot(s, h) / det;
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1), v = dot(d, q) / det;
    if (v < 0 || u + v > 1) continue;
    if (dot(e2, q) / det > 1e-9) n++;
  }
  return n % 2 === 1;
}

/** The connected shells of a mesh, a cavity kept with the solid around it. → [[triangle numbers]] */
function shells(m) {
  const up = new Int32Array(m.positions.length / 3).map((_, i) => i);
  const find = (x) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
  const nt = m.indices.length / 3;
  for (let t = 0; t < nt; t++) { const a = find(m.indices[t * 3]); for (let k = 1; k < 3; k++) { const b = find(m.indices[t * 3 + k]); if (a !== b) up[b] = a; } }
  const by = new Map();
  for (let t = 0; t < nt; t++) { const r = find(m.indices[t * 3]); let l = by.get(r); if (!l) by.set(r, (l = [])); l.push(t); }
  const all = [...by.values()].map((tris) => ({ tris, ...measure(m, tris) }));
  const outer = all.filter((s) => s.volume > 0), voids = all.filter((s) => s.volume <= 0);
  for (const v of voids) {
    const p = pt(m, m.indices[v.tris[0] * 3]);
    const home = outer.filter((s) => s.bbox.min.every((x, k) => x <= v.bbox.min[k]) && s.bbox.max.every((x, k) => x >= v.bbox.max[k]) && inside(m, s.tris, p))
      .sort((a, b) => a.volume - b.volume)[0];
    if (home) { for (const t of v.tris) home.tris.push(t); home.volume += v.volume; }
  }
  return outer.map((s) => s.tris.sort((a, b) => a - b));
}

/** The feature that made most of a body's first faces: the earliest feature of the history among its triangles. */
export function makerOf(part, m, tris) {
  let best = Infinity;
  for (const t of tris) {
    const k = m.triFeature ? m.triFeature[t] : -1;
    if (k < 0) continue;
    const i = part.features.findIndex((f) => f.id === m.featIds[k]);
    if (i >= 0 && i < best) best = i;
  }
  return best === Infinity ? null : part.features[best];
}

/** The bodies of the built part, in the body list's ids (the exact build's own; else the separate solids of the mesh). */
export function listBodies(part, regen) {
  const m = regen?.mesh;
  if (!m || !m.indices?.length || !m.triFace) return [];
  if (regen.faceBody && regen.bodies?.length) {
    const by = new Map(regen.bodies.map((b) => [b.id, []]));
    for (let t = 0; t < m.triFace.length; t++) by.get(regen.faceBody[m.triFace[t]])?.push(t);
    return [...by].filter(([, tris]) => tris.length).map(([id, tris]) => ({ id, name: bodyLabel(part, id), tris, ...measure(m, tris) }));
  }
  const out = [], used = new Map(), taken = new Set();
  for (const tris of shells(m)) {
    const meas = measure(m, tris), f = makerOf(part, m, tris);
    let id = null;
    const st = m.triStyle ? m.styles?.[m.triStyle[tris[0]]] : null;
    if (st) id = st.feature + (st.body ? ':' + (st.body + 1) : '');   // a colored import says which of its solids
    else if (f && f.type === 'import' && Array.isArray(f.solids) && f.solids.length) {   // a named import without colors: the solid of the same volume
      const mine = (regen.bodies || []).filter((b) => (b.id === f.id || b.id.startsWith(f.id + ':')) && !taken.has(b.id))
        .sort((a, b) => Math.abs(a.volume - meas.volume) - Math.abs(b.volume - meas.volume));
      if (mine.length) id = mine[0].id;
    }
    if (!id || taken.has(id)) {
      const base = f ? f.id : 'f0';
      let n = used.get(base) || 0;
      do { n++; id = n === 1 ? base : base + ':' + n; } while (taken.has(id));
      used.set(base, n);
    }
    taken.add(id);
    out.push({ id, name: f ? bodyLabel(part, id) : autoBodyLabel(part, id), tris, ...meas });
  }
  return out;
}
