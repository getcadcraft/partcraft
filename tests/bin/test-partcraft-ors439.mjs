#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: light
// time-limit: 120
/**
 * test-partcraft-ors439.mjs — the two small builds of rows ORS4.38 and ORS4.39 (release 0.16, app PartCraft):
 *   ORS4.38  Preview a configuration without applying it (config-preview.js; the card is config-preview-ui.js): a real part is built
 *            off to the side with the mesh kernel; the open part, its file and its configurations stay byte for byte as they were.
 *   ORS4.39  A part's own properties go into the files it exports: OBJ and PLY header lines, GLB asset.extras, 3MF metadata.
 *            A part with no property writes the files exactly as before. The properties survive a file save and open.
 * The browser look is tools/partcraft-test/browser-ors439.mjs.
 *   node bin/test-partcraft-ors439.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js');
const CP = await import(DEV + 'config-preview.js'), CPU = await import(DEV + 'config-preview-ui.js');
const X = await import(DEV + 'export.js'), XM = await import(DEV + 'export-mesh.js'), PP = await import(DEV + 'part-props.js');
const { holedPlate } = await import(path.join(REPO, 'tools/partcraft-test/param-sweep-fixture.mjs'));
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const build = async (p) => K.regenerate(p, M);   // the host's off-to-the-side build, here the mesh kernel itself
const rel = (a, b, r = 1e-6) => Number.isFinite(a) && Math.abs(a - b) <= r * Math.max(1, Math.abs(b));

// ---------------------------------------------------------------------------------------------------------------- ORS4.38
section('ORS4.38 preview: a real configuration, built off to the side');
const { part, ids } = await holedPlate();
part.configs = { rows: [
  { name: 'Thin', values: { thickness: 2, holes: 2 } },
  { name: 'Thick', values: { thickness: 10, holes: 2 } },
  { name: 'Four holes', values: { thickness: 4, holes: 4 } },
  { name: 'No holes', values: { thickness: 4, holes: 2 }, off: [ids.hole, ids.row] },
], active: null };
const now = await build(part);
const reading = CP.readingOf(part, now);
const V = (t, n) => 100 * 60 * t - n * Math.PI * 9 * t;   // plate, n holes of d 6 through it
ok(reading && rel(reading.volume, V(4, 2), 1e-3) && rel(reading.size[2], 4) && rel(reading.size[0], 100) && rel(reading.size[1], 60), `the open part reads 100 x 60 x 4 and its closed-form volume (${reading?.volume})`);
ok(reading.mass && rel(reading.mass.g, V(4, 2) * 2.7 / 1000, 1e-3), 'mass = volume x the aluminum density');

const before = P.toJSON(part), beforeObj = JSON.stringify(part);
const thick = await CP.previewRow(part, part.configs.rows[1], { build });
ok(thick.ok && rel(thick.size[2], 10) && rel(thick.volume, V(10, 2), 1e-3), `Thick previews at height 10 and volume ${thick.volume}`);
ok(thick.mass && rel(thick.mass.g, V(10, 2) * 2.7 / 1000, 1e-3), 'its mass follows');
ok(/^<svg /.test(thick.svg) && /<path d="M/.test(thick.svg) && /aria-label="Holed plate: Thick"/.test(thick.svg), 'it has an isometric line picture, named');
ok(P.toJSON(part) === before && JSON.stringify(part) === beforeObj, 'the open part is not touched (file text and object identical)');
ok(part.configs.active === null && part.params.vars[0].expr === '4', 'no configuration became active and no parameter moved');
const four = await CP.previewRow(part, part.configs.rows[2], { build });
ok(four.ok && rel(four.volume, V(4, 4), 1e-3), 'Four holes previews with the holes counted');
const nohole = await CP.previewRow(part, part.configs.rows[3], { build });
ok(nohole.ok && rel(nohole.volume, 100 * 60 * 4, 1e-3) && nohole.off.length >= 1 && nohole.off.includes(part.features.find((f) => f.id === ids.hole).name), `a row's turned-off features are built off and named: ${nohole.off.join(', ')}`);
const diff = CP.differences(reading, { size: thick.size, volume: thick.volume, mass: thick.mass });
ok(diff.length === 3 && diff.every((d) => !d.same), 'all three readings differ for Thick');
const same = CP.differences(reading, CP.readingOf(part, await build(part)));
ok(same.length === 3 && same.every((d) => d.same), 'the same part against itself says "same" three times');
section('ORS4.38 preview: refusals and failures');
const ruled = structuredClone(part);
ruled.rules = [{ id: 'r1', when: 'thickness > 8', then: 'refuse', message: 'Too thick for the press.' }];
const refused = await CP.previewRow(ruled, ruled.configs.rows[1], { build });
ok(!refused.ok && /Too thick for the press/.test(refused.message) && refused.refused.length === 1 && refused.svg === '', 'a configuration a rule refuses says so and draws nothing');
const bad = await CP.previewRow(part, { name: 'Gone', values: { nothing_here: 3 } }, { build });
ok(!bad.ok && bad.message.length > 0, 'a configuration naming a parameter the part lacks fails in words: ' + bad.message);
const thrown = await CP.previewRow(part, part.configs.rows[0], { build: async () => { throw new Error('kernel stopped'); } });
ok(!thrown.ok && thrown.message === 'kernel stopped', 'a build that throws is a failed preview');
const empty = await CP.previewRow(part, part.configs.rows[0], { build: async (p) => ({ results: new Map(p.features.map((f) => [f.id, { status: 'ok' }])), mesh: { positions: new Float32Array(0), indices: new Uint32Array(0) } }) });
ok(!empty.ok && empty.message === I18N.t('variants.err.no_solid'), 'an empty build is "no solid"');
let threw = false; try { await CP.previewRow(part, part.configs.rows[0], {}); } catch { threw = true; }
ok(threw, 'no build function is a programming error');
const nomat = structuredClone(part); delete nomat.material;
const nm = await CP.previewRow(nomat, nomat.configs.rows[1], { build });
ok(nm.ok && nm.mass === null && CP.differences(CP.readingOf(nomat, await build(nomat)), nm).length === 2, 'a part with no material previews with size and volume, no mass');
section('ORS4.38 preview: the cache key and the file');
const k1 = CPU.previewKey(part, part.configs.rows[1]);
const dens = structuredClone(part); dens.material.density = 7.8;
const moved = structuredClone(part); moved.configs.rows[1].values.thickness = 11;
ok(CPU.previewKey(dens, dens.configs.rows[1]) !== k1 && CPU.previewKey(moved, moved.configs.rows[1]) !== k1 && CPU.previewKey(part, part.configs.rows[1]) === k1, 'the key follows values and density, and is steady otherwise');
const back = P.readPart(P.toJSON(part)), back2 = P.readPart(P.toJSON(back));
ok(JSON.stringify(back.configs) === JSON.stringify(part.configs) && P.toJSON(back2) === P.toJSON(back), 'round trip: a part with configurations saves and opens with the same configurations, and again the same text; the preview adds nothing to the file');
ok(!/preview/i.test(P.toJSON(part)), 'the file holds no preview key');

// ---------------------------------------------------------------------------------------------------------------- ORS4.39
section('ORS4.39 properties in exported files');
const box = P.newPart('Bracket');
const S = await import(DEV + 'sketch.js');
const sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 20]);
const s1 = P.addFeature(box, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
P.addFeature(box, 'extrude', { sketch: s1.id, depth: 5 });
const g = K.regenerate(box, M);
const plainObj = XM.writeMesh('obj', XM.partScene(box, g.mesh, 'Bracket'), 'Bracket');
const plain3 = X.threeMf(g.mesh, 'Bracket');
ok(!/property/.test(new TextDecoder().decode(plainObj.data)), 'a part with no properties writes the OBJ with no property line');
const a = PP.addField(box, { name: 'Part number' }); PP.setValue(box, a.id, '1042-B');
const b = PP.addField(box, { name: 'Description', kind: 'text' }); PP.setValue(box, b.id, 'Mounting bracket, 40 x 20');
const c = PP.addField(box, { name: 'Approved', kind: 'yesno' }); PP.setValue(box, c.id, true);
const d = PP.addField(box, { name: 'Empty one' });
const e = PP.addField(box, { name: 'Weight', kind: 'number' }); PP.setValue(box, e.id, 12.5);
const f = PP.addField(box, { name: 'Two words', kind: 'text' }); PP.setValue(box, f.id, 'a  b');
const props = XM.propsOf(box);
ok(props.length === 5 && !props.some((p) => p.name === 'Empty one'), 'propsOf lists the fields that have a value (the empty one is left out)');
ok(props.find((p) => p.name === 'Approved').value === 'yes' && props.find((p) => p.name === 'Weight').value === '12.5', 'yes / no is English in a file and a number is plain');
const objText = new TextDecoder().decode(XM.writeMesh('obj', XM.partScene(box, g.mesh, 'Bracket'), 'Bracket').data);
const head = objText.split('\n').filter((l) => l.startsWith('#'));
ok(head.includes('# property Part number: 1042-B') && head.includes('# property Description: Mounting bracket, 40 x 20') && head.includes('# property Approved: yes'), 'OBJ header lines name each property');
const raw = X.objText(g.mesh, 'x', { props: [{ name: 'a\nv 1 2 3', value: 'x\r\nf 1 2 3' }] }).split('\n');
ok(raw.filter((l) => /^(v|f) /.test(l)).every((l) => l.split(' ').length >= 4 && !/^(v 1 2 3|f 1 2 3)$/.test(l)) && raw.some((l) => l === '# property a v 1 2 3: x f 1 2 3'), 'a line break inside a name or value cannot start a new line of the file');
ok(objText.split('\n').filter((l) => l.startsWith('v ')).length === new TextDecoder().decode(plainObj.data).split('\n').filter((l) => l.startsWith('v ')).length, 'the geometry is the same with and without properties');
const plyBytes = XM.writeMesh('ply', XM.partScene(box, g.mesh, 'Bracket'), 'Bracket').data;
const plyHead = new TextDecoder().decode(plyBytes.slice(0, plyBytes.indexOf(0x65 /* e */) > 0 ? 600 : 600)).split('end_header')[0];
ok(/comment property Part number: 1042-B/.test(plyHead) && /comment property Weight: 12\.5/.test(plyHead) && /element vertex \d+/.test(plyHead), 'PLY comment lines carry them, before the element lines');
const glb = XM.writeMesh('glb', XM.partScene(box, g.mesh, 'Bracket'), 'Bracket').data;
const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), jlen = dv.getUint32(12, true);
const json = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + jlen)));
ok(json.asset.extras.properties['Part number'] === '1042-B' && json.asset.extras.properties.Approved === 'yes' && json.asset.generator === 'PartCraft', 'GLB: asset.extras.properties holds them');
const plainGlb = XM.writeMesh('glb', XM.partScene(P.newPart('x'), g.mesh, 'x'), 'x').data;
const pj = JSON.parse(new TextDecoder().decode(plainGlb.slice(20, 20 + new DataView(plainGlb.buffer, plainGlb.byteOffset).getUint32(12, true))));
ok(!('extras' in pj.asset), 'GLB with no property has no extras');
// 3MF: a stored zip; find the model entry
const zip = X.threeMf(g.mesh, 'Bracket', { props: XM.propsOf(box) });
const asText = new TextDecoder('latin1').decode(zip);
ok(/xmlns:pc="https:\/\/getcadcraft\.com\/ns\/partcraft-properties"/.test(asText) && /<metadata name="pc:Part_number">1042-B<\/metadata>/.test(asText) && /<metadata name="Description">Mounting bracket, 40 x 20<\/metadata>/.test(asText), '3MF: metadata pc:Part_number, and the Description field is the file Description');
ok(/<metadata name="pc:Two_words">a  b<\/metadata>/.test(asText) && !/<metadata name="pc:Description"/.test(asText) && (asText.match(/name="Description"/g) || []).length === 1, '3MF: a name with a space is made safe; Description is not written twice');
ok(!/xmlns:pc/.test(new TextDecoder('latin1').decode(plain3)), '3MF with no properties has no extra namespace');
const esc = PP.addField(box, { name: 'Note <1>' }); PP.setValue(box, esc.id, 'a & b <c>');
const z2 = new TextDecoder('latin1').decode(X.threeMf(g.mesh, 'Bracket', { props: XM.propsOf(box) }));
ok(/pc:Note_1_">a &amp; b &lt;c&gt;<\/metadata>/.test(z2), '3MF: values are escaped');
const dup = P.newPart('Dup'); const d1 = PP.addField(dup, { name: 'A b' }); PP.setValue(dup, d1.id, '1'); const d2 = PP.addField(dup, { name: 'A_b' }); PP.setValue(dup, d2.id, '2');
const z3 = new TextDecoder('latin1').decode(X.threeMf(g.mesh, 'x', { props: XM.propsOf(dup) }));
ok(/pc:A_b">1</.test(z3) && /pc:A_b-2">2</.test(z3), '3MF: two names that come out the same stay apart');
section('ORS4.39 limits and the file');
const many = Array.from({ length: 150 }, (_, i) => ({ name: 'p' + i, value: 'v' + i }));
ok(X.cleanProps(many).length === 100 && X.cleanProps([{ name: 'x'.repeat(80), value: 'y'.repeat(500) }])[0].name.length === 40 && X.cleanProps([{ name: 'x'.repeat(80), value: 'y'.repeat(500) }])[0].value.length === 200, 'at most 100 properties, a name of 40 and a value of 200 characters');
ok(X.cleanProps([{ name: 'A', value: '1' }, { name: 'a', value: '2' }]).length === 1 && X.cleanProps(null).length === 0, 'a name once without regard to case; nothing is nothing');
const text = P.toJSON(box), again = P.readPart(text);
ok(P.toJSON(P.readPart(P.toJSON(again))) === P.toJSON(again) && JSON.stringify(again.props) === JSON.stringify(box.props) && XM.propsOf(again).length === XM.propsOf(box).length, 'round trip: the properties are saved in the file and the exports read the same after opening it');
const asmScene = XM.assemblyScene({ name: 'A', instances: [], parts: {} }, new Map(), new Map());
ok(!('props' in asmScene), 'an assembly scene carries no properties (its parts are not the assembly)');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
