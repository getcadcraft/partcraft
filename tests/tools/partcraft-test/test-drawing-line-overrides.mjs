#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-drawing-line-overrides.mjs (MW.1765): single lines of a drawing view hidden or colored (drawing-lines.js): the key, how it
 * follows the model, when it is lost, what the composed sheet and the files hold, the reader's limits and the file version.
 * A 80 x 40 x 20 block with a blind hole.
 *   node tools/partcraft-test/test-drawing-line-overrides.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/'), CAD = path.join(REPO, 'public_html/assets/apps/cadcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const imp = (dir) => (f) => import(pathToFileURL(dir + f).href);
const pc = imp(DEV), cc = imp(CAD);
const K = await pc('kernel.js'), P = await pc('part.js'), S = await pc('sketch.js'), D = await pc('drawing.js'), B = await pc('bodies.js'), DM = await pc('drawing-model.js');
const VA = await pc('drawing-view-alone.js'), LN = await pc('drawing-lines.js'), DD = await pc('drawing-dims.js'), COL = await pc('drawing-color.js');
const { solveSketch } = await pc('solver.js');
const I18N = await pc('i18n.js'); I18N.init({ strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const CI = await cc('i18n.js'); CI.init({ strings: JSON.parse(fs.readFileSync(CAD + 'lang/en.json', 'utf8')) });
const { readDxf } = await cc('dxf.js');
const { sheetDxf } = await pc('drawing-dxf.js');
const { sheetSvg } = await pc('drawing-svg.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const date = new Date('2026-12-07T00:00:00Z');

const block = (w = 80, hole = true) => {
  const part = P.newPart('Block'), sk = S.newSketch(), r = S.addRect(sk, [0, 0], [w, 40]);
  S.addConstraint(sk, 'distance', [r.lines[0]]); S.addConstraint(sk, 'distance', [r.lines[1]]); solveSketch(sk);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const e = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
  if (hole) { const b = S.newSketch(); S.addPoint(b, 40, 20); const s = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e.id, face: 'end' }, sketch: b }); P.addFeature(part, 'hole', { sketch: s.id, d: 10, depth: 8, through: false }); }
  return part;
};
const made = (part, drawing) => {
  const regen = K.regenerate(part, M);
  const data = D.meshViews(B.exportBodies(part, regen, { hidden: false }).mesh, { M, drawing, faces: regen.faces });
  return { data, model: DD.dimModel(part, regen, null) };
};
const compose = (m, drawing, more = {}) => D.composeSheet(m.data, { name: 'Block', date, drawing, model: m.model, ...more });
const fresh = () => ({ section: null, detail: null, notes: [], rings: true });
const count = (sh, view) => sh.viewLines[view].reduce((n, q) => n + q.segs.length, 0);
const colored = (sh, c) => sh.strokes.filter((s) => s.color === c).flatMap((s) => s.segs);

const part = block(), d = fresh(), m = made(part, d);
console.log('\n== keys');
const open = compose(m, d, { editLines: 'front' });
ok(open.linePieces.length > 0 && open.lineContext, 'the edited view lists its pieces (' + open.linePieces.length + ')');
const ctx = open.lineContext;
const len = (g) => Math.hypot(g[2] - g[0], g[3] - g[1]);
const horizontals = open.linePieces.filter((q) => q.t === 'visible' && Math.abs(q.g[1] - q.g[3]) < 1e-9 && len(q.g) > 70).sort((a, b) => a.g[1] - b.g[1]);
ok(horizontals.length === 2, 'the front view has a bottom and a top line (' + horizontals.length + ')');
const vert = open.linePieces.find((q) => q.t === 'visible' && Math.abs(q.g[0] - q.g[2]) < 1e-9 && len(q.g) > 19);
const top = LN.keysAt(horizontals[1].g, 'visible', ctx)[0], bottom = LN.keysAt(horizontals[0].g, 'visible', ctx)[0], side = LN.keysAt(vert.g, 'visible', ctx)[0];
ok(top?.faces && bottom?.faces && side?.faces, 'straight lines are keyed by their named edge');

