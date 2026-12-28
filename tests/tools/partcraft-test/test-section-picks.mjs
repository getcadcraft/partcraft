#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-section-picks.mjs — MW.1759: the section plane through picked points and edges (section.js planeFromPicks). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const { planeFromPicks, picksWanted } = await import(DEV + 'section.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const P = (...p) => ({ kind: 'point', p });
const L = (o, b) => ({ kind: 'line', o, d: b.map((v, i) => v - o[i]) });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const on = (s, p) => Math.abs(dot(s.n, p) - s.c) < 1e-9;
const eye = [1, 1, 1];
const through = (way, items, points, what) => { const s = planeFromPicks(way, items, eye, 40); ok(Math.abs(Math.hypot(...s.n) - 1) < 1e-12 && points.every((p) => on(s, p)) && dot(s.n, eye) >= 0, what + ' ' + JSON.stringify(s)); return s; };
const refused = (way, items, re, what) => { try { planeFromPicks(way, items, eye, 40); ok(false, what + ': not refused'); } catch (e) { ok(re.test(e.message), what + ': ' + e.message); } };

const A = [40, 0, 0], B = [0, 30, 0], C = [0, 0, 20];
through('three', [P(...A), P(...B), P(...C)], [A, B, C], 'three corners of a box: the diagonal plane');
through('three', [P(...C), P(...B), P(...A)], [A, B, C], 'the other click order: the same side toward the viewer');
refused('three', [P(0, 0, 0), P(10, 0, 0), P(20, 0, 0)], /in one line/, 'three points in a line');
through('edgepoint', [L([0, 0, 0], [40, 0, 0]), P(40, 30, 20)], [[0, 0, 0], [40, 0, 0], [40, 30, 20]], 'an edge and the opposite corner');
through('edgepoint', [P(40, 30, 20), L([0, 0, 0], [40, 0, 0])], [[40, 30, 20], [0, 0, 0]], 'picked point first');
refused('edgepoint', [L([0, 0, 0], [40, 0, 0]), P(90, 0, 0)], /on the edge/, 'the point on the edge’s line');
through('edges', [L([0, 0, 0], [40, 0, 0]), L([0, 30, 20], [40, 30, 20])], [[0, 0, 0], [40, 0, 0], [0, 30, 20]], 'two parallel edges');
through('edges', [L([0, 0, 0], [40, 0, 0]), L([40, 30, 20], [0, 30, 20])], [[0, 0, 0], [0, 30, 20]], 'parallel, running the other way');
through('edges', [L([0, 0, 0], [40, 0, 0]), L([0, 0, 0], [0, 30, 0])], [[0, 0, 0], [40, 0, 0], [0, 30, 0]], 'two crossing edges at a corner');
through('edges', [L([0, 0, 0], [40, 0, 0]), L([50, -5, 0], [50, 5, 0])], [[0, 0, 0], [50, 5, 0]], 'edges whose lines cross beyond their ends');
refused('edges', [L([0, 0, 0], [40, 0, 0]), L([0, 0, 20], [0, 30, 20])], /neither cross nor run parallel/, 'skew edges');
refused('edges', [L([0, 0, 0], [10, 0, 0]), L([20, 0, 0], [40, 0, 0])], /same line/, 'two pieces of one line');
ok(JSON.stringify(picksWanted('edgepoint', [P(0, 0, 0)])) === '{"point":0,"line":1}', 'what is still to pick');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
