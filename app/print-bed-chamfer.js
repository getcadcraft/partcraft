/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here: the caller says them from the `why` code. */
/**
 * print-bed-chamfer.js: the edges of the face that lies on the print bed, for a small chamfer against the first layer spreading
 * out (the elephant's foot). DOM-free.
 *
 *   bedEdges(build, features, { skip }) → { edges: [indices into build.edges], left, why }
 *     build     a named build ({ mesh: { positions, indices, triFace }, faces, edges, exact? }), model Y up: it prints as
 *               the print check sends it, so the bed is the lowest plane of the model
 *     features  the part's features, to know which faces a chamfer, a fillet or an edge profile made, and which a mesh body
 *     skip      triangle indices that are not printed (reference bodies)
 *     left      edges of the bed face the Chamfer step cannot take
 *     why       null when there are edges; 'nobed' (nothing lies flat on the bed), 'mesh' (the bed face belongs to an imported
 *               mesh body), 'eased' (those edges are already chamfered or rounded), 'noedges' (none that a chamfer can take)
 *
 * Every edge of the bed face counts, the mouths of holes through it too: at the lowest plane the material always rises from
 * the face, so each of them is convex, and a hole's mouth closes up with the first layer like the outline grows.
 */
import { faceEdges } from './face-edges.js';

const EASED = new Set(['chamfer', 'fillet', 'edgeprofile']);

export function bedEdges(build, features = [], { skip = null } = {}) {
  const none = (why, left = 0) => ({ edges: [], left, why });
  const m = build?.mesh, P = m?.positions, I = m?.indices, tf = m?.triFace;
  if (!P || !I?.length || !tf || !build.faces || !build.edges) return none('nobed');
  const out = skip ? new Set(skip) : null, nt = I.length / 3;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < nt; t++) if (!out?.has(t)) for (let k = 0; k < 3; k++) {
    const v = I[t * 3 + k];
    for (let a = 0; a < 3; a++) { const x = P[v * 3 + a]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; }
  }
  const y0 = lo[1], tol = Math.max(1e-3, 1e-6 * Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1));
  const low = (y) => Math.abs(y - y0) <= tol;
  const bed = new Set();
  for (let t = 0; t < nt; t++) {
    if (out?.has(t) || tf[t] < 0) continue;
    const [a, b, c] = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
    if (!low(P[a * 3 + 1]) || !low(P[b * 3 + 1]) || !low(P[c * 3 + 1])) continue;
    const ux = P[b * 3] - P[a * 3], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const uy = P[b * 3 + 1] - P[a * 3 + 1], vy = P[c * 3 + 1] - P[a * 3 + 1];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n);
    if (l && n[1] / l < -0.999) bed.add(tf[t]);
  }
  if (!bed.size) return none('nobed');
  const owner = (name) => features.find((f) => f.id === String(name).split(/[.:]/)[0]);
  const meshBody = (f) => !!f && ((f.type === 'import' && !!f.mesh) || f.type === 'generated');
  if ([...bed].every((fi) => meshBody(owner(build.faces[fi]?.name)))) return none('mesh');
  const bedNames = new Set([...bed].map((fi) => build.faces[fi]?.name));
  const edges = new Set();
  let left = 0, eased = 0;
  for (const fi of bed) {
    const name = build.faces[fi]?.name;
    const r = faceEdges(build, fi);
    left += r.left;
    for (const i of r.edges) {
      const e = build.edges[i], other = e.faces[0] === name ? e.faces[1] : e.faces[0];
      if (bedNames.has(other) || !low(e.a[1]) || !low(e.b[1]) || !low(e.at[1])) continue;
      if (EASED.has(owner(other)?.type)) { eased++; continue; }
      edges.add(i);
    }
  }
  if (!edges.size) return none(eased ? 'eased' : 'noedges', left);
  return { edges: [...edges], left, why: null };
}

/** The chamfer sizes the button takes, mm: 0.1 to 2; null when it is not that. */
export function bedChamferSize(v) {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0.1 && n <= 2 ? Math.round(n * 1000) / 1000 : null;
}
