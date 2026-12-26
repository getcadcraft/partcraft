#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-step-units.mjs — MW.1740: a STEP file is written in the unit the part or model is set to (step-unit.js). The same
 * sizes read back with the app's own reader in every unit; the file states its unit; the package of configurations, faceted files,
 * files by steps and files with curves on surfaces (fixtures/step, written by OpenCascade); the setting that keeps millimeters;
 * what is left as it was; body names from a file in another unit.
 *   node bin/test-partcraft-step-units.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const P = await import(DEV + 'part.js');
const X = await import(DEV + 'export.js');
const V = await import(DEV + 'variants.js');
const U = await import(DEV + 'step-unit.js');
const N = await import(DEV + 'step-names.js');
const T = await import(DEV + 'step-tree.js');
const R = await import(pathToFileURL(path.join(REPO, 'lib/step/read.js')).href);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, m + ` (${a} vs ${b})`);

const read = (text) => R.readStep(new TextEncoder().encode(text));
/** The size of everything a file holds, in millimeters. */
function sizeOf(res) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const s of res.solids) for (let i = 0; i < s.positions.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], s.positions[i]); hi[k] = Math.max(hi[k], s.positions[i]); }
  return hi.map((h, k) => h - lo[k]);
}
const sameSize = (a, b, m) => [0, 1, 2].forEach((k) => near(a[k], b[k], 1e-6, m + ' size ' + 'xyz'[k]));
const points = (text) => [...text.matchAll(/CARTESIAN_POINT\('[^']*',\(([^)]*)\)\)/g)].map((m) => m[1].split(',').map(Number));
const extent = (text, k) => { const v = points(text).filter((p) => p.length === 3).map((p) => p[k]); return Math.max(...v) - Math.min(...v); };
const STATES = {
  mm: /SI_UNIT\(\.MILLI\.,\.METRE\.\)/,
  cm: /SI_UNIT\(\.CENTI\.,\.METRE\.\)/,
  m: /SI_UNIT\(\$,\.METRE\.\)/,
  in: /CONVERSION_BASED_UNIT\('INCH',#\d+\)/,
  ft: /CONVERSION_BASED_UNIT\('FOOT',#\d+\)/,
};
/** The unit the file's geometry is in, as its unit context names it. */
function stated(text) {
  const list = /GLOBAL_UNIT_ASSIGNED_CONTEXT\(\((#\d+(?:,#\d+)*)\)\)/.exec(text)?.[1].split(',') || [];
  const rec = list.map((id) => new RegExp('^' + id + '\\s*=([^;]*);', 'm').exec(text)?.[1] || '').find((b) => /LENGTH_UNIT/.test(b)) || '';
  return Object.keys(STATES).find((u) => STATES[u].test(rec)) || null;
}
const inUnitOf = (unit) => { const p = P.newPart('Block'); if (unit !== 'mm') p.sizeUnits = { unit }; return p; };

// a box of 2 × 1 × 0.5 inches, as a mesh
const [L, W, H] = [50.8, 25.4, 12.7];
const mesh = {
  positions: new Float64Array([0, 0, 0, L, 0, 0, L, W, 0, 0, W, 0, 0, 0, H, L, 0, H, L, W, H, 0, W, H]),
  indices: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]),
};

{ // the package of configurations, written for a part in millimeters, inches, feet, centimeters and meters
  const want = {};
  for (const unit of ['mm', 'in', 'cm', 'm', 'ft']) {
    const part = inUnitOf(unit);
    part.params = { vars: [] };
    part.configs = { rows: [{ name: 'Block', values: {} }] };
    const pack = await V.buildPack(part, { formats: ['step'], build: async () => ({ mesh }), item: false, now: new Date('2026-10-10T00:00:00Z') });
    const file = pack.files.find((f) => f.name.endsWith('.step'));
    ok(!!file, unit + ': the package holds a STEP file ' + JSON.stringify(pack.problems));
    if (!file) continue;
    const text = String(file.data);
    ok(stated(text) === unit, `${unit}: the file states its unit (${stated(text)})`);
    const res = read(text);
    near(res.unitMm, U.STEP_UNIT_MM[unit], 1e-12, unit + ': the reader takes the unit');
    want.size ||= sizeOf(res);
    sameSize(sizeOf(res), want.size, unit + ': read back');
    near(extent(text, 0), L / U.STEP_UNIT_MM[unit], 1e-12, unit + ': the points are numbers of that unit');
    ok(!res.notes.some((n) => n.key === 'step.note.damaged'), unit + ': nothing damaged');
  }
  sameSize(want.size, [L, W, H], 'millimeters: the box');
}

{ // feet and inches is written in inches, an own unit and no unit in millimeters; the setting keeps millimeters
  ok(U.stepUnitOf(inUnitOf('ftin')) === 'in', 'feet and inches: inches');
  ok(U.stepUnitOf({ sizeUnits: { unit: 'own', name: 'thou', mm: 0.0254 } }) === 'mm', 'an own unit: millimeters');
  ok(U.stepUnitOf({}) === 'mm' && U.stepUnitOf(null) === 'mm', 'no unit: millimeters');
  const step = X.stepFaceted(mesh, 'Block').text, was = U.stepUnitPref.keepMm;
  U.stepUnitPref.keepMm = () => true;
  ok(U.inStepUnit(step, inUnitOf('in')) === step, 'kept in millimeters: the file as written');
  U.stepUnitPref.keepMm = was;
  ok(U.inStepUnit(step, inUnitOf('in')) !== step, 'and in inches again');
  ok(U.inStepUnit(step, inUnitOf('mm')) === step, 'a part in millimeters: the file as written');
}

{ // every schema, and a second run changes nothing
  for (const schema of ['AP203', 'AP214', 'AP242']) {
    const step = X.stepFaceted(mesh, 'Block', { schema }).text;
    const out = U.inUnit(step, 'in');
    ok(out.unit === 'in' && stated(out.text) === 'in', schema + ': inches');
    sameSize(sizeOf(read(out.text)), sizeOf(read(step)), schema);
    ok(U.inUnit(out.text, 'in').text === out.text && U.inUnit(out.text, 'cm').text === out.text, schema + ': only a file in millimeters is rewritten');
  }
}

{ // a STEP file by steps: the shapes' sizes are lengths too
  const part = inUnitOf('in');
  P.addFeature(part, 'shape', { kind: 'cylinder', diameter: 50.8, height: 76.2, op: 'new', plane: { kind: 'base', name: 'top' }, at: [25.4, 0] });
  const made = T.stepTree(part, 'Pin', { date: new Date('2026-10-10T00:00:00Z') });
  ok(!!made.text, 'by steps: written ' + (made.why || ''));
  if (made.text) {
    const out = U.inStepUnit(made.text, part);
    ok(stated(out) === 'in', 'by steps: inches');
    ok(/RIGHT_CIRCULAR_CYLINDER\('[^']*',#\d+,3\.,1\.\)/.test(out), 'by steps: height 3 in, radius 1 in');
    const tree = (text) => R.readStep(new TextEncoder().encode(text), { treesOnly: true });
    const a = tree(made.text), b = tree(out);
    const shapes = (r) => JSON.stringify(r.trees.map((x) => x.root), (k, v) => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v));
    ok(b.unitMm === 25.4 && shapes(b) === shapes(a), 'by steps: the same shapes read back');
  }
}

{ // files with curves on surfaces (OpenCascade writes them): the same sizes and accuracy in inches and in meters
  const dir = path.join(REPO, 'fixtures/step');
  for (const name of ['box', 'box-ap203', 'box-ap242', 'boss', 'cone', 'extrusion', 'frustum', 'loft', 'plate', 'rounded', 'sphere', 'torus', 'vase', 'assembly']) {
    const step = fs.readFileSync(path.join(dir, name + '.step'), 'utf8');
    const a = read(step);
    for (const unit of ['in', 'm']) {
      const out = U.inUnit(step, unit);
      ok(out.unit === unit, `${name} in ${unit}: rewritten (${out.why || ''})`);
      const b = read(out.text);
      sameSize(sizeOf(b), sizeOf(a), `${name} in ${unit}:`);
      near(b.uncertainty, a.uncertainty, a.uncertainty * 1e-9, `${name} in ${unit}: accuracy`);
      ok(b.solids.length === a.solids.length && b.solids.every((s, i) => s.name === a.solids[i].name), `${name} in ${unit}: the same solids and names`);
    }
  }
}

{ // what the writer does not know it leaves in millimeters, and says why
  const step = X.stepFaceted(mesh, 'Block').text;
  const odd = step.replace('ENDSEC;\nEND-ISO', "#99999=SOME_OTHER_ENTITY('',12.5);\nENDSEC;\nEND-ISO");
  ok(odd !== step, 'the odd record is in');
  const out = U.inUnit(odd, 'in');
  ok(out.text === odd && out.unit === 'mm' && out.why === 'SOME_OTHER_ENTITY', 'an entity with a number: left as it was ' + out.why);
  ok(U.inUnit('not a STEP file', 'in').text === 'not a STEP file', 'other text: left as it was');
  ok(U.unitWords('Exported block.step: 12 faces, mm, Z up', 'in') === 'Exported block.step: 12 faces, in, Z up', 'the status line names the unit');
  ok(U.unitWords('gap 0.1 mm closed, mm, Z up', 'in') === 'gap 0.1 mm closed, in, Z up', 'a size in mm stays');
}

{ // the status lines of every language name the unit, and a file name is left alone
  const lang = path.join(REPO, 'public_html/assets/apps/partcraft/dev/lang');
  const file = 'Spacer 10 mm, Z.step';
  for (const name of fs.readdirSync(lang).filter((f) => f.endsWith('.json'))) {
    const data = JSON.parse(fs.readFileSync(path.join(lang, name), 'utf8')), strings = data.strings || data;
    for (const key of ['app.export.step_exact', 'app.export.step_exact_mesh', 'app.export.step_exact_part', 'ui.asm.export.step']) {
      if (typeof strings[key] !== 'string') continue;
      const line = strings[key].replace(/\{(\w+)\}/g, (m, k) => (k === 'file' ? file : '2'));
      const out = U.unitWords(line, 'in'), rest = out.split(file).join('');
      ok(out !== line && out.includes(file) && /(^|[^a-z])in(?![a-z])/.test(rest) && !/(?<!\p{L})(mm|мм|مم|מ"מ|մմ)(?!\p{L})/u.test(rest), `${name} ${key}: ${out}`);
    }
  }
}

{ // conic edges, a trimmed surface and a whole number written without a point
  const step = X.stepFaceted(mesh, 'Block').text;
  const context = /GLOBAL_UNIT_ASSIGNED_CONTEXT\(\((#\d+)/.exec(step)[1];
  const more = [
    "#90001=AXIS2_PLACEMENT_3D('',#90002,$,$);", "#90002=CARTESIAN_POINT(';',(0.,0.,0.));", "#90003=HYPERBOLA('',#90001,50.8,25.4);", "#90004=PARABOLA('',#90001,12.7);",
    "#90005=CYLINDRICAL_SURFACE('',#90001,25.4);", "#90006=RECTANGULAR_TRIMMED_SURFACE('',#90005,0.5,1.5,0.,50.8,.T.,.T.);",
    `#90007=MEASURE_REPRESENTATION_ITEM('l',LENGTH_MEASURE(254),${context});`,
    // a tolerance: a measure that is also a representation item, and a lower limit below zero
    `#90008=(LENGTH_MEASURE_WITH_UNIT()MEASURE_REPRESENTATION_ITEM()MEASURE_WITH_UNIT(POSITIVE_LENGTH_MEASURE(2.54),${context})REPRESENTATION_ITEM('t'));`,
    `#90009=LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(-0.254),${context});`,
  ].join('\n');
  const out = U.inUnit(step.replace('ENDSEC;\nEND-ISO', more + '\nENDSEC;\nEND-ISO'), 'in');
  ok(out.unit === 'in', 'conics: rewritten ' + (out.why || ''));
  for (const want of ["HYPERBOLA('',#90001,2.,1.)", "PARABOLA('',#90001,0.5)", "RECTANGULAR_TRIMMED_SURFACE('',#90005,0.5,1.5,0.,2.,.T.,.T.)", `LENGTH_MEASURE(10.),${context}`, `POSITIVE_LENGTH_MEASURE(0.1),${context}`, `LENGTH_MEASURE(-0.01),${context}`]) ok(out.text.includes(want), 'written: ' + want);
}

{ // body names: the points of a file in another unit come back in millimeters
  const step = fs.readFileSync(path.join(REPO, 'fixtures/step/box.step'), 'utf8');
  const a = N.stepSolids(step), b = N.stepSolids(U.inUnit(step, 'in').text);
  ok(a.length === 1 && b.length === 1 && a[0].points.length === b[0].points.length, 'one solid each');
  a[0]?.points.forEach((p, i) => p.forEach((v, k) => near(b[0].points[i]?.[k], v, 1e-9, 'corner ' + i)));
}

console.log(`\ntest-partcraft-step-units: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