console.log('\n== compose: hidden left out, colored in a pen of its own');
const d2 = fresh();
DM.setLayout(d2, 'front', { lines: [{ key: top, hide: true }, { key: bottom, color: '#c0161c' }, { key: side, color: '#c0161c' }] });
const sh = compose(m, d2);
ok(count(sh, 'front') === count(open, 'front') - 1, 'one line less in the front view (' + count(sh, 'front') + ' / ' + count(open, 'front') + ')');
ok(colored(sh, '#c0161c').length === 2, 'two red lines (' + colored(sh, '#c0161c').length + ')');
ok(sh.strokes.filter((s) => s.color === '#c0161c').every((s) => s.width === 0.5 && !s.kind), 'same width, no kind');
ok(count(sh, 'top') === count(open, 'top') && sh.lineChoices.front.lost.length === 0, 'the other views are untouched, nothing lost');
const dxf = sheetDxf(sh, {}), doc = readDxf(dxf);
ok([...dxf.matchAll(/\n\s*62\r?\n\s*242\b/g)].length === 2, 'the DXF gives exactly those two lines the red (ACI 242, the nearest to the picked red)');
ok(sheetSvg(sh, {}).includes('#c0161c'), 'the SVG has the red');
ok(colored(COL.blackSheet(sh), '#c0161c').length === 0 && count(COL.blackSheet(sh), 'front') === count(sh, 'front'), 'all black keeps hiding and drops colors');
const alone = VA.viewAlone(sh, 'front');
ok(alone.strokes.filter((s) => s.color === '#c0161c').flatMap((s) => s.segs).length === 2, 'the view alone carries them');

console.log('\n== follows the model; lost when the edge is gone');
const wide = block(95), m3 = made(wide, d2), sh3 = compose(m3, d2);
ok(colored(sh3, '#c0161c').length === 2 && sh3.lineChoices.front.lost.length === 0, 'after a dimension change the choices follow their edges');
ok(Math.abs(Math.max(...colored(sh3, '#c0161c').map(len)) - 95 * sh3.maps.front.s) < 1e-6, 'the red bottom line has the new length');
// a choice on the rim of the hole, seen from above
const tv = compose(m, d, { editLines: 'top' });
const rimPiece = tv.linePieces.find((q) => q.t === 'visible' && len(q.g) < 3);
ok(!!rimPiece, 'the top view draws the hole rim in chords');
const rim = LN.keysAt(rimPiece.g, 'visible', tv.lineContext)[0];
ok(!!rim.faces, 'the rim is keyed by its edge');
const d4 = fresh(); DM.setLayout(d4, 'top', { lines: [{ key: rim, color: '#1447b8' }] });
const sh4 = compose(m, d4);
ok(colored(sh4, '#1447b8').length > 20, 'every chord of the curve takes the color (' + colored(sh4, '#1447b8').length + ')');
const m5 = made(block(80, false), d4), sh5 = compose(m5, d4);
ok(colored(sh5, '#1447b8').length === 0 && sh5.lineChoices.top.lost.join() === '0', 'the hole deleted: the choice is listed as lost');

console.log('\n== no named edges: the run of the view');
const bare = { ...m, model: null };
const u = compose(bare, d, { editLines: 'top' });
const uk = LN.keysAt(u.linePieces.find((q) => len(q.g) < 3).g, 'visible', u.lineContext)[0];
ok(uk.a && uk.n > 30, 'keyed by ends, middle and length (' + uk.n + ')');
const d6 = fresh(); DM.setLayout(d6, 'top', { lines: [{ key: uk, hide: true }] });
const s6 = compose(bare, d6);
ok(count(s6, 'top') < count(u, 'top') - 20 && !s6.lineChoices.top.lost.length, 'the whole circle goes');
d6.scale = 0.5;
ok(!compose(bare, d6).lineChoices.top.lost.length, 'holds through another scale');

console.log('\n== detail views share the parent\'s choices');
const d7 = fresh(); d7.detail = { of: 'front', at: [40, 0], r: 14, scale: 2 }; DM.setLayout(d7, 'detail', { at: [320, 200] }); DM.setLayout(d7, 'front', { lines: [{ key: bottom, color: '#17803d' }] });
const m7 = made(part, d7), s7 = compose(m7, d7);
ok((s7.viewLines.detail || []).some((q) => q.pen.color === '#17803d'), 'the detail draws the shared line in the color');

