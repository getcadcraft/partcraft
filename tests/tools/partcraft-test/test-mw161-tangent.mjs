#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-mw161-tangent.mjs — 0.14 MW.161: tangent edges in PartCraft drawing views. A 100 × 50 × 20 block with its two long top
 * edges rounded, worked out by hand: which lines each view sees and where; off = the sheet as before; the PDF and DWG pens;
 * the saved choices; no lines for a part with no rounds or an imported mesh; the exact kernel when OpenCascade is here.
 *   node tools/partcraft-test/test-mw161-tangent.mjs [--no-exact] [--time] [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);

const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), D = await import(DEV + 'drawing.js');
const DM = await import(DEV + 'drawing-model.js'), T = await import(DEV + 'drawing-tangent.js'), DWG = await import(DEV + 'drawing-dwg.js');
const I18N = await import(DEV + 'i18n.js');
try { I18N.init({ strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) }); } catch { /* optional */ }
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const date = new Date('2026-12-07T00:00:00Z');
const fresh = () => ({ section: null, detail: null, notes: [] });
const compose = (data, drawing) => D.composeSheet(data, { name: 'Test', date, drawing });
const near = (a, b, tol = 1e-4) => Math.abs(a - b) <= tol;
const pen = (sh) => sh.strokes.find((s) => s.tangent);
const len = (g) => Math.hypot(g[2] - g[0], g[3] - g[1]);
const total = (segs) => (segs || []).reduce((s, g) => s + len(g), 0);
/** The level (v) of each run of horizontal segments → { v: length }. */
const levels = (segs) => { const out = {}; for (const g of segs || []) { if (!near(g[1], g[3])) continue; const k = +g[1].toFixed(3); out[k] = (out[k] || 0) + len(g); } return out; };
const pdfText = async (sh) => { const { bytes } = await D.toPdf(sh); const b = Buffer.from(bytes); const a = b.indexOf('stream\n') + 7, z = b.indexOf('\nendstream'); const c = b.subarray(a, z); return (b.includes('/FlateDecode') ? zlib.inflateSync(c) : c).toString('latin1'); };

const block = () => {
  const part = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 50]);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
  return part;
};
const rounded = (r = 5) => {
  const part = block(), r0 = K.regenerate(part, M);
  const edges = r0.edges.filter((e) => e.type === 'line' && near(e.a[1], 20) && near(e.b[1], 20) && Math.abs(e.a[0] - e.b[0]) > 50).map((e) => ({ faces: e.faces, at: e.at }));
  P.addFeature(part, 'fillet', { edges, r });
  return part;
};

section('the tangent edges of a block with its two long top edges rounded (R5)');
const part = rounded(), re = K.regenerate(part, M);
const info = D.meshEdges(re.mesh), t3 = T.tangentSegments(re.mesh, info);
const lines = [...new Set(t3.map((s) => (+s[1].toFixed(3)) + ',' + (+s[2].toFixed(3))))].sort();
ok(JSON.stringify(lines) === JSON.stringify(['15,-50', '15,0', '20,-45', '20,-5'].sort()), 'four lines, where each round meets the top and the side: ' + lines.join(' '));
ok(near(total(t3.map((s) => [s[0], 0, s[3], 0])), 400), 'each 100 long');
const data = D.meshViews(re.mesh, { M });
const v = data.views;
ok(data.tangents === true, 'the views say the part has tangent edges');
{
  const f = levels(v.front.tangent), top = levels(v.top.tangent);
  ok(Object.keys(f).join() === '15' && near(f[15], 100), 'front view: one line, at the foot of the front round (the back ones are hidden, the top one is the outline): ' + JSON.stringify(f));
  ok(Object.keys(top).sort().join() === '45,5' && near(top[5], 100) && near(top[45], 100), 'top view: the two lines on the top face: ' + JSON.stringify(top));
  ok(!v.right.tangent, 'right view: seen end-on, none');
  ok(v.iso.tangent && near(total(v.iso.tangent), 3 * 100 * Math.sqrt(2 / 3), 1e-2), 'isometric view: three lines seen, the one behind the back round not: ' + total(v.iso.tangent).toFixed(3));
  const bare = D.projectView(re.mesh, info, D.VIEWS.front);
  ok(JSON.stringify(bare.visible) === JSON.stringify(v.front.visible) && JSON.stringify(bare.hidden) === JSON.stringify(v.front.hidden), 'visible and hidden lines are the same with and without tangent edges asked for');
}

