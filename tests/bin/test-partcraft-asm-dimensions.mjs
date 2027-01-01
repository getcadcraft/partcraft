#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-asm-dimensions.mjs — MW.1433: dimensions on the views of an assembly drawing. They are placed with the sheet
 * editor's own tools (clicks on the sheet, as drawing-dims-ui.js gets them), measured between placed parts, kept in the
 * assembly file, worked out again when a part is moved, turned or edited, and drawn in the drawing files. Every expected
 * figure is hand arithmetic on three blocks.
 *   node bin/test-partcraft-asm-dimensions.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/partcraft/dev/'), DEV = pathToFileURL(APP).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
const is = (got, want, what) => ok(JSON.stringify(got) === JSON.stringify(want), what + (JSON.stringify(got) === JSON.stringify(want) ? '' : ': got ' + JSON.stringify(got) + ', expected ' + JSON.stringify(want)));
const guard = async (what, fn) => { try { await fn(); } catch (e) { ok(false, what + ': ' + e.message); } };

(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(APP + 'lang/en.json', 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), A = await import(DEV + 'assembly.js');
const { regenerate } = await import(DEV + 'kernel.js');
const SH = await import(DEV + 'asm-sheet.js'), DF = await import(DEV + 'drawing-file.js'), D = await import(DEV + 'drawing.js'), DM = await import(DEV + 'drawing-model.js');
const { sheetDxf } = await import(DEV + 'drawing-dxf.js');
const { annotateWith } = await import(DEV + 'gdt.js');
const { mountAsmDrawing } = await import(DEV + 'asm-drawing-ui.js'), { mountDrawingDims } = await import(DEV + 'drawing-dims-ui.js');
const M = await (await import(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)).default(); M.setup();

/** A block w wide (x), h deep and d high on the top plane, its middle over the origin; `bore`: a hole through it there. */
function block(name, w, h, d, bore = 0) {
  const part = P.newPart(name), sk = S.newSketch();
  S.addRect(sk, [-w / 2, -h / 2], [w / 2, h / 2]);
  if (bore) S.addCircle(sk, [0, 0], bore / 2);
  P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }).id, depth: d });
  return part;
}
const at = (x, y = 0, z = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const build = (p) => regenerate(P.readPart(P.toJSON(p.part)), M, { checkpoints: false });

/** The app with an assembly open: the assembly, its builds, and the drawing tools on its drawing. */
function open(asm) {
  const ST = { M, asm, asmBuilds: new Map(Object.entries(asm.parts).map(([pid, p]) => [pid, build(p)])), asmPlace: null };
  const place = () => { ST.asmPlace = A.placeAll(ST.asm, ST.asmBuilds); };
  place();
  const session = mountAsmDrawing(ST, { commitAsm: (label, fn) => fn() });
  session.ensure('');
  const said = [], state = { tool: null, pts: null, sel: null, sheetId: 's1', key: null };
  const ctx = { asm: session, get part() { return session.part; }, get regen() { return session.regen; }, drawingState: state, sheetView: { setAxis() {} } };
  const drawing = () => ST.asm.drawing;
  const composeOpts = (d) => ({ name: 'Rig', drawing: d, annotate: annotateWith(session.part), holes: null, model: null, asm: session.info(d) });
  const compose = () => {   // as drawing-export-ui.js: the views are made again when what they are made of has changed
    const key = session.key(drawing()) + DM.geometryKey(drawing());
    if (key !== state.key) { state.data = session.views(drawing()); state.key = key; }
    state.sheet = D.composeSheet(state.data, { ...composeOpts(drawing()), sheetId: 's1' });
    return state.sheet;
  };
  const tools = mountDrawingDims({ ctx, drawingOf: drawing, commitDrawing: (label, fn) => { fn(drawing()); compose(); }, composeShow: compose, composeOpts, status: (s) => said.push(s), renderProps() {}, updateTools() {}, viewName: (k) => k, viewAt: () => null, sheetClick() {} });
  compose();
  /** Clicks in a view, in the view's own millimetres, with a tool on; a pair of numbers, or (last) a place for the figure. */
  const dim = (tool, view, ...clicks) => {
    state.tool = tool; state.pts = null;
    for (const [u, v] of clicks) { const m = state.sheet.maps[view], p = m.toSheet(u, v); tools.click(tool, p[0], p[1]); }
    return drawing().dims?.at(-1);
  };
  return { ST, session, state, said, tools, compose, place, dim, drawing, text: (i = -1) => compose().dims.at(i)?.text, shown: () => compose().dims.map((q) => [q.text, !!q.lost]) };
}

// Base 60 wide from -30 to 30; Pin 10 wide round x = 60; Cap 20 wide round x = 110 with an 8 mm bore
function rig() {
  const asm = A.newAssembly('Rig');
  A.insertPart(asm, block('Base', 60, 40, 10), { place: at(0) });
  A.insertPart(asm, block('Pin', 10, 10, 30), { place: at(60) });
  A.insertPart(asm, block('Cap', 20, 20, 6, 8), { place: at(110) });
  return asm;
}

await guard('placing', () => {
  const app = open(rig()), v = app.state.data.views.front, [id1, id2, id3] = app.ST.asm.instances.map((i) => i.id);
  // what is up in the front view (the blocks stand on the top plane)
  const low = v.box.v0;
  is([v.box.u0, v.box.u1, v.box.v1 - low], [-30, 120, 30], 'the front view is 150 wide and 30 high, as the blocks say');
  const m = app.dim('dimh', 'front', [30, low + 10], [55, low + 30], [42, low + 40]);
  is(app.text(), '25', 'from the corner of the Base to the corner of the Pin: 55 - 30 = 25');
  ok(m?.refs.length === 2 && m.refs[0].inst === id1 && m.refs[1].inst === id2, 'its ends name the two placed parts');
  app.dim('dimv', 'front', [30, low + 10], [55, low + 30], [42, low + 20]);
  is(app.text(), '20', 'upright between the same two: 30 - 10 = 20');
  app.dim('dim', 'front', [12, low + 10], [12, low + 30]);
  is(app.text(), '60', 'one click on the top edge of the Base, one for the place: its length');
  app.dim('dimdiameter', 'top', [110 + 4 * Math.SQRT1_2, 4 * Math.SQRT1_2], [125, 15]);
  is(app.text(), 'Ø8', 'the bore of the Cap in the top view: its diameter');
  app.dim('dimchain', 'front', [-30, low + 10], [55, low + 30], [100, low + 6], [60, low + 50], [60, low + 50]);
  is(app.shown().slice(-2), [['85', false], ['45', false]], 'a chain over the three parts: 85 and 45');
  const n = app.drawing().dims.length;
  app.dim('dim', 'iso', [0, 0], [10, 10]);
  ok(app.drawing().dims.length === n && /pulled apart/.test(app.said.at(-1)), 'on the isometric view the tool says why it takes none');
  const extra = DM.addView(app.drawing(), { type: 'standard', std: 'iso' }); app.compose();
  app.said.length = 0; app.dim('dim', extra, [0, 0], [10, 10]);
  ok(app.drawing().dims.length === n && /pulled apart/.test(app.said.at(-1)), 'nor does an added isometric view, where a length is not true');
  DM.removeView(app.drawing(), extra); app.compose();
  app.dim('dim', 'front', [80, low + 25]);
  ok(app.drawing().dims.length === n && app.state.pts === null, 'a click beside the parts takes hold of nothing');

  // the parts change
  const all = () => app.shown().map((q) => q[0]);
  const inst = (id) => app.ST.asm.instances.find((i) => i.id === id);
  is(all(), ['25', '20', '60', 'Ø8', '85', '45'], 'all six');
  inst(id2).place = at(70); app.place();
  is(all(), ['35', '20', '60', 'Ø8', '95', '35'], 'the Pin moved 10 mm to the right: every figure that holds it follows');
  const a = app.ST.asm, pid = inst(id1).part, old = app.ST.asmBuilds.get(pid).mesh.indices.length;
  a.parts[pid].part = (() => { const p = P.readPart(P.toJSON(a.parts[pid].part)), sk = p.features[0].sketch; for (const q of sk.entities) if (q.type === 'point' && Math.abs(q.x) === 30) q.x = Math.sign(q.x) * 25; return p; })();
  app.ST.asmBuilds.set(pid, build(a.parts[pid])); app.place();
  ok(app.ST.asmBuilds.get(pid).mesh.indices.length === old, '(the narrower Base has as many triangles as before)');
  is(app.compose().maps.front && app.state.data.views.front.box.u0, -25, 'the Base is 50 wide now: the views are made again');
  is(all(), ['40', '20', '50', 'Ø8', '90', '35'], 'and every figure that holds the Base follows');
  inst(id3).place = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 110, 0, 0, 1]; app.place();
  is(all(), ['40', '20', '50', 'Ø8', '90', '55'], 'the Cap turned half round: the corner held is now its right side (120 - 65)');

  // kept in the assembly file
  const j = JSON.parse(A.toJSON(a));
  is(j.version, 49, 'the assembly file says version 49, so an older PartCraft refuses it instead of losing what a dimension holds');
  const back = open(A.readAssembly(A.toJSON(a)));
  is(back.shown(), app.shown(), 'saved and opened again: the same figures, none marked as lost');
  const bare = JSON.parse(JSON.stringify(j)); delete bare.drawing.dims;
  ok(JSON.parse(A.toJSON(A.readAssembly(JSON.stringify(bare)))).version < 48, 'without dimensions the file keeps its older version');
  const bad = JSON.parse(JSON.stringify(j)); bad.drawing.dims[0].refs[0].w = [1, 2];
  let read = null; try { read = A.readAssembly(JSON.stringify(bad)); } catch { /* refused: fine as well */ }
  ok(!read || !read.drawing.dims.some((q) => q.refs.some((r) => r.inst && r.w.length !== 16)), 'a hold with a broken placement is not read');

  // the drawing files: each page is composed by asmSheets, as asm-files.js has it for PDF, DXF and DWG
  const page = SH.asmSheets(SH.asmScene(a, app.ST.asmBuilds, app.ST.asmPlace.world), a, app.ST.asmBuilds, app.drawing(), M).compose('s1'), dxf = sheetDxf(page);
  for (const w of ['40', '55']) ok(page.texts.some((q) => q.text === w) && new RegExp(`\\n\\s*1\\r?\\n${w}\\r?\\n`).test(typeof dxf === 'string' ? dxf : new TextDecoder().decode(dxf)), `the figure ${w} is on the page and in the DXF`);

  // a tolerance frame on a dimension (the button in its panel)
  const plain = JSON.parse(JSON.stringify(app.drawing()));
  app.tools.addFrame(app.drawing().dims[0].id);
  ok(app.compose().notes.some((q) => q.kind === 'fcf' && q.onDim === app.drawing().dims[0].id), 'a tolerance frame hangs on a dimension of an assembly drawing');
  app.ST.asm.drawing = plain;

  // a view that leaves a part out leaves its dimensions out
  const off = JSON.parse(JSON.stringify(app.drawing()));
  DM.setHideBodies(app.drawing(), 'front', [id2]); app.state.key = null;
  is(all(), ['50', 'Ø8'], 'with the Pin left out of the front view, what holds the Pin is not drawn there');
  app.ST.asm.drawing = off; app.state.key = null;

  // a drawing file of its own, drawn from its snapshot
  const made = DF.sheetsOfAsm(a, 'Drawing 1'), d = app.drawing();
  const text = DF.toJSON({ name: 'Rig', link: { path: 'Rig.partcraft-asm.json', name: 'Rig', stamp: { hash: DF.stampOf(a) } }, sheets: made.sheets, at: 0, settings: {}, snapshot: [DF.freeze(a, app.session.views(d), app.session.info(d), app.session.scene)] });
  is(JSON.parse(text).version, 4, 'a drawing file with them says version 4');
  const doc = DF.readDoc(text), ask = (q) => D.composeSheet(DF.frozenData(doc.snapshot[0]), { name: 'Rig', drawing: q, sheetId: 's1', asm: DF.frozenInfo(doc.snapshot[0], q) }).dims.map((x) => [x.text, !!x.lost]);
  is(ask(doc.sheets[0].drawing), app.shown(), 'a drawing file without its assembly shows the same figures');
  const less = JSON.parse(JSON.stringify(doc.sheets[0].drawing)); less.dims.splice(1, 1); less.dims[0].off[1] += 3;
  is(ask(less).map((q) => q[0]), ['40', '50', 'Ø8', '90', '55'], 'also after one is deleted and another moved on the sheet');
  ok(!DF.templateOf(doc, 'x').sheets[0].drawing.dims, 'a template takes no dimension of this assembly along');

  // what a dimension held is gone
  a.instances = a.instances.filter((i) => i.id !== id2); app.place();
  is(app.shown(), [['30 (?)', true], ['20 (?)', true], ['50', false], ['Ø8', false], ['80 (?)', true], ['65 (?)', true]], 'the Pin deleted: what held it is marked (?) and drawn to where the Pin stood when it was placed (55 and 65)');
  const first = app.drawing().dims[0].id;
  app.tools.attach(first); const q = app.state.sheet.maps.front.toSheet(100, low + 6); app.tools.click('attach', q[0], q[1]);
  is(app.shown()[0], ['75', false], 'Attach again, on the corner of the Cap: 100 - 25 = 75');
});

