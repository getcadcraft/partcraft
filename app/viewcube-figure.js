/* SPDX-License-Identifier: Apache-2.0 */
/**
 * viewcube-figure.js — 0.16 MW.1337: a body of the open part stands in for the view cube (viewcube.js setFigure; DOM-free apart from the
 * words it is given; Node-tested in tools/partcraft-test/test-view-figure.mjs).
 *
 * The part keeps one optional key, `viewCubeBody`: a body id, or WHOLE_PART for a part of one body. Older PartCraft ignores it.
 *
 *   simplifyMesh(mesh, max) → { positions, indices }   at most `max` triangles: the mesh as it is, else its corners gathered on a grid
 *   figureMesh(part, regen, id) → mesh | null          the triangles of that body in the cube's axes (Z up); null = the body is not there
 *   mountViewFigure({ST, cube, status, commitView, t}) → { isOn(id), use(id), back(), sync() }
 */
import { bodyMesh, WHOLE_PART, bodyFeatures } from './bodies.js';
import { toCube } from './viewcube-three.js';
import { FIGURE_MAX } from './viewcube.js';

/** Gather the corners in cells of 1/n of the longest side; triangles that shrink to a line go, doubles (same way round) go. */
function cluster(P, I, lo, size, n) {
  const cell = size / n, at = new Map(), sum = [], vmap = new Map();
  const vert = (v) => {
    let k = vmap.get(v);
    if (k !== undefined) return k;
    const c = [0, 1, 2].map((a) => Math.floor((P[v * 3 + a] - lo[a]) / cell + 0.5)).join(',');
    k = at.get(c);
    if (k === undefined) { k = sum.length; at.set(c, k); sum.push([0, 0, 0, 0]); }
    const s = sum[k];
    s[0] += P[v * 3]; s[1] += P[v * 3 + 1]; s[2] += P[v * 3 + 2]; s[3]++;
    vmap.set(v, k);
    return k;
  };
  const seen = new Set(), indices = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = vert(I[t]), b = vert(I[t + 1]), c = vert(I[t + 2]);
    if (a === b || b === c || a === c) continue;
    const key = a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    indices.push(a, b, c);
  }
  const positions = sum.flatMap((s) => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]);
  return { positions, indices };
}

export function simplifyMesh(mesh, max = FIGURE_MAX) {
  const P = mesh.positions, I = mesh.indices;
  if (I.length / 3 <= max) return { positions: Array.from(P), indices: Array.from(I) };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const v of I) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], P[v * 3 + a]); hi[a] = Math.max(hi[a], P[v * 3 + a]); }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  for (let n = 64; n >= 2; n = Math.floor(n * 0.8)) {
    const out = cluster(P, I, lo, size, n);
    if (out.indices.length / 3 <= max) return out;
  }
  return cluster(P, I, lo, size, 1);
}

/** The body's triangles in this rebuild, or null when it is gone. */
function bodyOf(part, regen, id) {
  const m = regen?.mesh;
  if (!m?.indices?.length) return null;
  if (id === WHOLE_PART) return m;
  if (regen.faceBody) return bodyMesh(regen, id);
  // one solid and no face-to-body table: the named body is the part while the step that made it still builds and nothing removed it
  const made = bodyFeatures(id)[0];
  if (id.includes(':') || part.features.some((f) => f.type === 'removebody' && !f.suppressed && f.bodies?.includes(id))) return null;
  return regen.results?.get(made)?.status === 'ok' ? m : null;
}

export function figureMesh(part, regen, id) {
  const m = id ? bodyOf(part, regen, id) : null;
  if (!m) return null;
  const used = simplifyMesh(m);
  // PartCraft is Y up, the cube Z up (the same turn as viewcube-three.js)
  const positions = used.positions.slice();
  for (let i = 0; i < positions.length; i += 3) { const p = toCube([positions[i], positions[i + 1], positions[i + 2]], true); positions[i] = p[0]; positions[i + 1] = p[1]; positions[i + 2] = p[2]; }
  return { positions, indices: used.indices };
}

export function mountViewFigure({ ST, cube, status, commitView, t }) {
  let seen = { part: null, regen: null, id: null }, told = null;   // told: the {part, id} already said to be gone
  function sync() {
    const part = ST.part, regen = ST.regen, id = ST.mode === 'assembly' ? null : part?.viewCubeBody || null;
    if (part === seen.part && regen === seen.regen && id === seen.id) return;
    if (id && !regen) return;   // still building: keep what shows until the rebuild is in
    const mesh = id ? figureMesh(part, regen, id) : null;
    // another document whose rebuild is not in yet: the old rebuild cannot say the body is gone
    if (id && !mesh && seen.part && part !== seen.part && regen === seen.regen) return;
    seen = { part, regen, id };
    if (mesh && cube.setFigure(mesh)) { told = null; return; }
    cube.setFigure(null);
    if (!id || (told?.id === id && told.part === part)) return;
    told = { part, id };
    setTimeout(() => status(t('viewfigure.gone'), true), 0);   // after whatever line the rebuild writes
  }
  return {
    sync,
    isOn: (id) => ST.part?.viewCubeBody === id,
    use(id) {
      if (!figureMesh(ST.part, ST.regen, id)) return;
      commitView(t('viewfigure.undo.use'), () => { ST.part.viewCubeBody = id; });
      seen.id = undefined; sync();
      status(t('viewfigure.used'));
    },
    back() {
      if (!ST.part?.viewCubeBody) return;
      commitView(t('viewfigure.undo.back'), () => { delete ST.part.viewCubeBody; });
      seen.id = undefined; sync();
      status(t('viewfigure.back.done'));
    },
  };
}
