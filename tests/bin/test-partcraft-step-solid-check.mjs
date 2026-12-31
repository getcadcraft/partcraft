#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-step-solid-check.mjs — the check of each solid a STEP file is read into (nurbs/step.js verifySolid) lets correct
 * solids through, and still refuses a face of the wrong size. Four kinds of shape that were refused with 'face_area':
 *   - a plate with a notch smaller than a thousandth of its face (the notch was left out of the face; a corner cut off as well);
 *   - a ball of more than about 420 mm across (the check's two meshes were one and the same);
 *   - a shaft with a pocket or a cross hole that lies over the place where the shaft's surface starts and ends (half of the opening
 *     was left out);
 *   - a ball cut flat on six sides (the same).
 * Volumes are hand arithmetic. The display mesh has to close, and the files with flat, round and straight parts only are also read
 * as Open reads them for Exact Solids (import-topo.js stepExact), against the triangles of the other reader.
 *   node bin/test-partcraft-step-solid-check.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
const N = await import(DEV + 'nurbs/index.js');
const { stepExact } = await import(DEV + 'import-topo.js'), { inUnit } = await import(DEV + 'step-unit.js'), TRI = await import(DEV + 'step/read.js');
const { solid: SO, step: ST, brep: BR, doc: D } = N, PI = Math.PI;

/** The STEP text of a solid made of ready shapes: [kind, options], then [operation, kind, options] each. */
const file = (first, ...more) => {
  let r = SO[first[0]](D.newDoc(), first[1]);
  for (const [op, kind, o] of more) { const b = SO[kind](r.doc, o); r = SO.boolean(null, b.doc, r.id, b.id, op); }
  return ST.writeStep(r.doc);
};
const says = (c) => (!c ? 'no solid' : c.ok ? 'passed' : `${c.why} (face ${c.face})`);
const check = (label, text, volume, open = true) => {
  const report = {}, doc = ST.readStep(text, report), b = SO.solids(doc)[0], c = b && report.checks[b.id];
  ok(!!c && c.ok && Math.abs(c.exact.volume - volume) <= 1e-9 * volume, `${label}: ${says(c)}, ${c && c.exact ? c.exact.volume.toFixed(3) : '-'} mm3; expected ${volume.toFixed(3)}`);
  const sewn = b ? SO.sew(SO.facesOf(doc, b.id), { brep: SO.topologyOf(doc, b.id) }) : null;
  ok(!!sewn && sewn.closed, `${label}: its mesh closes`);
  if (!open) return;
  const tri = TRI.readStep(new TextEncoder().encode(text)).solids[0], x = stepExact(text, tri.positions, tri.indices);
  ok(!!x.topos && x.topos.length === 1, `${label}: Open keeps its exact faces${x.why ? ' (' + x.why + ' ' + (x.check || '') + ')' : ''}`);
};

