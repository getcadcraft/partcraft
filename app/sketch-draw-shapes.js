/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-draw-shapes.js — the canvas steps of the 0.13 ORS4.22 tools (session part-13): centre, three-point and rounded
 * rectangles; two-point, three-point and tangent circles; polygons on a side and around a circle; overall, centre and arc
 * slots; the midpoint line; sketch chamfers; endless construction lines. sketchview.js (the editor `ed`) hands clicks and
 * previews here, as it does to sketch-draw-curves.js; each shape is one undo step. The geometry is sketch-shapes.js.
 */
import * as S from './sketch.js';
import * as SH from './sketch-shapes.js';
import * as ED from './sketch-edit.js';   // ORS4.23
import * as FR from './sketch-from.js';   // ORS4.24
import * as SVG from './sketch-svg.js';   // ORS4.24: SVG insert
import { picByName, choiceOf, readDrawingSvg, insertPicture } from './picture-params.js';   // 0.15 MW.690
import * as TF from './text-font.js';   // 0.14 MW.543: the faces for the words of an SVG
import { POINT_TOOLS } from './sketch-draw-curves.js';
import { fmt } from './vec.js';
import { t } from './i18n.js';
import * as SPU from './sketch-simplify-ui.js';   // MW.1262
import * as SDU from './sketch-doubles-ui.js';   // MW.1317
import * as SFU from './sketch-fit-ui.js';   // MW.1497
import { commaRows, says, active as commaRule } from './decimal-comma.js';   // MW.1746

/** Toolbar command → the editor's tool name (toolbar-ui.js spreads this into its map). */
export const CMD_TOOLS = {
  'tool-rect-center': 'crect', 'tool-rect-3p': 'rect3', 'tool-rect-rounded': 'rrect',
  'tool-circle-2p': 'circle2', 'tool-circle-3p': 'circle3', 'tool-circle-tangent': 'tcircle',
  'tool-polygon-side': 'polye', 'tool-polygon-around': 'polyo',
  'tool-slot-overall': 'slotov', 'tool-slot-center': 'slotc', 'tool-slot-arc': 'slota',
  'tool-line-mid': 'mline',
  'tool-chamfer': 'chamfer', 'tool-chamfer-2d': 'chamfer2', 'tool-chamfer-angle': 'chamfera',
  'tool-xline': 'xline', 'tool-xline-h': 'xlineh', 'tool-xline-v': 'xlinev', 'tool-xline-angle': 'xlinea',
  'tool-xline-bisect': 'xlinebis', 'tool-xline-parallel': 'xlinepar', 'tool-xline-perp': 'xlineperp', 'tool-xline-tangent': 'xlinetan',
  // ORS4.23: change what is there
  'tool-sk-move': 'emove', 'tool-sk-copy': 'ecopy', 'tool-sk-rotate': 'erotate', 'tool-sk-scale': 'escale', 'tool-sk-split': 'esplit', 'tool-sk-divide': 'edivide', 'tool-spline-point': 'esplinept', 'tool-spline-end': 'esplineend',
  // ORS4.24: curves from numbers
  'tool-airfoil': 'airfoil', 'tool-airfoil-file': 'airfoilfile', 'tool-formula': 'formula', 'tool-svg': 'svgfile',
};
/** ORS4.23: tools that work on what was selected when they were chosen (sketchview.js setTool keeps it as toolSel). */
export const SEL_TOOLS = new Set(['emove', 'ecopy', 'erotate', 'escale', 'formula']);
/** ORS4.23: one-shot commands on the open sketch (toolbar-ui.js runs them through runCommand). */
export const COMMANDS = ['sk-comb', 'sk-select-chain', 'sk-hide-relations', 'sk-show-sizes', 'sk-check-profile', 'sk-tie-ends', 'sk-add-relations', 'sk-fit-relation', 'sk-simplify', 'sk-remove-doubles', 'sk-close-line', 'sk-merge-regions', 'sk-fit-arcs'];
export const TOOLS = new Set(Object.values(CMD_TOOLS));
/** The tools whose clicks place points: a typed coordinate ("x, y", "@dx, dy") stands for a click (sketch-draw-curves.js). */
const POINTS = ['crect', 'rect3', 'rrect', 'circle2', 'circle3', 'polye', 'polyo', 'slotov', 'slotc', 'slota', 'mline', 'xline', 'xlineh', 'xlinev', 'xlinea', 'emove', 'ecopy', 'erotate', 'escale', 'airfoil', 'airfoilfile', 'formula', 'svgfile'];
for (const k of POINTS) POINT_TOOLS.add(k);

// what each click asks for, in order (ui.sketch.shape.<key>)
const STEPS = {
  crect: ['centre', 'corner'], rect3: ['side_start', 'side_end', 'height'], rrect: ['corner_first', 'corner'],
  circle2: ['diameter_start', 'diameter_end'], circle3: ['through_1', 'through_2', 'through_3'], tcircle: ['tangent_1', 'tangent_2', 'tangent_3'],
  polye: ['side_start', 'side_end'], polyo: ['centre', 'side_middle'],
  slotov: ['tip_1', 'tip_2', 'width'], slotc: ['middle', 'end_centre', 'width'], slota: ['arc_centre', 'arc_start', 'arc_end', 'width'],
  mline: ['middle', 'end'],
  chamfer: ['corner_pick'], chamfer2: ['corner_pick'], chamfera: ['corner_pick'],
  xline: ['through', 'through_2'], xlineh: ['through'], xlinev: ['through'], xlinea: ['through'],
  xlinebis: ['bisect_1', 'bisect_2'], xlinepar: ['ref_line', 'through'], xlineperp: ['ref_line', 'through'], xlinetan: ['ref_round'],
  airfoil: ['airfoil_le'], airfoilfile: ['airfoil_le'], formula: ['formula_at'], svgfile: ['svg_corner'],
  emove: ['move_from', 'move_to'], ecopy: ['move_from', 'copy_to'], erotate: ['turn_about'], escale: ['scale_about'], esplit: ['split_at'], edivide: ['divide_pick'], esplinept: ['spline_point_pick'], esplineend: ['spline_end_pick'],
};
export function hint(ed) {
  if (ed.tool === 'formula') return t(formulaOf(ed) ? 'ui.sketch.from.formula_edit' : 'ui.sketch.shape.formula_at');
  if (SEL_TOOLS.has(ed.tool) && !ed.toolSel.length) return t('ui.sketch.edit.select_first');
  if ((ed.tool === 'emove' || ed.tool === 'ecopy' || ed.tool === 'erotate') && !ed.step?.pts?.length) return t('ui.sketch.gizmo.hint_' + (ed.tool === 'emove' ? 'move' : ed.tool === 'ecopy' ? 'copy' : 'rotate'));   // 0.16 MW.1120: the handles
  if (ed.tool === 'svgfile') return t(ed.step?.svg ? (ed.step.svg.step ? 'ui.sketch.step.place' : 'ui.sketch.shape.svg_corner') : ed.step?.pdfWait ? 'sketch.pdf.page_hint' : 'sketch.pdf.pick');   // 0.14 MW.216
  const keys = STEPS[ed.tool] || [];
  const n = ed.step?.pts?.length || 0;
  return t('ui.sketch.shape.' + keys[Math.min(n, keys.length - 1)]) + (ed.tool === 'crect' ? ' ' + t('ui.sketch.hint.square') : '');   // MW.225
}

const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Distance of p from the line through a and b. */
const across = (a, b, p) => { const l = d2(a, b) || 1e-300; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; };
const PICK_LINE = (e) => e?.type === 'line';
const PICK_ROUND = (e) => e?.type === 'circle' || e?.type === 'arc';