section('the sheet: not drawn (as before), thin, like other edges, one view its own way');
const strip = { ...data, views: Object.fromEntries(Object.entries(v).map(([k, q]) => { const { tangent, ...rest } = q; return [k, rest]; })) };
const off = compose(data, fresh()), before = compose(strip, fresh());
ok(JSON.stringify(off) === JSON.stringify(before) && !pen(off), 'no choice made: the display list is that of views with no tangent edges at all');
ok((await pdfText(off)) === (await pdfText(before)), 'and so is the PDF');
const thinD = { ...fresh(), tangent: 'thin' }, thin = compose(data, thinD), p = pen(thin);
ok(p && p.width === 0.18 && JSON.stringify(p.dash) === JSON.stringify(T.PHANTOM), 'thin: its own thin pen with a long dash and two short ones');
const s = thin.scale, iso = thin.maps.iso;
ok(near(total(p.segs), 100 * s + 200 * s + 3 * 100 * Math.sqrt(2 / 3) * iso.s, 1e-2), `its length is front 1 + top 2 + isometric 3 lines (${total(p.segs).toFixed(2)} mm)`);
ok(JSON.stringify(thin.strokes.filter((q) => !q.tangent).map((q) => q.segs)) === JSON.stringify(off.strokes.map((q) => q.segs)), 'every other pen draws what it drew before');
{
  const txt = await pdfText(thin);
  ok(txt.includes('[8 1.5 1.5 1.5 1.5 1.5] 0 d'), 'the PDF has the phantom dash pattern');
}
const frontOff = { ...fresh(), tangent: 'thin' }; DM.setLayout(frontOff, 'front', { tangent: 'off' });
const fo = compose(data, frontOff);
ok(near(total(pen(thin).segs) - total(pen(fo).segs), 100 * s, 1e-6), 'front view set to not drawn: only its line goes');
const isoOnly = fresh(); DM.setLayout(isoOnly, 'iso', { tangent: 'thin' });
ok(near(total(pen(compose(data, isoOnly)).segs), 3 * 100 * Math.sqrt(2 / 3) * iso.s, 1e-2), 'a view can draw them while the sheet does not');
const on = compose(data, { ...fresh(), tangent: 'on' });
ok(!pen(on) && on.strokes[0].width === 0.5 && near(total(on.strokes[0].segs) - total(off.strokes[0].segs), total(p.segs), 1e-6), 'like other edges: solid, in the visible pen');

section('DWG: on the visible layer, with a phantom linetype');
{
  const m = DWG.sheetDwgModel(thin), ents = m.blocks[0].entities.filter((e) => e.linetype === 'PC_PHANTOM');
  ok(ents.length > 0 && ents.every((e) => e.layer === 'PC-VISIBLE' && e.lineweight === 18 && e.type === 'LWPOLYLINE' && e.plinegen), ents.length + ' polylines');
  ok(m.tables.linetypes.some((l) => l.name === 'PC_PHANTOM' && l.elements.length === 6), 'the linetype is in the file');
  ok(!DWG.sheetDwgModel(off).tables.linetypes.some((l) => l.name === 'PC_PHANTOM'), 'not when not drawn');
  const { readDwg } = await import(path.join(REPO, 'lib/dwg/read.js'));
  const back = await readDwg(DWG.sheetDwg(thin));
  const es = (back.blocks.find((b) => b.name === '*Model_Space')?.entities || back.entities || []).filter((e) => /phantom/i.test(String(e.linetype)));
  ok(es.length === ents.length, `read back: ${es.length} entities carry PC_PHANTOM`);
}

section('chains run on, so a curved line keeps its dashes');
{
  const c = T.chainSegments([[1, 0, 2, 0], [0, 0, 1, 0], [3, 0, 2, 0]]);
  ok(T.polylines(c).length === 1 && T.polylines(c)[0].length === 4, 'three pieces in any order and direction make one polyline');
}

