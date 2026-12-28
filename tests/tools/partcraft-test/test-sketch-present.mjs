#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-sketch-present.mjs: what a sketch's Presentation draws and fills (sketch-present.js, 0.16 MW.1594), without a canvas.
 *   node tools/partcraft-test/test-sketch-present.mjs */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEV = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const imp = (f) => import(pathToFileURL(DEV + f).href);
const S = await imp('sketch.js'), P = await imp('sketch-present.js');
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  FAIL ' + m); } };
const rect = (sk, x, y, w, h) => {
  const c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  return c.map((p, i) => S.addLine(sk, p, c[(i + 1) % 4]));
};
const circle = (sk, x, y, r) => S.addCircle(sk, [x, y], r);
const line = (sk, a, b, opts = {}) => S.addLine(sk, a, b, opts);
const inside = (loops, p) => S.insideLoops(loops, p);

let sk = S.newSketch();
rect(sk, 0, 0, 40, 30); circle(sk, 20, 15, 5);
let loops = P.fillLoops(sk);
ok(loops.length === 2, 'rectangle with a hole: two loops, got ' + loops.length);
ok(inside(loops, [2, 2]) && !inside(loops, [20, 15]) && !inside(loops, [50, 2]), 'the area between is filled, the hole and outside are not');

line(sk, [60, 0], [80, 10]);   // an open line on its own
line(sk, [40, 30], [55, 45]);   // and one hanging from a corner
line(sk, [-10, 15], [50, 15], { construction: true });
loops = P.fillLoops(sk);
ok(loops.length === 2 && inside(loops, [2, 2]) && !inside(loops, [20, 15]), 'open lines and a construction line change no fill, got ' + loops.length);
const shown = P.presentCurves(sk).curves;
ok(shown.length === 7 && shown.every((e) => e.type !== 'point' && !e.construction), 'drawn: 4 sides, circle, 2 open lines; no point, no construction line; got ' + shown.length);

sk = S.newSketch();
line(sk, [0, 0], [10, 0]); line(sk, [10, 0], [5, 8]);
ok(P.fillLoops(sk).length === 0 && P.presentCurves(sk).curves.length === 2, 'an open chain: lines only, no fill, no error');

sk = S.newSketch();
rect(sk, 0, 0, 10, 10); rect(sk, 30, 0, 10, 10);
loops = P.fillLoops(sk);
ok(loops.length === 2 && inside(loops, [5, 5]) && inside(loops, [35, 5]) && !inside(loops, [20, 5]), 'two outlines apart both fill');

const q = rect(sk, 60, 0, 10, 10);
line(sk, [60, 0], [70, 10]);   // a diagonal: that group branches
loops = P.fillLoops(sk);
ok(loops.length === 2, 'a branching outline is not filled and does not stop the others, got ' + loops.length);

ok(P.fillLoops(S.newSketch()).length === 0, 'an empty sketch');
console.log(`${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
