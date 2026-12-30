/* SPDX-License-Identifier: Apache-2.0 */
/**
 * adapter-mesh.js — 0.16 MW.1627: the adapter's solid for the mesh kernel (the outlines, rings and rules are in adapter.js).
 * adapterSolid(f, lib) → { m, surfs(at, dir), info } in the hardware feature's own frame (z up from the plane); hardware-mesh.js places it.
 * Faces: the flat ends and ledges; round ends on one axis as true cylinders and cones; the sides of unturned rectangle or same-polygon pairs as
 * planes; otherwise the collars (cylinders or flat sides) and one face for the warped skin, which a STEP file holds as facets.
 */
import * as MF from './meshfaces.js';
import * as V from './vec.js';
import { adapterBuild } from './adapter.js';
import { t } from './i18n.js';

export function adapterSolid(f, { M, T, res, fail }) {
  const made = adapterBuild(f, res);
  if (made.problem) fail(t(made.problem[0], made.problem[1] || {}));
  const m = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: new Float32Array(made.positions), triVerts: new Uint32Array(made.indices) })));
  if (m.status() !== 'NoError' || m.isEmpty()) fail(t('hardware.err.not_solid'));
  return { m, info: { ...made.facts }, surfs: (at, dir) => adapterSurfs(f, made).map((s) => (s.type === 'plane'
    ? MF.plane(`${f.id}.${s.name}`, dir(s.n), at(s.o))   // i18n-ignore: a face name (identifier)
    : s.type === 'cylinder' ? MF.cylinder(`${f.id}.${s.name}`, at(s.o), dir(s.d), s.r)   // i18n-ignore: a face name (identifier)
      : s.type === 'other' ? { ...MF.other(`${f.id}.${s.name}`), hold: true }   // i18n-ignore: a face name (identifier)
        : MF.cone(`${f.id}.${s.name}`, at(s.o), dir(s.d), s.k))) };   // i18n-ignore: a face name (identifier)
}

/** The faces of the piece that have an exact surface, in the feature's frame. */
export function adapterSurfs(f, made) {
  const S = made.shape, out = [];
  const seen = new Set();
  const plane = (name, n, o) => {
    const u = V.norm(n), key = u.map((v) => v.toFixed(6)).join(',') + ':' + V.dot(u, o).toFixed(5);
    if (!seen.has(key)) { seen.add(key); out.push({ type: 'plane', name, n: u, o }); }
  };
  plane('end-a', [0, 0, -1], [0, 0, 0]);   // i18n-ignore: face names (identifiers)
  plane('end-b', [0, 0, 1], [0, 0, S.top]);
  plane('ledge-a', [0, 0, 1], [0, 0, S.inA]);
  plane('ledge-b', [0, 0, 1], [0, 0, S.inB]);
  const round = f.adA === 'circle' && f.adB === 'circle' && !f.adOffX && !f.adOffY && !f.adTurn;
  for (const [levels, side] of [[S.typed, S.inside ? 'bore' : 'skin'], [S.other, S.inside ? 'skin' : 'bore']]) {
    for (let b = 0; b + 1 < levels.length; b++) {
      const p = levels[b], q = levels[b + 1], z0 = p[0][2], z1 = q[0][2];
      if (z1 - z0 < 1e-9) continue;   // a ledge: the flat faces above hold it
      if (round) {
        const r0 = Math.hypot(p[0][0], p[0][1]), r1 = Math.hypot(q[0][0], q[0][1]);
        if (Math.abs(r1 - r0) < 1e-9) { out.push({ type: 'cylinder', name: `${side}${b}`, o: [0, 0, z0], d: [0, 0, 1], r: r0 }); continue; }
        const k = (r1 - r0) / (z1 - z0), za = z0 - r0 / k;
        out.push({ type: 'cone', name: `${side}${b}`, o: [0, 0, za], d: [0, 0, k > 0 ? 1 : -1], k: Math.abs(k) });
      } else if (S.flat) {
        for (let i = 0; i < S.n; i++) plane(`${side}${b}-${i}`, V.cross(V.sub(p[(i + 1) % S.n], p[i]), V.sub(q[i], p[i])), p[i]);
      } else if (p.every((v, i) => Math.hypot(v[0] - q[i][0], v[1] - q[i][1]) < 1e-9)) {   // a collar's side (straight up)
        const e = z1 <= S.zA + 1e-9 ? 'A' : 'B', shape = f['ad' + e], c = e === 'A' ? [0, 0] : [f.adOffX, f.adOffY];
        if (shape === 'circle') {
          let r = 0; for (const v of p) r = Math.max(r, Math.hypot(v[0] - c[0], v[1] - c[1]));
          out.push({ type: 'cylinder', name: `${side}-collar-${e.toLowerCase()}${b}`, o: [c[0], c[1], z0], d: [0, 0, 1], r });
          continue;
        }
        const a = (e === 'B' ? f.adTurn : 0) * Math.PI / 180;
        for (let i = 0; i < S.n; i++) {
          const j = (i + 1) % S.n, n = V.norm(V.cross(V.sub(p[j], p[i]), V.sub(q[i], p[i])));
          // a rounded rectangle has a face for each of its four sides; its corners stay with the skin
          if (shape === 'rounded' && Math.max(Math.abs(n[0] * Math.cos(a) + n[1] * Math.sin(a)), Math.abs(n[1] * Math.cos(a) - n[0] * Math.sin(a))) < 1 - 1e-9) continue;
          plane(`${side}-collar-${e.toLowerCase()}${b}-${i}`, n, p[i]);
        }
      }
    }
  }
  // the warped skin (and any corner above) is one face, not loose facets
  if (!round && !S.flat) out.push({ type: 'other', name: 'skin' });
  return out;
}
