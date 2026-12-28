#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-step-body-products.mjs — MW.1549: a single part's STEP file with a product for each body, see-through bodies per body, the part
 * number and revision written and read back, and save('x.step') in CraftScript. The part has three named bodies (Exact Solids,
 * nurbs engine), the middle one at 40 % opacity, Part number P-1001, Revision C.
 *   node tools/partcraft-test/test-step-body-products.mjs [--verbose]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);

await import('./fixtures.mjs');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(fileURLToPath(DEV + 'lang/en.json'), 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), BD = await import(DEV + 'bodies.js'), PP = await import(DEV + 'part-props.js');
const RD = await import(DEV + 'step/read.js'), MI = await import(DEV + 'meshimport.js'), SB = await import(DEV + 'step-batch.js'), KM = await import(DEV + 'kernel.js');
const { partStep } = await import(DEV + 'step-script.js');
const { finishStep, splitShells } = await import(DEV + 'step-body-products.js');
const { ownNamed } = await import(DEV + 'step-names.js');
const { exportBytes } = await import(DEV + 'agents.js');
const { assemblyStep } = await import(DEV + 'step-asm-write.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const exact = (part) => buildExact(part, { N, reg, async smlib() { throw new Error('not needed'); } }, { checkpoints: false });
const enc = (t) => new TextEncoder().encode(t);

const threeBoxes = async (name = 'Three', { names = ['Base', 'Window', 'Cap'], clear = 1, props = [['Part number', 'P-1001'], ['Revision', 'C']] } = {}) => {
  const part = P.newPart(name);
  for (let i = 0; i < names.length; i++) {
    const sk = S.newSketch(); S.addRect(sk, [i * 20, 0], [i * 20 + 10, 10]);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: f.id, depth: 10, ...(i ? { op: 'new' } : {}) });
  }
  const regen = await exact(part);
  regen.bodies.forEach((b, i) => BD.setBodyName(part, b.id, names[i]));
  if (clear >= 0) BD.setBodyDisplay(part, regen.bodies[clear].id, 'opacity', 0.4);
  for (const [n, v] of props) PP.setValue(part, PP.addField(part, { name: n }).id, v);
  return { part, regen };
};
const products = (t) => [...t.matchAll(/=PRODUCT\('((?:[^']|'')*)','((?:[^']|'')*)'/g)].map((m) => [m[1], m[2]]);
const formations = (t) => [...t.matchAll(/=PRODUCT_DEFINITION_FORMATION\('((?:[^']|'')*)'/g)].map((m) => m[1]);
const clearness = (t) => [...t.matchAll(/SURFACE_STYLE_TRANSPARENT\(([^)]*)\)/g)].map((m) => +m[1]);
/** File › Open of a STEP text, as drawing-export-ui.js importMesh makes the part. */
function openFile(text) {
  const bytes = enc(text), read = MI.meshFromStep(RD.readStep(bytes)), fixed = MI.repairMesh(read);
  let styles = MI.stepColourRuns(read.step);
  const own = ownNamed(read.step, text), kept = own && MI.stepStyles(own);
  if (kept) styles = kept;
  const part = P.newPart('Opened');
  const g = P.addFeature(part, 'import', { file: 'x.step', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report, ...(styles ? { solids: styles.solids, ...(styles.fcol ? { fcol: styles.fcol } : {}) } : {}) });
  SB.keepOpacity(part, g, read.step.solids, fixed.indices.length / 3, { whole: true });
  const found = SB.productIds(SB.scanProducts(bytes).top, bytes);
  const { fillPartIds } = BODIES;
  fillPartIds(part, found);
  const regen = KM.regenerate(part, M);
  return { part, regen, ids: found, labels: (regen.bodies || []).map((b) => BD.bodyLabel(part, b.id)), clear: (BD.bodyLook(part, regen)?.clear || []).map((c) => [c.opacity, c.faces ? c.faces.size : 'all']) };
}
const BODIES = await import(DEV + 'step-body-products.js');
const std = (part) => [PP.standardText(part, 'number'), PP.standardText(part, 'revision')].join('/');