await guard('turned part', () => {
  const asm = A.newAssembly('Rig');
  A.insertPart(asm, block('Base', 60, 40, 10), { place: at(0) });
  const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
  // the second block stands turned 30 degrees in the top view
  const basis = D.VIEWS.top, turn = (v) => { const u = v[0] * basis.right[0] + v[1] * basis.right[1] + v[2] * basis.right[2], w = v[0] * basis.up[0] + v[1] * basis.up[1] + v[2] * basis.up[2], k = v[0] * basis.dir[0] + v[1] * basis.dir[1] + v[2] * basis.dir[2]; return [0, 1, 2].map((i) => (u * c - w * s) * basis.right[i] + (u * s + w * c) * basis.up[i] + k * basis.dir[i]); };
  const X = turn([1, 0, 0]), Y = turn([0, 1, 0]), Z = turn([0, 0, 1]);
  A.insertPart(asm, block('Arm', 40, 10, 10), { place: [...X, 0, ...Y, 0, ...Z, 0, 100 * basis.right[0], 100 * basis.right[1], 100 * basis.right[2], 1] });
  const app = open(asm), along = (k, d) => [100 + k * c - d * s, k * s + d * c];
  app.dim('dimaligned', 'top', along(8, 5), [95, 40]);
  is(app.text(), '40', 'the long edge of a part that stands at an angle: its own length, 40');
  app.dim('dimangle', 'top', [0, 20], along(8, 5), [60, 24]);
  ok(/^(30|150)°$/.test(app.text()), 'the angle between the two parts: ' + app.text());
  is(open(A.readAssembly(A.toJSON(asm))).shown(), app.shown(), 'both are the same in the file opened again');
});

