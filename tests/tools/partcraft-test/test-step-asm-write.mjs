#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-step-asm-write.mjs — MW.1484: an assembly written as STEP with its parts, sub-assemblies, names and colors, and read back by the app's reader. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const I = await import(DEV + 'i18n.js'); I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), W = await import(DEV + 'step-asm-write.js'), { readStep } = await import(DEV + 'step/read.js'), SB = await import(DEV + 'step-batch.js'), MI = await import(DEV + 'meshimport.js'), A = await import(DEV + 'assembly.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const make = (name, shape) => { const part = P.newPart(name); const b = P.addFeature(part, 'shape', shape); return { part, b, regen: K.regenerate(part, M) }; };
const plate = make('Plate', { kind: 'box', length: 80, width: 60, height: 6 });
const top = plate.regen.faces.find((f) => f.name === plate.b.id + '.end');
plate.part.faceColors = [{ name: top.name, at: top.at, color: '#1565c0' }];
const pin = make('Pin', { kind: 'cylinder', diameter: 8, height: 20 });
const brk = make('Bracket "é" ß \'q\' 部品 \\', { kind: 'box', length: 10, width: 5, height: 4 });
const at = (x, y, z, rot = 0) => { const c = Math.cos(rot), s = Math.sin(rot); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1]; };
const parts = { p1: { name: 'Plate', part: plate.part, regen: plate.regen }, p2: { name: 'Pin', number: 'PN-8', part: pin.part, regen: pin.regen }, p3: { name: brk.part.name, part: brk.part, regen: brk.regen } };
const instances = [
  { part: 'p1', name: 'Plate<1>', color: '#c62828', matrix: at(0, 0, 0) },
  { part: 'p2', name: 'Pin<1>', matrix: at(-30, 6, -20) }, { part: 'p2', name: 'Pin<2>', matrix: at(30, 6, -20) },
  { part: 'p2', name: 'Pin<3>', matrix: at(-30, 6, 20), color: '#2e7d32' }, { part: 'p2', name: 'Pin<4>', matrix: at(30, 6, 20, 0.3) },
  { part: 'p3', name: 'Brackets<1> / Bracket<1>', sub: 'g1', matrix: at(0, 6, 10) }, { part: 'p3', name: 'Brackets<1> / Bracket<2>', sub: 'g1', matrix: at(0, 6, -10, 1.2) },
];
const doc = (schema, extra = {}) => ({ name: 'Rig "α"', schema, parts, instances, subs: [{ id: 'g1', name: 'Brackets<1>', parent: null }], ...extra });
const date = new Date('2026-12-24T00:00:00Z');
const hex = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const Z = (p) => [p[0], -p[2], p[1]];
const n = (t, re) => (t.match(re) || []).length;

