#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sketch-curved-start.mjs — MW.1351: the main plane a sketch opens on when it is started on a curved face (sketch-facing.js).
 *   node tools/partcraft-test/test-sketch-curved-start.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'public_html/assets/apps/partcraft/dev/');
const { planeFacing } = await import(DEV + 'sketch-facing.js');

let pass = 0, fail = 0;
const is = (dir, want, m) => { const got = planeFacing(dir); if (got === want) pass++; else { fail++; console.log(`  FAIL ${m}: ${got}, wanted ${want}`); } };

is([0, 0, 1], 'front', 'from the front');
is([0, 0, -1], 'front', 'from the back');
is([0, 1, 0], 'top', 'from above');
is([0, -1, 0], 'top', 'from below');
is([1, 0, 0], 'right', 'from the right');
is([-1, 0, 0], 'right', 'from the left');
is([1, 1, 1], 'front', 'a three-way tie keeps front');
is([1, 1, 0], 'top', 'top and right tie: top');
is([1, 0, 1], 'front', 'front and right tie: front');
is([300, 300, 300.0000000001], 'front', 'an isometric view, rounding apart');
is([0.3, 0.2, 0.9], 'front', 'tilted, mostly front');
is([-0.8, 0.5, 0.33], 'right', 'tilted, mostly right');
is([40, 90, -20], 'top', 'tilted, mostly top, long vector');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