/** Join the points a shape made to what the clicks snapped onto (Auto relations on). */
function joinAll(ed, sk, pairs) {
  if (!ed.autoRelations) return;
  for (const [pid, sn] of pairs) {
    if (!pid || !sn) continue;
    try {
      if (sn.ref) S.addConstraint(sk, 'coincident', [pid, sn.ref]);
      else if (sn.on) S.addConstraint(sk, 'coincident', [pid, sn.on]);
    } catch { /* already implied */ }
  }
}
/** MW.1758: Copy to stays armed after the first copy: each further place (counted from the base point) adds one more, made from
 *  the picked originals, one undo step each. The run is kept in the step (`runs`) until Enter, Esc, Finish or another tool. */
function copyTo(ed, x, y, sn) {
  const st = ed.step, from = st.pts[0].xy, d = [sn.xy[0] - from[0], sn.xy[1] - from[1]], ids = [...ed.toolSel];
  ed.lastPt = [...from];   // a typed "@dx, dy" counts from the base point, not from the last copy
  // the second click of a double-click would put a copy on the one just made
  if (st.last && Math.hypot(sn.xy[0] - st.last[0], sn.xy[1] - st.last[1]) * ed.view.s < 3) { ed.draw(); return; }
  const r = ed.runTool(t('ui.sketch.op.copy'), (sk) => ED.transform(sk, ids, { move: d, copy: true }), () => t('ui.sketch.edit.done_copy', { dx: fmt(d[0], 6), dy: fmt(d[1], 6) }));
  if (r) {
    st.runs = [...(st.runs || []), r.made];
    st.outside = (st.outside || 0) + r.outside;
    st.last = [...sn.xy];
    ed.step = st;
    ed.guided = [];   // alignment picked up for this place says nothing about the next one
    ed.host.status(t('ui.sketch.copyrun.more', { n: ed.copiesMade().length }) + (st.outside ? ' ' + t('ui.sketch.copyrun.outside', { n: st.outside }) : '') + (r.dropped ? ' ' + t('ui.sketch.dropped', { n: r.dropped }) : ''));
    ed.host.changed();
  }
  ed.draw();
}

/** A point on a new circle that a click snapped onto a point: keep that point on the circle. */
function onCircle(ed, sk, circleId, sns) {
  if (!ed.autoRelations) return;
  for (const sn of sns) if (sn?.ref) { try { S.addConstraint(sk, 'coincident', [sn.ref, circleId]); } catch { /* implied */ } }
}