console.log('\n== file: reader limits, version, copies');
const same = block(); same.drawing = fresh();
const v0 = JSON.parse(P.toJSON(same)).version;
ok(v0 < P.VERSION, 'a part without choices keeps its file version (' + v0 + ')');
same.drawing = d2;
const j = JSON.parse(P.toJSON(same));
ok(j.version === P.VERSION, 'with choices it takes the new version (' + j.version + ')');
ok(JSON.stringify(P.readPart(P.toJSON(same)).drawing.layout.front.lines) === JSON.stringify(d2.layout.front.lines), 'choices survive the file');
ok(LN.readLines([{ key: { t: 'nope' }, hide: true }, { key: top }, { key: top, color: 'red' }, null]) === null, 'bad entries are dropped');
ok(LN.readLines(Array.from({ length: 900 }, () => ({ key: top, hide: true }))).length === LN.MAX_LINE_CHOICES, 'the count is limited');
const d8 = JSON.parse(JSON.stringify(d2)); const copy = DM.copyView(d8, 'front');
ok(d8.layout[copy].lines.length === 3, 'a copied view carries its choices');

console.log('\n== tangent edges: colored, hidden; the current view');
{
  const rounded = block(80, false), r0 = K.regenerate(rounded, M);
  const edges = r0.edges.filter((e) => e.type === 'line' && Math.abs(e.a[1] - 20) < 1e-6 && Math.abs(e.b[1] - 20) < 1e-6 && Math.abs(e.a[0] - e.b[0]) > 50).map((e) => ({ faces: e.faces, at: e.at }));
  P.addFeature(rounded, 'fillet', { edges, r: 5 });
  const t = fresh(); t.tangent = 'thin';
  const mt = made(rounded, t), base = compose(mt, t, { editLines: 'top' });
  const piece = base.linePieces.find((q) => q.t === 'tangent');
  ok(!!piece, 'the top view has tangent pieces');
  const key = LN.keysAt(piece.g, 'tangent', base.lineContext)[0];
  const tc = JSON.parse(JSON.stringify(t)); DM.setLayout(tc, 'top', { lines: [{ key, color: '#c0161c' }] });
  const sc = compose(mt, tc);
  ok(colored(sc, '#c0161c').length === 1 && sc.strokes.find((q) => q.color === '#c0161c').tangent === true, 'a tangent line takes the color in the thin phantom pen');
  ok([...sheetDxf(sc, {}).matchAll(/\n\s*62\r?\n\s*242\b/g)].length >= 1, 'and is red in the DXF');
  const th = JSON.parse(JSON.stringify(t)); DM.setLayout(th, 'top', { lines: [{ key, hide: true }] });
  ok(count(compose(mt, th), 'top') === count(compose(mt, t), 'top') - 1, 'and can be hidden');
  const frame = { right: [Math.SQRT1_2, 0, -Math.SQRT1_2], up: [-0.4082482904638631, 0.8164965809277261, -0.4082482904638631], dir: [0.5773502691896258, 0.5773502691896258, 0.5773502691896258] };
  const cur = (opts) => { const d = VA.currentViewDrawing(frame, opts); const q = made(rounded, d); return VA.viewAlone(compose(q, d), VA.CURRENT_VIEW); };
  const off = cur({}), full = cur({ tangent: 'on' }), dashed = cur({ hidden: true });
  const n = (a) => a.strokes.reduce((k, q) => k + q.segs.length, 0);
  ok(n(full) > n(off) && n(dashed) > n(off) && off.w > 80 && !off.texts.length, `current view: ${n(off)} pieces, ${n(full)} with tangent edges, ${n(dashed)} with hidden lines`);
}
console.log('\n== an assembly file');
{
  const A = await pc('assembly.js'), asm = A.newAssembly('Set');
  const before = A.fileVersion(asm);
  asm.drawing = { ...fresh(), layout: { front: { lines: [{ key: { t: 'visible', a: [0, 0], b: [1, 0], m: [0.5, 0], n: 1 }, hide: true }] } } };
  ok(before < 46 && A.fileVersion(asm) === 46, `an assembly takes the new version only with choices (${before} to ${A.fileVersion(asm)})`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
