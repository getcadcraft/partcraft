/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-asm-write-fixture.mjs — MW.1484: the assembly the browser check exports: a plate (red copy, one blue face), four copies of a pin (one green)
 * and a sub-assembly of two brackets. `node tools/partcraft-test/step-asm-write-fixture.mjs` writes fixtures/step/mw1484-rig.partcraft-asm.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const I = await import(DEV + 'i18n.js'); I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), A = await import(DEV + 'assembly.js'), S = await import(DEV + 'asm-sub.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const make = (name, shape) => { const part = P.newPart(name); const b = P.addFeature(part, 'shape', shape); return { part, b }; };
const at = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const plate = make('Plate', { kind: 'box', length: 100, width: 70, height: 6 });
const top = K.regenerate(plate.part, M).faces.find((f) => f.name === plate.b.id + '.end');
plate.part.faceColors = [{ name: top.name, at: top.at, color: '#1565c0' }];
const pin = make('Pin', { kind: 'cylinder', diameter: 10, height: 24 });
const brk = make('Bracket', { kind: 'box', length: 14, width: 8, height: 10 });
const sub = A.newAssembly('Brackets');
const b1 = A.insertPart(sub, brk.part, { place: at(0, 6, 0) });
A.insertPart(sub, brk.part, { place: at(22, 6, 0), pid: b1.part });
const asm = A.newAssembly('Rig');
A.insertPart(asm, plate.part, { place: at(0, 0, 0) }).color = '#c62828';
let pid = null;
for (const [x, z] of [[-35, -22], [35, -22], [-35, 22], [35, 22]]) { const i = A.insertPart(asm, pin.part, { place: at(x, 6, z), pid }); pid = i.part; }
asm.instances.filter((i) => i.part === pid)[2].color = '#2e7d32';
S.insertSub(asm, sub, { at: at(-11, 0, 0) });
fs.writeFileSync(path.join(REPO, 'fixtures/step/mw1484-rig.partcraft-asm.json'), JSON.stringify(asm));
console.log(asm.instances.map((i) => i.name + (i.color || '')).join(' | '), JSON.stringify(asm.subs.map((g) => g.name)));
