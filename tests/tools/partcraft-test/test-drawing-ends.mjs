#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-drawing-ends.mjs — 0.16 MW.1725: how dimension lines and leaders end (drawing-ends.js): the shapes, the order of the
 * four levels, what a file keeps, the version, a copied sheet, a template, and the composed sheet and its SVG, DXF, DWG and PDF.
 *   node tools/partcraft-test/test-drawing-ends.mjs [--verbose]   (or runDrawingEndsTests() from bin/test-partcraft.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runDrawingEndsTests({ ok, section, M = null }) {
  const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), D = await import(DEV + 'drawing.js');
  const E = await import(DEV + 'drawing-ends.js'), DM = await import(DEV + 'drawing-model.js'), A = await import(DEV + 'drawing-anchors.js'), DD = await import(DEV + 'drawing-dims.js');
  const G = await import(DEV + 'gdt.js'), I = await import(DEV + 'drawing-items.js'), CP = await import(DEV + 'drawing-sheet-copy.js'), TPL = await import(DEV + 'drawing-template.js');
  const W = await import(DEV + 'drawing-svg.js'), X = await import(DEV + 'drawing-dxf.js'), DF = await import(DEV + 'drawing-file.js');
  const { solveSketch } = await import(DEV + 'solver.js');
  const I18N = await import(DEV + 'i18n.js');
  try { I18N.init({ strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) }); } catch { /* optional */ }
  if (!M) { const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')); M = await Module(); M.setup(); }
  const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
  const clone = (x) => JSON.parse(JSON.stringify(x));

  section('MW.1725 ends: the five shapes');
  const at = [10, 20], dir = [1, 0];
  const arrow = E.endShape('arrow', at, dir), open = E.endShape('open', at, dir), slash = E.endShape('slash', at, dir), dot = E.endShape('dot', at, dir), none = E.endShape('none', at, dir);
  ok(arrow.segs.length === 0 && JSON.stringify(arrow.fills) === JSON.stringify([{ pts: [[10, 20], [7, 20.9], [7, 19.1]] }]), 'the arrow is the filled head drawings always had: 3 long, 1.8 wide');
  ok(open.fills.length === 0 && open.segs.length === 2 && open.segs.every((s) => near(s[2], 10) && near(s[3], 20) && near(s[0], 7) && near(Math.abs(s[1] - 20), 0.9)), 'an open arrow is two strokes to the point');
  ok(slash.fills.length === 0 && slash.segs.length === 1 && near((slash.segs[0][0] + slash.segs[0][2]) / 2, 10) && near((slash.segs[0][1] + slash.segs[0][3]) / 2, 20) && near(slash.segs[0][2] - slash.segs[0][0], slash.segs[0][3] - slash.segs[0][1]), 'a slash is one 45 degree stroke through the point');
  ok(JSON.stringify(E.endShape('slash', at, [-1, 0]).segs.map((s) => s.map((v) => +v.toFixed(6)))) === JSON.stringify(slash.segs.map((s) => s.map((v) => +v.toFixed(6)))), 'both ends of a line tick the same way');
  ok(dot.segs.length === 0 && dot.fills.length === 1 && dot.fills[0].pts.length === 12 && dot.fills[0].pts.every((p) => near(Math.hypot(p[0] - 10, p[1] - 20), 0.6)), 'a dot is a filled circle of radius 0.6');
  ok(!none.fills.length && !none.segs.length, 'none draws nothing');

  section('MW.1725 ends: the order of the levels');
  const dim = { end: 'dot' }, sheet = { dimEnd: 'open', leaderEnd: 'slash' }, dr = { dimEnd: 'slash', leaderEnd: 'dot' };
  ok(E.resolveEnd('none', dim, sheet, dr) === 'none' && E.resolveEnd(undefined, dim, sheet, dr) === 'dot' && E.resolveEnd(undefined, {}, sheet, dr) === 'open'
    && E.resolveEnd(undefined, {}, {}, dr) === 'slash' && E.resolveEnd(undefined, {}, {}, {}) === 'arrow' && E.resolveEnd(undefined, null, null, null) === 'arrow', 'end, dimension, sheet, drawing, arrow');
  ok(E.resolveLeader('none', sheet, dr) === 'none' && E.resolveLeader(undefined, sheet, dr) === 'slash' && E.resolveLeader(undefined, {}, dr) === 'dot' && E.resolveLeader(undefined, {}, {}) === 'arrow', 'a leader: its own, sheet, drawing, arrow');

  // ------------------------------------------------ a 100 × 50 × 20 plate with a hole, two sheets
  const part = P.newPart('Plate'), sk = S.newSketch();
  const rect = S.addRect(sk, [0, 0], [100, 50]);
  S.addConstraint(sk, 'coincident', [sk.entities.find((e) => e.id === sk.entities.find((q) => q.id === rect.lines[0]).p1).id, 'O']);
  S.addConstraint(sk, 'distance', [rect.lines[0]]); S.addConstraint(sk, 'distance', [rect.lines[1]]);
  S.addCircle(sk, [30, 20], 6);
  solveSketch(sk);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
  const regen = K.regenerate(part, M);
  const build = (drawing) => {
    const data = D.meshViews(regen.mesh, { M, section: drawing.section, drawing });
    const model = DD.dimModel({ ...part, drawing }, regen, D.partHoles(part, regen));
    const sheets = D.composeSheets(data, { name: 'Test', date: new Date('2026-12-25T00:00:00Z'), drawing, annotate: G.annotateWith(part), model });
    return { data, model, sheets };
  };
  const drawing = { section: null, detail: null, notes: [], sheet: 'a2', scale: 1, noOverall: true };
  DM.addSheet(drawing, { size: 'a2' });
  const two = DM.addView(drawing, { type: 'standard', std: 'top' }, 's2');
  let b = build(drawing);
  const pick = (view, uv, want, k) => A.stored(A.pickAnchor(A.viewCandidates(b.model.ix, b.sheets[k].maps[view].basis), uv, 0.4, want).anchor);
  const dimsOn = (view, k) => {
    const c00 = pick(view, [0, 0], ['point'], k), c10 = pick(view, [100, 0], ['point'], k);
    const lin = DD.addDim(drawing, { view, type: 'h', refs: [c00, c10], off: [0, -14] });
    const ang = DD.addDim(drawing, { view, type: 'angle', refs: [pick(view, [0, 25], ['line'], k), pick(view, [50, 0], ['line'], k)], off: [12, 12] });
    const rad = DD.addDim(drawing, { view, type: 'radius', refs: [pick(view, [36, 20], ['point', 'circle'], k)], off: [14, 12] });
    I.addItem(drawing, { kind: 'leader', view, at: [70, 30], off: [15, 15], s: 'Note ' + view, h: 3.5 });
    return { lin, ang, rad };
  };
  const one = dimsOn('top', 0), other = dimsOn(two, 1);
  drawing.notes = [
    { id: 'g1', kind: 'fcf', view: 'top', at: [80, 0], off: [10, -30], char: 'flatness', dia: false, tol: 0.1, mod: '', datums: [] },
    { id: 'g2', kind: 'weld', view: 'top', at: [60, 50], off: [15, 30], arrow: { type: 'fillet', size: '3', length: '' }, other: null, around: false, field: false, tail: '' },
  ];
  drawing.notes = G.readNotes(drawing.notes);

  /** What ends one composed sheet has: the dimensions' own segments and fills, told apart by shape. */
  const ends = (d, k) => {
    const made = DD.sheetDims(d, b.sheets[k].maps, b.data, DD.dimModel({ ...part, drawing: d }, regen, []), null, DM.sheetsOf(d)[k]);
    const size = (f) => f.pts.length;
    const ticks = made.thin.filter((s) => near(Math.hypot(s[2] - s[0], s[3] - s[1]), 3));
    return { arrows: made.fills.filter((f) => size(f) === 3).length, dots: made.fills.filter((f) => size(f) === 12).length, slashes: ticks.length, thin: made.thin.length };
  };
  b = build(drawing);
  section('MW.1725 ends: two sheets, drawing and sheet and one dimension');
  const plain = [ends(drawing, 0), ends(drawing, 1)];
  ok(plain.every((e) => e.arrows === 5 && !e.dots), 'nothing chosen: a linear and an angle dimension with two arrows each and a radius with one (' + plain.map((e) => e.arrows) + ')');
  ok(P.fileVersion({ ...part, drawing: { ...drawing, items: [] } }) < 251, 'a drawing with none of the choices keeps its old version');
  drawing.dimEnd = 'slash';
  let e = [ends(drawing, 0), ends(drawing, 1)];
  ok(e.every((q) => !q.arrows && !q.dots && q.slashes >= 5), 'drawing ends slash: every dimension on both sheets (' + e.map((q) => q.slashes) + ')');
  drawing.sheets[0].dimEnd = 'dot';
  e = [ends(drawing, 0), ends(drawing, 1)];
  ok(e[1].dots === 5 && !e[1].arrows && !e[0].dots && e[0].slashes >= 5, 'sheet 2 dots, sheet 1 keeps slashes');
  const lin = DD.dimById(drawing, one.lin);
  lin.end1 = 'open'; lin.end2 = 'none';
  const after = ends(drawing, 0);
  ok(after.slashes === e[0].slashes - 2 && !after.arrows && !after.dots, 'one dimension: open at the start, nothing at the far end, the others unchanged');
  { // the strokes of that one dimension: two open-arrow strokes meet at the start
    const g = DD.sheetDims({ ...drawing, dims: [lin] }, b.sheets[0].maps, b.data, DD.dimModel({ ...part, drawing }, regen, []), null, DM.sheetsOf(drawing)[0]);
    const stroke = g.thin.filter((s) => near(Math.hypot(s[2] - s[0], s[3] - s[1]), Math.hypot(3, 0.9)));
    ok(stroke.length === 2 && near(stroke[0][2], stroke[1][2]) && near(stroke[0][3], stroke[1][3]), 'the open arrow is drawn at one end only');
  }
  DM.setSheet(drawing, 's1', { dimEnd: 'arrow' });
  ok(drawing.s1DimEnd === 'arrow' && drawing.dimEnd === 'slash' && ends(drawing, 0).arrows === 3, 'sheet 1 keeps its own choice apart from the drawing\'s');
  DM.setSheet(drawing, 's1', { dimEnd: null });

  section('MW.1725 ends: leaders');
  const fillsOf = (sh, id) => { const g = G.annotationGeometry(drawing.notes.find((n) => n.id === id), [0, 0], { drawing, sheet: DM.sheetsOf(drawing)[0] }); return g; };
  ok(fillsOf(0, 'g1').fills.some((f) => f.pts.length === 3), 'a tolerance frame ends in an arrow while nothing is chosen');
  const count = (n) => build(drawing).sheets.map((s) => s.fills.filter((f) => f.pts.length === n).length);
  drawing.leaderEnd = 'dot';
  ok(fillsOf(0, 'g1').fills.every((f) => f.pts.length !== 3) && fillsOf(0, 'g1').fills.some((f) => f.pts.length === 12) && fillsOf(0, 'g2').fills.some((f) => f.pts.length === 12), 'leader ends dot: frame and weld end in dots');
  ok(count(3).every((n) => n === 0), 'and the note leaders too: no arrowhead left on either sheet');
  const n1 = drawing.items[0];
  n1.head = 'none';
  const before = count(12);
  n1.head = 'dot';
  ok(count(12)[0] === before[0] + 1, 'a note set to None keeps none while the others follow');
  delete n1.head;
  drawing.leaderEnd = undefined; delete drawing.leaderEnd;
  drawing.sheets[0].leaderEnd = 'open';
  ok(count(3)[1] === 0, 'a sheet\'s own leader end wins on that sheet');
  delete drawing.sheets[0].leaderEnd;
  drawing.notes[0].head = 'slash';
  ok(!fillsOf(0, 'g1').fills.length && fillsOf(0, 'g1').strokes[1].segs.length === 2, 'a symbol\'s own end wins: a tick on the leader\'s pen');
  delete drawing.notes[0].head;

  section('MW.1725 ends: overall and hole dimensions; too short for inside arrows');
  const over = { section: null, detail: null, notes: [], sheet: 'a2', scale: 1, holeDims: true };
  const bo = build(over);
  const arrowsOf = (s) => s.fills.filter((f) => f.pts.length === 3).length;
  const data = D.meshViews(regen.mesh, { M, drawing: over });
  const holes = D.partHoles(part, regen);
  const compose = (d) => D.composeSheet(data, { name: 'T', drawing: d, holes });
  const wasA = arrowsOf(compose(over));
  ok(wasA >= 6 && arrowsOf(compose({ ...over, dimEnd: 'slash' })) === 0, 'overall and hole dimensions follow the drawing (' + wasA + ' arrows before)');
  const toS = { shape: 'linear', a: [0, 0], b: [4, 0], value: 4 }, map = { toSheet: (x, y) => [x, y], s: 1 }, short = { type: 'h', off: [0, -8] };
  const sa = DD.drawDim(short, toS, map), ss = DD.drawDim({ ...short, end: 'slash' }, toS, map), sd = DD.drawDim({ ...short, end: 'dot' }, toS, map);
  const tail = (r) => r.segs.some((s) => near(s[1], s[3]) && (Math.min(s[0], s[2]) < -4 || Math.max(s[0], s[2]) > 8));
  ok(tail(sa) && !tail(ss) && !tail(sd) && sd.fills.length === 2 && sd.fills.every((f) => near(f.pts[0][1], -8, 1)), 'a short dimension: ticks and dots sit on the extension lines, with no tail');

  section('MW.1725 ends: the file, the version, a copied sheet, a template');
  const full = { ...part, drawing: clone(drawing) };
  full.drawing.dimEnd = 'slash'; full.drawing.leaderEnd = 'open'; full.drawing.s1LeaderEnd = 'dot';
  const back = P.readPart(P.toJSON(full)).drawing;
  ok(back.dimEnd === 'slash' && back.leaderEnd === 'open' && back.s1LeaderEnd === 'dot' && back.sheets[0].dimEnd === 'dot', 'the drawing and sheet choices are kept');
  ok(back.dims.find((m) => m.id === one.lin).end1 === 'open' && back.dims.find((m) => m.id === one.lin).end2 === 'none' && !('head' in back.items[0]), 'a dimension\'s ends are kept; a leader with no head stays as the sheet');
  ok(P.fileVersion(full) === 251 && P.VERSION >= 251 && JSON.parse(P.toJSON(full)).version === 251, 'the file says version 251');
  ok(P.fileVersion({ ...part, drawing: { section: null, detail: null, notes: [], sheets: [{ id: 's2', leaderEnd: 'dot' }] } }) >= 251, 'a sheet\'s choice alone raises it');
  ok(!E.usesDrawingEnds({ items: [{ kind: 'leader', head: 'arrow' }, { kind: 'leader', head: 'dot' }, { kind: 'leader', head: 'none' }] }), 'old leader heads do not');
  let refused = 0;
  for (const bad of [{ dimEnd: 'spike' }, { s1DimEnd: 'x' }, { sheets: [{ id: 's2', leaderEnd: 'x' }] }, { dims: [{ ...drawing.dims[0], end2: 'x' }] }, { items: [{ ...drawing.items[0], head: 'x' }] }]) {
    try { P.readDrawing({ ...clone(drawing), ...bad }); } catch { refused++; }
  }
  ok(refused === 5, 'an unknown kind is refused at every level (' + refused + ')');
  const cd = clone(full.drawing); cd.dimEnd = 'slash'; cd.s1DimEnd = 'open';
  const c1 = CP.duplicateSheet(cd, 's1', { maps: b.sheets[0].maps, scale: 1 }), c2 = CP.duplicateSheet(cd, 's2', { maps: b.sheets[1].maps, scale: 1 });
  const sh = (id) => DM.sheetsOf(cd).find((q) => q.id === id);
  ok(sh(c1.id).dimEnd === 'open' && sh(c1.id).leaderEnd === 'dot' && sh(c2.id).dimEnd === 'dot', 'a copy of sheet 1 and of sheet 2 takes its choices along');
  ok(cd.dims.filter((m) => m.view === c1.views.top).some((m) => m.end1 === 'open' && m.end2 === 'none'), 'and the dimensions their own ends');
  const tpl = TPL.fromDrawing(full.drawing, 'Ticks'), fresh = { section: null, detail: null, notes: [], title: {} };
  TPL.newFromTemplate(fresh, TPL.readTemplate(clone(tpl)));
  ok(fresh.dimEnd === 'slash' && fresh.leaderEnd === 'open' && !fresh.s1LeaderEnd, 'a template keeps the drawing-wide choices');
  const doc = (d) => ({ name: 'a', link: { path: 'a', name: 'a', stamp: { hash: '0'.repeat(16) } }, sheets: [{ name: 's', drawing: d }] });
  ok(JSON.parse(DF.toJSON(doc({ section: null, detail: null, notes: [] }))).version === 1 && JSON.parse(DF.toJSON(doc({ section: null, detail: null, notes: [], dimEnd: 'dot' }))).version === 2 && DF.readDoc(DF.toJSON(doc({ section: null, detail: null, notes: [], dimEnd: 'dot' }))).sheets[0].drawing.dimEnd === 'dot', 'a drawing file is version 2 only when a sheet uses a choice');

  section('MW.1725 ends: SVG, DXF and PDF draw what the sheet has');
  const s0 = build({ ...clone(drawing), dimEnd: 'arrow' }).sheets[0], s1b = build({ ...clone(drawing), dimEnd: 'slash' }).sheets[0];
  const thin = (s) => s.strokes.filter((q) => near(q.width, 0.18) && !q.dash).reduce((n, q) => n + q.segs.length, 0);
  ok(thin(s1b) > thin(s0) && s1b.fills.length < s0.fills.length, 'slashes are strokes of the dimension pen, not fills');
  const tick = s1b.strokes.flatMap((q) => q.segs).find((g) => near(Math.hypot(g[2] - g[0], g[3] - g[1]), 3) && near(g[2] - g[0], g[3] - g[1]) && g[2] !== g[0]);
  const svg = W.sheetSvg(s1b), dxf = X.sheetDxf(s1b), dwg = (await import(DEV + 'drawing-dwg.js')).sheetDwgModel(s1b);
  // the tick is found again in the SVG (y runs down there)
  const lines = [...svg.matchAll(/M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)/g)].map((m) => m.slice(1).map(Number));
  const found = !!tick && lines.some((l) => near(l[0], tick[0], 1e-2) && near(l[1], s1b.h - tick[1], 1e-2) && near(l[2], tick[2], 1e-2) && near(l[3], s1b.h - tick[3], 1e-2));
  ok(found && String(dxf).length > 100 && !!dwg.blocks && !!(await D.toPdf(s1b)), 'the tick is in the SVG; DXF, DWG and PDF are written');

  section('MW.1755: an extension line per side');
  const DS = await import(DEV + 'drawing-dim-store.js'), DF2 = await import(DEV + 'drawing-frames.js'), RA = await import(DEV + 'drawing-reattach.js'), FO = await import(DEV + 'drawing-follow.js'), AS = await import(DEV + 'assembly.js');
  const base = clone(drawing); delete base.dimEnd; delete base.leaderEnd; base.notes = []; for (const q of base.dims) { delete q.end; delete q.end1; delete q.end2; }
  const segsOf = (s) => s.strokes.flatMap((q) => q.segs.map((g) => g.map((v) => v.toFixed(3)).join(',')));
  const whole = build(clone(base)).sheets[0];
  const without = (id, side) => { const d = clone(base); d.dims.find((m) => m.id === id)[side] = 'hide'; return { d, s: build(d).sheets[0] }; };
  const gone1 = without(one.lin, 'ext1'), gone2 = without(one.lin, 'ext2');
  const missing = (a, c) => { const have = new Set(segsOf(c)); return segsOf(a).filter((q) => !have.has(q)); };
  const m1 = missing(whole, gone1.s), m2 = missing(whole, gone2.s);
  ok(m1.length === 1 && m2.length === 1 && m1[0] !== m2[0] && gone2.s.fills.length === whole.fills.length, 'a linear dimension loses exactly the one extension line of that side; both arrows stay');
  const half = clone(gone2.d); half.dims.find((m) => m.id === one.lin).end2 = 'none';
  ok(build(half).sheets[0].fills.length === whole.fills.length - 1, 'with that end set to none: a half dimension');
  const angleDef = base.dims.find((m) => m.id === one.ang);
  const stretch = clone(base); stretch.dims.find((m) => m.id === one.ang).off = [angleDef.off[0] * 8, angleDef.off[1] * 8];
  const aAll = build(stretch).sheets[0];
  const aHid = clone(stretch); Object.assign(aHid.dims.find((m) => m.id === one.ang), { ext2: 'hide' });
  const aBoth = clone(stretch); Object.assign(aBoth.dims.find((m) => m.id === one.ang), { ext1: 'hide', ext2: 'hide' });
  ok(missing(aAll, build(aHid).sheets[0]).length === 1 && missing(aAll, build(aBoth).sheets[0]).length === 2, 'an angle loses its witness lines one side at a time');
  const svgLine = (s) => [...W.sheetSvg(s).matchAll(/M[-\d.]+ [-\d.]+L[-\d.]+ [-\d.]+/g)].length;
  ok(svgLine(gone2.s) === svgLine(whole) - 1, 'the SVG lacks that one line');
  const kept = P.readDrawing(clone(half));
  ok(kept.dims.find((m) => m.id === one.lin).ext2 === 'hide' && !('ext1' in kept.dims.find((m) => m.id === one.lin)), 'the file keeps ext2, and no ext1');
  let badExt = false; try { const d = clone(base); d.dims[0].ext1 = 'no'; P.readDrawing(d); } catch { badExt = true; }
  ok(badExt, 'another value of ext1 is refused');

  section('MW.1755: a frame on a dimension');
  const hung = clone(base);
  const frame = G.newAnnotation('fcf', { id: 'g1', view: 'top', char: 'circularRunout', tol: 0.05, dia: false, datums: [{ letter: 'A' }] });
  frame.dim = one.rad; frame.off = [5, 5];
  hung.notes = [frame];
  const h1 = build(hung).sheets[0];
  const fig = build(clone(base)).sheets[0].dims.find((q) => q.id === one.rad).box;
  const fr = h1.notes.find((q) => q.id === 'g1'), dimIt = h1.dims.find((q) => q.id === one.rad);
  ok(fr.onDim === one.rad && fr.box[3] < fig[1] + 1 && fr.box[3] > fig[1] - 6, 'the frame stands just under the figure');
  ok(dimIt.box[1] <= fr.box[1] && dimIt.box[0] <= fr.box[0] && dimIt.box[2] >= fr.box[2], 'and its box is part of the dimension’s');
  ok(h1.texts.some((q) => q.text === '0.05') && h1.texts.some((q) => q.text === 'A') && W.sheetSvg(h1).includes('0.05'), 'it is drawn, and in the SVG');
  const dwgF = (await import(DEV + 'drawing-dwg.js')).sheetDwgModel(h1);
  ok(String(X.sheetDxf(h1)).includes('0.05') && !!dwgF.blocks, 'the frame is in the DXF; the DWG model is made');
  const moved = clone(hung); moved.dims.find((m) => m.id === one.rad).off = [24, 17];
  const fr2 = build(moved).sheets[0].notes.find((q) => q.id === 'g1');
  ok(Math.abs((fr2.box[0] - fr.box[0]) - 10) < 8 && Math.abs((fr2.box[1] - fr.box[1]) - 5) < 1e-6, 'it follows the dimension');
  const two2 = clone(hung); two2.notes.push({ ...clone(frame), id: 'g2' });
  const t2 = build(two2).sheets[0].notes;
  ok(t2.find((q) => q.id === 'g2').box[3] < t2.find((q) => q.id === 'g1').box[1], 'a second frame stands under the first');
  const vert = clone(hung); vert.dims.find((m) => m.id === one.lin).type = 'v';
  vert.dims.find((m) => m.id === one.lin).refs = [pick('top', [0, 0], ['point'], 0), pick('top', [0, 50], ['point'], 0)];
  vert.dims.find((m) => m.id === one.lin).off = [-14, 0]; vert.notes[0].dim = one.lin;
  const vs = build(vert).sheets[0];
  ok(vs.texts.some((q) => q.text === '0.05' && Math.abs(q.rot - 90) < 1e-6) && vs.notes[0].box[3] - vs.notes[0].box[1] > vs.notes[0].box[2] - vs.notes[0].box[0], 'on an upright dimension the frame is turned with the figure');
  const readBack = P.readDrawing(clone(hung));
  ok(readBack.notes[0].dim === one.rad, 'the file keeps the hold');
  const orphan = clone(hung); orphan.notes[0].dim = 'm999';
  ok(!('dim' in P.readDrawing(orphan).notes[0]), 'a frame whose dimension is not there is read as a free one');
  let badKind = false; try { const d = clone(hung); d.notes[0] = { id: 'g1', kind: 'datum', view: 'top', at: [0, 0], off: [1, 1], letter: 'A', dim: one.rad }; P.readDrawing(d); } catch { badKind = true; }
  ok(badKind, 'only a tolerance frame can hang');
  const del = clone(hung); DS.removeDim(del, one.rad);
  ok(del.notes.length === 0, 'deleting the dimension deletes its frame');
  const bh = build(clone(hung));
  const lost = clone(hung); lost.dims.find((m) => m.id === one.rad).refs[0].p = [900, 900, 900]; lost.dims.find((m) => m.id === one.rad).refs[0].faces = ['f9.nothing'];
  const lb = build(lost);
  RA.removeLost(lost, lb.data, lb.model, Object.assign({}, ...lb.sheets.map((s) => s.maps)));
  ok(!lost.dims.some((m) => m.id === one.rad) && !(lost.notes || []).length, 'the clean-up of lost dimensions takes the frame too');
  const checks = FO.checkDrawing({ drawing: hung, data: bh.data, model: bh.model, sheets: bh.sheets });
  ok(!checks.some((q) => q.kind.startsWith('note_')), 'Check drawing does not report it off the part');
  const cp = clone(hung); const made = CP.duplicateSheet(cp, 's1', { maps: bh.sheets[0].maps, scale: 1 });
  const copyNote = cp.notes.find((q) => q.id !== 'g1'), copyDim = cp.dims.find((q) => q.id === copyNote.dim);
  ok(!!copyDim && copyDim.id !== one.rad && copyDim.view === copyNote.view && made.id && cp.notes[0].dim === one.rad, 'a copied sheet: the copy’s frame hangs on the copy’s dimension');
  const pasted = clone(hung); I.pasteObjects(pasted, I.copyObjects(hung, ['g1']), { sheetId: 's1', maps: bh.sheets[0].maps });
  ok(pasted.notes.length === 2 && !('dim' in pasted.notes[1]), 'pasted alone, it is free');
  const free = clone(hung.notes[0]); DF2.keepPlace(free, fr, bh.sheets[0].maps.top); delete free.dim;
  const fd = clone(hung); fd.notes = [free];
  const t1 = h1.texts.find((q) => q.text === '0.05'), t3 = build(fd).sheets[0].texts.find((q) => q.text === '0.05');
  ok(Math.abs(t1.x - t3.x) < 0.01 && Math.abs(t1.y - t3.y) < 0.01, 'let go, it stays where it was drawn');

  section('MW.1755: file versions');
  const pv = (d) => P.fileVersion({ ...part, drawing: d });
  const plainV = { ...clone(base), sheets: undefined, items: undefined }; delete plainV.sheets; delete plainV.items;
  ok(pv(gone2.d) === 255 && pv(hung) === 255 && pv(plainV) < 255, 'the part file takes the new version only with a hidden line or a frame on a dimension');
  const docOf = (d) => JSON.parse(DF.toJSON({ name: 'd', link: {}, sheets: [{ name: 's', drawing: d }] })).version;
  ok(docOf(gone2.d) === 3 && docOf(hung) === 3 && docOf(plainV) === 1, 'the drawing file of its own too');
  const asm = AS.newAssembly('A');
  const av = (d) => AS.fileVersion({ ...asm, drawing: d });
  ok(av(gone2.d) === 44 && av(hung) === 44 && av({ ...plainV, dimEnd: 'dot' }) === 44 && av(plainV) < 44, 'the assembly file too, also for line ends');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
  await runDrawingEndsTests({ ok, section: (t) => console.log('\n== ' + t) });
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