export function click(ed, x, y, sn) {
  const tl = ed.tool;
  const st = ed.step || (ed.step = { pts: [] });
  const pts = st.pts;
  const next = () => { ed.host.status(hint(ed)); ed.draw(); };
  const spaced = (q) => !pts.length || d2(pts[pts.length - 1].xy, q.xy) * ed.view.s >= 3 || q.dd;
  const pickEnt = (test) => { const h = ed.hitAt(x, y, { labels: false, points: false }); const e = h ? S.byId(ed.sk, h.id) : null; return test(e) ? e : null; };

  // ---- ORS4.24: curves from numbers
  if (tl === 'airfoil' || tl === 'airfoilfile' || tl === 'formula') { fromNumbers(ed, x, y, sn); return; }
  if (tl === 'svgfile') { placeSvg(ed, sn); return; }
  // ---- ORS4.23: change what is there
  if (SEL_TOOLS.has(tl) && !ed.toolSel.length) { ed.step = null; ed.host.status(hint(ed)); return; }
  if (tl === 'esplinept') {   // ORS4.23: one more point on a spline
    const e = pickEnt((q) => q?.type === 'spline');
    ed.step = null;
    if (!e) { ed.host.status(t('ui.sketch.shape.spline_point_pick')); return; }
    ed.runTool(t('ui.sketch.op.spline_point'), (sk) => ED.addSplinePoint(sk, e.id, ed.toSketch(x, y)),
      (r) => t(r.kind === 'fit' ? 'ui.sketch.edit.done_spline_fit' : 'ui.sketch.edit.done_spline_control'));
    ed.draw();
    return;
  }
  if (tl === 'esplineend') {   // ORS4.23: the direction a fit spline leaves or reaches an end (its handle)
    const e = pickEnt((q) => q?.type === 'spline' && q.kind === 'fit' && !q.closed);
    ed.step = null;
    if (!e) { ed.host.status(t('ui.sketch.shape.spline_end_pick')); return; }
    const end = ED.nearerEnd(ed.sk, e, ed.toSketch(x, y));
    const cur = e[end === 's' ? 'a0' : 'a1'];
    const now = Number.isFinite(cur) ? cur : (() => { const v = S.splineEndTangent(ed.sk, e, end); return Math.atan2(v[1], v[0]); })();
    askText(ed, [x, y], t('ui.sketch.edit.spline_end_angle'), fmt(now * 180 / Math.PI, 6), (raw) => {
      const v = raw.trim();
      const deg = v === '' || /^(free|-)$/i.test(v) ? null : Number(v.replace(',', '.'));
      ed.runTool(t('ui.sketch.op.spline_end'), (sk) => ED.setSplineEnd(sk, e.id, end, deg),
        (r) => (r.angle === null ? t('ui.sketch.edit.done_spline_free') : t('ui.sketch.edit.done_spline_end', { deg: fmt(r.angle, 6) })));
      ed.draw();
    });
    return;
  }
  if (tl === 'esplit') {
    const e = pickEnt((q) => q?.type === 'line' || q?.type === 'arc');
    ed.step = null;
    if (!e) { ed.host.status(t('ui.sketch.shape.split_at')); return; }
    ed.runTool(t('ui.sketch.op.split'), (sk) => ED.splitAt(sk, e.id, ed.toSketch(x, y)), () => t('ui.sketch.edit.done_split'));
    ed.draw();
    return;
  }
  if (tl === 'edivide') {
    const e = pickEnt((q) => q?.type === 'line' || q?.type === 'arc' || q?.type === 'circle');
    ed.step = null;
    if (!e) { ed.host.status(t('ui.sketch.shape.divide_pick')); return; }
    ed.askValue([x, y], ed.divideN || 4, t('ui.sketch.edit.divide_count'), (n) => {
      if (!Number.isInteger(n) || n < 2 || n > 200) { ed.host.status(t('model.sketch_edit.divide_count')); return; }
      ed.divideN = n;
      ed.runTool(t('ui.sketch.op.divide'), (sk) => ED.divide(sk, e.id, n), (r) => t('ui.sketch.edit.done_divide', { n: r.made.length }));
      ed.draw();
    }, null, 'count');
    return;
  }
  if (tl === 'erotate' || tl === 'escale') {
    ed.step = null;
    const ids = [...ed.toolSel];
    const ask = tl === 'erotate' ? [ed.turnDeg ?? 90, 'ui.sketch.edit.turn_angle'] : [ed.scaleK ?? 2, 'ui.sketch.edit.scale_factor'];
    ed.askValue([x, y], ask[0], t(ask[1]), (v) => {
      if (tl === 'erotate') ed.turnDeg = v; else ed.scaleK = v;
      const r = ed.runTool(t(tl === 'erotate' ? 'ui.sketch.op.rotate' : 'ui.sketch.op.scale'), (sk) => ED.transform(sk, ids, tl === 'erotate' ? { rotate: v, about: sn.xy } : { scale: v, about: sn.xy }),
        () => t(tl === 'erotate' ? 'ui.sketch.edit.done_rotate' : 'ui.sketch.edit.done_scale', { v: fmt(v, 6) }));
      if (r) { ed.setTool('select'); ed.sel = new Set(ids.filter((id) => S.byId(ed.sk, id))); ed.host.changed(); }
      ed.draw();
    }, null, tl === 'erotate' ? 'angle' : 'number');
    return;
  }
  if (tl === 'ecopy' && pts.length === 1) { copyTo(ed, x, y, sn); return; }
  if (tl === 'emove' && pts.length === 1) {
    const from = pts[0].xy, d = [sn.xy[0] - from[0], sn.xy[1] - from[1]], ids = [...ed.toolSel];
    ed.step = null;
    const r = ed.runTool(t(tl === 'emove' ? 'ui.sketch.op.move' : 'ui.sketch.op.copy'), (sk) => ED.transform(sk, ids, { move: d, copy: tl === 'ecopy' }),
      () => t(tl === 'emove' ? 'ui.sketch.edit.done_move' : 'ui.sketch.edit.done_copy', { dx: fmt(d[0], 6), dy: fmt(d[1], 6) }));
    if (r) { ed.setTool('select'); ed.sel = new Set(tl === 'emove' ? ids.filter((id) => S.byId(ed.sk, id)) : r.made); ed.host.changed(); }
    ed.draw();
    return;
  }

  // ---- tools that pick existing geometry
  if (tl === 'tcircle') {
    const e = pickEnt((q) => PICK_LINE(q) || PICK_ROUND(q));
    if (!e || pts.some((p) => p.id === e.id)) { ed.host.status(t('ui.sketch.shape.pick_line_or_round')); return; }
    pts.push({ id: e.id, xy: ed.toSketch(x, y) });
    if (pts.length < 3) { next(); return; }
    const picks = pts.map((p) => ({ id: p.id, at: p.xy }));
    ed.step = null;
    ed.runTool(t('ui.sketch.op.tcircle'), (sk) => SH.addTangentCircle(sk, picks), (r) => t('ui.sketch.shape.done_tcircle', { r: fmt(r.r, 3) }));
    ed.draw();
    return;
  }
  if (tl === 'chamfer' || tl === 'chamfer2' || tl === 'chamfera') {
    ed.step = null;
    const hit = ed.hitAt(x, y, { labels: false, curves: false });
    if (!hit) { ed.host.status(t('ui.sketch.shape.corner_pick')); return; }
    // a corner on the origin is hit as the origin: take the sketch's own point there
    const at0 = S.pointXY(ed.sk, hit.id), tol = 1e-9 * Math.max(1, S.extent(ed.sk));
    const h = { id: [hit.id, ...ed.sk.entities.filter((q) => q.type === 'point' && d2([q.x, q.y], at0) <= tol).map((q) => q.id)].find((id) => id !== S.ORIGIN && SH.cornerLines(ed.sk, id).length) || hit.id };
    if (h.id === S.ORIGIN) { ed.host.status(t('ui.sketch.shape.corner_pick')); return; }
    const ends = SH.cornerLines(ed.sk, h.id);
    if (!ends.length) { ed.host.status(t('ui.sketch.fillet.two_lines')); return; }
    // the first distance runs along the line nearer the click
    const at = ed.toSketch(x, y);
    const off = (l) => across(S.pointXY(ed.sk, l.p1), S.pointXY(ed.sk, l.p2), at);
    const first = off(ends[0].line) <= off(ends[1].line) ? ends[0].line.id : ends[1].line.id;
    const shortest = Math.min(...ends.map((q) => d2(S.pointXY(ed.sk, q.mine), S.pointXY(ed.sk, q.other))));
    const guess = +(shortest / 5).toPrecision(1);
    const scr = ed.toScreen(S.pointXY(ed.sk, h.id));
    const run = (d1, d2v, angle) => ed.runTool(t('ui.sketch.op.chamfer'), (sk) => (angle !== undefined ? SH.chamferAngle(sk, h.id, d1, angle, first) : SH.chamferCorner(sk, h.id, d1, d2v, first)),
      (r) => t('ui.sketch.shape.done_chamfer', { a: fmt(r.d1, 3), b: fmt(r.d2, 3) }));
    ed.askValue(scr, ed.chamferD || guess, t(tl === 'chamfer' ? 'ui.sketch.shape.chamfer_distance' : 'ui.sketch.shape.chamfer_first'), (d) => {
      if (!(d > 0)) { ed.host.status(t('model.sketch_shapes.chamfer_size')); return; }
      ed.chamferD = d;
      if (tl === 'chamfer') { run(d, d); ed.draw(); return; }
      if (tl === 'chamfer2') ed.askValue(scr, ed.chamferD2 || d, t('ui.sketch.shape.chamfer_second'), (e2) => { ed.chamferD2 = e2; run(d, e2); ed.draw(); }, null, 'length');
      else ed.askValue(scr, ed.chamferAng || 45, t('ui.sketch.shape.chamfer_angle'), (a) => { ed.chamferAng = a; run(d, undefined, a); ed.draw(); }, null, 'angle');
    }, null, 'length');
    return;
  }
  if (tl === 'xlinetan') {
    const e = pickEnt(PICK_ROUND);
    ed.step = null;
    if (!e) { ed.host.status(t('ui.sketch.shape.ref_round')); return; }
    const g = SH.tangentAt(ed.sk, e.id, ed.toSketch(x, y));
    if (!g) return;
    ed.runTool(t('ui.sketch.op.xline'), (sk) => {
      const r = SH.addXLine(sk, g.p, g.dir);
      S.addConstraint(sk, 'tangent', [r.id, e.id]);   // its point on the circle as well would be redundant where they touch
      return r;
    }, () => t('ui.sketch.shape.done_xline'));
    ed.draw();
    return;
  }
  if (tl === 'xlinebis') {
    const e = pickEnt(PICK_LINE);
    if (!e || pts.some((p) => p.id === e.id)) { ed.host.status(t('ui.sketch.shape.pick_line')); return; }
    pts.push({ id: e.id, xy: ed.toSketch(x, y) });
    if (pts.length < 2) { next(); return; }
    const toward = [(pts[0].xy[0] + pts[1].xy[0]) / 2, (pts[0].xy[1] + pts[1].xy[1]) / 2];
    const g = SH.bisector(ed.sk, pts[0].id, pts[1].id, toward);
    const [a, b] = pts;
    ed.step = null;
    if (!g) { ed.host.status(t('ui.sketch.shape.parallel_lines')); ed.draw(); return; }
    ed.runTool(t('ui.sketch.op.xline'), (sk) => {
      const r = SH.addXLine(sk, g.p, g.dir);
      for (const id of [a.id, b.id]) { try { S.addConstraint(sk, 'coincident', [r.p1, id]); } catch { /* implied */ } }
      return r;
    }, () => t('ui.sketch.shape.done_xline'));
    ed.draw();
    return;
  }
  if ((tl === 'xlinepar' || tl === 'xlineperp') && !st.ref) {
    const e = pickEnt(PICK_LINE);
    if (!e) { ed.host.status(t('ui.sketch.shape.ref_line')); return; }
    st.ref = e.id;
    pts.push({ id: e.id, xy: ed.toSketch(x, y) });
    next();
    return;
  }
  if (tl === 'xlinepar' || tl === 'xlineperp') {
    const ref = S.byId(ed.sk, st.ref), a = S.pointXY(ed.sk, ref.p1), b = S.pointXY(ed.sk, ref.p2);
    const dir = tl === 'xlinepar' ? [b[0] - a[0], b[1] - a[1]] : [a[1] - b[1], b[0] - a[0]];
    ed.step = null;
    ed.runTool(t('ui.sketch.op.xline'), (sk) => {
      const r = SH.addXLine(sk, ed.R(sn), dir);
      if (!sn.ref) joinAll(ed, sk, [[r.p1, sn]]);
      S.addConstraint(sk, tl === 'xlinepar' ? 'parallel' : 'perpendicular', [r.id, ref.id]);
      return r;
    }, () => t('ui.sketch.shape.done_xline'));
    ed.draw();
    return;
  }

  // ---- tools that place points
  if (!spaced(sn)) return;
  pts.push(sn);
  const xyOf = (i) => pts[i].xy;
  if (tl === 'xlineh' || tl === 'xlinev') {
    ed.step = null;
    ed.runTool(t('ui.sketch.op.xline'), (sk) => {
      const r = SH.addXLine(sk, ed.R(sn), tl === 'xlineh' ? [1, 0] : [0, 1]);
      if (!sn.ref) joinAll(ed, sk, [[r.p1, sn]]);
      S.addConstraint(sk, tl === 'xlineh' ? 'horizontal' : 'vertical', [r.id]);
      return r;
    }, () => t('ui.sketch.shape.done_xline'));
    ed.draw();
    return;
  }
  if (tl === 'xlinea') {
    ed.step = null;
    ed.askValue([x, y], ed.xlineAngle ?? 45, t('ui.sketch.shape.angle'), (deg) => {
      ed.xlineAngle = deg;
      const a = deg * Math.PI / 180;
      ed.runTool(t('ui.sketch.op.xline'), (sk) => { const r = SH.addXLine(sk, ed.R(sn), [Math.cos(a), Math.sin(a)]); if (!sn.ref) joinAll(ed, sk, [[r.p1, sn]]); return r; }, () => t('ui.sketch.shape.done_xline_angle', { a: fmt(deg, 3) }));
      ed.draw();
    }, null, 'angle');
    ed.draw();
    return;
  }
  const need = STEPS[tl].length;
  if (pts.length < need) { next(); return; }
  ed.step = null;
  const [A, B] = pts;
  if (tl === 'xline') {
    ed.runTool(t('ui.sketch.op.xline'), (sk) => {
      const r = SH.addXLine(sk, ed.R(A), [B.xy[0] - A.xy[0], B.xy[1] - A.xy[1]]);
      if (!A.ref) joinAll(ed, sk, [[r.p1, A]]);
      if (B.ref && ed.autoRelations) { try { S.addConstraint(sk, 'coincident', [B.ref, r.id]); } catch { /* implied */ } }
      return r;
    }, () => t('ui.sketch.shape.done_xline'));
  } else if (tl === 'crect') {
    ed.runTool(t('ui.sketch.op.rectangle'), (sk) => { const r = SH.addCenterRect(sk, xyOf(0), xyOf(1)); if (B.square) S.addConstraint(sk, 'equal', [r.lines[0], r.lines[1]]); joinAll(ed, sk, [[r.centre, A], [S.byId(sk, r.lines[2]).p1, B.ref || B.on ? B : null]]); return r; }, () => t('ui.sketch.shape.done_rect'));
  } else if (tl === 'rect3') {
    ed.runTool(t('ui.sketch.op.rectangle'), (sk) => { const r = SH.add3PointRect(sk, xyOf(0), xyOf(1), xyOf(2)); joinAll(ed, sk, [[r.corners[0], A], [r.corners[1], B]]); return r; }, () => t('ui.sketch.shape.done_rect'));
  } else if (tl === 'rrect') {
    const w = Math.abs(xyOf(1)[0] - xyOf(0)[0]), h = Math.abs(xyOf(1)[1] - xyOf(0)[1]);
    ed.askValue([x, y], ed.roundR || +(Math.min(w, h) / 5).toPrecision(1), t('ui.sketch.shape.round_radius'), (r) => {
      ed.roundR = r;
      ed.runTool(t('ui.sketch.op.rectangle'), (sk) => SH.addRoundedRect(sk, xyOf(0), xyOf(1), r), () => t('ui.sketch.shape.done_rrect', { r: fmt(r, 3) }));
      ed.draw();
    }, null, 'length');
  } else if (tl === 'circle2' || tl === 'circle3') {
    const g = tl === 'circle2' ? SH.circle2P(xyOf(0), xyOf(1)) : SH.circle3P(xyOf(0), xyOf(1), xyOf(2));
    if (!g) { ed.host.status(t('ui.sketch.shape.no_circle')); ed.draw(); return; }
    ed.runTool(t('ui.sketch.op.circle'), (sk) => { const m = S.addCircle(sk, g.c, g.r); onCircle(ed, sk, m.id, pts); return { ...m, made: [m.id] }; }, () => t('ui.sketch.shape.done_circle', { r: fmt(g.r, 3) }));
  } else if (tl === 'polye' || tl === 'polyo') {
    ed.askValue([x, y], ed.polySides || 6, t('ui.sketch.polygon.sides'), (n) => {
      if (!Number.isInteger(n) || n < 3 || n > 64) { ed.host.status(t('ui.sketch.polygon.bad_sides')); return; }
      ed.polySides = n;
      ed.runTool(t('ui.sketch.op.polygon'), (sk) => {
        if (tl === 'polyo') { const r = SH.addPolygonAround(sk, xyOf(0), xyOf(1), n); joinAll(ed, sk, [[S.byId(sk, r.circle).c, A]]); return r; }
        const r = SH.addPolygonOnEdge(sk, xyOf(0), xyOf(1), n);
        const l0 = S.byId(sk, r.lines[0]);
        joinAll(ed, sk, [[l0.p1, A], [l0.p2, B]]);
        return r;
      }, () => t('ui.sketch.polygon.done', { n }));
      ed.draw();
    }, null, 'count');
  } else if (tl === 'slotov' || tl === 'slotc') {
    const w = 2 * across(xyOf(0), xyOf(1), xyOf(2));
    ed.runTool(t('ui.sketch.op.slot'), (sk) => (tl === 'slotov' ? SH.addSlotOverall(sk, xyOf(0), xyOf(1), w) : (() => { const r = SH.addSlotFromCentre(sk, xyOf(0), xyOf(1), w); joinAll(ed, sk, [[r.middle, A], [r.centres[1], B]]); return r; })()),
      () => t('ui.sketch.slot.done', { w: fmt(w, 2) }));
  } else if (tl === 'slota') {
    const R = d2(xyOf(0), xyOf(1)), w = 2 * Math.abs(d2(xyOf(0), xyOf(3)) - R);
    const ccw = (st.turn || 0) >= 0;
    ed.runTool(t('ui.sketch.op.slot'), (sk) => { const r = SH.addArcSlot(sk, xyOf(0), xyOf(1), xyOf(2), w, ccw); joinAll(ed, sk, [[r.centre, A]]); return r; }, () => t('ui.sketch.slot.done', { w: fmt(w, 2) }));
  } else if (tl === 'mline') {
    ed.runTool(t('ui.sketch.op.line'), (sk) => { const r = SH.addMidLine(sk, xyOf(0), xyOf(1)); joinAll(ed, sk, [[r.middle, A], [r.p2, B]]); return r; }, () => t('ui.sketch.shape.done_mline'));
  }
  ed.draw();
}

