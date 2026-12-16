/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nut-slot.js — 0.15 MW.741: the slot that feeds a nut into its pocket from a side face (DOM-free).
 *   slotPlan(mesh, face, P0, din, f) → { e, len } (the way to the face and how far it is from the hole's axis) or { err: [message key, values] }
 * The face must run along the hole's axis, and the whole mouth of the slot (as wide as the pocket, as tall as its depth) must lie on it.
 */
import * as V from './vec.js';
import { flatRegion, covers } from './face-rect.js';

export function slotPlan(mesh, face, P0, din, f) {
  if (Math.abs(V.dot(face.n, din)) > 1e-6) return { err: ['nutslot.err.square'] };
  const s = V.dot(V.sub(face.o, P0), face.n), e = s < 0 ? V.mul(face.n, -1) : face.n, len = Math.abs(s);
  if (!(len > f.nutAF / 2)) return { err: ['nutslot.err.near'] };
  const p = V.norm(V.cross(din, e)), sink = f.nutSink || 0, d = f.nutDepth, w = f.nutAF, k = Math.min(0.02, d / 10);
  const pts = [];
  for (const t of [-w / 2 + k, 0, w / 2 - k]) for (const z of [sink + k, sink + d / 2, sink + d - k]) {
    const q = V.sub(V.add(V.add(P0, V.mul(e, len)), V.add(V.mul(p, t), V.mul(din, z))), face.o);
    pts.push([V.dot(q, face.x), V.dot(q, face.y)]);
  }
  const region = flatRegion(mesh, face, pts[4]);
  if (!region || !covers(region, pts)) return { err: ['nutslot.err.reach'] };
  return { e, len };
}
