#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-pen-pc.mjs — 0.16 MW.1664: pen-pc.js (DOM-free): the pen settings, holding still, the quick back and forth, the box,
 * and the settings profile checks for the four pen settings.
 *   node tools/partcraft-test/test-pen-pc.mjs
 */
const D = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);
const PEN = await import(new URL('pen-pc.js', D));
const PROF = await import(new URL('settings-profiles.js', D));
const { pw, PEN_EN, penValueWords } = await import(new URL('pen-words.js', D));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

// ---- holdStill
let h = PEN.holdStill({ ms: 600 });
h.down({ x: 10, y: 10, t: 1000 });
ok(!h.check(1599) && h.check(1600), 'fires at the time, not before');
ok(!h.check(1700), 'once only');
h.down({ x: 10, y: 10, t: 0 }); h.move({ x: 17, y: 10, t: 10 }); ok(h.check(600), '7 px is still');
h.down({ x: 10, y: 10, t: 0 }); h.move({ x: 19, y: 10, t: 10 }); ok(!h.check(600), 'not after 9 px of movement');
h.down({ x: 0, y: 0, t: 0 }); h.up(); ok(!h.check(600), 'not after a lift');
h.down({ x: 0, y: 0, t: 0 }); h.second(); ok(!h.check(600), 'not with a second pointer');
h.down({ x: 0, y: 0, t: 0 }); ok(Math.abs(h.progress(300) - 0.5) < 1e-12, 'the ring is half full half way');

// ---- settings
const c = PEN.cleanPen;
ok(JSON.stringify(c(null)) === JSON.stringify(PEN.PEN_DEFAULTS), 'nothing stored: the defaults');
ok(c({ penTurn: 'x', penHold: 'yes', penHoldMs: 'a', penShake: 'mouse' }).penTurn === '' && c({ penShake: 'mouse' }).penShake === 'pen' && c({ penHold: 1 }).penHold === false, 'bad values are not taken');
ok(c({ penHoldMs: 100 }).penHoldMs === 400 && c({ penHoldMs: 9000 }).penHoldMs === 1500 && c({ penHoldMs: NaN }).penHoldMs === 600, 'the time stays in 400 to 1500');
ok(PEN.penNoTurn(c({}), 5) === true && PEN.penNoTurn(c({}), 0) === false, 'the default follows the touch points');
ok(PEN.penNoTurn(c({ penTurn: 'as-mouse' }), 5) === false && PEN.penNoTurn(c({ penTurn: 'never' }), 0) === true, 'a stored choice wins');
ok(PEN.shakeAllows('pen', 'pen') && !PEN.shakeAllows('pen', 'mouse') && PEN.shakeAllows('both', 'mouse') && !PEN.shakeAllows('both', 'touch') && !PEN.shakeAllows('off', 'pen'), 'who the back and forth works for');

// ---- profiles
const DEF = { orbit: 'left', ...PEN.PEN_DEFAULTS };
ok(['penTurn', 'penHold', 'penHoldMs', 'penShake'].every((k) => PROF.profileKeys(DEF).includes(k)), 'a profile carries the four');
let v = PROF.cleanValues({ penTurn: 'never', penHold: true, penHoldMs: 900, penShake: 'both' }, DEF);
ok(Object.keys(v.values).length === 4 && !v.wrongType, 'good values pass');
v = PROF.cleanValues({ penTurn: 'always', penHold: 'on', penHoldMs: 20, penShake: 3 }, DEF);
ok(!Object.keys(v.values).length && v.wrongType === 4, 'bad values are dropped');
ok(PROF.cleanValues({ orbit: 'middle' }, DEF).values.penShake === undefined, 'an older profile without them changes nothing');
ok(penValueWords('penTurn', 'never') === 'On' && penValueWords('penShake', 'both') === 'Pen and mouse' && penValueWords('orbit', 'left') === null && pw('pen.group') === 'Pen', 'words');
ok(['penturn', 'penhold', 'penholdms', 'penshake'].every((k) => PEN_EN['pen.key.' + k]), 'each setting has a name in a profile');

// ---- the back and forth: recorded-looking paths, one sample every 8 ms
const run = (path, ms, det = PEN.shake()) => { let n = 0; for (let t = 0; t <= ms; t += 8) { const [x, y] = path(t / 1000); if (det.push({ x, y, t })) n++; } return n; };
const zig = (amp, hz, ang = 0) => (s) => { const u = (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * hz * s)) * amp / 2; return [200 + u * Math.cos(ang), 200 + u * Math.sin(ang)]; };
ok(run(zig(30, 8), 450) === 1, 'a zigzag at 8 Hz fires once');
ok(run(zig(30, 5, 1.1), 450) === 1, 'a slower one at an angle fires');
ok(run(zig(40, 7, -0.6), 500) === 1, 'another angle');
ok(run(zig(30, 8), 550) === 1, 'and not again while it goes on');
ok(run((s) => [100 + 900 * s, 100 + 300 * s], 800) === 0, 'a straight fast move');
ok(run((s) => [200 + 120 * Math.cos(s * 2), 200 + 120 * Math.sin(s * 2)], 2000) === 0, 'a slow curve');
ok(run((s) => [200 + 15 * Math.cos(s * 40), 200 + 15 * Math.sin(s * 40)], 1500) === 0, 'small fast circles');
ok(run((s) => [200 + Math.sin(s * 75), 200 + Math.cos(s * 53)], 1500) === 0, 'a hand tremor of 2 px');
ok(run((s) => (s < 0.3 ? [100 + 300 * s, 100] : [190, 100 + 300 * (s - 0.3)]), 700) === 0, 'a corner');
ok(run(zig(200, 3), 1000) === 0, 'long strokes across the screen are not it');
ok(run((s) => [100 + 200 * s + 8 * Math.sin(s * 50), 100], 1000) === 0, 'a wobbly move that gets somewhere');
{ const det = PEN.shake(); let n = 0, t = 0;
  const go = (dur, path) => { for (const end = t + dur; t < end; t += 8) { const [x, y] = path(t / 1000); if (det.push({ x, y, t })) n++; } };
  go(450, zig(30, 8)); t += 800; go(450, zig(30, 8)); ok(n === 2, 'after a pause a second one switches back: ' + n); }

// ---- the box: two squares, one facing the viewer and one turned away (screen y down)
const P = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 2, 0, 0, 3, 0, 0, 3, 1, 0, 2, 1, 0];
const I = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6], F = [0, 0, 1, 1];
const proj = (x, y) => [x * 100, 500 - y * 100];
ok(JSON.stringify(PEN.boxFaces(P, I, F, proj, { x0: -10, y0: 0, x1: 400, y1: 600 })) === '[0]', 'the face turned away is not picked');
ok(PEN.boxFaces(P, I, F, proj, { x0: -10, y0: 0, x1: 50, y1: 600 }).length === 0, 'only wholly inside');
ok(PEN.boxFaces(P, I, F, proj, { x0: -10, y0: 0, x1: 400, y1: 600 }, new Set([0])).length === 0, 'a hidden face is left out');

console.log(`test-pen-pc: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
