#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-view-hold.mjs — 0.16 MW.1249: holding the view on a side (view-hold.js, DOM-free) and the level key (view-turn.js).
 *   node tools/partcraft-test/test-view-hold.mjs
 */
const D = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);
const H = await import(new URL('view-hold.js', D));
const V = await import(new URL('view-turn.js', D));

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const view = (dir) => ({ dir, up: [0, 1, 0], persp: false, target: [1, 2, 3], zoom: 42 });

// ---- each side, by the view cube's names (PartCraft's world is Y up)
for (const [side, dir] of Object.entries({ front: [0, 0, -1], back: [0, 0, 1], top: [0, -1, 0], bottom: [0, 1, 0], right: [-1, 0, 0], left: [1, 0, 0] })) {
  ok(H.sideOf(view(dir)) === side, side);
  ok(H.sideOf(view(dir.map((x) => x * 250))) === side, side + ': any length');
}
const off = (deg) => [Math.sin(deg * Math.PI / 180), 0, -Math.cos(deg * Math.PI / 180)];
ok(H.sideOf(view(off(0.4))) === 'front', '0.4° off is still Front');
ok(H.sideOf(view(off(0.6))) === null, '0.6° off is not a side');
ok(H.sideOf(view([1, 0.8, 1])) === null && H.sideOf(view([0, 0, 0])) === null && H.sideOfDir(null) === null, 'iso, nothing: no side');

// ---- hold and release
ok(H.hold(view([1, 1, 1])) === null, 'a view off a side cannot be held');
const v = view([0, 0, -5]);
const s = H.hold(v);
ok(s.side === 'front' && same(s.before, v), 'hold keeps the view as it was');
v.target[0] = 99; v.dir[2] = 7;
ok(same(H.release(s), view([0, 0, -5])), 'release gives every field back, whatever the camera did since (a copy)');
ok(H.release(null) === null, 'release of nothing');
ok(!H.allows('orbit') && H.allows('pan') && H.allows('zoom') && H.allows('arrow') && H.allows('side'), 'what a held view allows');
ok(H.sideOf(view([-1, 0, 0])) === 'right' && H.allows('side') && H.release(s).dir[2] === -5, 'another side while held: before stays');

// ---- the level key, on and off within one drag
ok(V.LEVEL_KEY.shift && V.LEVEL_KEY.alt, 'Shift+Alt');
const k = (shiftKey, altKey, extra = {}) => V.levelKey({ shiftKey, altKey, ctrlKey: false, metaKey: false, ...extra });
ok(same([k(false, false), k(true, false), k(true, true), k(false, true), k(false, false)], [false, false, true, false, false]), 'on only while both are down');
ok(!k(true, true, { ctrlKey: true }) && !k(true, true, { metaKey: true }) && !V.levelKey(null), 'not with Ctrl or Meta');

console.log(`test-view-hold: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
