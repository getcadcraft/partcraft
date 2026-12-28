#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-ref-points.mjs — ORS4.25: reference points part-way along an edge and where two edges meet (refgeom.js, with plain edges). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const { refFeature } = await import(DEV + 'refgeom.js'), V = await import(DEV + 'vec.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const line = (a, b) => ({ type: 'line', a, b });
const circle = (c, r, a, b, midP) => ({ type: 'circle', a, b, axis: { o: c, d: [0, 0, 1] }, near: (p) => { const w = [p[0] - c[0], p[1] - c[1], 0], u = V.norm(w); return { p: V.add(c, V.mul(u, r)), t: [-u[1], u[0], 0] }; }, mid: () => ({ p: midP, t: [0, 1, 0] }) });
const E = { x: line([0, 0, 0], [10, 0, 0]), y: line([4, -2, 0], [4, 8, 0]), z: line([4, -2, 3], [4, 8, 3]), x2: line([0, 1, 0], [10, 1, 0]),
  arc: circle([0, 0, 0], 5, [5, 0, 0], [-5, 0, 0], [0, 5, 0]), v: line([3, -10, 0], [3, 10, 0]) };
const R = { edge: (r) => E[r], fail: (m) => { throw new Error(m); } };
const at = (f) => refFeature({ type: 'point', ...f }, R).p;
const near = (p, q) => V.len(V.sub(p, q)) < 1e-5;
const refuses = (f, re) => { try { at(f); return false; } catch (e) { return re.test(e.message); } };
ok(near(at({ mode: 'share', edge: 'x', along: 0.25 }), [2.5, 0, 0]), 'a quarter along');
ok(near(at({ mode: 'share', edge: 'x', along: 3, byLength: true }), [3, 0, 0]), '3 mm along');
ok(near(at({ mode: 'share', edge: 'x', along: 3, byLength: true, flip: true }), [7, 0, 0]), '3 mm from the other end');
ok(refuses({ mode: 'share', edge: 'x', along: 11, byLength: true }, /only 10 mm long/), 'past the end says the length');
ok(refuses({ mode: 'share', edge: 'x', along: 2 }, /0 to 1/), 'a share past 1 is refused');
ok(refuses({ mode: 'share', edge: 'arc', along: 0.5 }, /exact/i), 'a curved edge without the exact kernel says so');
ok(near(at({ mode: 'edges', edge: 'x', edge2: 'y' }), [4, 0, 0]), 'two lines that cross');
ok(refuses({ mode: 'edges', edge: 'x', edge2: 'z' }, /3 mm apart/), 'two lines that pass each other say the gap');
ok(refuses({ mode: 'edges', edge: 'x', edge2: 'x2' }, /parallel/), 'parallel lines are refused');
ok(near(at({ mode: 'edges', edge: 'arc', edge2: 'v' }), [3, 4, 0]), 'a line and a half circle: the point on the arc: ' + at({ mode: 'edges', edge: 'arc', edge2: 'v' }));
ok(near(at({ mode: 'edges', edge: 'v', edge2: 'arc' }), [3, 4, 0]), 'either order');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
