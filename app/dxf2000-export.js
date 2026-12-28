/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: DXF file content (layer names, table names); the one word a person reads is a caller's label. */
/**
 * dxf2000-export.js — DXF R2000 (AC1015) beside export.js's R12 (0.12 DC.125, session cmp-partcraft). DOM-free. Written from the
 * public DXF reference. The same three things go out as in R12, with the R2000 forms R12 has no room for:
 *   dxf2000Sketch(sk)             a sketch: LINE, ARC, CIRCLE, POINT and real SPLINE entities (a fit or control spline as its B-spline:
 *                                 degree, knots, control points; closed splines in the same flat form), construction on layer CONSTRUCTION
 *   dxf2000Loops(loops, circles)  closed outlines (a picked face's profile) as closed LWPOLYLINEs, whole circles as CIRCLE
 *   dxf2000Flat(flat, labels)     a sheet metal flat pattern: OUTLINE as LINE / ARC / CIRCLE / LWPOLYLINE, BEND centre lines (dashed) and BEND_NOTES text
 * each → { text, counts }. Every object has a handle and its owner, as R2000 wants: tables, BLOCK_RECORDs, the *Model_Space and
 * *Paper_Space blocks, the entities (owned by *Model_Space), and the objects (named-object dictionary, groups, two layouts).
 * Units: millimetres ($INSUNITS 4, $MEASUREMENT 1). Text outside ASCII is written as \U+XXXX.
 */
import { pointXY, arcAngles, loosePoints, curveBS, ellipseRange } from './sketch.js';
import { allTextLoops, allTextStrokes } from './sketch-text.js';   // 0.13 MW.37

const f = (n) => (Number.isFinite(n) ? (Math.abs(n) < 1e-12 ? '0.0' : Number(n.toPrecision(15)).toString()) : '0.0');
const enc = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/g, (ch) => '\\U+' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
const norm = (d) => ((d % 360) + 360) % 360;

class Writer {
  constructor() { this.out = []; this.h = 0x30; }
  w(code, v) { this.out.push(String(code).padStart(3, ' ')); this.out.push(String(v)); }
  next() { return (++this.h).toString(16).toUpperCase(); }
  text() { return this.out.join('\r\n') + '\r\n'; }
}

/**
 * scene = { layers: [[name, colour, linetype?, lineweight?]], dashed: bool, ext: {x0,y0,x1,y1} | null, entities: [fn(w, owner, layerOf)],
 *           linetypes?: [{ name, description, patternLength, elements: [{ length }] }], styles?: [{ name, font }] }   (MW.167: drawing-dxf.js)
 * Each entity writer gets (put, owner) where put(type, layer, subclassLines) writes the common head.
 */
