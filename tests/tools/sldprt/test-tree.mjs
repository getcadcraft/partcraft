#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-tree.mjs — the feature tree and sketches of an opened .sldprt (lib/sldprt/sketch.js, partcraft history-imported.js).
 * Part 1 uses records made up here, laid out as NOTES-sketch.md says. Part 2 runs only where the real files are on this
 * machine (testfiles/sldprt-mit/, from public repositories under the MIT license, never committed: see SOURCES.md there).
 *   node tools/sldprt/test-tree.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSketches, unreadKinds } from '../../lib/sldprt/sketch.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const SAMPLES = path.join(REPO, '../testfiles/sldprt-mit');
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) pass++; else { fail++; console.log('  FAIL ' + what); } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

const H = await import(DEV + 'history-imported.js');
const S = await import(DEV + 'sketch.js');
const P = await import(DEV + 'part.js');
const V = await import(DEV + 'vec.js');
const SW = await import(DEV + 'sldprt-part.js');

// ---- made-up stream --------------------------------------------------------------------------------------------------
const bytes = [];
const u16 = (...v) => v.forEach((x) => bytes.push(x & 255, (x >> 8) & 255));
const f64 = (...v) => v.forEach((x) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, x, true); bytes.push(...b); });
const name = (s) => { bytes.push(0xff, 0xfe, 0xff, s.length); for (const c of s) u16(c.charCodeAt(0)); };
const head = (newer) => { f64(1); if (newer) f64(0); };
const point = (x, y, newer = true) => { head(newer); u16(0x1e); f64(x / 1000, y / 1000); u16(0, 0); };
const curve = (a, b, sense, center, solid = 1) => { head(true); u16(a, b, solid, 0); f64(-1); u16(sense, 0, center, 0); };

name('Sketch1');
point(0, 0); point(20, 0); point(20, 10, false); point(0, 10); point(10, 5); point(13, 5);
curve(0, 1, 0, 0); curve(1, 2, 0, 0); curve(2, 3, 0, 0); curve(3, 0, 0, 0); curve(5, 5, 1, 4);
curve(0, 2, 0, 0, 0);                        // a construction line
curve(0, 40, 0, 0, 0);                       // construction ending on a point the sketch does not hold: left out quietly
f64(1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, -0.025, 1);   // the plane 25 mm up, seen from above
name('Sketch2');
point(0, 0); curve(0, 7, 0, 0);
name('Boss-Extrude1');
const made = readSketches(new Uint8Array(bytes), ['Sketch1', 'Sketch2', 'Boss-Extrude1'], ['Sketch1', 'Sketch2']);
ok(made.length === 2, 'two sketches found by name');
const one = made[0];
ok(one.curves.filter((c) => c.kind === 'line').length === 5 && one.curves.filter((c) => c.construction).length === 1, 'four lines and one construction line');
ok(one.curves.some((c) => c.kind === 'circle' && near(c.r, 3) && near(c.c[0], 10) && near(c.c[1], 5)), 'the circle has radius 3 at (10, 5)');
ok(near(one.frame.n[1], 1) && near(one.frame.y[2], -1) && near(one.frame.o[1], 25), 'the plane faces up, 25 mm up');
ok(made[1].curves.length === 0 && made[1].unread > 0, 'a sketch with a curve that ends nowhere is not read at all');
ok(unreadKinds(new TextEncoder().encode('..sgSplineHandle..')).join() === 'spline', 'a kind not read is named');
ok(readSketches(new Uint8Array(40).fill(255), ['A'], ['A']).length === 0, 'junk gives nothing');