await guard('a new part after the last one was deleted', () => {
  const app = open(rig()), a = app.ST.asm, low = app.state.data.views.front.box.v0, last = a.instances[2];
  app.dim('dimh', 'front', [30, low + 10], [100, low + 6], [42, low + 40]);
  is(app.shown(), [['70', false]], 'from the Base to the Cap, the part put in last: 100 - 30 = 70');
  a.instances = a.instances.filter((i) => i !== last); delete a.parts[last.part];
  const b = A.readAssembly(A.toJSON(a)), id = A.insertPart(b, block('Other', 14, 14, 9), { place: at(200) }).id;
  ok(id !== last.id && !b.instances.slice(0, -1).some((i) => i.id === id), 'the Cap deleted, saved, opened again, another part put in: it gets an id of its own, ' + id);
  is(open(b).shown(), [['70 (?)', true]], 'so the dimension stays marked (?) and does not take hold of the other part');
  const odd = JSON.parse(A.toJSON(a)); odd.seq = 1e12;
  ok(A.readAssembly(JSON.stringify(odd)).seq < 1e3, 'a counter out of range in a file is not taken');
});

await guard('a part cut in the assembly', () => {
  const app = open(rig()), low = app.state.data.views.front.box.v0;
  app.dim('dimv', 'front', [30, low + 10], [55, low + 30], [42, low + 20]);
  app.dim('dimh', 'front', [30, low + 10], [55, low], [42, low - 20]);
  is(app.shown(), [['20', false], ['25', false]], 'the top and the foot of the Pin');
  // what an assembly cut does (asm-cuts-ui.js meshFor): this placed part is drawn from another mesh, here one 20 mm high
  const short = build({ part: block('Short', 10, 10, 20) }).mesh, pin = app.ST.asm.instances[1].id;
  app.ST.cuts = { meshFor: (i, mesh) => (i.id === pin ? short : mesh) }; app.ST.asm.cuts = [{}];
  is(app.shown(), [['20 (?)', true], ['25', false]], 'its top cut off: the dimension to the corner that is gone says so, the one to its foot stays');
  const n = app.drawing().dims.length;
  app.dim('dimv', 'front', [30, low + 10], [55, low + 30]);
  ok(app.drawing().dims.length === n && app.state.pts.list.length === 1, 'and the corner that is gone cannot be picked');
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
