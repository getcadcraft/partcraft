#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-mw1253-along-margins.mjs — 0.16 MW.1253: a dimension measured along or square to a picked edge, and the four margins of
 * the sheet border.
 *   node tools/partcraft-test/test-mw1253-along-margins.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const pc = (f) => import(pathToFileURL(DEV + f).href);
const I18N = await pc('i18n.js');
I18N.init({ strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const DM = await pc('drawing-model.js'), P = await pc('part.js'), D = await pc('drawing.js'), K = await pc('kernel.js'), S = await pc('sketch.js');
const DD = await pc('drawing-dims.js'), A = await pc('drawing-anchors.js'), RA = await pc('drawing-reattach.js'), TP = await pc('drawing-template.js');
const { sheetDxf } = await pc('drawing-dxf.js'), { sheetSvg } = await pc('drawing-svg.js');
const { solveSketch } = await pc('solver.js');
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const { default: Module } = await import(pathToFileURL(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href);
const M = await Module(); M.setup();

// an 80 x 40 plate seen from the front; a cut takes its top left corner off along a side that rises at `deg`
function plate(deg, cut = true) {
  const part = P.newPart('Plate');
  const sketch = (pts) => { const sk = S.newSketch(); pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % pts.length])); solveSketch(sk); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); };
  P.addFeature(part, 'extrude', { sketch: sketch([[0, 0], [80, 0], [80, 40], [0, 40]]).id, depth: 10 });
  if (cut) {
    const x = 20 / Math.tan(deg * Math.PI / 180);
    P.addFeature(part, 'extrude', { sketch: sketch([[0, 20], [x, 40], [0, 40]]).id, depth: 10, op: 'cut', reverse: true });
  }
  return part;
}
const base = (scale = 1) => ({ section: null, detail: null, notes: [], sheet: 'a3', scale });
function build(part, drawing) {
  const regen = K.regenerate(part, M);
  part.drawing = drawing;
  const data = D.meshViews(regen.mesh, { M, drawing });
  const model = DD.dimModel(part, regen);
  const sheet = D.composeSheet(data, { name: 'Plate', date: new Date('2026-12-22T00:00:00Z'), drawing, model });
  return { regen, data, model, sheet, map: sheet.maps.front };
}
/** The anchors of the two corners (0,0) and (80,40) and of the slanted edge, as the front view offers them. */
function picks(b, deg) {
  const c = A.viewCandidates(b.model.ix, b.map.basis, {});
  const corner = (u, v) => A.stored(A.pickAnchor(c, b.map.project([u, v, 0]), 0.01, ['point']).anchor);
  const x = 20 / Math.tan(deg * Math.PI / 180);
  const edge = A.pickAnchor(c, b.map.project([x / 2, 30, 0]), 0.01, ['line']);
  return { refs: [corner(0, 0), corner(80, 40)], edge: edge && A.stored(edge.anchor) };
}
const expect = (deg) => { const a = deg * Math.PI / 180; return { along: Math.abs(80 * Math.cos(a) + 40 * Math.sin(a)), square: Math.abs(-80 * Math.sin(a) + 40 * Math.cos(a)) }; };