section('sections and details');
{
  const d = { ...fresh(), tangent: 'thin', section: { of: 'front' } };
  const sd = D.meshViews(re.mesh, { M, section: d.section, drawing: d });
  const l = levels(sd.views.section.tangent);
  ok(!sd.views.section.tangent || Object.keys(l).every((k) => ['15', '20'].includes(k)), 'a section shows only what is left behind the cut: ' + JSON.stringify(l));
  const d2 = { ...fresh(), tangent: 'thin', detail: { of: 'front', at: [50, 15], r: 8, scale: 2 } };
  const sh = compose(D.meshViews(re.mesh, { M }), d2);
  ok(sh.maps.detail && near(total(pen(sh).segs) - total(p.segs), 16 * sh.maps.detail.s, 1e-4), 'a detail shows the stretch inside its circle');
}

section('the saved choices');
{
  const part2 = rounded(); part2.drawing = fresh();
  ok(!/"tangent"/.test(P.toJSON(part2)), 'the defaults write nothing');
  part2.drawing.tangent = 'thin'; DM.setLayout(part2.drawing, 'front', { tangent: 'off' }); DM.setLayout(part2.drawing, 'iso', { tangent: 'on' });
  const back = P.readPart(P.toJSON(part2));
  ok(back.drawing.tangent === 'thin' && back.drawing.layout.front.tangent === 'off' && back.drawing.layout.iso.tangent === 'on', 'saved and read back');
  DM.setLayout(back.drawing, 'front', { tangent: null });
  ok(!back.drawing.layout.front, '"as the sheet" removes the view\'s own choice');
  let threw = false; try { P.readPart(P.toJSON(part2).replace(/"tangent":\s*"thin"/, '"tangent": "dotted"')); } catch { threw = true; }
  ok(threw, 'an unknown value in a file is refused');
}

section('the lines follow the radius; parts with nothing to draw');
{
  const big = K.regenerate(rounded(8), M), l = [...new Set(T.tangentSegments(big.mesh, D.meshEdges(big.mesh)).map((q) => (+q[1].toFixed(3)) + ',' + (+q[2].toFixed(3))))].sort();
  ok(JSON.stringify(l) === JSON.stringify(['12,-50', '12,0', '20,-42', '20,-8'].sort()), 'R8: ' + l.join(' '));
  const plain = D.meshViews(K.regenerate(block(), M).mesh, { M });
  ok(!plain.tangents && !plain.views.iso.tangent, 'a block with no rounds: none');
  const MI = await import(DEV + 'meshimport.js');
  const fixed = MI.repairMesh({ positions: Float64Array.from(re.mesh.positions), indices: Uint32Array.from(re.mesh.indices) });
  const imp = P.newPart('Import'); P.addFeature(imp, 'import', { mesh: MI.encodeMesh(fixed), units: 'mm', up: 'y', op: 'add', name: 'box.stl' });
  const ri = K.regenerate(imp, M);
  ok(ri.mesh && !D.meshViews(ri.mesh, { M }).tangents, 'the same shape imported as a triangle mesh: none' + (ri.mesh ? '' : ' (no mesh: ' + [...ri.results.values()].map((q) => q.message).join() + ')'));
}

section('dimension candidates are not changed by drawing tangent edges');
{
  const A = await import(DEV + 'drawing-anchors.js');
  const c = A.viewCandidates(A.anchorIndex(re), D.VIEWS.top.dir ? { right: D.VIEWS.top.right, up: D.VIEWS.top.up, dir: D.VIEWS.top.dir } : null);
  const hit = c.curves.filter((q) => q.type === 'line' && near(q.pts[0][1], 5) && near(q.pts[1][1], 5));
  console.log(`  (the part's own edges offered to a dimension along a tangent line in the top view: ${hit.length}, drawn or not)`);
}

