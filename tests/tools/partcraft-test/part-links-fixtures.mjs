/* SPDX-License-Identifier: Apache-2.0 */
/** part-links-fixtures.mjs: the source file of the linked-bodies tests: a 60 × 40 × 20 block with a hole, and a cylinder beside it. */
export async function sources(DEV) {
  const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
  const top = { kind: 'base', name: 'top' };
  /** `d` the hole, `dx` how far it sits from the middle, `rod` the cylinder beside the block. */
  function block({ d = 10, dx = 0, rod = true, name = 'block' } = {}) {
    const part = P.newPart(name);
    const sk = S.newSketch(); S.addRect(sk, [-30, -20], [30, 20]);
    S.addCircle(sk, [dx, 0], d / 2);
    const s = P.addFeature(part, 'sketch', { plane: top, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
    if (rod) {
      const c = S.newSketch(); S.addCircle(c, [50, 0], 7.5);
      const cs = P.addFeature(part, 'sketch', { plane: top, sketch: c });
      P.addFeature(part, 'extrude', { sketch: cs.id, depth: 30 });
    }
    return part;
  }
  /** A layout with no solid: sketch Outline (w × 80 with its sizes, a circle in the middle), plane Shelf 40 up, sketch Post on it.
   *  `hole` false: the circle is gone; `extra`: a second circle. The same calls give the same ids. */
  function layout({ w = 120, post = 25, hole = true, extra = false } = {}) {
    const part = P.newPart('layout');
    const sk = S.newSketch();
    S.addRect(sk, [-w / 2, -40], [w / 2, 40]);
    const pts = sk.entities.filter((e) => e.type === 'point'), at = (x, y) => pts.find((p) => Math.abs(p.x - x) < 1e-9 && Math.abs(p.y - y) < 1e-9).id;
    S.addConstraint(sk, 'hdistance', [at(-w / 2, -40), at(w / 2, -40)], w);
    S.addConstraint(sk, 'vdistance', [at(-w / 2, -40), at(-w / 2, 40)], 80);
    const c = S.addCircle(sk, [0, 0], 15);
    if (extra) S.addCircle(sk, [40, 0], 5);
    if (!hole) { const gone = new Set([c.id ?? c, (c.c ?? null)]); sk.entities = sk.entities.filter((e) => !gone.has(e.id)); }
    const o = P.addFeature(part, 'sketch', { name: 'Outline', plane: top, sketch: sk });
    const shelf = P.addFeature(part, 'plane', { name: 'Shelf', mode: 'offset', planes: [top], d: 40 });
    const ps = S.newSketch(); S.addCircle(ps, [post, 0], 6);
    P.addFeature(part, 'sketch', { name: 'Post', plane: { kind: 'ref', feature: shelf.id }, sketch: ps });
    return part;
  }
  /** MW.1489: a layout with no solid of five things: sketch Profile (a 20 x 20 square, the block Pin placed twice inside it, two
   *  loose points on a line at x = `ax`), sketch Words (text in a font file kept in the part, when `font` = { entry, font, TF }),
   *  plane Shelf 40 up, axis Turn through the two points, point Spot at (`px`, 5, 25). `r` the radius of the circle in Pin. */
  async function datum({ ax = 0, px = 40, r = 3, axisOn = true, spot = true, font = null } = {}) {
    const BL = await import(DEV + 'sketch-block.js'), T = font ? await import(DEV + 'text-font-file.js') : null;
    const part = P.newPart('datum');
    const sk = S.newSketch();
    S.addRect(sk, [10, 0], [30, 20]);
    const c = S.addCircle(sk, [15, 10], r);
    const blocks = [];
    const made = BL.makeBlock(sk, blocks, [c.id ?? c], 'Pin', [15, 10], S.removeEntities);
    BL.insertBlock(sk, blocks, made.block.id, [25, 10]);
    const pt = (x, y) => { const id = 'p' + sk.seq++; sk.entities.push({ id, type: 'point', x, y }); return id; };
    const a0 = pt(ax, 0), a1 = pt(ax, 30);
    part.sketchBlocks = blocks;
    const o = P.addFeature(part, 'sketch', { name: 'Profile', plane: top, sketch: sk });
    if (font) {
      const ws = S.newSketch();
      font.TF.addText(ws, { text: 'Up', size: 10, x: 0, y: 40, ...font.fields }, font.font);
      T.keepFontFile(part, font.entry);
      P.addFeature(part, 'sketch', { name: 'Words', plane: top, sketch: ws });
    }
    P.addFeature(part, 'plane', { name: 'Shelf', mode: 'offset', planes: [top], d: 40 });
    if (axisOn) P.addFeature(part, 'axis', { name: 'Turn', mode: '2pt', points: [{ kind: 'sketch', sketch: o.id, entity: a0 }, { kind: 'sketch', sketch: o.id, entity: a1 }] });
    if (spot) P.addFeature(part, 'point', { name: 'Spot', mode: 'xyz', p: [px, 5, 25] });
    return part;
  }
  /** MW.1508: a vase turned about the upright axis, its wall one spline through `neck` half way up. */
  function vase({ neck = 10 } = {}) {
    const part = P.newPart('vase'), sk = S.newSketch();
    const a = S.addPoint(sk, 15, 0), b = S.addPoint(sk, 12, 45);
    const o = S.addPoint(sk, 0, 0), h = S.addPoint(sk, 0, 45);
    S.addLine(sk, o, a); S.addSpline(sk, [a, [neck, 15], [20, 30], b]); S.addLine(sk, b, h); S.addLine(sk, h, o);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'revolve', { sketch: s.id, axis: { kind: 'world', axis: 'y' }, angle: 360 });
    return part;
  }
  /** MW.1508: a flange 80 x 50 x 8 with a slot `len` long and 10 wide, a sketch Marks with one arc (`arc` false: gone), and a handle
   *  whose two long sides are splines (the body beside it). */
  function bracket({ len = 30, arc = true } = {}) {
    const part = P.newPart('bracket');
    const sk = S.newSketch(); S.addRect(sk, [-40, -25], [40, 25]);
    const s = P.addFeature(part, 'sketch', { plane: top, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 8 });
    const sl = S.newSketch(), x = len / 2 - 5;
    const p = S.addPoint(sl, -x, -5), q = S.addPoint(sl, x, -5), r = S.addPoint(sl, x, 5), u = S.addPoint(sl, -x, 5);
    const cr = S.addPoint(sl, x, 0), cl = S.addPoint(sl, -x, 0);
    S.addLine(sl, p, q); S.addArc(sl, cr, q, r); S.addLine(sl, r, u); S.addArc(sl, cl, u, p);
    const ss = P.addFeature(part, 'sketch', { plane: top, sketch: sl });
    P.addFeature(part, 'extrude', { sketch: ss.id, depth: 20, op: 'cut', reverse: true });
    const m = S.newSketch();
    if (arc) S.addArc(m, [25, 12], [31, 12], [19, 12]);
    S.addLine(m, [-30, 15], [-10, 15]);
    P.addFeature(part, 'sketch', { name: 'Marks', plane: top, sketch: m });
    const hs = S.newSketch();
    const a = S.addPoint(hs, -30, 40), b = S.addPoint(hs, 30, 40), c = S.addPoint(hs, 30, 46), d = S.addPoint(hs, -30, 46);
    S.addSpline(hs, [a, [-10, 36], [10, 44], b]); S.addLine(hs, b, c); S.addSpline(hs, [c, [10, 50], [-10, 42], d]); S.addLine(hs, d, a);
    const hh = P.addFeature(part, 'sketch', { plane: top, sketch: hs });
    P.addFeature(part, 'extrude', { sketch: hh.id, depth: 12 });
    return part;
  }
  return { block, layout, datum, vase, bracket };
}