{
  const v = K.regenerate(plate(30), M).stats.volume, want = (80 * 40 - 0.5 * (20 / Math.tan(Math.PI / 6)) * 20) * 10;
  ok(near(v, want, 0.1), 'the cut takes the corner off: ' + v + ' / ' + want);
}
let kept = null;
for (const scale of [1, 0.5, 2]) {
  const d = base(scale), part = plate(30), b = build(part, d), p = picks(b, 30);
  ok(!!p.edge && p.edge.k === 'l', 'the slanted edge is picked');
  for (const square of [false, true]) {
    const m = { view: 'front', type: 'along', refs: p.refs, off: [0, 20], dir: { ref: p.edge, ...(square ? { square: true } : {}) } };
    const g = DD.measureDim(m, b.model, b.map, b.data), want = expect(30)[square ? 'square' : 'along'];
    ok(g && !g.lost && near(g.value, want, 1e-5), `${square ? 'square' : 'along'} at scale ${scale}: ${g?.value} = ${want}`);
    const q = DD.drawDim(m, g, b.map);
    const a = 30 * Math.PI / 180, u = square ? [-Math.sin(a), Math.cos(a)] : [Math.cos(a), Math.sin(a)];
    ok(q && near(Math.abs(q.dir[0] * u[0] + q.dir[1] * u[1]), 1, 1e-6), 'the dimension line runs that way: ' + q?.dir);
    ok(near(Math.hypot(q.s[0][0] - q.s[1][0], q.s[0][1] - q.s[1][1]), Math.hypot(80, 40) * scale, 1e-6), 'on the sheet the points are at the view scale');
  }
  if (scale === 1) kept = { d, p, part };
}

// the part's angle changes: the dimension turns with the edge
{
  const d = base(), p = kept.p;
  d.dims = [{ id: 'm1', view: 'front', type: 'along', refs: p.refs, off: [0, 20], dir: { ref: p.edge } }];
  const b = build(plate(40), d);
  const g = DD.measureDim(d.dims[0], b.model, b.map, b.data);
  ok(g && !g.lost && near(g.value, expect(40).along, 1e-5), 'at 40 degrees it reads along the new edge: ' + g?.value + ' / ' + expect(40).along + ' lost ' + g?.lostRefs);
}
// the edge goes (a plain box): the figure stays, ends in (?), and is listed lost on the edge only; Attach again takes a new one
{
  const d = base(), p = kept.p;
  d.dims = [{ id: 'm1', view: 'front', type: 'along', refs: p.refs, off: [0, 20], dir: { ref: p.edge } }];
  const b = build(plate(30, false), d);   // the cut is deleted: the two corners stay, the edge is gone
  const it = b.sheet.dims.find((q) => q.id === 'm1');
  ok(it?.lost && it.lostRefs.includes(2) && /\(\?\)/.test(it.text), 'the lost edge: ' + JSON.stringify([it?.lost, it?.lostRefs, it?.text]));
  const h = RA.holderById(d, 'm1');
  ok(h.get().length === 3 && h.get()[2].k === 'l', 'the edge is one more thing the dimension holds');
}
// the file
{
  const d = base(), p = kept.p;
  d.dims = [{ id: 'm1', view: 'front', type: 'along', refs: p.refs, off: [0, 20], dir: { ref: p.edge, square: true } }];
  const r = P.readDrawing(JSON.parse(JSON.stringify(d)));
  ok(r.dims[0].type === 'along' && r.dims[0].dir.square === true && r.dims[0].dir.ref.k === 'l', 'saved and read back');
  for (const bad of [undefined, { ref: { k: 'zz' } }, { ref: p.refs[0] }, 7]) {
    const x = JSON.parse(JSON.stringify(d)); x.dims[0].dir = bad;
    const q = P.readDrawing(x).dims[0];
    ok(q.dir.ref === null, 'a broken direction is kept as lost: ' + JSON.stringify(bad));
    const b = build(plate(30), { ...base(), dims: [q] });
    const g = DD.measureDim(q, b.model, b.map, b.data);
    ok(g.lost && g.lostRefs.includes(2) && near(g.value, Math.hypot(80, 40)), 'and reads as aligned: ' + g.value);
  }
  const part = plate(30); part.drawing = d;
  ok(P.fileVersion(part) === P.VERSION || P.fileVersion(part) >= 169, 'an older PartCraft refuses the file');
}
// an edge seen end on gives no direction
{
  const d = base(), b = build(plate(30), d), p = picks(b, 30);
  const end = b.model.ix.edges.find((e) => e.type === 'line' && Math.abs(e.a[2] - e.b[2]) > 5);
  ok(DD.edgeDir(b.map, null, { k: 'l', faces: end.faces, p: end.at, a: end.a, b: end.b }).u === null, 'end on: no direction');
  ok(!!DD.edgeDir(b.map, null, p.edge).u, 'the slanted edge has one');
}