export function writeDxfScene(scene) {
  const W = new Writer(), w = W.w.bind(W);
  const names = { modelRec: W.next(), paperRec: W.next(), root: W.next(), groupDict: W.next(), layoutDict: W.next(), layoutModel: W.next(), layoutPaper: W.next() };
  const T = {};   // table handles
  for (const k of ['VPORT', 'LTYPE', 'LAYER', 'STYLE', 'VIEW', 'UCS', 'APPID', 'DIMSTYLE', 'BLOCK_RECORD']) T[k] = W.next();
  const ltHandle = { ByBlock: W.next(), ByLayer: W.next(), Continuous: W.next(), Dashed: W.next() };
  const layerHandle = new Map(scene.layers.map(([n]) => [n, W.next()]));
  const linetypes = scene.linetypes || [], styles = scene.styles || [];
  const styleH = W.next(), appH = W.next(), vportH = W.next(), dimH = W.next();
  const blkModel = W.next(), blkModelEnd = W.next(), blkPaper = W.next(), blkPaperEnd = W.next();

  // ---- header
  w(0, 'SECTION'); w(2, 'HEADER');
  w(9, '$ACADVER'); w(1, 'AC1015');
  w(9, '$HANDSEED'); w(5, '@@SEED@@');
  w(9, '$INSBASE'); w(10, '0.0'); w(20, '0.0'); w(30, '0.0');
  if (scene.ext) { w(9, '$EXTMIN'); w(10, f(scene.ext.x0)); w(20, f(scene.ext.y0)); w(30, '0.0'); w(9, '$EXTMAX'); w(10, f(scene.ext.x1)); w(20, f(scene.ext.y1)); w(30, '0.0'); }
  w(9, '$INSUNITS'); w(70, scene.units === 'in' ? 1 : 4);   // 0.14 MW.343: flat parts may be written in inches
  w(9, '$MEASUREMENT'); w(70, scene.units === 'in' ? 0 : 1);
  w(9, '$DWGCODEPAGE'); w(3, 'ANSI_1252');
  w(0, 'ENDSEC');
  w(0, 'SECTION'); w(2, 'CLASSES'); w(0, 'ENDSEC');

  // ---- tables
  w(0, 'SECTION'); w(2, 'TABLES');
  const table = (name, count, body) => { w(0, 'TABLE'); w(2, name); w(5, T[name]); w(330, 0); w(100, 'AcDbSymbolTable'); w(70, count); body(); w(0, 'ENDTAB'); };
  const rec = (type, handle, owner, sub) => { w(0, type); w(5, handle); w(330, owner); w(100, 'AcDbSymbolTableRecord'); w(100, sub); };
  table('VPORT', 1, () => {
    rec('VPORT', vportH, T.VPORT, 'AcDbViewportTableRecord'); w(2, '*Active'); w(70, 0);
    w(10, '0.0'); w(20, '0.0'); w(11, '1.0'); w(21, '1.0'); w(12, '0.0'); w(22, '0.0'); w(13, '0.0'); w(23, '0.0'); w(14, '10.0'); w(24, '10.0'); w(15, '10.0'); w(25, '10.0');
    w(16, '0.0'); w(26, '0.0'); w(36, '1.0'); w(17, '0.0'); w(27, '0.0'); w(37, '0.0'); w(40, '100.0'); w(41, '1.5'); w(42, '50.0'); w(43, '0.0'); w(44, '0.0'); w(50, '0.0'); w(51, '0.0');
    w(71, 0); w(72, 100); w(73, 1); w(74, 3); w(75, 0); w(76, 0); w(77, 0); w(78, 0);
  });
  table('LTYPE', (scene.dashed ? 4 : 3) + linetypes.length, () => {
    rec('LTYPE', ltHandle.ByBlock, T.LTYPE, 'AcDbLinetypeTableRecord'); w(2, 'ByBlock'); w(70, 0); w(3, ''); w(72, 65); w(73, 0); w(40, '0.0');
    rec('LTYPE', ltHandle.ByLayer, T.LTYPE, 'AcDbLinetypeTableRecord'); w(2, 'ByLayer'); w(70, 0); w(3, ''); w(72, 65); w(73, 0); w(40, '0.0');
    rec('LTYPE', ltHandle.Continuous, T.LTYPE, 'AcDbLinetypeTableRecord'); w(2, 'Continuous'); w(70, 0); w(3, 'Solid line'); w(72, 65); w(73, 0); w(40, '0.0');
    if (scene.dashed) { rec('LTYPE', ltHandle.Dashed, T.LTYPE, 'AcDbLinetypeTableRecord'); w(2, 'DASHED'); w(70, 0); w(3, '__ __ __'); w(72, 65); w(73, 2); w(40, '9.0'); w(49, '6.0'); w(74, 0); w(49, '-3.0'); w(74, 0); }
    for (const lt of linetypes) {
      rec('LTYPE', W.next(), T.LTYPE, 'AcDbLinetypeTableRecord'); w(2, lt.name); w(70, 0); w(3, enc(lt.description || '')); w(72, 65); w(73, lt.elements.length); w(40, f(lt.patternLength));
      for (const e of lt.elements) { w(49, f(e.length)); w(74, 0); }
    }
  });
  table('LAYER', scene.layers.length, () => {
    for (const [name, color, lt, lw = -3] of scene.layers) { rec('LAYER', layerHandle.get(name), T.LAYER, 'AcDbLayerTableRecord'); w(2, name); w(70, 0); w(62, color); w(6, lt || 'Continuous'); w(370, lw); }
  });
  table('STYLE', 1 + styles.length, () => {
    for (const st of [{ h: styleH, name: 'Standard', font: 'txt' }, ...styles]) { rec('STYLE', st.h || W.next(), T.STYLE, 'AcDbTextStyleTableRecord'); w(2, st.name); w(70, 0); w(40, '0.0'); w(41, '1.0'); w(50, '0.0'); w(71, 0); w(42, '2.5'); w(3, st.font); w(4, ''); }
  });
  table('VIEW', 0, () => {});
  table('UCS', 0, () => {});
  table('APPID', 1, () => { rec('APPID', appH, T.APPID, 'AcDbRegAppTableRecord'); w(2, 'ACAD'); w(70, 0); });
  table('DIMSTYLE', 1, () => { w(0, 'DIMSTYLE'); w(105, dimH); w(330, T.DIMSTYLE); w(100, 'AcDbSymbolTableRecord'); w(100, 'AcDbDimStyleTableRecord'); w(2, 'Standard'); w(70, 0); w(340, styleH); });
  table('BLOCK_RECORD', 2, () => {
    rec('BLOCK_RECORD', names.modelRec, T.BLOCK_RECORD, 'AcDbBlockTableRecord'); w(2, '*Model_Space'); w(340, names.layoutModel); w(70, 0); w(280, 1); w(281, 0);
    rec('BLOCK_RECORD', names.paperRec, T.BLOCK_RECORD, 'AcDbBlockTableRecord'); w(2, '*Paper_Space'); w(340, names.layoutPaper); w(70, 0); w(280, 1); w(281, 0);
  });
  w(0, 'ENDSEC');

  // ---- blocks
  w(0, 'SECTION'); w(2, 'BLOCKS');
  for (const [name, rh, bh, eh] of [['*Model_Space', names.modelRec, blkModel, blkModelEnd], ['*Paper_Space', names.paperRec, blkPaper, blkPaperEnd]]) {
    w(0, 'BLOCK'); w(5, bh); w(330, rh); w(100, 'AcDbEntity'); if (name === '*Paper_Space') w(67, 1); w(8, '0'); w(100, 'AcDbBlockBegin'); w(2, name); w(70, 0); w(10, '0.0'); w(20, '0.0'); w(30, '0.0'); w(3, name); w(1, '');
    w(0, 'ENDBLK'); w(5, eh); w(330, rh); w(100, 'AcDbEntity'); if (name === '*Paper_Space') w(67, 1); w(8, '0'); w(100, 'AcDbBlockEnd');
  }
  w(0, 'ENDSEC');

  // ---- entities
  w(0, 'SECTION'); w(2, 'ENTITIES');
  const put = (type, layer, sub, owner = names.modelRec) => { const h = W.next(); w(0, type); w(5, h); w(330, owner); w(100, 'AcDbEntity'); w(8, layer); if (sub) w(100, sub); return h; };   // → the handle: a 3D polyline owns its vertices (MW.262)
  for (const draw of scene.entities) draw(w, put);
  w(0, 'ENDSEC');

  // ---- objects
  w(0, 'SECTION'); w(2, 'OBJECTS');
  const dict = (h, owner, entries) => { w(0, 'DICTIONARY'); w(5, h); w(330, owner); w(100, 'AcDbDictionary'); w(281, 1); for (const [k, v] of entries) { w(3, k); w(350, v); } };
  dict(names.root, 0, [['ACAD_GROUP', names.groupDict], ['ACAD_LAYOUT', names.layoutDict]]);
  dict(names.groupDict, names.root, []);
  dict(names.layoutDict, names.root, [['Layout1', names.layoutPaper], ['Model', names.layoutModel]]);
  for (const [h, name, order, rec] of [[names.layoutModel, 'Model', 0, names.modelRec], [names.layoutPaper, 'Layout1', 1, names.paperRec]]) {
    w(0, 'LAYOUT'); w(5, h); w(330, names.layoutDict);
    w(100, 'AcDbPlotSettings'); w(1, ''); w(2, 'none_device'); w(4, ''); w(6, ''); w(40, '0.0'); w(41, '0.0'); w(42, '0.0'); w(43, '0.0'); w(44, '0.0'); w(45, '0.0'); w(46, '0.0'); w(47, '0.0'); w(48, '0.0'); w(49, '0.0');
    w(140, '0.0'); w(141, '0.0'); w(142, '1.0'); w(143, '1.0'); w(70, 1024); w(72, 0); w(73, 0); w(74, 5); w(7, ''); w(75, 16); w(147, '1.0'); w(148, '0.0'); w(149, '0.0');
    w(100, 'AcDbLayout'); w(1, name); w(70, 1); w(71, order); w(10, '0.0'); w(20, '0.0'); w(11, '420.0'); w(21, '297.0'); w(12, '0.0'); w(22, '0.0'); w(32, '0.0');
    w(14, '1e20'); w(24, '1e20'); w(34, '1e20'); w(15, '-1e20'); w(25, '-1e20'); w(35, '-1e20'); w(146, '0.0'); w(13, '0.0'); w(23, '0.0'); w(33, '0.0');
    w(16, '1.0'); w(26, '0.0'); w(36, '0.0'); w(17, '0.0'); w(27, '1.0'); w(37, '0.0'); w(76, 0); w(330, rec);
  }
  w(0, 'ENDSEC'); w(0, 'EOF');
  return W.text().replace('@@SEED@@', W.next());
}

