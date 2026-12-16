/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tab-slot-export.js — 0.15 MW.753: the plates of a part's Tab and slot joints, as entries for Export › Flat parts as DXF (DOM-free).
 * The part is one solid on the default kernel, so each joint takes its two plates back out of the finished body (tab-slot-mesh.js).
 * A plate shared by two joints (one base carrying two walls) is written once.
 */
import { tabSlotPlates } from './tab-slot-mesh.js';
import { t } from './i18n.js';

/**
 * The built mesh holds 32-bit positions, and turning a plate into its own axes moves them by their last digit: enough to tip a wall by a
 * millionth, and the flat drawing would call the plate curved. On each axis, values no further apart than that noise become one value
 * (their mean), kept in 64 bits. far = the largest coordinate of the finished body.
 */
export function evened({ positions: P, indices }, far) {
  const out = Float64Array.from(P), tol = 1e-6 + 5e-7 * far, n = out.length / 3;
  for (let q = 0; q < 3; q++) {
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => P[a * 3 + q] - P[b * 3 + q]);
    for (let from = 0; from < n;) {
      let to = from + 1, sum = P[order[from] * 3 + q];
      while (to < n && P[order[to] * 3 + q] - P[order[to - 1] * 3 + q] <= tol) sum += P[order[to++] * 3 + q];
      const mean = +(sum / (to - from)).toFixed(6);
      for (; from < to; from++) out[order[from] * 3 + q] = mean;
    }
  }
  return { positions: out, indices, tilt: 2e-5 };
}

/** The same plate comes out of two joints in the same place: its box and volume in the part's axes say so. */
function signature(mesh, J) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], P = mesh.positions, I = mesh.indices;
  const world = (i) => [0, 1, 2].map((k) => J.o[k] + J.x[k] * P[i * 3] + J.y[k] * P[i * 3 + 1] + J.n[k] * P[i * 3 + 2]);
  let v6 = 0;
  for (let k = 0; k < I.length; k += 3) {
    const [a, b, c] = [world(I[k]), world(I[k + 1]), world(I[k + 2])];
    for (const p of [a, b, c]) for (let q = 0; q < 3; q++) { min[q] = Math.min(min[q], p[q]); max[q] = Math.max(max[q], p[q]); }
    v6 += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return [...min, ...max, v6 / 6].map((x) => Math.round(x * 100)).join(',');
}

/** The opposite hand of a part is built and then mirrored (x → −x), so the joint's frame goes over with it (and stays right-handed). */
function mirrored(J) {
  const M3 = (p) => [-p[0], p[1], p[2]], x = M3(J.x), n = M3(J.n);
  return { o: M3(J.o), x, y: [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]], n };
}

/** → [{ name, count: 1, build: { mesh: evened(mesh, far) }, material }] for every plate of every joint that built. regen = the finished build. */
export function plateEntries(M, part, regen) {
  const out = [], seen = new Set();
  for (const f of part.features) {
    if (f.type !== 'tabslot') continue;
    const r = regen.results.get(f.id);
    if (r?.status !== 'ok' || !r.info?.joint) continue;
    const info = part.mirrored ? { ...r.info, joint: mirrored(r.info.joint), ...(r.info.py ? { py: -r.info.py } : {}) } : r.info;
    const plates = tabSlotPlates(M, regen.mesh, info);
    let far = 0;
    for (const v of regen.mesh.positions) far = Math.max(far, Math.abs(v));
    for (const [key, mesh] of [['tabslot.plate_a', plates.a], ['tabslot.plate_b', plates.b]]) {
      if (!mesh) continue;
      const sig = signature(mesh, info.joint);
      if (seen.has(sig)) continue;
      seen.add(sig);
      out.push({ name: t(key, { name: f.name }), count: 1, build: { mesh: evened(mesh, far) }, material: part.material?.name || '' });
    }
  }
  return out;
}
