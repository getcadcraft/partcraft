/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fixtures-deburr.mjs — the parts the Deburr tests use (MW.1783), shared by test-cam-deburr.mjs (Node) and
 * browser-cam-deburr.mjs: the module functions are passed in, so the same code runs on both sides.
 */

/** A square boss 20 × 20 × 8 in the middle of a 60 × 60 × 10 plate. */
export function deburrBoss(P, S) {
  const part = P.newPart('Boss');
  const s1 = S.newSketch(); S.addRect(s1, [0, 0], [60, 60]);
  const f1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s1 });
  const e1 = P.addFeature(part, 'extrude', { sketch: f1.id, op: 'add', end: 'blind', depth: 10 });
  const s2 = S.newSketch(); S.addRect(s2, [20, 20], [40, 40]);
  const f2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: s2 });
  P.addFeature(part, 'extrude', { sketch: f2.id, op: 'add', end: 'blind', depth: 8 });
  return part;
}

/**
 * A block 100 × 60 × 20: a pocket 30 × 30 × 8, two Ø8 holes, a boss 20 × 15 × 8 3 mm from one long edge, the far end sloped 30° from level over 10 mm
 * of its height, and one long top edge rounded r 3 (when the kernel functions B and oc are given).
 */
export function deburrBlock(P, S, B = null, oc = null) {
  const part = P.newPart('Block');
  const sk = (plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
  const poly = (s, pts) => pts.forEach((p, i) => S.addLine(s, p, pts[(i + 1) % pts.length]));
  const f1 = sk({ kind: 'base', name: 'top' }, (s) => S.addRect(s, [0, 0], [100, 60]));
  const e1 = P.addFeature(part, 'extrude', { sketch: f1.id, op: 'add', end: 'blind', depth: 20 });
  // the far end sloped 30° from level: a wedge cut off from the front, over the top 10 mm
  const w = sk({ kind: 'base', name: 'front' }, (s) => poly(s, [[100 - 10 / Math.tan(Math.PI / 6), 20], [100, 10], [110, 10], [110, 20]]));
  P.addFeature(part, 'extrude', { sketch: w.id, op: 'cut', end: 'blind', depth: 60 });
  const top = { kind: 'face', feature: e1.id, face: 'end' };
  const cut = (draw, depth) => { const f = sk(top, draw); P.addFeature(part, 'extrude', { sketch: f.id, op: 'cut', end: 'blind', depth }); };
  cut((s) => S.addRect(s, [10, 15], [40, 45]), 8);
  cut((s) => { S.addCircle(s, [52, 15], 4); S.addCircle(s, [52, 45], 4); }, 10);
  const f4 = sk(top, (s) => S.addRect(s, [62, 42], [82, 57]));
  P.addFeature(part, 'extrude', { sketch: f4.id, op: 'add', end: 'blind', depth: 8 });
  if (B && oc) {
    const rg = B.regenerateBrep(part, oc);
    const long = (z) => rg.edges.find((x) => x.type === 'line' && Math.abs(x.a[1] - 20) < 1e-6 && Math.abs(x.b[1] - 20) < 1e-6 && Math.abs(x.a[2] - z) < 1e-6 && Math.abs(x.b[2] - z) < 1e-6 && Math.abs(x.a[0] - x.b[0]) > 50);
    const e = long(0) || long(-60);
    if (e) P.addFeature(part, 'fillet', { edges: [{ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }], r: 3 });
  }
  return part;
}