console.log('correct solids pass');
const plate = file(['box', { size: [100, 100, 10] }], ['subtract', 'box', { corner: [-1, -1, -1], size: [4, 4, 12] }]);
check('a 100 x 100 x 10 plate with a 3 x 3 notch in a corner', plate, 1e5 - 90);
const inch = inUnit(plate, 'in');
ok(inch.unit === 'in', 'the plate is written in inches');
check('the same plate in an inch file', inch.text, 1e5 - 90);
check('a plate with a 2 x 5 slot in its edge', file(['box', { size: [200, 100, 5] }], ['subtract', 'box', { corner: [50, -1, -1], size: [2, 6, 7] }]), 1e5 - 50);
// the same plate with 0.4 x 0.4 cut off a corner: less than the check allows for, so it passed with the corner left on its two faces
const h = Math.SQRT1_2, turned = [h, -h, 0, 0.2, h, h, 0, 0.2, 0, 0, 1, 0, 0, 0, 0, 1];   // 45 degrees about z, then to x + y = 0.4
{
  const p = SO.box(D.newDoc(), { size: [100, 100, 10] }), b = SO.box(p.doc, { corner: [-50, -50, -1], size: [50, 100, 12] });
  const r = SO.boolean(null, SO.transform(b.doc, b.id, turned).doc, p.id, b.id, 'subtract'), text = ST.writeStep(r.doc), doc = ST.readStep(text);
  check('a plate with 0.4 x 0.4 cut off a corner', text, 1e5 - 0.8);
  ok(SO.facesOf(doc, SO.solids(doc)[0].id).filter((x) => x.trim && x.trim.outer && x.trim.outer.length === 5).length === 2, 'its top and bottom have five corners');
}
const ball = file(['sphere', { radius: 300 }]);
check('a ball of 600 across', ball, 4 / 3 * PI * 300 ** 3);
// two cylinders that cross square, radius R and r: they share 8 ∫ √(R² − y²) √(r² − y²) dy over 0 … r (y = r sin t; the midpoint rule
// on a whole quarter turn of a smooth periodic function is exact to rounding)
const shared = (R, r, n = 200) => { let s = 0; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * PI / 2; s += Math.cos(t) ** 2 * Math.sqrt(R * R - (r * Math.sin(t)) ** 2); } return 8 * r * r * s * PI / 2 / n; };
const shaft = (axis, base) => file(['cylinder', { base: [0, 0, -25], radius: 10, height: 50 }], ['subtract', 'cylinder', { base, axis, radius: 5, height: 50 }]);
check('a shaft with a cross hole along x', shaft([1, 0, 0], [-25, 0, 0]), 5000 * PI - shared(10, 5), false);
check('a shaft with a cross hole along y', shaft([0, 1, 0], [0, -25, 0]), 5000 * PI - shared(10, 5), false);
// a pocket 8 wide and 10 long, its floor 8 from the axis: 10 ∫ (√(100 − x²) − 8) dx over −4 … 4
const pocket = 10 * (4 * Math.sqrt(84) + 100 * Math.asin(0.4) - 64);
for (const [side, corner, size] of [['+x', [8, -4, -5], [12, 8, 10]], ['-x', [-20, -4, -5], [12, 8, 10]], ['+y', [-4, 8, -5], [8, 12, 10]], ['-y', [-4, -20, -5], [8, 12, 10]]]) {
  check(`a shaft with a pocket on its ${side} side`, file(['cylinder', { base: [0, 0, -25], radius: 10, height: 50 }], ['subtract', 'box', { corner, size }]), 5000 * PI - pocket);
}
const caps = 6 * PI * 7.5 ** 2 * (90 - 7.5) / 3;   // a ball of radius 30 past 22.5 from its middle: a cap 7.5 high
check('a ball of radius 30 cut flat 22.5 from its middle on six sides', file(['sphere', { radius: 30 }], ['intersect', 'box', { corner: [-22.5, -22.5, -22.5], size: [45, 45, 45] }]), 36000 * PI - caps, false);

console.log('a face of the wrong size does not');
/** Reads a file unchecked, changes face k's surface or trim with `change`, and checks the solid. */
const wrong = (label, text, pick, change) => {
  const report = {}, doc = ST.readStep(text, report, { verify: false }), b = SO.solids(doc)[0], its = SO.facesOf(doc, b.id), k = its.findIndex(pick);
  const said = (list) => { const one = { ...b, brep: BR.withSig(b.brep, list) }; return ST.verifySolid({ ...doc, items: list, solids: [one] }, b.id, { sag: report.sag, shells: 1 }); };
  ok(said(its).ok, `${label}: passes as it is`);
  const c = said(its.map((it, i) => (i === k ? change(it) : it)));
  ok(c.why === 'face_area' && c.face === k, `${label}: refused when changed: ${says(c)}`);
};
const scaled = (s, f) => ({ ...s, cvs: s.cvs.map((row) => row.map((p) => p.map((x) => x * f))) });
wrong('the ball of 600 across, its surface 0.3 mm larger in radius', ball, () => true, (it) => ({ ...it, surface: scaled(it.surface, 1.001) }));
wrong('the notched plate without its notch', plate, (it) => it.trim, (it) => { const { trim: _gone, ...rest } = it; return rest; });
wrong('the shaft with one end of its hole filled', shaft([0, 1, 0], [0, -25, 0]), (it) => it.trim && it.trim.holes.length === 2, (it) => ({ ...it, trim: { ...it.trim, holes: it.trim.holes.slice(1) } }));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
