/* SPDX-License-Identifier: Apache-2.0 */
/**
 * spring-mesh.js — 0.15 MW.677: the mesh kernel's Printed spring (a kind of Printed hardware; the outlines and checks are in spring.js).
 * The outline is joined and cut in 2D, then pushed `thick` up, so the spring is one solid with no inner faces.
 * springSolid(f, { M, T, poly, circle }) → Manifold standing on z = 0, centred on the point.
 */
import { springShape } from './spring.js';

const area = (p) => p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0) / 2;
const ccw = (p) => (area(p) < 0 ? [...p].reverse() : p);

export function springSolid(f, { M, T, poly, circle }) {
  const shape = springShape(f);
  const disc = (r, x = 0, y = 0) => circle(r).map(([u, v]) => [u + x, v + y]);
  const piece = (a) => (Array.isArray(a) ? poly([ccw(a)]) : a.ring ? poly([disc(a.outer), disc(a.inner).reverse()]) : poly([disc(a.r, a.x, a.y)]));
  let cs = T(M.CrossSection.union(shape.add.map(piece)));
  if (shape.clip) cs = T(cs.intersect(piece({ x: 0, y: 0, r: shape.clip })));
  for (const h of shape.holes) cs = T(cs.subtract(piece(h)));
  return T(cs.extrude(f.thick));
}