for (const schema of ['AP242', 'AP214', 'AP203']) {
  const out = W.assemblyStep(doc(schema), { date });
  const t = out.text;
  ok(n(t, /=PRODUCT\(/g) === 5, schema + ' 5 products (plate, pin, bracket, sub, root): ' + n(t, /=PRODUCT\(/g));
  ok(n(t, /NEXT_ASSEMBLY_USAGE_OCCURRENCE\(/g) === 8, schema + ' 8 occurrences: ' + n(t, /NEXT_ASSEMBLY_USAGE_OCCURRENCE\(/g));
  ok(n(t, /CONTEXT_DEPENDENT_SHAPE_REPRESENTATION\(/g) === 8 && n(t, /ITEM_DEFINED_TRANSFORMATION\(/g) === 8, schema + ' places');
  ok(n(t, /MANIFOLD_SOLID_BREP\(|FACETED_BREP\(/g) === 3 && out.counts.faceted === 0, schema + ' one exact solid per part: ' + JSON.stringify(out.counts));
  ok(t.includes("FILE_SCHEMA(('" + (schema === 'AP242' ? 'AP242_' : schema === 'AP214' ? 'AUTOMOTIVE_DESIGN' : 'AP203_')), schema + ' header');
  ok(!/[^\x00-\x7f]/.test(t) && t.includes('\\X2\\'), schema + ' non-ASCII escaped');
  ok(schema === 'AP203' ? !/STYLED_ITEM|COLOUR_RGB/.test(t) : n(t, /CONTEXT_DEPENDENT_OVER_RIDING_STYLED_ITEM\(/g) === 1, schema + ' styles');
  const defs = [...t.matchAll(/^#(\d+)=/gm)].map((m) => +m[1]);
  ok(new Set(defs).size === defs.length, schema + ' record numbers unique');
  const refs = [...t.replace(/'(?:[^']|'')*'/g, "''").matchAll(/#(\d+)/g)].map((m) => +m[1]), have = new Set(defs);
  ok(refs.every((r) => have.has(r)), schema + ' no dangling reference');

  const r = readStep(new TextEncoder().encode(t));
  ok(r.solids.length === 7 && !r.notes.length, schema + ' reader: 7 placed solids, no note: ' + r.solids.length + ' ' + JSON.stringify(r.notes));
  // places: each copy's points are its part's points moved by the instance matrix (file Z up)
  const centre = (pos) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); } return lo.map((v, k) => (v + hi[k]) / 2); };
  const want = instances.map((i) => { const m = i.matrix, P0 = parts[i.part].regen.mesh.positions, q = []; for (let k = 0; k < P0.length; k += 3) { const p = [P0[k], P0[k + 1], P0[k + 2]]; q.push(...Z([0, 1, 2].map((a) => m[a] * p[0] + m[4 + a] * p[1] + m[8 + a] * p[2] + m[12 + a]))); } return centre(q); });
  const got = r.solids.map((s) => centre(s.positions));
  const off = Math.max(...want.map((w) => Math.min(...got.map((g) => Math.hypot(...w.map((v, k) => v - g[k]))))));
  ok(off < (schema ? 0.05 : 1e-6), schema + ' places match: ' + off);
  // the placements themselves within 1e-6
  const pinSolids = r.solids.filter((s) => s.path && s.path.length === 1 && /Pin/.test(s.path[0].n));
  ok(pinSolids.length === 4 && new Set(pinSolids.map((s) => s.solid)).size === 1, schema + ' pin once, four copies');
  for (const s of pinSolids) { const inst = instances.find((i) => i.name === s.path[0].n), m = inst.matrix, o = Z([m[12], m[13], m[14]]); ok(Math.max(...o.map((v, k) => Math.abs(v - s.T[12 + k]))) < 1e-9, schema + ' ' + inst.name + ' place'); }
  if (schema !== 'AP203') {
    const by = (name) => r.solids.find((s) => s.path.at(-1).n === name);
    ok(hex(by('Plate<1>').colour) === '#c62828', schema + ' plate red');
    ok((by('Plate<1>').faceColours || []).filter(Boolean).map(hex).join() === '#1565c0', schema + ' one blue face');
    ok(hex(by('Pin<3>').colour) === '#2e7d32' && hex(by('Pin<3>').ownColour) === '#c8ced6' && hex(by('Pin<1>').colour) === '#c8ced6', schema + ' one green pin copy');
  }
  // open as an assembly
  const got2 = SB.readFileEntry(new TextEncoder().encode(t), 'rig.step', { asAssembly: true });
  ok(got2.result.status === 'opened', schema + ' opens with no warning: ' + got2.result.status + ' ' + JSON.stringify(got2.result.warnings) + JSON.stringify(got2.result.why));
  const built = SB.buildProject([{ name: 'rig.step', result: got2.result, parts: got2.parts }], 'rig', { tree: true });
  const asm = built.asm;
  ok(Object.keys(asm.parts).length === 3 && asm.instances.length === 7, schema + ' 3 parts 7 copies: ' + Object.keys(asm.parts).length + ' ' + asm.instances.length);
  ok(asm.instances.map((i) => i.name).sort().join('|') === instances.map((i) => i.name).sort().join('|'), schema + ' copy names: ' + asm.instances.map((i) => i.name).join('|'));
  ok(Object.values(asm.parts).map((p) => p.name).sort().join('|') === Object.values(parts).map((p) => p.name).sort().join('|'), schema + ' part names');
  ok(asm.subs?.length === 1 && asm.subs[0].name === 'Brackets<1>' && asm.instances.filter((i) => i.sub).length === 2, schema + ' sub-assembly: ' + JSON.stringify(asm.subs?.map((g) => g.name)));
  ok(Object.values(asm.parts).find((p) => p.name === 'Pin').number === 'PN-8', schema + ' part number');
  for (const i of instances) { const g = asm.instances.find((x) => x.name === i.name); ok(g && Math.max(...i.matrix.map((v, k) => Math.abs(v - g.place[k]))) < 1e-6, schema + ' place kept ' + i.name + ' ' + (g && g.place.map((v) => +v.toFixed(3)))); }
  if (schema !== 'AP203') {
    const inst = (nm) => asm.instances.find((x) => x.name === nm);
    ok(inst('Plate<1>').color === '#c62828' && inst('Pin<3>').color === '#2e7d32' && !inst('Pin<1>').color, schema + ' copy colors: ' + asm.instances.map((i) => i.color));
    const pl = asm.parts[inst('Plate<1>').part].part, rg = K.regenerate(P.readPart(pl), M);
    const cols = (rg.mesh.styles || []).map((s) => s.colour);
    ok(cols.includes('#1565c0') && cols.includes('#c62828'), schema + ' face colors on the opened part: ' + cols);
    // written again from the opened assembly: the colors stay
    const again = W.assemblyStep({ name: 'rig', schema, parts: Object.fromEntries(Object.entries(asm.parts).map(([pid, p]) => { const pt = P.readPart(p.part); return [pid, { name: p.name, number: p.number, part: pt, regen: K.regenerate(pt, M) }]; })), instances: asm.instances.map((i) => ({ part: i.part, name: i.name, sub: i.sub, color: i.color, matrix: i.place })), subs: asm.subs }, { date });
    const r3 = readStep(new TextEncoder().encode(again.text));
    const plate3 = r3.solids.find((s) => s.path.at(-1).n === 'Plate<1>'), pin3 = r3.solids.find((s) => s.path.at(-1).n === 'Pin<3>');
    ok(hex(plate3.colour) === '#c62828' && new Set((plate3.faceColours || []).filter(Boolean).map(hex)).has('#1565c0') && hex(pin3.colour) === '#2e7d32', schema + ' second trip: ' + (plate3.faceColours || []).filter(Boolean).map(hex));
  }
}

// nested three deep, identical sub-assemblies share one product, a mirrored copy, transparency
const subs = [{ id: 'a', name: 'A<1>', parent: null }, { id: 'b', name: 'A<1> / B<1>', parent: 'a' }, { id: 'c', name: 'A<1> / B<1> / C<1>', parent: 'b' }, { id: 'd', name: 'A<2>', parent: null }, { id: 'e', name: 'A<2> / B<1>', parent: 'd' }, { id: 'f', name: 'A<2> / B<1> / C<1>', parent: 'e' }];
const deep = [];
for (const [o, c, lead] of [[0, 'c', 'A<1> / B<1> / C<1> / '], [40, 'f', 'A<2> / B<1> / C<1> / ']]) deep.push({ part: 'p2', name: lead + 'Pin<1>', sub: c, matrix: at(o, 0, 0) }, { part: 'p2', name: lead + 'Pin<2>', sub: c, matrix: at(o + 10, 0, 0) });
const see = make('Glass', { kind: 'box', length: 5, width: 5, height: 5 });
see.part.bodyInfo = { f0: { opacity: 0.5 } };
const d = W.assemblyStep({ name: 'deep', schema: 'AP214', parts: { ...parts, p4: { name: 'Glass', part: see.part, regen: see.regen } }, subs,
  instances: [...deep, { part: 'p3', name: 'Mir', matrix: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -50, 0, 0, 1] }, { part: 'p4', name: 'Glass<1>', matrix: at(0, 30, 0) }] }, { date });
ok(d.counts.products === 7 && d.counts.mirrored === 1, 'shared sub-assemblies (pin, mirrored, glass, A, B, C, root): ' + JSON.stringify(d.counts));
ok(/SURFACE_STYLE_TRANSPARENT\(0\.5\)/.test(d.text), 'transparency written');
const rd = readStep(new TextEncoder().encode(d.text));
ok(rd.solids.length === 6 && !rd.notes.length, 'deep reader: ' + rd.solids.length + JSON.stringify(rd.notes));
const gd = SB.readFileEntry(new TextEncoder().encode(d.text), 'deep.step', { asAssembly: true });
const ad = SB.buildProject([{ name: 'deep.step', result: gd.result, parts: gd.parts }], 'deep', { tree: true }).asm;
ok(ad.subs.map((g) => g.name).sort().join('|') === subs.map((g) => g.name).sort().join('|'), 'nested names: ' + ad.subs.map((g) => g.name).join('|'));
ok(ad.instances.filter((i) => i.sub).map((i) => i.name).sort().join('|') === deep.map((i) => i.name).sort().join('|'), 'nested copy names: ' + ad.instances.map((i) => i.name).join('|'));
const mir = ad.instances.find((i) => i.name === 'Mir'); ok(!!mir, 'mirrored copy came back');
// lane 2: a fixture of step-asm-fixture.mjs with a face color opens with it, as an assembly
const FX = await import('./step-asm-fixture.mjs');
const cf = SB.readFileEntry(FX.withFaceColor(FX.pegThrice()), 'pegs.step', { asAssembly: true });
const styled = cf.parts.flatMap((p) => p.part.features.filter((f) => f.fcol));
ok(styled.length === 1 && styled[0].fcol.p.join() === '#ff0000' && !cf.result.warnings.some((w) => w.key === 'step.open.as.face_colors'), 'fixture face color kept: ' + JSON.stringify(styled.map((f) => f.fcol.p)) + JSON.stringify(cf.result.warnings));
// MW.1549: a number and revision kept only in the part's own properties are written and read back
{
  const PP = await import(DEV + 'part-props.js');
  const own = JSON.parse(JSON.stringify(parts.p2.part || {}));
  for (const [name, v] of [['Part number', 'N-7'], ['Revision', 'D']]) PP.setValue(own, PP.addField(own, { name }).id, v);
  const out = W.assemblyStep(doc('AP242', { parts: { ...parts, p2: { ...parts.p2, number: undefined, part: own } } }), { date }).text;
  ok(/=PRODUCT\('N-7',/.test(out) && n(out, /PRODUCT_DEFINITION_FORMATION\('D',/g) === 1, 'MW.1549: the part\'s own number and revision');
  const pin = SB.readFileEntry(new TextEncoder().encode(out), 'rig.step', { asAssembly: true }).parts.find((p) => p.number === 'N-7');
  ok(!!pin && pin.revision === 'D' && pin.part.props.fields.map((f) => f.value).join() === 'N-7,D', 'MW.1549: read back into the part');
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