const feats = [{ name: 'Sketch1', type: 'Sketch', dims: [{ name: 'D1', value: '20' }] }, { name: 'Sketch2', type: 'Sketch', dims: [] }, { name: 'Boss-Extrude1', type: 'Boss-Extrude', dims: [{ name: 'D1', value: '5' }] }];
const hist = H.fromSldprt(feats, { sketches: made });
ok(hist.imported.steps.map((s) => s.name).join() === 'Sketch1,Sketch2,Boss-Extrude1', 'the steps are the file\'s names in order');
ok(hist.imported.steps[0].sketch === 0 && hist.imported.steps[1].sketch === null && hist.imported.sketches.length === 1, 'only the read sketch is kept');
ok(hist.rows.length === 2 && hist.rows[0].read && !hist.rows[1].read && hist.rows[0].lines === 5 && hist.rows[0].circles === 1, 'the report rows');
const sk0 = hist.imported.sketches[0];
ok(sk0.plane.kind === 'fixed' && near(sk0.plane.o[1], 25) && near(sk0.plane.n[1], 1), 'an offset plane is kept fixed');
const b = S.bounds(sk0.sketch);
ok(near(b.x1 - b.x0, 20) && near(b.y1 - b.y0, 10), 'the rectangle measures 20 x 10');
ok(H.planeFor({ o: [0, 0, 0], n: [0, 0, 1] }).name === 'front' && H.planeFor({ o: [0, 0, 0], n: [0, 1, 0] }).name === 'top' && H.planeFor({ o: [0, 0, 0], n: [-1, 0, 0] }).kind === 'fixed', 'planes');
const part = P.newPart();
part.imported = hist.imported;
const back = P.readPart(P.toJSON(part));
ok(JSON.stringify(back.imported) === JSON.stringify(P.readPart(P.toJSON(back)).imported) && back.imported.sketches[0].sketch.entities.length === sk0.sketch.entities.length, 'the history travels with the part file');
ok(H.readImported({ from: 'sldprt', steps: [{ name: 'x', sketch: 9 }], sketches: [{ plane: { kind: 'fixed', o: [0], n: [] }, sketch: {} }] }).steps[0].sketch === null, 'a damaged history is cleaned');
ok(H.readImported({ steps: 'no' }) === null, 'no history');

// a trimmed edge written as a B-spline: a curve record with code 54, then u32 K, the knots, u32 n, the poles
const u32 = (x) => u16(x & 65535, x >>> 16);
const bspline = (a, b, knots, poles) => { curve(a, b, 54, 0); u32(knots.length); f64(...knots); u32(poles.length); for (const [x, y] of poles) f64(x / 1000, y / 1000, 0); };
bytes.length = 0;
name('Sketch1');
point(0, 0); point(10, 0); point(10, 0); point(0, 0);
bspline(0, 1, [0, 0, 0, 0, 1, 1, 1, 1], [[0, 0], [2, 4], [8, 4], [10, 0]]);
bspline(2, 3, [0, 0, 1, 1], [[10, 0], [0, 0]]);
curve(0, 1, 62, 0, 0);                       // the whole curve it was cut from: not drawn
name('Sketch2');
point(0, 0); point(10, 0);
bspline(0, 1, [0, 0, 1, 1], [[0, 0], [9, 0]]);   // ends nowhere near its second point
name('End');
const bs = readSketches(new Uint8Array(bytes), ['Sketch1', 'Sketch2', 'End'], ['Sketch1', 'Sketch2']);
ok(bs[0].curves.map((c) => c.kind).join() === 'spline,line' && bs[0].curves[0].deg === 3 && near(bs[0].curves[0].poles[1][1], 4) && !bs[0].splinesLeft, 'a spline and a straight edge');
ok(bs[1].curves.length === 0 && bs[1].unread > 0 && bs[1].splinesLeft === 1, 'a spline whose ends are not its points is not read');
const drawn = H.fromSldprt([{ name: 'Sketch1', type: 'Sketch', dims: [] }], { sketches: bs });
ok(drawn.rows[0].splines === 1 && drawn.imported.sketches[0].sketch.entities.filter((e) => e.type === 'spline')[0]?.kind === 'control', 'the spline is a control-point spline of the sketch');

