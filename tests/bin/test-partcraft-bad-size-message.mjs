#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-bad-size-message.mjs — a part file whose ready shape has a size that cannot be read says which size, what it is
 * and what is allowed, not only "a size is bad". Every file refused before is still refused, and a good one still opens.
 *   node bin/test-partcraft-bad-size-message.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/fixtures.mjs')).href);
const P = await import(DEV + 'part.js'), SH = await import(DEV + 'shape.js');

/** The text of a part file holding one ready shape, after `change` has had its way with the shape as written. */
const file = (kind, change, more = {}) => {
  const part = P.newPart('Sizes');
  P.addFeature(part, 'shape', { ...SH.SHAPE_DEFAULTS.shape(kind), kind, plane: { kind: 'base', name: 'top' }, ...more });
  const j = JSON.parse(P.toJSON(part));
  change(j.features[0]);
  return { text: JSON.stringify(j), name: j.features[0].name };
};
const refusal = ({ text }) => { try { P.readPart(text); return null; } catch (e) { return e.message; } };
const says = (kind, change, expected, label, more) => {
  const f = file(kind, change, more), got = refusal(f), want = `${f.name}: ${expected}`;
  ok(got === want, `${label}: ${got === want ? got : `got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`}`);
};

says('box', (f) => { f.height = 0; }, 'Height (mm) is 0; it must be 0.000001 to 10000000.', 'a box 0 high');
says('box', (f) => { f.length = -5; }, 'Length (mm) is -5; it must be 0.000001 to 10000000.', 'a box of negative length');
says('box', (f) => { f.width = 2e7; }, 'Width (mm) is 20000000; it must be 0.000001 to 10000000.', 'a box too wide');
says('cylinder', (f) => { f.diameter = -1; }, 'Diameter (mm) is -1; it must be above 0 and at most 10000000.', 'a cylinder of negative diameter');
says('torus', (f) => { f.diameter2 = -3; }, 'Minor diameter (mm) is -3; it must be above 0 and at most 10000000.', 'a torus tube of negative diameter');
says('wedge', (f) => { f.topLength = -1; }, 'Top length (mm) is -1; it must be 0 to 10000000.', 'a wedge top that may be 0');
says('pyramid', (f) => { f.sides = 0; }, 'A pyramid base has a whole number of sides, from 3 to 12.', 'a pyramid of no sides');
says('pyramid', (f) => { f.top = -1; }, 'A pyramid top is 0 (a point) or a share of the base below 1.', 'a pyramid top below 0');
says('box', (f) => { f.bar = -5000; }, 'Bar thickness (mm) is -5000; it must be above 0 and at most 10000000.', 'a frame bar far below 0', { frame: true, bar: 2 });
says('tube', () => {}, 'Across flats (mm) is missing or is not a number.', 'a square tube with no size across', { outer: 'square' });
says('tube', () => {}, 'Width (mm) is missing or is not a number.', 'a slot tube with no width', { outer: 'slot', length: 40 });
says('tube', () => {}, 'Inside diameter (mm) is missing or is not a number.', 'a round inside with no diameter', { inner: 'round' });
says('cone', (f) => { f.diameter2 = -2; }, 'Top diameter (mm) is -2; it must be 0 to 10000000.', 'a cone, named as Properties names it');
says('box', (f) => { f.height = null; }, 'Height (mm) is missing or is not a number.', 'a height that is not there');
says('box', (f) => { f.height = '20'; }, 'Height (mm) is missing or is not a number.', 'a height written as words');
says('cylinder', (f) => { f.sweep = 400; }, 'Angle kept (degrees, 360 = whole) is 400; it must be 0.000001 to 360.', 'an option out of range');
says('cylinder', (f) => { f.footFlare = -1; }, 'Foot flare (mm, 0 = none) is -1; it must be 0 to 100000.', 'a flare out of range', { footFlare: 2, footFlareKind: 'round' });
says('box', (f) => { f.radius = -1; }, 'Corner radius (mm, 0 = square) is -1; it must be 0 to 10000000.', 'a corner radius, under its own label', { radius: 2 });
says('torus', (f) => { f.tubeSweep = 0; }, 'Tube angle kept (degrees, 360 = whole) is 0; it must be 0.000001 to 360.', 'a torus\' tube angle', { tubeSweep: 180 });
// sizes that are each in range but cannot make the shape: the reader says the reason the Properties panel would give
{
  const f = file('torus', (g) => { g.diameter2 = 40; }), got = refusal(f);
  ok(got !== null && got.startsWith(f.name + ': ') && !got.includes('a size is bad') && got.length > f.name.length + 12, `a torus with a tube wider than its ring says why: ${JSON.stringify(got)}`);
}
for (const kind of SH.SHAPE_KINDS) ok(refusal(file(kind, () => {})) === null, `a ${kind} as written still opens`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
