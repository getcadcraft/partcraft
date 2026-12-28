/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-foldmap.js — MW.1676: the one map from the unrolled strip of a sheet metal bend onto the folded part, and its inverse
 * (DOM-free, no words). A shape pressed across a bend is built flat and every vertex is carried through here.
 *
 * Strip coordinates: x along the bend (the bend section's own s), y across it (the flat distance: 0 where the bend starts, ba where
 * it ends; below 0 on the parent wall, above ba on the leg), z out of the sheet as on a wall (0 the back face, th the raised face).
 * `inside` = the shape rises toward the side the bend turns to. The section frame is sheet-mesh.js's: origin o, e along the bend,
 * u out from the edge, v toward the side the bend turns to; the bend's axis at (u, v) = (0, r3). The round is faceted like the
 * bend in the solid (nseg chords), so a point between two facet corners is taken along the chord.
 */
const add3 = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** (y, m) → (u, v): m is the depth from the inner face into the metal. */
export function foldSection({ r3, theta, nseg, ba }, y, m) {
  if (y <= 0) return [y, -m];
  if (y >= ba) {
    const d = y - ba, c = Math.cos(theta), s = Math.sin(theta);
    return [r3 * s + d * c + m * s, r3 * (1 - c) + d * s - m * c];
  }
  const q = (y / ba) * nseg, k = Math.min(nseg - 1, Math.floor(q)), f = q - k, a0 = theta * k / nseg, a1 = theta * (k + 1) / nseg, rho = r3 + m;
  return [rho * (Math.sin(a0) * (1 - f) + Math.sin(a1) * f), r3 - rho * (Math.cos(a0) * (1 - f) + Math.cos(a1) * f)];
}

/** A strip point → the point on the folded part. `bend` is the sheet state's bend piece ({ sec, r3, theta, nseg, ba }). */
export function foldMap(bend, [x, y, z], th, inside) {
  const [u, v] = foldSection(bend, y, inside ? th - z : z), { o, e, u: U, v: W } = bend.sec;
  return add3(add3(add3(o, e, x), U, u), W, v);
}

/** The strip point of a point on (or near) the folded part. */
export function unfoldMap(bend, p, th, inside) {
  const { o, e, u: U, v: W } = bend.sec, { r3, theta, nseg, ba } = bend;
  const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], x = dot3(d, e), u = dot3(d, U), v = dot3(d, W);
  const c = Math.cos(theta), s = Math.sin(theta), du = u - r3 * s, dv = v - r3 * (1 - c);
  const onLeg = du * c + dv * s;
  let y, m;
  if (u <= 0 && !(onLeg > 0 && theta > Math.PI / 2 && v > r3)) { y = u; m = -v; } else if (onLeg >= -1e-12) { y = ba + onLeg; m = du * s - dv * c; } else {
    const w = [u, r3 - v], cross = (a) => w[0] * Math.cos(a) - w[1] * Math.sin(a);
    const psi = Math.atan2(w[0], w[1]), k = Math.max(0, Math.min(nseg - 1, Math.floor(psi / theta * nseg + 1e-12)));
    const a0 = theta * k / nseg, a1 = theta * (k + 1) / nseg, f = cross(a0) / (cross(a0) - cross(a1));
    const lx = Math.sin(a0) * (1 - f) + Math.sin(a1) * f, ly = Math.cos(a0) * (1 - f) + Math.cos(a1) * f;
    y = (k + f) / nseg * ba; m = Math.hypot(w[0], w[1]) / Math.hypot(lx, ly) - r3;
  }
  return [x, y, inside ? th - m : m];
}

/**
 * A closed tool (a manifold in strip coordinates, apart from x which the caller maps with `alongOf`) carried onto the folded part:
 * its long edges are divided first, so it follows the curve, then every vertex goes through foldMap. (One warp of one mesh: the tool
 * stays closed.) The caller sees to it that (x', y, z) → world keeps handedness.
 */
export function foldTool(M, T, tool, bend, th, inside, alongOf) {
  const { nseg, ba } = bend, fine = Math.min(Math.max(2 * ba / nseg, 0.2 * th), 0.75 * th);
  return T(T(tool.refineToLength(fine)).warp((v) => { const q = foldMap(bend, [alongOf(v[0]), v[1], v[2]], th, inside); v[0] = q[0]; v[1] = q[1]; v[2] = q[2]; }));
}