// ---------------------------------------------------------------- previews

export function preview(ed, ctx, T, cur) {
  const tl = ed.tool, st = ed.step;
  const P = (q) => ed.toScreen(q);
  const path = (list, close = false) => { ctx.beginPath(); list.forEach((q, i) => { if (i) ctx.lineTo(...P(q)); else ctx.moveTo(...P(q)); }); if (close) ctx.closePath(); ctx.stroke(); };
  const circle = (c, r) => { ctx.beginPath(); ed.arcPath(ctx, c, r); ctx.stroke(); };
  const endless = (p, dir) => { const seg = SH.clipEndless(p, [p[0] + dir[0], p[1] + dir[1]], ed.visibleBox()); if (seg) path(seg); };
  const pts = (st?.pts || []).map((q) => q.xy);
  ctx.strokeStyle = T.sel; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  // what a pick tool already picked
  for (const q of st?.pts || []) if (q.id) { const e = S.byId(ed.sk, q.id); if (e) ed.outline(ctx, e, T.sel); }
  try {
    for (const id of SEL_TOOLS.has(tl) ? ed.toolSel : []) { const e = S.byId(ed.sk, id); if (e) ed.outline(ctx, e, T.sel); }   // ORS4.23
    if (tl === 'svgfile' && st?.svg) ed.inPlane(ctx, () => svgPreview(ed, ctx, T, cur, st.svg));   // 0.14 MW.216
    else if ((tl === 'emove' || tl === 'ecopy') && pts.length) { path([pts[0], cur]); ed.tag(ctx, T, P(cur), fmt(cur[0] - pts[0][0], 3) + ', ' + fmt(cur[1] - pts[0][1], 3)); }
    else if (tl === 'xlineh' || tl === 'xlinev') endless(cur, tl === 'xlineh' ? [1, 0] : [0, 1]);
    else if (tl === 'xline' && pts.length) endless(pts[0], [cur[0] - pts[0][0], cur[1] - pts[0][1]]);
    else if ((tl === 'xlinepar' || tl === 'xlineperp') && st?.ref) {
      const ref = S.byId(ed.sk, st.ref), a = S.pointXY(ed.sk, ref.p1), b = S.pointXY(ed.sk, ref.p2);
      endless(cur, tl === 'xlinepar' ? [b[0] - a[0], b[1] - a[1]] : [a[1] - b[1], b[0] - a[0]]);
    } else if (tl === 'crect' && pts.length) {
      const c = pts[0], o = [2 * c[0] - cur[0], 2 * c[1] - cur[1]];
      path([o, [cur[0], o[1]], cur, [o[0], cur[1]]], true); ctx.setLineDash([2, 4]); path([o, cur]);
      ed.tag(ctx, T, P(cur), fmt(Math.abs(cur[0] - o[0]), 2) + ' × ' + fmt(Math.abs(cur[1] - o[1]), 2));
    } else if (tl === 'rrect' && pts.length) {
      const a = pts[0];
      path([a, [cur[0], a[1]], cur, [a[0], cur[1]]], true);
    } else if (tl === 'rect3' && pts.length) {
      if (pts.length === 1) path([pts[0], cur]);
      else {
        const [a, b] = pts, l = d2(a, b) || 1e-300, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
        const h = (cur[0] - a[0]) * n[0] + (cur[1] - a[1]) * n[1];
        path([a, b, [b[0] + n[0] * h, b[1] + n[1] * h], [a[0] + n[0] * h, a[1] + n[1] * h]], true);
        ed.tag(ctx, T, P(cur), fmt(l, 2) + ' × ' + fmt(Math.abs(h), 2));
      }
    } else if (tl === 'circle2' && pts.length) {
      const g = SH.circle2P(pts[0], cur); if (g) { circle(g.c, g.r); ed.tag(ctx, T, P(cur), '⌀' + fmt(2 * g.r, 2)); }
    } else if (tl === 'circle3' && pts.length) {
      if (pts.length === 1) path([pts[0], cur]);
      else { const g = SH.circle3P(pts[0], pts[1], cur); if (g) { circle(g.c, g.r); ed.tag(ctx, T, P(cur), 'R' + fmt(g.r, 2)); } }
    } else if (tl === 'polye' && pts.length) {
      const n = ed.polySides || 6, g = SH.polygonOnEdge(pts[0], cur, n);
      if (g) { const r = d2(g.c, g.v), a0 = Math.atan2(g.v[1] - g.c[1], g.v[0] - g.c[0]); path(Array.from({ length: n }, (_, i) => [g.c[0] + r * Math.cos(a0 + 2 * Math.PI * i / n), g.c[1] + r * Math.sin(a0 + 2 * Math.PI * i / n)]), true); }
    } else if (tl === 'polyo' && pts.length) {
      const n = ed.polySides || 6, c = pts[0], ap = d2(c, cur), R = ap / Math.cos(Math.PI / n), a0 = Math.atan2(cur[1] - c[1], cur[0] - c[0]) - Math.PI / n;
      path(Array.from({ length: n }, (_, i) => [c[0] + R * Math.cos(a0 + 2 * Math.PI * i / n), c[1] + R * Math.sin(a0 + 2 * Math.PI * i / n)]), true);
      ctx.setLineDash([2, 4]); circle(c, ap);
    } else if ((tl === 'slotov' || tl === 'slotc') && pts.length) {
      if (pts.length === 1) path([pts[0], cur]);
      else {
        const w = 2 * across(pts[0], pts[1], cur);
        const cs = tl === 'slotov' ? SH.slotOverall(pts[0], pts[1], w) : SH.slotCentre(pts[0], pts[1]);
        if (cs) slotOutline(path, cs[0], cs[1], w);
        ed.tag(ctx, T, P(cur), fmt(w, 2));
      }
    } else if (tl === 'slota' && pts.length) {
      const c = pts[0];
      if (pts.length === 1) path([c, cur]);
      else {
        const R = d2(c, pts[1]), t0 = Math.atan2(pts[1][1] - c[1], pts[1][0] - c[0]);
        if (pts.length === 2) {   // follow the way the pointer turns, as the Arc tool does
          const ang = Math.atan2(cur[1] - c[1], cur[0] - c[0]);
          if (st.lastAng !== undefined) { let da = ang - st.lastAng; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; st.turn = (st.turn || 0) + da; }
          st.lastAng = ang;
          const sw = st.turn || 0;
          path(Array.from({ length: 65 }, (_, i) => [c[0] + R * Math.cos(t0 + sw * i / 64), c[1] + R * Math.sin(t0 + sw * i / 64)]));
        } else {
          const t1 = Math.atan2(pts[2][1] - c[1], pts[2][0] - c[0]), ccw = (st.turn || 0) >= 0;
          let sw = ccw ? t1 - t0 : t0 - t1; while (sw <= 0) sw += 2 * Math.PI;
          const w = 2 * Math.abs(d2(c, cur) - R), sgn = ccw ? 1 : -1;
          for (const r of [R + w / 2, R - w / 2]) if (r > 0) path(Array.from({ length: 65 }, (_, i) => [c[0] + r * Math.cos(t0 + sgn * sw * i / 64), c[1] + r * Math.sin(t0 + sgn * sw * i / 64)]));
          ed.tag(ctx, T, P(cur), fmt(w, 2));
        }
      }
    } else if (tl === 'mline' && pts.length) {
      const m = pts[0]; path([[2 * m[0] - cur[0], 2 * m[1] - cur[1]], cur]);
      ed.tag(ctx, T, P(cur), fmt(2 * d2(m, cur), 2));
    }
  } catch { /* points on top of each other */ }
  ctx.setLineDash([]); ctx.fillStyle = T.sel;
  for (const q of pts) { if ((st?.pts || []).some((p) => p.id)) break; const [px, py] = P(q); ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill(); }
}

