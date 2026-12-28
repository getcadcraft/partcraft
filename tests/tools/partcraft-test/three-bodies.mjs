/* SPDX-License-Identifier: Apache-2.0 */
/** three-bodies.mjs — MW.1580: a plate, a block on it and a pin on it, each a body (node and browser tests). */
export function threeBodies(P, S) {
  const part = P.newPart('Three');
  const sketch = (plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }).id; };
  const plate = P.addFeature(part, 'extrude', { sketch: sketch({ kind: 'base', name: 'top' }, (sk) => S.addRect(sk, [0, 0], [80, 50])), depth: 5 });
  const on = { kind: 'face', feature: plate.id, face: 'end' };
  P.addFeature(part, 'extrude', { sketch: sketch(on, (sk) => S.addRect(sk, [8, 10], [28, 40])), depth: 15, op: 'new' });
  P.addFeature(part, 'extrude', { sketch: sketch(on, (sk) => S.addCircle(sk, [60, 25], 6)), depth: 25, op: 'new' });
  return part;
}