// ---------------------------------------------------------------- entity writers

const line = (layer, a, b) => (w, put) => { put('LINE', layer, 'AcDbLine'); w(10, f(a[0])); w(20, f(a[1])); w(30, '0.0'); w(11, f(b[0])); w(21, f(b[1])); w(31, '0.0'); };
const circle = (layer, c, r) => (w, put) => { put('CIRCLE', layer, 'AcDbCircle'); w(10, f(c[0])); w(20, f(c[1])); w(30, '0.0'); w(40, f(r)); };
const arc = (layer, c, r, d0, d1) => (w, put) => { put('ARC', layer, 'AcDbCircle'); w(10, f(c[0])); w(20, f(c[1])); w(30, '0.0'); w(40, f(r)); w(100, 'AcDbArc'); w(50, f(norm(d0))); w(51, f(norm(d1))); };
const point = (layer, p) => (w, put) => { put('POINT', layer, 'AcDbPoint'); w(10, f(p[0])); w(20, f(p[1])); w(30, '0.0'); };
const lwpoly = (layer, pts, closed) => (w, put) => {
  put('LWPOLYLINE', layer, 'AcDbPolyline'); w(90, pts.length); w(70, closed ? 1 : 0); w(43, '0.0');
  for (const [x, y] of pts) { w(10, f(x)); w(20, f(y)); }
};
const bspline = (layer, c) => (w, put) => {
  put('SPLINE', layer, 'AcDbSpline'); w(210, '0.0'); w(220, '0.0'); w(230, '1.0');
  w(70, c.w ? 12 : 8); w(71, c.deg); w(72, c.knots.length); w(73, c.poles.length); w(74, 0); w(42, '1e-7'); w(43, '1e-7');   // ORS4.20: 4 = rational, 8 = planar
  for (const k of c.knots) w(40, f(k));
  if (c.w) for (const v of c.w) w(41, f(v));
  for (const p of c.poles) { w(10, f(p[0])); w(20, f(p[1])); w(30, '0.0'); }
};
/** ORS4.20: a true DXF ELLIPSE. DXF's major axis is the longer one, so a "minor" radius longer than the major swaps them. */
const ellipseEnt = (layer, el, t0, sweep, full) => (w, put) => {
  const swap = el.b > el.a, a = swap ? el.b : el.a, b = swap ? el.a : el.b, phi = el.phi + (swap ? Math.PI / 2 : 0);
  const from = full ? 0 : t0 - (swap ? Math.PI / 2 : 0), norm = ((from % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  put('ELLIPSE', layer, 'AcDbEllipse'); w(10, f(el.c[0])); w(20, f(el.c[1])); w(30, '0.0');
  w(11, f(a * Math.cos(phi))); w(21, f(a * Math.sin(phi))); w(31, '0.0'); w(210, '0.0'); w(220, '0.0'); w(230, '1.0');
  w(40, f(b / a)); w(41, f(full ? 0 : norm)); w(42, f(full ? 2 * Math.PI : norm + sweep));
};
const textAt = (layer, p, h, s, deg) => (w, put) => {
  put('TEXT', layer, 'AcDbText'); w(10, f(p[0])); w(20, f(p[1])); w(30, '0.0'); w(40, f(h)); w(1, enc(s)); w(50, f(deg)); w(72, 1); w(11, f(p[0])); w(21, f(p[1])); w(31, '0.0'); w(100, 'AcDbText'); w(73, 0);
};

/** A sketch as DXF R2000. */
export function dxf2000Sketch(sk) {
  const counts = { line: 0, arc: 0, circle: 0, point: 0, spline: 0 };
  const ents = [];
  const loose = new Set(loosePoints(sk).map((p) => p.id));
  for (const e of sk.entities) {
    const layer = e.construction ? 'CONSTRUCTION' : 'PROFILE';
    if (e.type === 'line') { ents.push(line(layer, pointXY(sk, e.p1), pointXY(sk, e.p2))); counts.line++; }
    else if (e.type === 'circle') { ents.push(circle(layer, pointXY(sk, e.c), e.r)); counts.circle++; }
    else if (e.type === 'arc') { const { c, r, a0, sweep } = arcAngles(sk, e); ents.push(arc(layer, c, r, a0 * 180 / Math.PI, (a0 + sweep) * 180 / Math.PI)); counts.arc++; }
    else if (e.type === 'spline' || e.type === 'conic') { let c; try { c = curveBS(sk, e); } catch { continue; } ents.push(bspline(layer, c)); counts.spline++; }
    else if (e.type === 'ellipse') { const r = ellipseRange(sk, e); ents.push(ellipseEnt(layer, r.el, r.t0, r.sweep, r.full)); counts.ellipse = (counts.ellipse || 0) + 1; }
    else if (e.type === 'point' && loose.has(e.id)) { ents.push(point(e.construction ? 'CONSTRUCTION' : 'POINTS', [e.x, e.y])); counts.point++; }
  }
  for (const tl of allTextLoops(sk)) { ents.push(lwpoly('PROFILE', tl.loop, true)); counts.polyline = (counts.polyline || 0) + 1; }   // 0.13 MW.37: the letters (bridged when a stencil is on)
  for (const ts of allTextStrokes(sk)) { ents.push(lwpoly('PROFILE', ts.line, false)); counts.polyline = (counts.polyline || 0) + 1; }   // 0.16 MW.1777: single-line strokes, open
  return { text: writeDxfScene({ layers: [['0', 7], ['PROFILE', 7], ['CONSTRUCTION', 8], ['POINTS', 3]], dashed: false, ext: null, entities: ents }), counts };
}

/** Closed 2D loops (a picked face's outline) as closed LWPOLYLINEs on layer PROFILE; circles[i] = a loop that is a whole circle. */
export function dxf2000Loops(loops, circles = null) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of loops) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const ents = []; let nc = 0;
  for (const [i, l] of loops.entries()) {
    const c = circles ? circles[i] : null;
    if (c) { ents.push(circle('PROFILE', c.c, c.r)); nc++; } else ents.push(lwpoly('PROFILE', l, true));
  }
  return { text: writeDxfScene({ layers: [['0', 7], ['PROFILE', 7]], dashed: false, ext: loops.length ? { x0, y0, x1, y1 } : null, entities: ents }), counts: { polyline: loops.length - nc, circle: nc } };
}

