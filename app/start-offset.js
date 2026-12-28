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
import { rayHits } from './hole-far.js';
import { byId } from './sketch.js';

export const START_MODES = ['sketch', 'offset', 'face'];
/** MW.1754: a hole with a start other than its sketch plane (an older PartCraft would drop it and drill at the sketch plane). */
export const usesHoleStart = (part) => part.features.some((f) => f.type === 'hole' && !!f.start);
export const startMoves = (f) => f.start === 'offset' ? Math.abs(f.startOffset || 0) > 0 : f.start === 'face';

/**
 * The sketch's frame moved to the feature's start plane.
 * `how` = { fail, resolvePlane, ctx, run } — run = +1 or -1, the way the feature runs along the sketch normal (extrude: its direction sign;
 * revolve: +1; hole: the way it is drilled).
 * MW.1754: a Hole starts the same way; holeStartBack() below then cuts from the start back to the surface when the start is buried.
 */
export function startFrame(f, frame, how) {
  const { fail, resolvePlane, ctx, run = 1 } = how;
  let off = 0;
  if (f.start === 'offset') off = (Number(f.startOffset) || 0) * run;
  else if (f.start === 'face') {
    if (!f.startFace) fail(t('model.start.face_pick'));
    if (curvedFace(f.startFace, ctx)) fail(t('model.start.face_curved'));
    const tp = resolvePlane(f.startFace, ctx);
    if (Math.abs(V.dot(V.norm(tp.n), frame.n)) < 1 - 1e-9) fail(t('model.start.face_parallel'));
    off = V.dot(V.sub(tp.o, frame.o), frame.n);
  } else return frame;
  if (off === 0) return frame;
  return { ...frame, o: V.add(frame.o, V.mul(frame.n, off)) };
}

/** MW.1754: a reference that names a round face: a sketch place on one, or the side an arc, circle or spline sweeps. */
function curvedFace(ref, ctx) {
  if (ref.kind === 'round') return true;
  if (ref.kind !== 'face' || ref.face !== 'side' || !ref.entity) return false;
  const owner = ctx.part.features.find((g) => g.id === ref.feature);
  const sf = owner && ctx.part.features.find((g) => g.id === owner.sketch);
  const e = sf?.sketch && byId(sf.sketch, ref.entity);
  return !!e && e.type !== 'line';
}

/**
 * MW.1754: how far a hole that starts off its sketch plane must also be cut back toward its mouth, so that no cavity is left shut in under
 * the surface: from each point the nearest way out of the material, looked at over the mouth's circle. 0 where the start is in the open.
 * mesh = the body before the hole { positions, indices }; points = the hole centres in the world, on the start plane; out = the unit vector from the start back
 * toward the mouth (square to the frame's plane); radius = the widest the hole is at its mouth.
 */
export function holeStartBack(mesh, frame, points, out, radius) {
  if (!mesh?.indices?.length) return 0;
  const tri = { vertProperties: mesh.positions, numProp: 3, triVerts: mesh.indices };
  const near = 1e-5 * Math.max(1, ...points.flat().map(Math.abs));   // the mesh points are 32-bit: the face a start lies on is not ahead of it
  const [ex, ey] = V.dot(out, frame.n) > 0 ? [frame.x, frame.y] : [frame.y, frame.x];   // ex, ey, out right handed
  let back = 0;
  for (const o of points) {
    const hits = rayHits(tri, o, ex, ey, out, radius);
    const ahead = (u, v) => hits(u, v).filter(([w]) => w > near).sort((a, b) => a[0] - b[0]);
    // the middle decides: it is under the surface when the first thing met on the way back is a way out, and the hole has
    // material to go into (from an underside drilled away from the part there is nothing to open)
    const drillSide = hits(0, 0).filter(([w]) => w > -near).sort((a, b) => a[0] - b[0])[0], first = ahead(0, 0)[0];
    if (!first?.[1] || !drillSide?.[1]) continue;
    let far = first[0];
    for (let k = 0; k < 64; k++) {
      const a = 2 * Math.PI * (k + 0.5) / 64;
      const exits = ahead(radius * Math.cos(a), radius * Math.sin(a)).filter(([, exit]) => exit).map(([w]) => w);
      if (exits.length) far = Math.max(far, exits.reduce((p, q) => (Math.abs(q - first[0]) < Math.abs(p - first[0]) ? q : p)));   // the same surface, sloped or not
    }
    back = Math.max(back, far);
  }
  return back > 0 ? back + Math.max(0.01, 0.01 * radius) : 0;
}