// ---- margins
ok(DM.readMargins({ l: 10, r: 10, t: 10, b: 10 }) === null && DM.readMargins({ l: -1, r: 1, t: 1, b: 1 }) === false && DM.readMargins({ l: 1 }) === false, 'readMargins');
for (const [key, W, H] of [['a4', 297, 210], ['a3', 420, 297], ['a2', 594, 420], ['a1', 841, 594], ['a0', 1189, 841]]) {
  const f0 = DM.frameBox({}, W, H), f1 = DM.frameBox({ margins: { l: 20, r: 5, t: 7, b: 9 } }, W, H);
  ok(f0.x0 === 10 && f0.y1 === H - 10 && !f0.own && f1.x0 === 20 && f1.x1 === W - 5 && f1.y1 === H - 7 && f1.y0 === 9 && f1.w === W - 25 && f1.own, 'frameBox ' + key);
  ok(DM.marginsFit({ l: W / 4, r: W / 4, t: 0, b: 0 }, W, H) && !DM.marginsFit({ l: W / 4 + 1, r: W / 4, t: 0, b: 0 }, W, H) && !DM.marginsFit({ l: 0, r: 0, t: H / 2 + 1, b: 0 }, W, H), 'half the sheet ' + key);
}
{
  const part = plate(30), d = base();
  d.revisions = [{ rev: 'A', desc: 'x', date: '2026-12-22', by: 'me' }];
  const a = build(part, JSON.parse(JSON.stringify(d)));
  const was = JSON.stringify([a.sheet.strokes, a.sheet.texts]);
  const same = build(part, { ...JSON.parse(JSON.stringify(d)), margins: { l: 10, r: 10, t: 10, b: 10 } });
  ok(JSON.stringify([same.sheet.strokes, same.sheet.texts]) === was, 'the built-in margins written out change nothing');
  const moved = build(part, { ...JSON.parse(JSON.stringify(d)), margins: { l: 20, r: 15, t: 12, b: 18 } });
  const border = moved.sheet.strokes.find((s) => s.width === 0.7).segs;
  const xs = border.flatMap((s) => [s[0], s[2]]), ys = border.flatMap((s) => [s[1], s[3]]);
  ok(near(Math.min(...xs), 20) && near(Math.max(...xs), 420 - 15) && near(Math.min(...ys), 18) && near(Math.max(...ys), 297 - 12), 'the border line moves in: ' + [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]);
  ok(JSON.stringify(moved.sheet.viewBoxes) === JSON.stringify(a.sheet.viewBoxes), 'the views do not move');
  const cell = moved.sheet.titleCells[Object.keys(moved.sheet.titleCells)[0]];
  ok(near(cell.x, 420 - 15 - 180), 'the title block follows the border: ' + cell.x);
  ok(sheetSvg(moved.sheet).length > 100 && sheetDxf(moved.sheet).includes('LINE'), 'SVG and DXF are written');
  const r = P.readDrawing({ ...d, margins: { l: 20, r: 10, t: 10, b: 10 }, sheets: [{ id: 's2', margins: { l: 5, r: 5, t: 5, b: 5 } }] });
  ok(r.margins.l === 20 && r.sheets[0].margins.b === 5 && DM.sheetsOf(r)[1].margins.l === 5, 'margins are saved per sheet');
  ok(P.readDrawing({ ...d, margins: { l: 10, r: 10, t: 10, b: 10 } }).margins === undefined, 'built-in margins are not written');
  const tpl = TP.fromDrawing(r, 'T'), into = base(); TP.applyTemplate(into, tpl);
  ok(into.margins?.l === 20, 'a template carries the margins of sheet 1');
  const mv = plate(30); mv.drawing = r;
  ok(P.fileVersion(mv) >= 169, 'an older PartCraft refuses a file with margins');
}
console.log(`MW.1253: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
