// SPDX-License-Identifier: Apache-2.0
// MW.1220: screen-size.js. node tools/partcraft-test/test-screen-size.mjs
import * as SS from '../../public_html/assets/apps/partcraft/dev/screen-size.js';
import assert from 'node:assert/strict';

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const S = { width: 1920, height: 1080, dpr: 1 };

ok('card: the bar is 85.60 mm', () => { near(SS.fromCard(400), 400 / 85.6); near(SS.fromCard(85.6 * 96 / 25.4), 96 / 25.4); });
ok('ruler: length over typed mm', () => { near(SS.fromRuler(378, 100), 3.78); assert.equal(SS.fromRuler(378, 0), null); assert.equal(SS.fromRuler(378, NaN), null); assert.equal(SS.fromRuler(378, -5), null); });
ok('limits 1 to 40 px per mm', () => { assert.equal(SS.fromCard(80), null); assert.equal(SS.fromCard(85.6 * 41), null); assert.ok(SS.fromCard(85.6)); assert.ok(SS.fromCard(85.6 * 40)); assert.deepEqual(SS.put({}, S, 50), { screens: [] }); });
ok('not set is 96 per inch', () => assert.deepEqual(SS.pxPerMm({}, S), { value: 96 / 25.4, set: false }));
ok('kept value, and browser zoom 125% (Chrome: same screen size)', () => {
  const st = SS.put({}, S, 4);
  near(SS.pxPerMm(st, S).value, 4);
  const z = { ...S, dpr: 1.25 };
  near(SS.pxPerMm(st, z, 1.25).value, 4 / 1.25);   // fewer CSS px for the same length: 4 device px per mm stays
  near(SS.pxPerMm(st, z, 1.25).value * 1.25, 4);
});
ok('zoom that shrinks the reported screen (other browsers, OS scale)', () => {
  const st = SS.put({}, S, 4);
  const z = { width: 1536, height: 864, dpr: 1.25 };
  assert.equal(SS.pxPerMm(st, z).set, true);
  near(SS.pxPerMm(st, z).value, 3.2);
});
ok('two screens keep their own, a third is not set, turning is the same screen', () => {
  const B = { width: 2560, height: 1440, dpr: 1 };
  let st = SS.put(SS.put({}, S, 4), B, 5);
  near(SS.pxPerMm(st, S).value, 4); near(SS.pxPerMm(st, B).value, 5);
  assert.equal(SS.pxPerMm(st, { width: 1366, height: 768, dpr: 1 }).set, false);
  near(SS.pxPerMm(st, { width: 1080, height: 1920, dpr: 1 }).value, 4);
  st = SS.put(st, S, 6); near(SS.pxPerMm(st, S).value, 6); near(SS.pxPerMm(st, B).value, 5);
  assert.equal(st.screens.length, 2);
  st = SS.forget(st, S); assert.equal(SS.pxPerMm(st, S).set, false); assert.equal(SS.entryFor(st, S), null); near(SS.pxPerMm(st, B).value, 5);
});
ok('not now is remembered, and never replaces a value', () => {
  const st = SS.skip({}, S);
  assert.equal(SS.entryFor(st, S).skipped, true); assert.equal(SS.pxPerMm(st, S).set, false);
  near(SS.pxPerMm(SS.put(st, S, 4), S).value, 4);
  near(SS.pxPerMm(SS.skip(SS.put({}, S, 4), S), S).value, 4);
});
ok('bad stored data', () => {
  for (const bad of [null, 5, 'x', {}, { screens: 5 }, { screens: [null, 1, { w: 'a' }, { w: 1920, h: 1080, dpr: 1, pxPerMm: 900 }, { w: 1920, h: 1080, dpr: 0, pxPerMm: 4 }] }]) {
    assert.deepEqual(SS.clean(bad), { screens: [] }); assert.equal(SS.pxPerMm(bad, S).set, false);
  }
  assert.equal(SS.clean({ screens: Array.from({ length: 20 }, (_, i) => ({ w: 1000 + i, h: 700, dpr: 1, pxPerMm: 4 })) }).screens.length, 8);
  assert.equal(SS.keyOf({ width: 1080, height: 1920 }), '1920x1080');
});
console.log(`${n} passed`);