/** A straight slot's outline between centres a and b, width w (preview only). */
function slotOutline(path, a, b, w) {
  const l = d2(a, b);
  if (!(l > 0) || !(w > 0)) return;
  const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1], u[0]], r = w / 2, t0 = Math.atan2(n[1], n[0]);
  const half = (c, from) => Array.from({ length: 33 }, (_, i) => [c[0] + r * Math.cos(from + Math.PI * i / 32), c[1] + r * Math.sin(from + Math.PI * i / 32)]);
  path([...half(b, t0 + Math.PI), ...half(a, t0)], true);
}

// ---------------------------------------------------------------- endless lines on the canvas

/** Screen end points of an endless line, clipped to the canvas (or the stored ends when it is off screen). */
export function endlessScreen(ed, a, b) {
  const seg = SH.clipEndless(a, b, ed.visibleBox());
  return seg ? seg.map((z) => ed.toScreen(z)) : [ed.toScreen(a), ed.toScreen(b)];
}

/** Distance of p from an endless line (no ends). */
export function endlessDist(sk, e, p) {
  const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2);
  return across(a, b, p);
}

// ---------------------------------------------------------------- ORS4.23 commands on the open sketch

/** Run one of COMMANDS in the sketch editor `ed`. */
export function runCommand(ed, cmd) {
  const sk = ed.sk;
  if (!sk) return;
  if (cmd === 'sk-comb') { ed.toggleComb(); return; }   // 0.14 MW.535
  if (cmd === 'sk-simplify') { SPU.start(ed); return; }   // MW.1262
  if (cmd === 'sk-remove-doubles') { SDU.start(ed); return; }   // MW.1317
  if (cmd === 'sk-close-line') { SDU.closeWithLine(ed); return; }   // MW.1317
  if (cmd === 'sk-merge-regions') { SFU.merge(ed); return; }   // MW.1497
  if (cmd === 'sk-fit-arcs') { SFU.start(ed); return; }   // MW.1497
  if (cmd === 'sk-hide-relations') {
    ed.hideGlyphs = !ed.hideGlyphs;
    ed.host.status(t(ed.hideGlyphs ? 'ui.sketch.edit.glyphs_hidden' : 'ui.sketch.edit.glyphs_shown'));
    ed.draw();
    return;
  }
  if (cmd === 'sk-show-sizes') { ed.host.toggleSizes?.(); return; }   // 0.16 MW.1251: the person's setting
  if (cmd === 'sk-select-chain') {
    const ids = [...ed.sel].filter((id) => id !== S.ORIGIN && S.byId(sk, id) && !S.byId(sk, id).derived);
    if (!ids.length) { ed.host.status(t('ui.sketch.edit.chain_select')); return; }
    if (ed.tool !== 'select') ed.setTool('select');
    ed.sel = new Set(ED.selectChain(sk, ids));
    ed.host.status(t('ui.sketch.edit.chain_done', { n: [...ed.sel].filter((id) => S.byId(sk, id)?.type !== 'point').length }));
    ed.host.changed(); ed.draw();
    return;
  }
  if (cmd === 'sk-check-profile') {
    const r = ED.profileCheck(sk);
    if (ed.tool !== 'select') ed.setTool('select');
    ed.sel = new Set([...r.loose.map((q) => q.id), ...r.branches.flatMap((b) => b.ids.slice(0, 1))]);
    ed.host.status(!r.loose.length && !r.branches.length ? t('ui.sketch.edit.check_ok') : t('ui.sketch.edit.check_found', { loose: r.loose.length, branches: r.branches.length }));
    ed.host.changed(); ed.draw();
    return;
  }
  if (cmd === 'sk-tie-ends') {
    const loose = ED.profileCheck(sk).loose;
    if (loose.length < 2) { ed.host.status(t('ui.sketch.edit.tie_none')); return; }
    const near = ED.closeGaps(sk, 0.02 * Math.max(1, S.extent(sk)));
    const guess = near.length ? +(Math.max(...near.map((p) => p.d)) * 1.5).toPrecision(2) : +(0.001 * Math.max(1, S.extent(sk))).toPrecision(1);
    const { w, h } = ed.size();
    ed.askValue([w / 2, h / 2], guess, t('ui.sketch.edit.tie_gap'), (gap) => {
      const r = ed.runTool(t('ui.sketch.op.tie'), (s2) => ED.tieEnds(s2, gap), (q) => (q.tied ? t('ui.sketch.edit.tie_done', { n: q.tied, gap: fmt(q.widest, 6) }) : t('ui.sketch.edit.tie_none_within', { gap: fmt(gap, 6) })));
      if (r) { ed.host.changed(); ed.draw(); }
    });
    return;
  }
  if (cmd === 'sk-add-relations') {
    // first press: find them and select what they join (the preview); a second press on the same sketch adds them as one undo step
    const found = ED.missingRelations(sk);
    const sig = JSON.stringify(found);
    if (!found.length) { ed.relPreview = null; ed.host.status(t('ui.sketch.edit.relations_none')); return; }
    const count = (type) => found.filter((f) => f.type === type).length;
    const what = t('ui.sketch.edit.relations_list', { coincident: count('coincident'), horizontal: count('horizontal'), vertical: count('vertical'), tangent: count('tangent') });
    if (ed.relPreview !== sig) {
      ed.relPreview = sig;
      if (ed.tool !== 'select') ed.setTool('select');
      ed.sel = new Set(found.flatMap((f) => f.refs));
      ed.host.status(t('ui.sketch.edit.relations_preview', { what }));
      ed.host.changed(); ed.draw();
      return;
    }
    ed.relPreview = null;
    const r = ed.runTool(t('ui.sketch.op.relations'), (s2) => ED.addRelations(s2, ED.missingRelations(s2)), (q) => t('ui.sketch.edit.relations_done', { what }) + (q.skipped ? ' ' + t('ui.sketch.edit.relations_skipped', { n: q.skipped }) : ''));
    if (r) { ed.sel.clear(); ed.host.changed(); ed.draw(); }
    return;
  }
  if (cmd === 'sk-fit-relation') {
    const ids = [...ed.sel].filter((id) => id !== S.ORIGIN && S.byId(sk, id) && !S.byId(sk, id).derived);
    const type = ids.length >= 1 && ids.length <= 2 ? ED.fitRelation(sk, ids) : null;
    if (!type) { ed.host.status(t('ui.sketch.edit.fit_select')); return; }
    const n = sk.constraints.length;
    ed.addRelation(type, ids);
    if (ed.sk.constraints.length > n) ed.host.status(t('ui.sketch.edit.fit_done', { relation: S.CONSTRAINTS[type].label }));
  }
}

