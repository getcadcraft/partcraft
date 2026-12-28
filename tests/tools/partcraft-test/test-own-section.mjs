#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-own-section.mjs — ORS4.39: a member profile taken from a sketch, built along a line, saved and read back. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const O = await import(DEV + 'own-section.js'), S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), W = await import(DEV + 'weldment.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const tube = S.newSketch(); S.addRect(tube, [100, 100], [140, 130]); S.addRect(tube, [103, 103], [137, 127]);
const r = O.ownFromSketch(tube, 'My tube');
ok(!!r.own && r.own.loops.length === 2, 'a hollow rectangle gives an outside and a hole: ' + JSON.stringify(r).slice(0, 120));
ok(Math.abs(Math.abs(S.loopArea(r.own.loops[0])) - 1200) < 1e-6 && S.loopArea(r.own.loops[0]) > 0 && S.loopArea(r.own.loops[1]) < 0, 'outside 1200 mm² counter-clockwise, hole clockwise');
ok(r.own.loops[0].every(([u, v]) => Math.abs(Math.abs(u) - 20) < 1e-6 && Math.abs(Math.abs(v) - 15) < 1e-6), 'centered on its box');
ok(O.ownFromSketch(tube, ' ').error === 'name', 'a name is asked for');
const two = S.newSketch(); S.addRect(two, [0, 0], [10, 10]); S.addRect(two, [20, 0], [30, 10]);
ok(O.ownFromSketch(two, 'x').error === 'shape', 'two separate outlines are refused');
ok(O.ownFromSketch(S.newSketch(), 'x').error === 'empty', 'an empty sketch is refused');
ok(O.cleanOwn({ name: 'a', loops: [[[0, 0], [1, NaN], [1, 1]]] }) === null, 'a broken saved profile is refused');
const store = new Map(), st = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
ok(O.saveOwn(st, r.own) && O.loadOwn(st)[0].name === 'My tube', 'kept in the browser and read back');

const part = P.newPart('Frame'), line = S.newSketch();
const p1 = S.addPoint(line, 0, 0), p2 = S.addPoint(line, 500, 0);
const l = S.addLine(line, p1.id ?? p1, p2.id ?? p2);
const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: line });
const m = P.addFeature(part, 'member', { segs: [{ sketch: sk.id, line: l.id ?? l }], section: 'My tube', own: r.own, anchor: 'c', corner: 'miter' });
const back = P.readPart(JSON.parse(P.toJSON(part))).features.find((f) => f.id === m.id);
ok(back.section === 'My tube' && back.own.loops.length === 2, 'the part saved and read back keeps the profile');
const K = await import(DEV + 'kernel.js');
const REPO = path.join(DEV, '../../..');
const { default: Module } = await import(path.join(REPO, 'vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const g = K.regenerate(P.readPart(JSON.parse(P.toJSON(part))), M, { checkpoints: false });
const vol = g.stats.volume;
ok(Math.abs(vol - (1200 - 34 * 24) * 500) < 1, 'its volume is area x length: ' + vol);
const bad = JSON.parse(P.toJSON(part)); bad.features.find((f) => f.id === m.id).own.name = 'other';
let threw = false; try { P.readPart(bad); } catch { threw = true; }
ok(threw, 'a file whose profile does not match the section name is refused');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