if (!process.argv.includes('--no-exact')) {
  let oc = null;
  try {
    const dir = path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current');
    const { default: load } = await import(path.join(dir, 'replicad_single.js'));
    oc = await load({ locateFile: (f) => path.join(dir, f), print: () => {}, printErr: () => {} });
  } catch (e) { console.log('  (no OpenCascade: ' + e.message + ')'); }
  if (oc) {
    section('the exact kernel (test-only OpenCascade): its smooth edges');
    const B = await import(DEV + 'brep.js'), BD = await import(DEV + 'brep-draw.js');
    const ex = block(), r0 = B.regenerateBrep(ex, oc);
    const edges = r0.edges.filter((e) => e.type === 'line' && near(e.a[1], 20) && near(e.b[1], 20) && Math.abs(e.a[0] - e.b[0]) > 50).map((e) => ({ faces: e.faces, at: e.at }));
    P.addFeature(ex, 'fillet', { edges, r: 5 });
    const ed = BD.drawingViews(ex, oc, {});
    const f = levels(ed.views.front.tangent), top = levels(ed.views.top.tangent);
    ok(ed.tangents === true && Object.keys(f).join() === '15', 'front view: ' + JSON.stringify(f));
    ok(Object.keys(top).sort().join() === '45,5', 'top view: ' + JSON.stringify(top));
    ok(total(ed.views.iso.tangent) > 200 * Math.sqrt(2 / 3), 'isometric view has them: ' + total(ed.views.iso.tangent).toFixed(1));
    const plain = BD.drawingViews(block(), oc, {});
    ok(!plain.tangents, 'no rounds: none');
  }
}

section('MW.1272: hidden and tangent edges body by body (a box with a hole, a pin in it)');
{
  const B = await import(DEV + 'bodies.js'), V = await import(DEV + 'drawing-views.js');
  const two = () => {
    const part = P.newPart('Two');
    const sketchOf = (draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); };
    const sa = sketchOf((sk) => { S.addRect(sk, [0, 0], [60, 40]); S.addCircle(sk, [30, 20], 10); });
    P.addFeature(part, 'extrude', { sketch: sa.id, depth: 20 });
    const sp = sketchOf((sk) => S.addCircle(sk, [30, 20], 5));
    P.addFeature(part, 'extrude', { sketch: sp.id, depth: 20, op: 'new' });
    return part;
  };
  const part = two(), regen = await (await (await import('./mw1272-bodies.mjs')).exactBuilder())(part), mesh = B.exportBodies(part, regen, { hidden: false }).mesh;
  const ids = regen.bodies.map((b) => b.id);
  ok(ids.length === 2, 'two bodies: ' + ids.join());
  const [box, pin] = ids;
  const d = fresh();
  const views = (dd) => D.meshViews(mesh, { M, drawing: dd, faceBody: regen.faceBody });
  const plain = views(d);
  ok(!plain.views.front.hiddenBy, 'nothing asked: the views carry nothing by body');
  ok(JSON.stringify(compose(plain, d)) === JSON.stringify(compose(D.meshViews(mesh, { M, drawing: d }), d)), 'and the sheet is as before');
  const hid = (sh) => total(sh.strokes.filter((s) => s.dash && !s.tangent).flatMap((s) => s.segs));
  const before = hid(compose(plain, d));
  const off = fresh();
  DM.setPerBody(off, 'front', pin, { hiddenEdges: 'off' });
  ok(T.asksPerBody(off) && !T.asksPerBody(d), 'asksPerBody');
  ok(!T.hiddenEdgesOn(off, 'front', pin) && T.hiddenEdgesOn(off, 'front', box) && T.hiddenEdgesOn(off, 'top', pin), 'body, else view, else sheet');
  const got = views(off), by = got.views.front.hiddenBy;
  ok(by && total(by[box]) > 1 && total(by[pin]) > 1, 'each body has hidden lines of its own: ' + Object.keys(by || {}).join());
  ok(hid(compose(got, off)) < before - 1 && hid(compose(got, off)) > 1, 'the pin\'s dashes go, the box keeps its own');
  const view = fresh(); DM.setLayout(view, 'front', { hiddenEdges: 'off' }); DM.setPerBody(view, 'front', box, { hiddenEdges: 'on' });
  ok(T.hiddenEdgesOn(view, 'front', box) && !T.hiddenEdgesOn(view, 'front', pin), 'a body can show in a view that leaves them out');
  const tg = fresh(); tg.tangent = 'thin'; DM.setPerBody(tg, 'front', pin, { tangent: 'off' });
  ok(T.tangentMode(tg, 'front', pin) === 'off' && T.tangentMode(tg, 'front', box) === 'thin' && T.asksTangent(tg), 'tangent fallbacks');
  const only = fresh(); DM.setPerBody(only, 'front', pin, { tangent: 'on' });
  ok(T.asksTangent(only), 'a body alone can ask for tangent edges');
  DM.setPerBody(off, 'front', pin, { hiddenEdges: '' });
  ok(!off.layout, 'empty entries are dropped');
  DM.setPerBody(off, 'front', 'f999', { hiddenEdges: 'off', tangent: 'thin' });
  const out = {}; DM.readViewSet(JSON.parse(JSON.stringify(off)), out);
  ok(out.layout.front.perBody.f999.tangent === 'thin', 'an unknown id is kept');
  const bad = {}; DM.readViewSet({ layout: { front: { perBody: { f1: { hiddenEdges: 'maybe' } } } } }, bad);
  ok(!bad.layout, 'a say that is not one is dropped');
  const old = { section: null, detail: null, notes: [], layout: { front: { hiddenEdges: 'off' } } };
  const kept = {}; DM.readViewSet(old, kept);
  ok(JSON.stringify(kept.layout) === JSON.stringify(old.layout), 'a file without the fields reads back byte for byte');
  // a saved view used whole
  const saved = { id: 'v1', name: 'Inside', cam: { eye: [30, -200, 10], target: [30, 0, 10], up: [0, 0, 1], half: 50 }, hide: { bodies: [box], sketches: [], planes: false } };
  const sv = fresh();
  const made = DM.addView(sv, { type: 'standard', std: 'free', frame: V.frameFromCamera(saved.cam) });
  DM.setLayout(sv, made, { saved: { id: 'v1', follow: true, hide: { bodies: [box] } } });
  const w = (v) => +(v.box.u1 - v.box.u0).toFixed(2);
  ok(Math.abs(w(views(sv).views[made]) - 10) < 0.05, 'the view shows the pin only: ' + w(views(sv).views[made]));
  ok(Math.abs(w(views(sv).views.front) - 60) < 0.05, 'the front view keeps both');
  ok(V.followSaved(sv, { ...saved, hide: { bodies: [pin] } }) === 1 && Math.abs(w(views(sv).views[made]) - 60) < 0.05, 'followed: the box only');
  DM.setLayout(sv, made, { saved: { ...DM.layoutOf(sv, made).saved, follow: false } });
  ok(V.followSaved(sv, saved) === 0 && Math.abs(w(views(sv).views[made]) - 60) < 0.05, 'unticked: it keeps what it had');
  V.forgetSaved(sv, 'v1');
  ok(DM.layoutOf(sv, made).saved.gone === true && Math.abs(w(views(sv).views[made]) - 60) < 0.05, 'deleted: stays as last drawn');
  const rd = {}; DM.readViewSet(JSON.parse(JSON.stringify(sv)), rd);
  ok(rd.layout[made].saved.gone === true && rd.layout[made].saved.hide.bodies[0] === pin, 'saved link reads back');
}