// ---------------------------------------------------------------- ORS4.24 curves from numbers

/** The formula curve selected when the Formula tool was chosen (it is changed instead of a new one made). */
function formulaOf(ed) {
  const ids = ed.toolSel || [];
  if (ids.length !== 1) return null;
  const e = S.byId(ed.sk, ids[0]);
  return e?.formula ? e : null;
}

/** A text box at `at` (the size box, taking words): `done(text)` on Enter. */
function askText(ed, at, label, initial, done) {
  ed.askValue(at, 0, label, () => {});   // its own deferred focus: a box opened from the last box's Enter must not lose it to the canvas
  ed.input.value = String(initial);
  ed.inputRaw = (raw) => { done(raw); return true; };
}

/** Two or three numbers typed as "a, b[, n]". */
const numbers = (raw) => raw.split(/[\s,;]+/).filter(Boolean).map(Number);

function fromNumbers(ed, x, y, sn) {
  const tl = ed.tool;
  const at = ed.toScreen(sn.xy);
  ed.step = null;
  const chordThen = (make) => ed.askValue(at, ed.airfoilChord || 100, t('ui.sketch.from.chord'), (c) => {
    if (!(c > 0)) { ed.host.status(t('model.sketch_from.chord')); return; }
    ed.airfoilChord = c;
    ed.runTool(t('ui.sketch.op.airfoil'), (sk) => make(sk, c), (r) => t('ui.sketch.from.done_airfoil', { n: r.points, c: fmt(c, 4) }));
    ed.draw();
  });
  if (tl === 'airfoil') {
    askText(ed, at, t('ui.sketch.from.naca_code'), ed.nacaCode || '2412', (raw) => {
      if (!FR.nacaParams(raw)) { ed.host.status(t('model.sketch_from.naca_code')); return; }
      ed.nacaCode = raw.trim();
      chordThen((sk, c) => FR.addAirfoil(sk, FR.naca4(raw, 40), sn.xy, c, 0));
    });
    return;
  }
  if (tl === 'airfoilfile') {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.dat,.txt,.csv'; inp.hidden = true; inp.dataset.airfoilFile = '';
    document.body.append(inp);
    inp.addEventListener('change', async () => {
      const f = inp.files?.[0];
      inp.remove();
      if (!f) return;
      let pts;
      try { pts = FR.readAirfoil(await f.text()); } catch (e) { ed.host.status(e.message); return; }
      ed.host.status(t('ui.sketch.from.file_read', { n: pts.length, name: f.name }));
      chordThen((sk, c) => FR.addAirfoil(sk, pts, sn.xy, c, 0));
    }, { once: true });
    inp.addEventListener('cancel', () => inp.remove(), { once: true });
    inp.click();
    return;
  }
  // formula: x(t), then y(t), then "t from, t to[, steps]"
  const old = formulaOf(ed);
  const f0 = old?.formula || ed.lastFormula || { x: '20*cos(t)', y: '10*sin(t)', t0: 0, t1: 360, n: 72 };
  askText(ed, at, t('ui.sketch.from.formula_x'), f0.x, (fx) => askText(ed, at, t('ui.sketch.from.formula_y'), f0.y, (fy) => askText(ed, at, says(t('ui.sketch.from.formula_range')), f0.t0 + ', ' + f0.t1 + ', ' + f0.n, (fr) => {
    const [t0, t1, n = f0.n] = numbers(commaRows(fr));
    const f = { x: fx.trim(), y: fy.trim(), t0, t1, n: Math.round(n) };
    const id = old?.id;
    const r = ed.runTool(t('ui.sketch.op.formula'), (sk) => (id && S.byId(sk, id) ? FR.replaceFormulaCurve(sk, id, f) : FR.addFormulaCurve(sk, f, sn.xy)),
      (q) => t(q.closed ? 'ui.sketch.from.done_formula_closed' : 'ui.sketch.from.done_formula', { n: q.points }));
    if (r) { ed.lastFormula = f; if (id) { ed.setTool('select'); ed.sel = new Set([r.spline]); ed.host.changed(); } }
    ed.draw();
  })));
}

