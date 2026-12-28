/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mw1274-part.mjs — the part of the Isolate tests (MW.1274): three bodies, two unused sketches, a reference plane and a folder.
 * `build(P, S, HF)` works in Node and in the page. → { part, ids }
 */
export function build(P, S, HF) {
  const part = P.newPart('Isolate');
  const rect = (x, w) => { const a = S.newSketch(); S.addRect(a, [x, 0], [x + w, 20]); return a; };
  const ids = {};
  for (const [n, x] of [[1, 0], [2, 40], [3, 80]]) {
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: rect(x, 20) });
    const e = P.addFeature(part, 'extrude', { sketch: s.id, depth: 10, ...(n > 1 ? { op: 'new' } : {}) });
    ids['s' + n] = s.id; ids['e' + n] = e.id;
  }
  for (const [k, x] of [['freeA', 0], ['freeB', 60]]) {
    const a = S.newSketch(); S.addRect(a, [x, 30], [x + 20, 50]);
    ids[k] = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a }).id;
  }
  ids.plane = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: 30 }).id;
  HF.group(part, [ids.s3, ids.e3], 'Third');
  return { part, ids };
}
