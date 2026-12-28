#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-tree-isolate.mjs — MW.1274: what Isolate from a part's tree keeps on screen (tree-isolate.js), and that the part is not
 * touched by it.   node tools/partcraft-test/test-tree-isolate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './mw1274-part.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), HF = await import(DEV + 'history-folders.js');
const X = await import(DEV + 'brep.js'), B = await import(DEV + 'bodies.js'), I = await import(DEV + 'tree-isolate.js');
const { default: occtInit } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
const oc = await occtInit({ print: () => {}, printErr: () => {} });

const { part, ids } = build(P, S, HF);
B.setBodiesHidden(part, [], true);
const regen = X.regenerateBrep(part, oc);
ok((regen.bodies || []).length === 3 && !!regen.faceBody, 'the part builds three bodies (' + regen.bodies?.length + ')');
B.setBodiesHidden(part, [regen.bodies[1].id], true);
const before = P.toJSON(part);
const plan = (features, planes) => I.isolatePlan(part, regen, { features, planes });
const show = (p) => ['bodies', 'sketches', 'refs', 'planes'].map((k) => [...p[k]].join(',')).join(' | ');
const bodyOf = (n) => regen.bodies[n - 1].id;

let p = plan([ids.e1, ids.freeA]);
ok(p.count === 2 && show(p) === `${bodyOf(1)} | ${ids.freeA} |  | `, 'a body and a sketch: only those two (' + show(p) + ')');
p = plan([ids.plane]);
ok(p.count === 1 && p.refs.has(ids.plane), 'a reference plane');
p = plan([], ['top']);
ok(p.count === 1 && p.planes.has('top') && !p.bodies.size, 'a base plane');
p = plan([ids.s3, ids.e3]);
ok(p.count === 2 && p.bodies.has(bodyOf(3)) && p.sketches.has(ids.s3) && p.bodies.size === 1, 'a folder: its body and its sketch (' + show(p) + ')');
p = plan([ids.e2]);
ok(p.bodies.has(bodyOf(2)), 'a body hidden in the file is shown while isolated');
ok(plan([]).count === 0 && plan(['f999']).count === 0, 'nothing picked, or a step that is gone: nothing');
ok(P.toJSON(part) === before, 'the part is not changed by it');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
