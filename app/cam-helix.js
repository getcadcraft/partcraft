/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-helix.js — a helix as helical arcs on a toolpath (MW.1752). A leaf module: it only reads cam-offset.js and writes into the
 * Path it is given (cam-paths.js), so a post sees ordinary G2/G3 moves with Z, or short lines where it has no helical arcs.
 */
import * as O from './cam-offset.js';

const TAU = 2 * Math.PI;

/**
 * The feed of the tool's centre for a wanted feed at the cutting edge. rho = the radius of the centre's circle, cutterR the
 * cutter's radius, inside = the edge works outward (a bore) rather than inward (a boss).
 */
export function feedAtCentre(edgeFeed, rho, cutterR, inside = true) {
  const contact = inside ? rho + cutterR : rho - cutterR;
  return contact > 1e-6 && rho > 1e-9 ? (edgeFeed * rho) / contact : edgeFeed;
}

/**
 * One circle or helix about c at radius r, from angle a0 (where the tool already is) going `turns` turns, counter-clockwise when
 * ccw, while Z goes evenly from z0 to z1. → the angle it ends at.
 */
export function helix(P, { c, r, z0, z1, turns = 1, ccw = true, f, a0 = 0 }) {
  if (!(turns > 1e-9) || !(r > 1e-9)) return a0;
  const n = Math.max(1, Math.ceil(turns - 1e-9)), dir = ccw ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const u0 = i, u1 = Math.min(turns, i + 1);
    const arc = O.arc(c, r, a0 + dir * TAU * u0, dir * TAU * (u1 - u0));
    P.prim(arc, z0 + ((z1 - z0) * u0) / turns, z0 + ((z1 - z0) * u1) / turns, f);
  }
  return a0 + dir * TAU * turns;
}

/** The point of the circle about c at radius r and angle a. */
export const onCircle = (c, r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