/** A flat pattern (sheet-flat.js) as DXF R2000, the notes of dxfFlat in export.js. labels(b) -> the note text. */
export function dxf2000Flat(flat, labels = (b) => (b.roll ? `roll R${+b.r.toFixed(3)}` : `${b.up ? 'UP' : 'DOWN'} ${+b.angle.toFixed(2)}%%d R${+b.r.toFixed(3)}`)) {   // i18n-ignore: the shop note's default wording
  const counts = { line: 0, arc: 0, circle: 0, polyline: 0, bend: 0, text: 0 };
  const ents = [];
  for (const s of flat.segs) {
    if (s.type === 'line') { ents.push(line('OUTLINE', s.a, s.b)); counts.line++; }
    else if (s.type === 'circle') { ents.push(circle('OUTLINE', s.c, s.r)); counts.circle++; }
    else if (s.type === 'arc') { ents.push(arc('OUTLINE', s.c, s.r, s.a0, s.a1)); counts.arc++; }
    else if (s.type === 'poly') { ents.push(lwpoly('OUTLINE', s.pts, false)); counts.polyline++; }
  }
  for (const s of flat.slits || []) { ents.push(line('OUTLINE', s.a, s.b)); counts.line++; }   // slit reliefs: on the cut layer
  for (const fm of flat.forms || []) {   // 0.15: formed shapes on layer FORMS: footprint and a centre cross
    const [cx, cy] = fm.centre, k = Math.max(0.5, Math.min(2, 0.25 * Math.sqrt(fm.outline.reduce((s, p) => Math.max(s, (p[0] - cx) ** 2 + (p[1] - cy) ** 2), 0))));
    if (fm.circle) { ents.push(circle('FORMS', fm.circle.c, fm.circle.r)); counts.circle++; } else { ents.push(lwpoly('FORMS', fm.outline, true)); counts.polyline++; }
    if (fm.kind !== 'gusset') { ents.push(line('FORMS', [cx - k, cy], [cx + k, cy]), line('FORMS', [cx, cy - k], [cx, cy + k])); counts.line += 2; }   // 0.16: a gusset has its center line
    for (const [a, b] of fm.marks || []) { ents.push(line('FORMS', a, b)); counts.line++; }   // 0.16: tab places, a hinge
  }
  const h = Math.max(1.5, Math.min(5, 0.02 * Math.max(flat.box.x1 - flat.box.x0, flat.box.y1 - flat.box.y0)));
  for (const b of [...flat.bends, ...(flat.rollMarks || [])]) {   // MW.1430: roll marks go on the bend layer
    if (b.arc) ents.push(Math.abs(((b.arc.a1 - b.arc.a0) % 360 + 360) % 360) < 1e-6 ? circle('BEND', b.arc.c, b.arc.r) : arc('BEND', b.arc.c, b.arc.r, b.arc.a0, b.arc.a1));   // ORS4.3: a bend along a curved edge
    else ents.push(line('BEND', b.a, b.b));
    counts.bend++;
    let a = Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]);
    if (a > Math.PI / 2 + 1e-9 || a <= -Math.PI / 2 + 1e-9) a += Math.PI;
    const m = [(b.a[0] + b.b[0]) / 2 - Math.sin(a) * h * 0.6, (b.a[1] + b.b[1]) / 2 + Math.cos(a) * h * 0.6];
    ents.push(textAt('BEND_NOTES', m, h, String(labels(b)), a * 180 / Math.PI)); counts.text++;
  }
  return { text: writeDxfScene({ layers: [['0', 7], ['OUTLINE', 7], ['BEND', 1, 'DASHED'], ['BEND_NOTES', 1], ...(flat.forms?.length ? [['FORMS', 3]] : [])], dashed: true, ext: flat.box, entities: ents }), counts };
}
