#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-print-study.mjs — 0.16 MW.1800: Infill from study. The planner (print-study.js): levels of yield, the share of the part a
 * level and a group must hold, the part-to-bed axes, the order, the limits; the kept record; and Accept / Put back / undo over a
 * real print stage with a stand-in card. No solver runs: the element values are made here.
 *   node tools/partcraft-test/test-print-study.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.join(path.resolve(HERE, '../..'), 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };

const S = await import(DEV + 'print-study.js'), PL = await import(DEV + 'print-lists.js'), B = await import(DEV + 'addons/print3d/bodies.js');

// a bar 100 (X) × 10 (Y, up) × 20 (Z) of 2.5 mm cubes; stress in MPa given by a function of the centre
const bar = (stress, h = 2.5) => {
  const C = [], V = [];
  for (let x = h / 2; x < 100; x += h) for (let y = h / 2; y < 10; y += h) for (let z = h / 2; z < 20; z += h) { C.push(x, y, z); V.push(stress(x, y, z)); }
  return { centre: Float32Array.from(C), size: new Float32Array(V.length).fill(h), vm: Float32Array.from(V) };
};
// lying as designed: printer axes (x, −z, y), moved so the box starts at 0
const laid = (p) => { const q = B.toPrinter(p); return [q[0], q[1] + 20, q[2]]; };
const target = { laid, within: { min: [0, 0, 0], max: [100, 20, 10] }, has: null };
const job = { walls: 2, infill: 15 };
const Y = 100;
const falling = bar((x) => 90 * (1 - x / 100));   // 90 MPa at x = 0, nothing at x = 100

const p = S.studyPlan({ elements: falling, yield: Y }, { job, targets: [target] });
ok(p.levels.map((l) => l.share).join() === '25,50,75' && p.levels.map((l) => l.stress).join() === '25,50,75', 'three default levels at 25, 50 and 75 % of yield');
ok(p.regions.length === 3 && p.regions.map((r) => r.infill).join() === '70,50,30' && p.regions.map((r) => r.walls).join() === '5,4,3' && p.regions.every((r) => r.study === true && r.kind === 'box'), 'one box per level, the strongest first, each marked study');
const xr = (r) => [r.x - r.w / 2, r.x + r.w / 2];
ok(xr(p.regions[2])[0] === 0 && Math.abs(xr(p.regions[2])[1] - 72.5) < 2.6 && Math.abs(xr(p.regions[1])[1] - 45) < 2.6 && xr(p.regions[0])[1] < 20 && !p.regions.some((r) => xr(r)[1] > 80), 'the boxes reach as far along the bar as their level does; none near the unloaded end');
ok(p.regions.every((r) => Math.abs(r.d - 20) < 1e-6 && Math.abs(r.h - 10) < 1e-6 && r.z === 0), 'part Y up becomes the bed Z up: 20 deep on the bed, 10 high');
const turned = S.studyPlan({ elements: falling, yield: Y }, { job, targets: [{ laid: (q) => { const a = laid(q); return [a[1], a[0], a[2]]; }, within: { min: [0, 0, 0], max: [20, 100, 10] } }] });
ok(Math.abs(turned.regions[2].w - 20) < 1e-6 && Math.abs(turned.regions[2].d - p.regions[2].w) < 1e-6, 'a part turned on the bed: the boxes turn with it');
const moved = S.studyPlan({ elements: falling, yield: Y }, { job, targets: [target], levels: [{ share: 40, infill: 40, walls: 3 }] });
ok(moved.regions.length === 1 && xr(moved.regions[0])[1] > 50 && xr(moved.regions[0])[1] < 60, 'another threshold moves the box');