// ---------------------------------------------------------------- ORS4.24, 0.14 MW.216: an SVG file as sketch curves
// The file is picked first; then its outline follows the pointer (ed.step.svg) until a click places it or Escape leaves.

/** Ask for the file. Called by the command that chooses the tool: a browser opens a file picker only from a click or a key. */
export function svgStart(ed) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.svg,image/svg+xml,.step,.stp,.pdf,application/pdf,.eps,.epsf,application/postscript'; inp.hidden = true; inp.dataset.svgFile = '';   // MW.1163: STEP curves too
  document.querySelectorAll('input[data-svg-file]').forEach((n) => n.remove());
  document.body.append(inp);
  ed.svgPick = inp;
  const current = () => ed.svgPick === inp && ed.tool === 'svgfile' && ed.active;   // not left meanwhile
  const leave = (message) => { ed.setTool('select'); ed.host.status(message); };
  inp.addEventListener('change', async () => {
    const f = inp.files?.[0];
    inp.remove();
    if (!f || !current()) return;
    if (/\.(step|stp)$/i.test(f.name)) { await stepChosen(ed, f, current, leave); return; }   // MW.1163
    if (!/\.svg$/i.test(f.name)) {   // a PDF page or an EPS drawing (loaded when first asked for)
      let kind = null;
      try { kind = await (await import('./sketch-pdf-ui.js')).open(ed, f, current, leave); } catch (e) { if (current()) leave(e.message); }
      if (kind !== 'svg') return;
    }
    if (f.size > SVG.MAX_BYTES) { leave(t('model.sketch_svg.too_big', { mb: Math.round(SVG.MAX_BYTES / 1048576) })); return; }
    let data;
    try { data = SVG.readSvg(await f.text()); } catch (e) { if (current()) leave(e.message); return; }
    if (!current()) return;
    if (!(data.size.w > 0)) { leave(t('model.sketch_svg.no_width')); return; }
    ed.step = { pts: [], svg: { data, width: data.size.w, angle: 0, flipH: false, flipV: false, outline: SVG.outlineOf(data) } };
    const skipped = Object.values(data.skipped).reduce((a, b) => a + b, 0);
    const size = { w: fmt(data.size.w, 4), h: fmt(data.size.h, 4), n: data.count, name: f.name };
    ed.host.status([t(data.unit === 'px' ? 'ui.sketch.svg.read_px' : 'ui.sketch.svg.read', size), skipped ? t('ui.sketch.svg.skipped', { n: skipped }) : '', svgTextSay(data), data.strokes?.length ? t('ui.sketch.svg.strokes_off', { n: data.strokes.length }) : '', hint(ed)].filter(Boolean).join(' '));
    ed.draw();
    ed.host.refocus?.();
  }, { once: true });
  inp.addEventListener('cancel', () => { inp.remove(); if (current()) leave(''); }, { once: true });
  inp.click();
}

/** MW.1163: a STEP file's loose curves, then the same placement as a drawing. The reader is loaded when first asked for. */
async function stepChosen(ed, f, current, leave) {
  let data, read;
  try {
    const [{ readStep, MAX_BYTES }, ST] = await Promise.all([import('./step/read.js'), import('./step-sketch.js')]);
    if (f.size > MAX_BYTES) { if (current()) leave(t('step.err.too_big', { mb: Math.round(MAX_BYTES / 1048576) })); return; }
    read = readStep(new Uint8Array(await f.arrayBuffer()), { curves: true });
    if (read.curves.length > SVG.MAX_CURVES) { if (current()) leave(t('ui.sketch.step.too_many', { max: SVG.MAX_CURVES })); return; }
    if (read.curves.length) data = ST.toSketch(read.curves, ST.planeOf(read.curves));
  } catch (e) { if (current()) leave(e.code ? t(e.code, e.vars) : e.message); return; }
  if (!current()) return;
  const notes = read.notes.map((n) => t(n.key, n.vars));
  if (!data?.count) { leave([t(read.counts.solids && !read.curves.length ? 'ui.sketch.step.solid_only' : 'ui.sketch.step.none'), ...notes].join(' ')); return; }
  const left = [data.outside ? t('ui.sketch.step.outside', { n: data.outside }) : '', data.unfit ? t('ui.sketch.step.unfit', { n: data.unfit }) : '', ...notes].filter(Boolean).join(' ');
  ed.step = { pts: [], svg: { data, width: data.size.w, angle: 0, flipH: false, flipV: false, outline: SVG.outlineOf(data), step: true, left } };
  ed.host.status([t('ui.sketch.step.read', { name: f.name, n: data.count, w: fmt(data.size.w, 4), h: fmt(data.size.h, 4) }), left, hint(ed)].filter(Boolean).join(' '));
  ed.draw();
  ed.host.refocus?.();
}

/** 0.15 MW.690: place the drawing a picture parameter has chosen, as the SVG tool places a file; the curves stay linked to it. */
export function svgFromPicture(ed, part, name) {
  const pp = picByName(part, name), c = pp && choiceOf(part, pp);
  if (!c?.item) { ed.host.status(t('picparam.err.gone', { name })); return; }
  let d;
  try { d = readDrawingSvg(c.item.svg); } catch (e) { ed.host.status(e.message); return; }
  ed.svgReady = true;
  try { ed.setTool('svgfile'); } finally { ed.svgReady = false; }
  ed.step = { pts: [], svg: { data: d.data, strokes: d.strokes, width: d.data.size.w, angle: 0, flipH: false, flipV: false, outline: SVG.outlineOf(d.data), picture: name, part } };
  ed.host.status([t('picparam.place', { drawing: c.item.name, name }), hint(ed)].filter(Boolean).join(' '));
  ed.draw();
  ed.host.refocus?.();
}

/** 0.14 MW.543: what the file's words came to (read, skipped and why, families that became sans). */
export function svgTextSay(data, left = {}) {
  const read = (data.texts || []).length, why = { ...(data.textSkipped || {}) };
  for (const [k, n] of Object.entries(left)) why[k] = (why[k] || 0) + n;
  const parts = Object.entries(why).map(([k, n]) => t('ui.sketch.svg.text_why.' + k, { n }));
  return [read ? t('ui.sketch.svg.texts_read', { n: read }) : '', parts.length ? t('ui.sketch.svg.texts_skipped', { why: parts.join('; ') }) : '',
    (data.fontsNamed || []).length ? t('ui.sketch.svg.texts_sans', { names: data.fontsNamed.slice(0, 3).join(', ') }) : ''].filter(Boolean).join(' ');
}

