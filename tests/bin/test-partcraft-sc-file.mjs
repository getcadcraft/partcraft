#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-sc-file.mjs — a .sc design saved by the program the format comes from (fixtures/sc, version 0.68, our own design)
 * opens in PartCraft with every body. Its bodies are stored as geometry 5, which was refused, so such a file opened with nothing in
 * it. The design: a drilled plate, a coil (its side is the surface kind geometry 5 adds, 'sweep'), an arm placed twice, the second
 * raised by 30 and turned 90 degrees, and a hidden ball. Volumes and places are hand arithmetic. What cannot be read is still named.
 *   node bin/test-partcraft-sc-file.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
const FX = await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/sc-fixtures.mjs')).href);
const SP = await import(DEV + 'sc-part.js');
const { buildBody } = await import(DEV + 'sc/build.js');
const { readValue } = await import(DEV + 'sc/binary.js');
const { writeStep } = await import(DEV + 'sc/step.js');

const design = await SP.readScBytes(new Uint8Array(fs.readFileSync(path.join(ROOT, 'fixtures/sc/bench-0.68.sc'))));
const results = await SP.buildAll(design);
const at = (name) => { const i = design.bodies.findIndex((b) => b.name === name); return { body: design.bodies[i] || {}, r: results[i] || { error: { code: 'no such body' } } }; };

console.log('\n== every body of the file, against hand arithmetic');
const WANT = {   // volume, and the box each body fills
  Plate: [60 * 40 * 8 - Math.PI * 9 * 8, [0, 0, 0], [60, 40, 8]],
  Spring: [Math.PI * 1.5 ** 2 * 2 * Math.PI * 8 * 1.5, [20.5, 50.5, -1.5], [39.5, 69.5, 10.5]],   // a round section, 1.5 turns at radius 8 (Pappus)
  Spare: [4 / 3 * Math.PI * 125, [75, -5, -5], [85, 5, 5]],
  Arm: [20 * 6 * 4, [0, 80, 0], [20, 86, 4]],
  'Arm (Arm:2)': [20 * 6 * 4, [-86, 0, 30], [-80, 20, 34]],
};
ok(design.cache.used && design.bodies.length === 5, `the saved model is used and holds five bodies (${design.bodies.length})`);
for (const [name, [volume, min, max]] of Object.entries(WANT)) {
  const { r } = at(name);
  if (r.error) { ok(false, `${name}: ${JSON.stringify(r.error)}`); continue; }
  const off = Math.max(...min.map((x, k) => Math.abs(r.min[k] - x)), ...max.map((x, k) => Math.abs(r.max[k] - x)));
  ok(r.closed && !r.failed.length && Math.abs(r.volume - volume) < 3e-3 * volume, `${name}: closed, ${r.volume.toFixed(2)} mm3; expected ${volume.toFixed(2)}`);
  ok(off < 0.03, `${name}: in its place (box within ${off.toFixed(4)} mm)`);
}
ok(at('Spring').r.surfaces?.sweep === 1, "the coil's side is stored as a 'sweep'");

console.log('\n== what PartCraft makes of it');
const plan = SP.planAssembly(design, results, design.name, 'bench-0.68.sc');
ok(!plan.left.length && plan.asm.instances.length === 5, `an assembly of five parts, nothing left out (${plan.asm.instances.length}, ${plan.left.length} left out)`);
const inst = (name) => plan.asm.instances.find((i) => i.name === name);
ok(inst('Plate')?.color === '#2f6fb4' && inst('Spring')?.color === '#d04020', 'the plate and the coil keep their colors');
ok(inst('Spare')?.hidden && !inst('Plate')?.hidden, 'the ball hidden in the design stays hidden');
const step = writeStep(design, { name: design.name });
ok(step.bodies === 5 && !step.skipped.length, `exact STEP holds all five (${step.bodies}, ${step.skipped.length} left out)`);

console.log('\n== what cannot be read is named, never shown wrong');
{
  const solid = () => readValue(at('Spring').body.bytes, 8).value.solid;
  const bare = solid(), side = bare.faces.findIndex((f) => f.surface.kind === 'sweep');
  delete bare.faces[side].nurbs;
  const r = buildBody(FX.encodeBody(bare));
  ok(!r.error && !r.closed && r.failed.length === 1 && r.failed[0].face === side && r.failed[0].code === 'ccsc.err.surface_kind', `a 'sweep' face without its spline form: that face is reported and the body is not taken as whole (${JSON.stringify(r.error || r.failed)})`);
  const later = solid(); later.version = 6;
  const e = buildBody(FX.encodeBody(later)).error;
  ok(e?.code === 'ccsc.err.body_version' && e.vars.version === 'geometry 6', 'the next geometry number is still refused by name');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
