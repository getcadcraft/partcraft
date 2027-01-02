#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-npt-large.mjs — NPT pipe threads 8 to 24 (MW.1850; threads.js, part.js version 281).
 *   - the eight sizes follow 6 in the list; their pitch diameters at the end of a pipe (E0) and at the mouth of a fitting (E1)
 *     are the ones public NPT charts print. E1 − E0 is a sixteenth of the hand-tight engagement, so a wrong engagement shows;
 *   - Fit to the face finds each size on its pipe and on its drilled hole, and every face that took a size up to 6 keeps it;
 *   - a modeled 8-8 NPT on a pipe end and in a tapped hole: one closed body, the callout, version 281, read back;
 *   - a size of your own that was named like one of the new sizes keeps its family in a tapped hole.
 *   node bin/test-partcraft-npt-large.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const load = (p) => import(pathToFileURL(p).href);   // a bare path is not an import on Windows
let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + n + (d ? ' - ' + d : '')); } };
const I18N = await load(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const TH = await load(DEV + 'threads.js'), K = await load(DEV + 'kernel.js'), P = await load(DEV + 'part.js'), S = await load(DEV + 'sketch.js'), D = await load(DEV + 'design-features.js'), TS = await load(DEV + 'thread-sizes.js');
const { default: Module } = await load(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

// size, pipe outside diameter, E0, E1 (inches), as printed
const PRINTED = [
  ['8', 8.625, 8.43359, 8.50003], ['10', 10.75, 10.54531, 10.62094], ['12', 12.75, 12.53281, 12.61781], ['14', 14, 13.775, 13.87262],
  ['16', 16, 15.7625, 15.87575], ['18', 18, 17.75, 17.875], ['20', 20, 19.7375, 19.87031], ['24', 24, 23.7125, 23.86094],
];
const names = Object.keys(TH.THREAD_TABLES.npt), large = PRINTED.map(([n]) => `${n}-8 NPT`);
ok(names.slice(names.indexOf('6-8 NPT') + 1).join() === large.join(), 'after 6-8 NPT the list goes on with 8 to 24', names.slice(-3).join());

for (const [n, od, e0, e1] of PRINTED) {
  const size = `${n}-8 NPT`, shaft = TH.threadDims('npt', size, true), bore = TH.threadDims('npt', size, false);
  if (!shaft || !bore) { ok(false, `${size} is a size`); continue; }
  ok(Math.abs(shaft.d2 / 25.4 - e0) < 1e-5 && Math.abs(bore.d2 / 25.4 - e1) < 1e-5 && Math.abs(shaft.p - 25.4 / 8) < 1e-12, `${size}: pitch diameters ${e0} and ${e1} in, 8 to the inch`, `${shaft.d2 / 25.4} ${bore.d2 / 25.4}`);
  const drill = D.holeThread(size)[2];
  ok(TH.sizeFor('npt', od * 25.4, true) === size && TH.sizeFor('npt', drill, false) === size, `Fit to the face finds ${size} on its pipe and on its drilled hole`, `${TH.sizeFor('npt', od * 25.4, true)} ${TH.sizeFor('npt', drill, false)}`);
}

// a face that took a size up to 6 before takes the same one now: no part changes when it is opened
const small = names.slice(0, names.indexOf('6-8 NPT') + 1), moved = [];
for (const external of [true, false]) {
  for (let dia = 5; dia < 200; dia += 0.05) {
    const off = (size) => { const g = TH.threadDims('npt', size, external ? undefined : false); return Math.abs(dia - (external ? g.d : (g.d1 + g.d2) / 2)); };
    const was = small.reduce((a, b) => (off(b) < off(a) ? b : a));
    if (off(was) <= 0.12 * dia && TH.sizeFor('npt', dia, external) !== was) moved.push(`${external ? 'shaft' : 'bore'} ${dia.toFixed(2)}`);
  }
}
ok(small.length === 16 && !moved.length, 'every face that took a size up to 6 keeps it', moved.slice(0, 3).join());

const why = (r) => [...r.results.values()].filter((x) => x.status !== 'ok').map((x) => x.message).join('; ');
const attempt = (label, f) => { try { f(); } catch (e) { ok(false, label, e.message); } };
const extrude = (part, plane, draw, depth) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane, sketch: sk }).id, depth }); };
const TOP = { kind: 'base', name: 'top' };
/** A round bar as a pipe end, `dia` across and 40 long, with a modeled NPT thread fitted to it. */
function pipeEnd(dia) {
  const part = P.newPart('Pipe end');
  extrude(part, TOP, (sk) => S.addCircle(sk, [0, 0], dia / 2), 40);
  const plain = K.regenerate(part, M), wall = plain.faces.find((f) => f.type === 'cylinder');
  const th = P.addFeature(part, 'thread', { faces: [{ name: wall.name, at: wall.at }], form: 'npt', size: 'auto', modelled: true, clearance: 0 });
  return { part, th, plain };
}
/** A plate 300 x 300 x 45 with a tapped hole through it, its thread modeled or only drilled. */
function tapped(size, modelled = true) {
  const part = P.newPart('Plate'), e = extrude(part, TOP, (sk) => S.addRect(sk, [0, 0], [300, 300]), 45);
  const sk = S.newSketch(); S.addPoint(sk, 150, 150);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e.id, face: 'end' }, sketch: sk });
  const hole = P.addFeature(part, 'hole', { sketch: s.id, kind: 'tapped', d: 8, size, threadDepth: null, through: true, csinkD: 12, csinkAngle: 90, ...(modelled ? { modelled, clearance: 0 } : {}) });
  return { part, hole };
}
attempt('a pipe end with 8-8 NPT', () => {
  const { part, th, plain } = pipeEnd(219.075), r = K.regenerate(part, M), callout = r.threads.get(th.id)?.callout;
  ok(r.results.get(th.id).status === 'ok' && r.stats.bodies === 1 && r.stats.genus === 0 && r.stats.volume < plain.stats.volume - 1000 && callout === '8-8 NPT, thread 40 long (modeled)', 'an 8 inch pipe end takes a modeled 8-8 NPT', `${callout} ${why(r)}`);
  th.size = '8-8 NPT';
  const text = P.toJSON(part), back = P.readPart(text).features.find((f) => f.type === 'thread');
  ok(JSON.parse(text).version === 281 && back.size === '8-8 NPT', 'the file says version 281 and reads back', String(JSON.parse(text).version));
});
attempt('a tapped hole of 8-8 NPT', () => {
  const { part, hole } = tapped('8-8 NPT'), r = K.regenerate(part, M), callout = r.threads.get(hole.id)?.callout;
  const drilled = tapped('8-8 NPT', false).part, cut = K.regenerate(drilled, M).stats.volume - r.stats.volume;
  ok(r.results.get(hole.id).status === 'ok' && r.stats.bodies === 1 && r.stats.genus === 1 && cut > 1000 && callout === '8-8 NPT, thread through', 'a tapped hole takes 8-8 NPT, modeled', `${callout}, ${cut.toFixed(0)} mm3 cut, genus ${r.stats.genus} ${why(r)}`);
  ok(P.fileVersion(part) === 281 && P.readPart(P.toJSON(part)).features.find((f) => f.type === 'hole').size === '8-8 NPT', 'its file says version 281 and reads back', String(P.fileVersion(part)));
});
ok(P.fileVersion(tapped('6-8 NPT').part) === 101, 'a part with a size up to 6 is still written for older versions', String(P.fileVersion(tapped('6-8 NPT').part)));

// a size of your own named like one of the new sizes, made before they were listed
for (const form of ['unc', 'acme']) {
  TS.setList([TS.checkSize({ name: '8-8 NPT', form, d: 217, pitch: 8, unit: 'tpi' }).entry], { store: false }); TS.applyTables();
  const part = tapped('8-8 NPT').part, th = D.holeThread('8-8 NPT');
  ok(D.holeForm('8-8 NPT') === form && th[0] === 217 && Math.abs(th[2] - (217 - 25.4 / 8)) < 1e-9 && P.fileVersion(part) < 281, `a tapped hole with a size of your own (${form}) named 8-8 NPT keeps that size`, `${D.holeForm('8-8 NPT')} ${th}`);
}
TS.setList([], { store: false }); TS.applyTables();
ok(D.holeForm('8-8 NPT') === 'npt', 'without it the name is the pipe size again', D.holeForm('8-8 NPT'));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