/** The size, turn and mirroring being placed, then what the keys do. */
function svgSay(ed) {
  const o = ed.step.svg;
  ed.host.status([
    t('ui.sketch.svg.at_size', { w: fmt(o.width, 4), h: fmt(o.width * o.data.size.h / o.data.size.w, 4) }),
    o.angle ? t('ui.sketch.svg.at_angle', { deg: fmt(o.angle, 4) }) : '',
    o.flipH || o.flipV ? t('ui.sketch.svg.at_mirrored') : '',
    o.data.strokes?.length ? t(o.strokes ? 'ui.sketch.svg.strokes_on' : 'ui.sketch.svg.strokes_off', { n: o.data.strokes.length }) : '',   // 0.14 MW.543
    hint(ed),
  ].filter(Boolean).join(' '));
}

/** Both flips are a half turn; the angle is kept in (-180, 180]. */
function svgTidy(o) {
  if (o.flipH && o.flipV) { o.flipH = o.flipV = false; o.angle += 180; }
  let a = o.angle % 360;
  if (a > 180) a -= 360; else if (a <= -180) a += 360;
  o.angle = a || 0;
}

const svgBoxAt = (ed) => ed.toScreen(ed.snapAt?.xy || ed.cursor || [0, 0]);

/** The width box (a digit typed while placing, or a long press on a touch screen). */
export function svgAskWidth(ed, at = svgBoxAt(ed), typed = null) {
  const o = ed.step.svg;
  if (o.pdf) { o.pdf.focus(typed); return; }   // PDF and EPS: the width box stands beside the scale box
  const size = { w: fmt(o.data.size.w, 4), h: fmt(o.data.size.h, 4) };
  ed.askValue(at, o.width, t('ui.sketch.svg.width', size), (w) => {
    if (!(w > 0) || !Number.isFinite(w)) { ed.host.status(t('model.sketch_svg.width')); return; }
    o.width = w;
    if (ed.step?.svg === o) svgSay(ed);
    ed.draw();
  }, typed);
}

/** Keys while an SVG is being placed → true when the key was used. */
export function svgKey(ed, e) {
  const o = ed.step.svg, k = e.key.toLowerCase();
  if (e.key === 'Escape') { ed.setTool('select'); ed.host.status(t('ui.sketch.svg.cancelled')); return true; }
  if (/^[0-9.]$/.test(e.key) || (e.key === ',' && commaRule())) { svgAskWidth(ed, svgBoxAt(ed), e.key); return true; }
  if (k === 'a') {
    ed.askValue(svgBoxAt(ed), o.angle, t('ui.sketch.svg.angle'), (deg) => {
      if (!Number.isFinite(deg)) return;
      o.angle = deg; svgTidy(o);
      if (ed.step?.svg === o) svgSay(ed);
      ed.draw();
    }, null, 'angle');
    return true;
  }
  if (e.key === 'Enter') { svgSay(ed); return true; }
  if (k === 'o') { if (!o.data.strokes?.length) return false; o.strokes = !o.strokes; svgSay(ed); return true; }   // 0.14 MW.543: Strokes as outlines
  if (k === 'r') o.angle += e.shiftKey ? -90 : 90;
  // H and V mirror what is on screen, whatever it is already turned by
  else if (k === 'h') { o.angle = -o.angle; o.flipH = !o.flipH; }
  else if (k === 'v') { o.angle = -o.angle; o.flipV = !o.flipV; }
  else return false;
  svgTidy(o);
  svgSay(ed);
  ed.draw();
  return true;
}

function svgPreview(ed, ctx, T, cur, o) {
  const M = SVG.placeTransform(o.data, cur, o.width, o.angle, o.flipH, o.flipV);
  const { w, h } = ed.size(), { cx, cy, s } = ed.view;   // read once: thousands of points a frame
  ctx.beginPath();
  for (const line of o.outline) {
    for (let i = 0; i < line.length; i++) {
      const p = SVG.ap(M, line[i]), px = w / 2 + (p[0] - cx) * s, py = h / 2 - (p[1] - cy) * s;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
  }
  ctx.stroke();
  const [x, y] = ed.toScreen(cur);
  ctx.setLineDash([]); ctx.fillStyle = T.sel; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
  ed.tag(ctx, T, [x, y], fmt(o.width, 2) + ' × ' + fmt(o.width * o.data.size.h / o.data.size.w, 2) + (o.angle ? ', ' + fmt(o.angle, 2) + '°' : ''));
}

/** A click: the curves go where the preview was, as one undo step. With no file yet (the picker was closed), ask again. */
async function placeSvg(ed, sn) {
  if (ed.step?.pdfWait) { ed.host.status(t('sketch.pdf.page_hint')); return; }   // a PDF of several pages: the page first
  const o = ed.step?.svg;
  if (!o) { ed.step = null; svgStart(ed); return; }
  if (o.picture) {   // 0.15 MW.690: the words of a drawing are not read from a picture parameter
    ed.setTool('select');
    ed.runTool(t('picparam.undo.insert', { name: o.picture }), (sk) => insertPicture(sk, o.part, o.picture, o.data, sn.xy, o.width, o),
      (r) => t(r.loops ? 'ui.sketch.svg.done_loops' : 'ui.sketch.svg.done', { n: r.ids.length, w: fmt(r.size.w, 4), h: fmt(r.size.h, 4), loops: r.loops || 0 }));
    ed.draw();
    return;
  }
  const need = new Map();   // the faces the words need load first (once each); a face that fails leaves its words out, counted
  for (const x of o.data.texts || []) need.set(`${x.font}|${!!x.bold}|${!!x.italic}`, x);
  if (need.size) {
    ed.host.status(t('ui.sketch.text.loading'));
    await Promise.all([...need.values()].map((x) => TF.ensureFont(x.font, !!x.bold, !!x.italic).catch(() => null)));
    if (ed.step?.svg !== o) return;   // left while the faces loaded
  }
  ed.setTool('select');
  if (o.pdf) {
    ed.runTool(o.pdf.op, (sk) => SVG.addSvg(sk, o.data, sn.xy, o.width, o), (r) => o.pdf.done(r));
    ed.draw();
    return;
  }
  if (o.step) {   // MW.1163
    ed.runTool(t('ui.sketch.step.op'), (sk) => SVG.addSvg(sk, o.data, sn.xy, o.width, o),
      (r) => [t(r.loops ? 'ui.sketch.step.done_loops' : 'ui.sketch.step.done', { n: r.ids.length, w: fmt(r.size.w, 4), h: fmt(r.size.h, 4), loops: r.loops || 0 }), o.left].filter(Boolean).join(' '));
    ed.draw();
    return;
  }
  ed.runTool(t('ui.sketch.op.svg'), (sk) => SVG.addSvg(sk, o.data, sn.xy, o.width, { ...o, fonts: TF.fontIfLoaded }),
    (r) => [t(r.loops ? 'ui.sketch.svg.done_loops' : 'ui.sketch.svg.done', { n: r.ids.length, w: fmt(r.size.w, 4), h: fmt(r.size.h, 4), loops: r.loops || 0 }), svgTextSay({ texts: r.texts.map(() => 0), textSkipped: o.data.textSkipped, fontsNamed: o.data.fontsNamed }, r.textsLeft), r.strokes ? t('ui.sketch.svg.strokes_done', { n: r.strokes.widened, m: r.strokes.centerLine }) : ''].filter(Boolean).join(' '));
  ed.draw();
}
