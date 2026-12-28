/* SPDX-License-Identifier: Apache-2.0 */
/**
 * emboss-free-mesh.js — MW.944: the Emboss tool for a free-form face, on the mesh kernel. The pattern is a slab in its own plane, cut fine
 * (refineToLength), then every vertex is carried onto the face by the geodesic map (emboss-free.js) and moved along the face's normal.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { turn } from './emboss-round.js';
import { faceSurface, nearestSpot, lineSpot, geodesicMap, mapStretch, mapOverlaps } from './emboss-free.js';
import { t } from './i18n.js';

export const FREE_STRETCH_LIMIT = 50;   // %: past this the letters are no longer the letters drawn

export function freeTool(env) {
  const { f, ref, i, frame, fail, raised, I, vert, tris, M, T, loops, ox, oy, area } = env;
  const ids = new Map(), verts = [];
  const local = tris.map((ti) => [0, 1, 2].map((k) => {
    const g = I[ti * 3 + k];
    let l = ids.get(g);
    if (l === undefined) { l = verts.length; ids.set(g, l); verts.push(vert(ti, k)); }
    return l;
  }));
  const S = faceSurface(verts, local);
  if (!S.T.length) fail(t('emboss.err.face_gone', { face: ref.name }));
  // the point the pattern is laid from: the picked point, else the face under the sketch's middle
  let spot = null;
  if (Array.isArray(f.spot)) { const q = nearestSpot(S, f.spot); if (q.dist <= 0.05 * S.size + f.depth) spot = q; }
  const picked = !!spot;
  if (!spot) spot = lineSpot(S, V.toWorld(frame, ox, oy), frame.n);
  const map = geodesicMap(S, spot);
  const lp = loops.map((l) => l.map(([x, y]) => { const p = turn(x - ox, y - oy, f.angle || 0); return [p[0], p[1] + (f.shift || 0)]; }));
  let ua = Infinity, ub = -Infinity, va = Infinity, vb = -Infinity;
  for (const l of lp) for (const [x, y] of l) { ua = Math.min(ua, x); ub = Math.max(ub, x); va = Math.min(va, y); vb = Math.max(vb, y); }
  const w = ub - ua, h = vb - va;
  // fine enough to follow the face's facets and the pattern's small strokes, without more triangles than a part can carry
  const chord = Math.max(Math.min(0.6, S.edge, Math.min(w, h) / 8), Math.sqrt(w * h / 12000), 0.02);
  const eps = Math.min(0.5 * f.depth, 0.06 + 0.02 * f.depth);
  const zlo = raised ? -eps : -f.depth, zhi = raised ? f.depth : eps;
  let m0 = T(T(new M.CrossSection(lp, 'EvenOdd')).extrude(zhi - zlo));
  m0 = T(T(m0.translate([0, 0, zlo])).refineToLength(chord));
  // the outline sampled about every chord, and a grid inside it: where the face is checked and the stretch measured
  const rim = [];
  for (const l of lp) for (let j = 0; j < l.length; j++) {
    const a = l[j], b = l[(j + 1) % l.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(chord, (w + h) / 600)));
    for (let k = 0; k < n; k++) rim.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  const hint = env.turned ? ' ' + t('emboss.err.turn_hint') : '';   // MW.1510: a turned wall can be cut off at its edges: say so
  if (rim.some(([u, v]) => !map.on(u, v))) fail(t(env.turned ? 'emboss.err.turn_off' : 'emboss.err.free_off', { face: ref.name }));
  const stretch = mapStretch(map, rim, Math.max(chord, S.edge / 2));
  if (stretch.folded) fail(t('emboss.err.free_fold', { face: ref.name }) + hint);
  if (mapOverlaps(map, rim, Math.max(chord, (w + h) / 600))) fail(t('emboss.err.free_fold', { face: ref.name }) + hint);
  if (stretch.pct > FREE_STRETCH_LIMIT) fail(t('emboss.err.free_stretch', { face: ref.name, stretch: String(+stretch.pct.toFixed(1)) }) + hint);
  const { m, oid, surfs } = carried(env, m0, map.at, zlo, zhi);
  return { m, oid, faceHint: surfs.length, op: raised ? 'add' : 'cut', surfs,
    info: { face: ref.name, method: 'free', area, expected: null, stretch: +stretch.pct.toFixed(2), width: w, height: h, picked, at: spot.p.map((x) => +x.toFixed(6)), facets: m.numTri() } };
}

/** The flat slab m0 carried onto a face by at(u, v, h), with its named faces (the top or floor, the walls, the buried side). */
export function carried(env, m0, at0, zlo, zhi) {
  const { f, ref, i, fail, raised, M, T } = env;
  // carry every corner onto the face; each triangle says which named face it is on (manifold's faceID): 0 the top (or floor), 1 a wall, 2 the buried side
  const g = m0.getMesh(), np = g.numProp, nv = g.vertProperties.length / np, pos = new Float32Array(nv * 3), Z = new Float64Array(nv);
  for (let v = 0; v < nv; v++) {
    const q = at0(g.vertProperties[v * np], g.vertProperties[v * np + 1], g.vertProperties[v * np + 2]);
    if (!q) fail(t('emboss.err.free_off', { face: ref.name }));
    pos.set(q, v * 3); Z[v] = g.vertProperties[v * np + 2];
  }
  const triVerts = Uint32Array.from(g.triVerts), faceID = new Uint32Array(triVerts.length / 3), band = 1e-4 * (zhi - zlo);
  for (let k = 0; k < faceID.length; k++) {
    const z = [0, 1, 2].map((c) => Z[triVerts[k * 3 + c]]), at = (w) => z.every((x) => Math.abs(x - w) <= band);
    faceID[k] = at(raised ? zhi : zlo) ? 0 : at(raised ? zlo : zhi) ? 2 : 1;
  }
  const oid = M.Manifold.reserveIDs(1);
  let m;
  try { m = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: pos, triVerts, faceID, runIndex: new Uint32Array([0, triVerts.length]), runOriginalID: new Uint32Array([oid]) }))); } catch { fail(t('emboss.err.not_solid')); }
  if (m.isEmpty() || m.status() !== 'NoError' || !(m.volume() > 0)) fail(t('emboss.err.not_solid'));
  const nm = `${f.id}.${raised ? 'top' : 'floor'}:${i}`;
  const surfs = [MF.other(nm), MF.other(`${f.id}.wall:${i}`), MF.other(`${f.id}.base:${i}`)];   // i18n-ignore: mesh face-group identifiers, not shown
  return { m, oid, surfs };
}