// a single peak element: a level only it reaches makes nothing, and it does not stretch a box
const peak = bar((x, y, z) => (x > 95 && y < 2.5 && z < 2.5 ? 500 : x < 10 ? 60 : 5));
const q = S.studyPlan({ elements: peak, yield: Y }, { job, targets: [target] });
ok(q.levels[2].why === 'few' && q.regions.every((r) => xr(r)[1] <= 12.6) && q.peak === 500, 'one element at 5 × yield is left out: no region at it, the peak still reported');
const two = bar((x) => (x < 10 || x > 90 ? 60 : 5));
ok(S.studyPlan({ elements: two, yield: Y }, { job, targets: [target] }).regions.filter((r) => r.infill === 50).length === 2, 'two separate stressed ends give two boxes, not one over the bar');
ok(S.studyPlan({ elements: bar(() => 1), yield: Y }, { job, targets: [target] }).levels.every((l) => l.why === 'none'), 'an unloaded part gives nothing');
ok(S.studyPlan({ elements: falling, yield: Y }, { job: { walls: 6, infill: 80 }, targets: [target] }).levels.every((l) => l.why === 'already'), 'a print already denser than every level: nothing to add');
ok(S.studyPlan({ elements: falling, yield: Y }, { job: { walls: 4, infill: 40 }, targets: [target] }).regions.every((r) => r.walls >= 4 && r.infill >= 40), 'a region never lowers what the print has');

// limits: many separate spots
const spots = bar((x, y) => (Math.floor(x / 5) % 2 === 0 && y > 0 ? 80 : 1));
const many = S.studyPlan({ elements: spots, yield: Y }, { job, targets: [target], minShare: 0.1 });
ok(many.regions.length <= S.MAX_BOXES && many.regions.length >= 3 && new Set(many.regions.map((r) => r.infill)).size === 3, `at most ${S.MAX_BOXES} boxes over three levels (${many.regions.length}), every level still there`);
ok(S.studyPlan({ elements: spots, yield: Y }, { job, targets: [target], max: 2 }).regions.length === 2, 'no room: only as many as fit, from the strongest');
ok(S.levelsOf([{ share: 80 }, { share: 10, infill: 200 }, { share: 30 }, { share: 90 }]).map((l) => l.share).join() === '10,30,80' && S.levelsOf([{ share: 10, infill: 200 }])[0].infill === 100, 'typed levels: at most three, rising, values held in range');
const t = S.tidyBoxes([{ min: [0, 0, 0], max: [10, 10, 10] }, { min: [12, 0, 0], max: [13, 1, 1] }, { min: [60, 0, 0], max: [61, 1, 1] }], 4);
ok(t.boxes.length === 1 && t.merged === 1 && t.dropped === 1 && t.boxes[0].max[0] === 13, 'a small box near another joins it; one alone is dropped');
ok(S.groupElements(falling, [0, 1]).length === 1, 'touching elements are one group');

// what the file keeps
const rec = { sig: 'a', from: 'b', levels: [{ share: 25, infill: 30, walls: 3 }], minSize: 4, minShare: 0.5 };
ok(JSON.stringify(PL.cleanChoice({ study: rec }).study) === JSON.stringify(rec) && !PL.cleanKeptStudy({ sig: 1 }), 'the record of a study is kept with the part; a bad one is dropped');

// print-study-ui over a stand-in card: what needs no solved study
const U = await import(DEV + 'print-study-ui.js'), I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
let choice = { extras: { regions: [{ kind: 'box', x: 1, y: 1, z: 0, w: 5, d: 5, h: 5, walls: 6, infill: 60 }, { kind: 'box', x: 9, y: 9, z: 0, w: 5, d: 5, h: 5, walls: 4, infill: 50, study: true }] }, study: rec };
const notes = [];
const panel = { light: { resin: () => false, extras: () => ({ vase: false, pauses: [], regions: choice.extras?.regions || [] }), job: () => ({ walls: 2, infill: 15, bed: [220, 220, 250] }) } };
const ui = U.mountPrintStudy({ el: null, pc: { mode: 'model', part: { features: [], studies: {} }, regen: null }, stage: { objects: () => [], note: (l, undo, redo) => notes.push({ undo, redo }) }, panel, offsets: new Map(), light: { signature: () => 'a' }, choice: () => choice, setChoice: (next) => { choice = next; }, redraw() {}, say() {} });
ok(ui.state().state === 'nostudy' && !ui.plan().ok, 'no study on the part: nothing is planned');
ok(ui.status().applied && ui.status().stale, 'a part that changed since shows the regions as out of date');
ui.putBack();
ok(choice.extras.regions.length === 1 && choice.extras.regions[0].infill === 60 && !choice.study && notes.length === 1, 'Put back removes only the study regions and leaves the hand-made one, as one step');
notes[0].undo();
ok(choice.extras.regions.length === 2 && choice.study.sig === 'a', 'undo brings them back');

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
