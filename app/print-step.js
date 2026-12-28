/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-step.js: the STEP file of the print check, turned as the STL and 3MF are (MW.1603). No DOM.
 * A motion is a column-major 4×4 (as vec.js and brep.js Y_TO_Z) from the part's axes (Y up, mm) to the file's (Z up).
 *
 *   printStepMotions(part, built, { down, bed }) → null (as drawn) | { motion, motions, placed, mapOf, map }
 *       built: the rebuild the file holds (reference and hidden bodies already out: bodies.js exportRegen).
 *       motion: for the whole part; motions: { <body id>: motion } when a body has a way of its own (part.print.bodies).
 *       placed: `built` with its mesh where the file has it, written in the file writers' own form (Y up), so every pass that
 *       looks for a face or a solid "by place" in the written file works on it unchanged.
 *       map(face index) → (point) → the point in the file.
 */
import { downRot } from './asm-print-plate.js';
import { turnedForFile } from './print-orient.js';
import { arrangeBodies, bodyWays } from './print-bodies.js';

/** A 3×3 row-major turn and a shift as a column-major 4×4. */
export const motionOf = (R, t = [0, 0, 0]) => [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, t[0], t[1], t[2], 1];
export const applyMotion = (m) => (p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
/** The turn every PartCraft STEP writer makes when nothing is chosen: (x, y, z) → (x, −z, y). */
export const AS_DRAWN = motionOf([1, 0, 0, 0, 0, -1, 0, 1, 0]);

/** The whole part turned `down` to the bed, then set down on the lowest point of `mesh`: the same numbers as the STL's. */
export function wholeMotion(mesh, down) {
  const R = downRot(down), P = mesh.positions;
  let low = Infinity;
  for (let i = 0; i < P.length; i += 3) { const z = R[6] * P[i] + R[7] * P[i + 1] + R[8] * P[i + 2]; if (z < low) low = z; }
  return motionOf(R, [0, 0, -low]);
}

export function printStepMotions(part, built, { down = null, bed } = {}) {
  const mesh = built?.mesh;
  if (!mesh?.indices?.length) return null;
  const ways = bodyWays(part);
  if (ways && mesh.triFace && built.faceBody && Object.keys(ways).some((id) => built.bodies?.some((b) => b.id === id))) {
    const r = arrangeBodies(mesh, built.faceBody, { ways, partDown: down, bed });
    if (r) {
      const motions = Object.fromEntries(r.groups.map((g) => [g.id, g.motion]));
      const of = (f) => motions[built.faceBody[f] ?? ''] || AS_DRAWN;
      return { motion: null, motions, placed: { ...built, mesh: r.mesh }, map: (f) => applyMotion(of(f)) };
    }
  }
  if (!down) return null;
  const motion = wholeMotion(mesh, down), one = applyMotion(motion);
  return { motion, motions: null, placed: { ...built, mesh: turnedForFile(mesh, down) }, map: () => one };
}
