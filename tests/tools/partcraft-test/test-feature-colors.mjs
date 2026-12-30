#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-feature-colors.mjs — a color on a history step (MW.1273: face-colors.js, part.js): which faces it reaches, a single face's color over
 * it, patterned and mirrored copies, the part file, deleting and suppressing the step, the 3MF objects.   node tools/partcraft-test/test-feature-colors.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL ' + m); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const FC = await import(DEV + '/face-colors.js');
const P = await import(DEV + '/part.js');
const X = await import(DEV + '/export-mesh.js');

const R = '#c62828', B = '#1565c0', G = '#2e7d32';
const faces = ['f2.cap:end', 'f4.side:0', 'f4.side:1', 'f6.wall:0@f7#1', 'f6.wall:0', 'f6.wall:0@f7#2@f9#m', 'f2.side:0~f10'].map((name, i) => ({ name, at: [i, 0, 0] }));
const mesh = { triFace: Int32Array.from(faces.map((_, i) => i)) };
const colors = (list, byStep) => FC.triangleColors(list, faces, mesh, byStep);

ok(eq(colors([], { f4: R }), [null, R, R, null, null, null, null]), 'a step colors its own faces only');
ok(eq(colors([{ name: 'f4.side:1', color: B }], { f4: R }), [null, R, B, null, null, null, null]), 'a single face lies over the step color');
ok(eq(colors([], { f6: R }), [null, null, null, R, R, R, null]), 'copies keep the color of their source');
ok(eq(colors([], { f7: G }), [null, null, null, G, null, G, null]), 'a pattern step colors its copies when the source has no color');
ok(eq(colors([], { f6: R, f7: G, f9: B }), [null, null, null, R, R, R, null]), 'the source wins over the pattern and the mirror');
ok(eq(colors([], { f7: G, f9: B })[5], G), 'of two copying steps the earlier one in the name wins');
ok(colors([], { f10: B })[6] === B && colors([], { f2: R, f10: B })[6] === R, 'a shell face: the maker first, then the shell');
ok(colors([], {}) === null && colors([], { f99: R }) === null && colors(undefined, undefined) === null, 'nothing to color');
ok(eq(FC.triangleColors([], [], { triFeature: Int32Array.from([0, 1, -1]), featIds: ['f4', 'f6'] }, { f6: R }), [null, R, null]), 'a mesh without named faces: by the step of the triangle');
ok(eq(FC.cleanFeatureColors({ f4: '#C62828', f5: 'red', x: R, f6: R, __proto__: R }, new Set(['f4', 'f5'])), { f4: R }) && eq(FC.cleanFeatureColors([R]), {}), 'only a color of a step of the file gets in');
ok(eq(FC.withStepColor({ f4: R }, 'f6', B), { f4: R, f6: B }) && eq(FC.withStepColor({ f4: R }, 'f4', null), {}), 'give and take away');

// the part file
const part = P.newPart('t');
const sk = P.addFeature(part, 'sketch'), ex = P.addFeature(part, 'extrude', { sketch: sk.id });
const plain = P.toJSON(part);
ok(P.toJSON(P.readPart(plain)) === plain && !plain.includes('featureColors'), 'a part without the key is written byte for byte as before');
part.featureColors = { [ex.id]: R, f77: B };
const back = P.readPart(P.toJSON(part));
ok(eq(back.featureColors, { [ex.id]: R }), 'kept through save and open; a step that is not there is dropped');
back.features.find((f) => f.id === ex.id).suppressed = true;
ok(eq(P.readPart(P.toJSON(back)).featureColors, { [ex.id]: R }), 'a suppressed step keeps its color');
P.deleteFeatures(back, [ex.id]);
ok(back.featureColors === undefined, 'deleting the step drops its color');

// the 3MF objects
const m3 = { positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), indices: Uint32Array.from([0, 1, 2, 0, 1, 3]), triFace: Int32Array.from([0, 1]) };
const obj = X.threeMfObjects({ name: 'p', features: [], featureColors: { f4: R } }, { faces: [faces[1], faces[0]] }, m3, 'p', []);
ok(obj?.length === 1 && eq(obj[0].triColors, [R, null]), '3MF carries the step color per triangle');

console.log(`feature colors: ${n - fails}/${n} passed`);
process.exit(fails ? 1 : 0);