const { part, regen } = await threeBoxes();
ok(regen.bodies.length === 3 && regen.faceBody.length === 18, 'the fixture has three bodies');
for (const schema of ['ap242', 'ap214', 'ap203']) for (const faceted of [false, true]) {
  const tag = schema + (faceted ? ' faceted' : '');
  section(tag);
  const one = partStep(part, regen, { schema, faceted }).text;
  ok(products(one).length === 1 && products(one)[0].join() === 'P-1001,Three', tag + ': one product, id the part number');
  ok(formations(one).join() === 'C', tag + ': the formation id is the revision');
  ok(clearness(one).join() === '0.6', tag + ': one transparency of 0.6');
  const r1 = RD.readStep(enc(one));
  ok(r1.solids.length === 3 && r1.solids.filter((x) => x.alpha === 0.4).length === 1, tag + ': read back, one solid at 40 %');
  const o1 = openFile(one);
  ok(o1.regen.bodies.length === 3 && o1.clear.length === 1 && o1.clear[0][0] === 0.4, tag + ': opened, three bodies and the clear one at 40 %');
  ok(o1.labels.join() === 'Base,Window,Cap', tag + ': opened, the bodies keep their names (' + o1.labels.join() + ')');
  ok(std(o1.part) === 'P-1001/C', tag + ': opened, number and revision in the properties');
  const each = partStep(part, regen, { schema, faceted, bodiesAsProducts: true });
  ok(each.bodies === 3 && products(each.text).map((p) => p[1]).join() === 'Three,Base,Window,Cap', tag + ': four products, named');
  ok(products(each.text)[0][0] === 'P-1001' && formations(each.text).join() === 'C,,,', tag + ': number and revision on the top product');
  ok((each.text.match(/NEXT_ASSEMBLY_USAGE_OCCURRENCE\(/g) || []).length === 3 && clearness(each.text).join() === '0.6', tag + ': three usages, one see-through');
  const ids = new Set([...each.text.matchAll(/^#(\d+)=/gm)].map((m) => m[1]));
  ok(ids.size === (each.text.match(/^#\d+=/gm) || []).length && [...each.text.replace(/'(?:[^']|'')*'/g, "''").matchAll(/#(\d+)/g)].every((m) => ids.has(m[1])), tag + ': record numbers unique, every reference resolves');
  const bytes = enc(each.text), asm = SB.readFileEntry(bytes, 'Three.step', { asAssembly: true });
  ok(asm.parts.map((p) => p.name).join() === 'Base,Window,Cap', tag + ': Open as assembly lists three parts');
  ok(asm.parts.map((p) => p.part.bodyInfo?.f0?.opacity || 1).join() === '1,0.4,1', tag + ': the clear part stays clear');
  const o2 = openFile(each.text);
  ok(o2.labels.join() === 'Base,Window,Cap' && o2.clear[0]?.[0] === 0.4 && std(o2.part) === 'P-1001/C', tag + ': File, Open gives three named bodies (' + o2.labels.join() + ' ' + std(o2.part) + ')');
  const again = partStep(o2.part, o2.regen, { schema, faceted }).text;
  ok(clearness(again).join() === '0.6' && products(again)[0][0] === 'P-1001', tag + ': the opened file is written again with the same');
}

section('the agent tool');
for (const bodiesAsProducts of [false, true]) {
  const x = await exportBytes(regen, 'step', 'Three', part, { bodiesAsProducts });
  const t = new TextDecoder().decode(x.bytes), want = partStep(part, regen, { bodiesAsProducts }).text;
  ok(JSON.stringify(products(t)) === JSON.stringify(products(want)) && formations(t).join() === formations(want).join() && clearness(t).join() === '0.6', 'part_export writes the same products (' + bodiesAsProducts + ')');
}
ok(partStep(part, regen, { bodiesAsProducts: true }).text.includes("'PartCraft bodies as products'"), 'the file says its components are bodies');
ok(finishStep('x', {}).text === 'x' && splitShells('DATA;\nENDSEC;', regen) === 'DATA;\nENDSEC;', 'nothing to do, nothing changed');

section('a part with one body, no number, solid');
{
  const { part: p, regen: r } = await threeBoxes('Solo', { names: ['Solo'], clear: -1, props: [] });
  const t = partStep(p, r, { bodiesAsProducts: true }).text;
  ok(products(t).length === 1 && products(t)[0].join() === 'Solo,Solo' && formations(t).join() === '' && !clearness(t).length, 'one product, name as id, nothing added');
  ok(std(openFile(t).part) === '/', 'nothing is filled from a file whose id equals its name');
}
section('two bodies with one name');
{
  const { part: p, regen: r } = await threeBoxes('Pair', { names: ['Pin', 'Pin'], clear: -1, props: [] });
  const t = partStep(p, r, { bodiesAsProducts: true }).text;
  ok(new Set(products(t).map((x) => x[0])).size === 3, 'product ids stay unique');
}

section('(h) either order of the styles, and a file from before');
{
  const one = partStep(part, regen).text;
  const swapped = one.replace(/SURFACE_SIDE_STYLE\(''\s*,\s*\((#\d+),(#\d+)\)\)/g, "SURFACE_SIDE_STYLE('',($2,$1))");
  ok(swapped !== one && RD.readStep(enc(swapped)).solids.filter((x) => x.alpha === 0.4).length === 1, 'the rendering style first reads the same opacity');
}

section('(g) an assembly');
{
  const a = await threeBoxes('Window frame', { clear: 1, props: [['Part number', 'F-1'], ['Revision', 'A']] });
  const b = await threeBoxes('Block', { names: ['Block'], clear: -1, props: [['Part number', 'B-2'], ['Revision', 'B']] });
  for (const schema of ['AP242', 'AP214', 'AP203']) {
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], far = I.slice(); far[13] = 100;
    const out = assemblyStep({ name: 'Rig', schema, parts: { a: { name: 'Window frame', part: a.part, regen: a.regen }, b: { name: 'Block', part: b.part, regen: b.regen } }, instances: [{ part: 'a', name: 'Window frame<1>', matrix: I }, { part: 'b', name: 'Block<1>', matrix: far }] }).text;
    ok(products(out).map((p) => p[0]).sort().join() === 'B-2,F-1,Rig', schema + ': numbers from the parts’ own properties');
    ok(formations(out).sort().join() === ',A,B', schema + ': revisions written');
    const got = SB.readFileEntry(enc(out), 'Rig.step', { asAssembly: true });
    const frame = got.parts.find((p) => p.name === 'Window frame'), block = got.parts.find((p) => p.name === 'Block');
    ok(frame.number === 'F-1' && block.number === 'B-2' && std(frame.part) === 'F-1/A' && std(block.part) === 'B-2/B', schema + ': numbers and revisions back');
    const info = Object.values(frame.part.bodyInfo || {}).map((e) => e.opacity);
    ok(info.join() === '0.4' && !Object.values(block.part.bodyInfo || {}).some((e) => e.opacity), schema + ': one clear body among solid ones stays clear (' + info.join() + ')');
    const built = KM.regenerate(frame.part, M);
    ok((BD.bodyLook(frame.part, built)?.clear || []).map((c) => c.opacity + ':' + c.faces.size).join() === '0.4:6', schema + ': and shows see-through');
    const proj = SB.buildProject([{ name: 'Rig.step', result: got.result, parts: got.parts }], 'Rig', { tree: true });
    ok(Object.values(proj.asm.parts).map((p) => p.number).sort().join() === 'B-2,F-1' && Object.values(proj.asm.parts).every((p) => p.part.props?.fields?.length === 2), schema + ': the project’s parts keep both');
  }
}

section('(f) save() from a script');
{
  const CS = await import(DEV + 'cs-all.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1549-'));
  const step = { part: (o) => partStep(part, regen, o) };
  const { modelStep } = await import(DEV + 'step-script.js');
  step.model = modelStep;
  CS.IO.setIoHost(CS.IO.nodeFs(dir, { step }));
  const rt = CS.makeRuntime({ budget: 1e8, onPrint() {}, onDisplay() {} });
  const run = (src, lang = 'craft') => rt.run(src, { lang, file: 'a.' + lang });
  let r = await run("save('out.step', struct('bodiesAsProducts', true));");
  const t = r.ok ? fs.readFileSync(path.join(dir, 'out.step'), 'utf8') : '';
  ok(r.ok && products(t).map((p) => p[1]).join() === 'Three,Base,Window,Cap', 'save(.step, bodiesAsProducts) writes the menu’s products ' + (r.ok ? '' : r.error?.message));
  r = await run("save('o.stp', struct('schema', 'ap203', 'faceted', true));");
  const t2 = r.ok ? fs.readFileSync(path.join(dir, 'o.stp'), 'utf8') : '';
  ok(t2.includes('AP203_') && t2.includes('FACETED_BREP(') && products(t2).length === 1, 'schema and faceted options, .stp ending');
  r = await run("n = save('p.step');");
  ok(r.ok && fs.existsSync(path.join(dir, 'p.step')), 'save with no options');
  r = await run("save('q.step', struct('schema', 'ap999'));");
  ok(!r.ok && /ap242/.test(r.error?.message || ''), 'an unknown schema is refused');
  r = await run("cs.save('lua.step', cs.struct({ bodiesAsProducts = true }))", 'lua');
  ok(r.ok && fs.existsSync(path.join(dir, 'lua.step')) && products(fs.readFileSync(path.join(dir, 'lua.step'), 'utf8')).length === 4, 'the Lua form ' + (r.ok ? '' : r.error?.message));
  r = await run("save('ts.step', { bodiesAsProducts: true });", 'ts');
  ok(r.ok && products(fs.readFileSync(path.join(dir, 'ts.step'), 'utf8')).length === 4, 'the TypeScript form ' + (r.ok ? '' : r.error?.message));
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
