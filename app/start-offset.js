/* SPDX-License-Identifier: Apache-2.0 */
/**
 * start-offset.js — 0.13 MW.6: where an Extrude, Cut or Revolve starts. From the sketch plane (the default, nothing stored), an
 * offset distance from it, or (extrude and cut) from a flat face or plane.
 *
 *   f.start        absent = the sketch plane · 'offset' · 'face'
 *   f.startOffset  mm. Extrude and cut: positive runs the way the feature runs (a cut runs into the body, Reverse flips it).
 *                  Revolve: positive is along the sketch's normal.
 *   f.startFace    a PlaneRef (design-features.js) for start 'face'; the plane must be parallel to the sketch.
 *
 * The feature then behaves exactly as if its sketch sat on the start plane: startFrame() returns the sketch's frame moved there,
 * and the three builders (kernel.js mesh, krn-build.js exact, brep.js + brep-design.js developer path) use that frame for everything
 * after it. So every end condition (blind, mid-plane, through all, up to, offset, vertex, next, two directions, taper) is measured from
 * the start, and the faces it names ('start', the sides) are where the material really begins. DOM-free.
 */
import * as V from './vec.js';
import { t } from './i18n.js';

export const START_MODES = ['sketch', 'offset', 'face'];
export const startMoves = (f) => f.start === 'offset' ? Math.abs(f.startOffset || 0) > 0 : f.start === 'face';

/**
 * The sketch's frame moved to the feature's start plane.
 * `how` = { fail, resolvePlane, ctx, run } — run = +1 or -1, the way the feature runs along the sketch normal (extrude: its direction sign;
 * revolve: +1).
 */
export function startFrame(f, frame, how) {
  const { fail, resolvePlane, ctx, run = 1 } = how;
  let off = 0;
  if (f.start === 'offset') off = (Number(f.startOffset) || 0) * run;
  else if (f.start === 'face') {
    if (!f.startFace) fail(t('model.start.face_pick'));
    const tp = resolvePlane(f.startFace, ctx);
    if (Math.abs(V.dot(V.norm(tp.n), frame.n)) < 1 - 1e-9) fail(t('model.start.face_parallel'));
    off = V.dot(V.sub(tp.o, frame.o), frame.n);
  } else return frame;
  if (off === 0) return frame;
  return { ...frame, o: V.add(frame.o, V.mul(frame.n, off)) };
}