if (process.argv.includes('--time')) {
  section('time of the edge pass, about 200 000 triangles');
  let pos = Array.from(re.mesh.positions), tri = Array.from(re.mesh.indices), face = Array.from(re.mesh.triFace);
  while (tri.length / 3 < 150000) {
    const mid = new Map(), nt = [], nf = [];
    const m = (a, b) => { const k = a < b ? a + ',' + b : b + ',' + a; let i = mid.get(k); if (i === undefined) { i = pos.length / 3; for (let j = 0; j < 3; j++) pos.push((pos[a * 3 + j] + pos[b * 3 + j]) / 2); mid.set(k, i); } return i; };
    for (let t = 0; t < tri.length / 3; t++) { const [a, b, c] = tri.slice(t * 3, t * 3 + 3), ab = m(a, b), bc = m(b, c), ca = m(c, a); nt.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); nf.push(face[t], face[t], face[t], face[t]); }
    tri = nt; face = nf;
  }
  const big = { positions: Float64Array.from(pos), indices: Uint32Array.from(tri), triFace: Int32Array.from(face) };
  const ms = (fn) => { const a = performance.now(); fn(); return Math.round(performance.now() - a); };
  console.log(`  ${tri.length / 3} triangles: views without faces ${ms(() => D.meshViews({ ...big, triFace: null }))} ms, with tangent edges ${ms(() => D.meshViews(big))} ms`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