// ---- real files ------------------------------------------------------------------------------------------------------
if (!fs.existsSync(SAMPLES)) console.log('  skip real files (testfiles/sldprt-mit is not on this machine)');
else {
  const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
  const M = await Module(); M.setup();
  const K = await import(DEV + 'kernel.js');
  const open = async (f) => {
    const doc = await SW.readSwBytes(new Uint8Array(fs.readFileSync(path.join(SAMPLES, f + '.sldprt'))));
    return { doc, ...(await SW.planPart(doc, { M, name: f })) };
  };
  const radii = (sk) => sk.sketch.entities.filter((e) => e.type === 'circle').map((e) => e.r).sort((x, y) => x - y);
  // [file, format, sketches read at least, a sketch, its circle radii from the file's own diameter dimensions]
  for (const [file, format, atLeast, sketch, want] of [['washer-11000', 11000, 1, 'Sketch1', [5.55, 7.85]], ['pulley-plate-8000', 8000, 1, 'Sketch1', null],
    ['mold-11000', 11000, 3, 'Sketch2', Array(8).fill(1.5)], ['endplate-11000', 11000, 1, 'Model', [2.5, 2.5]], ['lower-block-16000', 16000, 3, null, null], ['piston-pin-16000', 16000, 1, null, null], ['support-11000', 11000, 4, null, null], ['datum-19000', 19000, 1, null, null]]) {
    const { doc, part: pt, report } = await open(file);
    ok(doc.format === format, `${file}: format ${format}`);
    ok(pt.imported.steps.map((s) => s.name).join('|') === report.features.map((f) => f.name).join('|'), `${file}: the history lists the names the report lists`);
    const read = report.sketches.filter((s) => s.read).length;
    ok(read >= atLeast, `${file}: sketches read ${read} of ${report.sketches.length} (at least ${atLeast})`);
    if (sketch) {
      const sk = pt.imported.sketches.find((s) => s.name === sketch);
      ok(!!sk, `${file}: ${sketch} is read`);
      if (sk && want) ok(radii(sk).length === want.length && radii(sk).every((r, i) => near(r, want[i], 1e-4)), `${file}: radii ${radii(sk)} are ${want}`);
    }
    ok(P.readPart(P.toJSON(pt)).imported?.sketches.length === pt.imported.sketches.length, `${file}: the history survives the part file`);
  }
  // Use in a new sketch, then extrude: the washer's ring is (7.85² − 5.55²)·π·1.4 mm³, the file's own extrude
  const { part: washer } = await open('washer-11000');
  const src = washer.imported.sketches[0];
  const fresh = P.newPart();
  const sk = P.addFeature(fresh, 'sketch', { plane: { ...src.plane }, sketch: S.clone(src.sketch) });
  P.addFeature(fresh, 'extrude', { sketch: sk.id, depth: 1.4, op: 'add' });
  const built = K.regenerate(fresh, M, { checkpoints: false });
  const vol = Math.PI * (7.85 ** 2 - 5.55 ** 2) * 1.4;
  ok(built.stats && near(built.stats.volume, vol, vol * 0.01), `extrude of the read sketch: ${built.stats?.volume} is about ${vol.toFixed(2)} mm3`);
  // the rack pinion's tooth gap: three splines and three lines that close, and cut into a solid of that shape
  const { part: rack } = await open('rack-pinion-19000');
  const gap = rack.imported.sketches.find((s) => s.name === 'Sketch2');
  ok(gap && gap.sketch.entities.filter((e) => e.type === 'spline').length === 3 && gap.sketch.entities.filter((e) => e.type === 'line').length === 3, 'the tooth gap is 3 splines and 3 lines');
  const tooth = P.newPart();
  const ts = P.addFeature(tooth, 'sketch', { plane: { ...gap.plane }, sketch: S.clone(gap.sketch) });
  P.addFeature(tooth, 'extrude', { sketch: ts.id, depth: 2, op: 'add' });
  const cut = K.regenerate(tooth, M, { checkpoints: false });
  ok(cut.stats && cut.stats.volume > 40 && cut.stats.volume < 120, `the tooth gap extrudes: ${cut.stats?.volume} mm3`);
  // the end plate: the read outline on its plane measures 20 x 40 (the file's D2 and D3 + D4)
  const { part: plate } = await open('endplate-11000');
  const bb = S.bounds(plate.imported.sketches[0].sketch);
  ok(near(bb.x1 - bb.x0, 20, 1e-6) && near(bb.y1 - bb.y0, 40, 1e-6), 'the end plate outline is 20 x 40');
}

console.log(`test-tree: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
