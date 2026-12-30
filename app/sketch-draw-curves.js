/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-draw-curves.js — the canvas steps of the ORS4.20 tools (ellipse, elliptical arc, conic, tangent arc, pattern along a
 * curve) and of typed coordinates. sketchview.js (the editor `ed`) hands clicks and previews here; each shape is one undo
 * step. The geometry is sketch.js, sketch-curves.js, arcs/arcs.js, sketch-coords.js and sketch-link.js.
 */
import * as S from './sketch.js';
import * as CV from './sketch-curves.js';
import * as SP from './sketch-spline.js';
import * as LK from './sketch-link.js';
import { ellipseBox } from './sketch-shapes.js';   // 0.16 MW.1251
import * as Arcs from './arcs/arcs.js';
import { addSolvedArc } from './sketch-arcs.js';
import { parseCoord, tangentFrom, looksLikeCoord, startOnCurve, aim, startPick } from './sketch-coords.js';
import { fmt } from './vec.js';
import { t } from './i18n.js';
import { pointText, active as commaRule } from './decimal-comma.js';   // MW.1746

export const NEW_TOOLS = new Set(['ellipse', 'ellipse2', 'earc', 'conic', 'tarc', 'ppattern']);
/** Tools whose clicks place points, so a typed coordinate can stand for a click. */
export const POINT_TOOLS = new Set(['line', 'centerline', 'rect', 'circle', 'arc', 'point', 'spline', 'cspline', 'polygon', 'slot', 'ellipse', 'ellipse2', 'earc', 'conic', 'tarc', 'paste']);

const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** How far p is from the line through c along m: the minor radius the pointer asks for. */
const across = (c, m, p) => { const l = d2(c, m) || 1e-300; return Math.abs((m[0] - c[0]) * (p[1] - c[1]) - (m[1] - c[1]) * (p[0] - c[0])) / l; };

const HINTS = {
  ellipse: ['ui.sketch.ellipse.centre', 'ui.sketch.ellipse.major', 'ui.sketch.ellipse.minor'],
  ellipse2: ['ui.sketch.ellipse.box_first', 'ui.sketch.ellipse.box_other'],
  earc: ['ui.sketch.ellipse.centre', 'ui.sketch.ellipse.major', 'ui.sketch.ellipse.minor', 'ui.sketch.ellipse.arc_start', 'ui.sketch.ellipse.arc_end'],
  conic: ['ui.sketch.conic.start', 'ui.sketch.conic.end', 'ui.sketch.conic.apex'],
  tarc: ['ui.sketch.tarc.from_curve', 'ui.sketch.tarc.to'],
};
export function newToolHint(ed) {
  if (ed.tool === 'ppattern') return t(ed.toolSel.length ? 'ui.sketch.ppattern.path' : 'ui.sketch.ppattern.select');
  return t(HINTS[ed.tool][Math.min(ed.step?.pts?.length || 0, HINTS[ed.tool].length - 1)]);
}

/** MW.1764: where the Tangent arc starts for a click: at a curve's end, else along the curve under the pointer. */
function tarcStart(ed, x, y, sn) {
  let end = sn.ref ? tangentFrom(ed.sk, sn.ref) : null;
  const under = () => ed.snap(x, y, new Set(ed.sk.entities.filter((e) => e.type === 'point').map((e) => e.id).concat(S.ORIGIN)));
  if (sn.ref) {
    // points win the snap: a click near a point, but not on it, still takes the curve under the pointer
    const [px, py] = ed.toScreen(S.pointXY(ed.sk, sn.ref));
    if (Math.hypot(px - x, py - y) > TARC_ON_POINT * ed.reach) {
      const c = under(), e = c.on && S.byId(ed.sk, c.on);
      const inside = e && ed.curveGap(e, c.xy) < 0.5 && Math.hypot(...[0, 1].map((i) => ed.toScreen(c.xy)[i] - [px, py][i])) > TARC_ON_POINT * ed.reach;
      if (inside) return startOnCurve(ed.sk, c);
    }
  }
  return end || startOnCurve(ed.sk, sn) || (sn.ref ? startOnCurve(ed.sk, under()) : null);
}
const TARC_ON_POINT = 5;   // px, x the finger's reach: this near a point, the click means the point

export function newToolClick(ed, x, y, sn) {
  const tl = ed.tool;
  if (tl === 'ppattern') {
    const ids = ed.toolSel;
    if (!ids.length) { ed.host.status(newToolHint(ed)); return; }
    const h = ed.hitAt(x, y, { labels: false, points: false });
    if (!h || ids.includes(h.id)) { ed.host.status(newToolHint(ed)); return; }
    ed.askValue([x, y], ed.pathCount || 5, t('ui.sketch.pattern.copies'), (n) => {
      if (!Number.isInteger(n) || n < 2 || n > LK.MAX_COUNT) { ed.host.status(t('ui.sketch.pattern.bad_copies')); return; }
      ed.pathCount = n;
      const r = ed.runTool(t('ui.sketch.op.ppattern'), (sk) => LK.addPattern(sk, ids, { kind: 'curve', path: h.id, count: n }), () => t('ui.sketch.ppattern.done', { n }));
      if (r) { ed.setTool('select'); ed.sel = new Set(r.made.filter((id) => S.byId(ed.sk, id)?.type !== 'point')); ed.host.changed(); ed.draw(); }
    }, null, 'count');
    return;
  }
  const st = ed.step || (ed.step = { pts: [] });
  const pts = st.pts;
  const next = () => { ed.host.status(newToolHint(ed)); ed.draw(); };
  const spaced = () => !pts.length || d2(pts[pts.length - 1].xy, sn.xy) * ed.view.s >= 2 || sn.dd;
  if (tl === 'tarc') {
    if (!st.from) {
      const from = tarcStart(ed, x, y, sn);
      if (!from) { ed.step = null; ed.host.status(t('ui.sketch.tarc.pick_curve')); return; }
      st.from = from; pts.push({ ...sn, xy: [from.x, from.y] }); next(); return;
    }
    const from = aim(st.from, sn.xy), res = Arcs.solve('CON', [{ x: sn.xy[0], y: sn.xy[1] }], { from });
    if (!res.arc) { ed.host.status(t('ui.sketch.arc.err.' + res.error)); return; }
    const picks = [startPick(from), { xy: sn.xy, ref: sn.ref, on: sn.on }];
    ed.step = null;
    ed.runTool(t('ui.sketch.op.tarc'), (sk) => addSolvedArc(sk, res.arc, picks, { auto: ed.autoRelations, tangentTo: from.entity }), (made) => (made?.failed ? made.failed : t('ui.sketch.tarc.done')));
    ed.draw();
    return;
  }
  // 0.16 MW.1251: an ellipse from two opposite corners of its box; it ends in the same call as the three-click one
  if (tl === 'ellipse2') {
    if (!pts.length) { pts.push(sn); next(); return; }
    let el;
    try { el = ellipseBox(pts[0].xy, sn.xy); } catch (err) { ed.host.status(err.message); return; }
    ed.step = null;
    ed.runTool(t('ui.sketch.op.ellipse'), (sk) => S.addEllipse(sk, el.c, el.m, el.r), () => t('ui.sketch.ellipse.done'));
    ed.draw();
    return;
  }
  if (!spaced()) return;
  if (tl === 'conic') {
    pts.push(sn);
    if (pts.length < 3) { next(); return; }
    const [a, b, apex] = pts;
    ed.step = null;
    ed.askValue([x, y], ed.conicRho || 0.5, t('ui.sketch.conic.rho'), (rho) => {
      if (!(rho >= CV.RHO_MIN && rho <= CV.RHO_MAX)) { ed.host.status(t('model.sketch.conic_rho')); return; }
      ed.conicRho = rho;
      ed.runTool(t('ui.sketch.op.conic'), (sk) => {
        const r = S.addConic(sk, ed.R(a), ed.R(apex), ed.R(b), rho);
        for (const [pid, q] of [[r.p0, a], [r.a, apex], [r.p1, b]]) if (!q.ref) ed.joinSnap(sk, pid, q);
        return r;
      }, () => t('ui.sketch.conic.done', { kind: t('ui.sketch.conic.kind.' + CV.conicKind(rho)), rho: fmt(rho, 3) }));
    }, null, 'number');
    ed.draw();
    return;
  }
  // ellipse and elliptical arc: centre, major axis end, a point that gives the minor radius, then the arc's two ends
  if (pts.length === 2) {
    st.b = across(pts[0].xy, pts[1].xy, sn.xy);
    if (!(st.b * ed.view.s >= 2) && !sn.dd) return;
  }
  pts.push(sn);
  if (pts.length < (tl === 'earc' ? 5 : 3)) { next(); return; }
  const [c, m] = pts, b = st.b;
  ed.step = null;
  ed.runTool(t(tl === 'earc' ? 'ui.sketch.op.earc' : 'ui.sketch.op.ellipse'), (sk) => {
    const r = S.addEllipse(sk, ed.R(c), ed.R(m), b, tl === 'earc' ? { s: pts[3].xy, e: pts[4].xy } : {});
    if (!c.ref) ed.joinSnap(sk, r.c, c);
    if (!m.ref) ed.joinSnap(sk, r.m, m);
    if (tl === 'earc' && ed.autoRelations) for (const [pid, q] of [[r.s, pts[3]], [r.e, pts[4]]]) if (q.ref) { try { S.addConstraint(sk, 'coincident', [pid, q.ref]); } catch { /* implied */ } }
    return r;
  }, () => t(tl === 'earc' ? 'ui.sketch.ellipse.arc_done' : 'ui.sketch.ellipse.done'));
  ed.draw();
}

export function newToolPreview(ed, ctx, T, cur) {
  const tl = ed.tool, st = ed.step;
  const P = (q) => ed.toScreen(q);
  const path = (list) => { ctx.beginPath(); list.forEach((q, i) => { if (i) ctx.lineTo(...P(q)); else ctx.moveTo(...P(q)); }); ctx.stroke(); };
  const dots = (list) => { ctx.setLineDash([]); ctx.fillStyle = T.sel; for (const q of list) { const [x, y] = P(q); ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); } };
  ctx.strokeStyle = T.sel; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  if (tl === 'ppattern') { for (const id of ed.toolSel) { const e = S.byId(ed.sk, id); if (e) ed.outline(ctx, e, T.sel); } return; }
  const pts = (st?.pts || []).map((q) => q.xy);
  try {
    if (tl === 'tarc' && st?.from) {
      const res = Arcs.drag('CON', [], { x: cur[0], y: cur[1] }, { from: aim(st.from, cur) });
      if (res) { const a = res.arc, sw = Arcs.sweep(a); ctx.beginPath(); ed.arcPath(ctx, [a.cx, a.cy], a.r, a.a0, a.a0 + sw); ctx.stroke(); ed.tag(ctx, T, P(cur), 'R' + fmt(a.r, 2)); }
    } else if (tl === 'conic' && pts.length) {
      if (pts.length === 1) path([pts[0], cur]);
      else { path(SP.tessellate(CV.conicCurve(pts[0], cur, pts[1], ed.conicRho || 0.5), 48)); ctx.setLineDash([3, 3]); path([pts[0], cur, pts[1]]); }
    } else if (tl === 'ellipse2' && pts.length) {
      const a = pts[0];
      ctx.setLineDash([2, 4]); path([a, [cur[0], a[1]], cur, [a[0], cur[1]], a]); ctx.setLineDash([5, 4]);
      const g = ellipseBox(a, cur), el = CV.ellipseForm(g.c, g.m, g.r);
      path(Array.from({ length: 97 }, (_, i) => CV.ellipsePoint(el, CV.TAU * i / 96)));
      ed.tag(ctx, T, P(cur), fmt(Math.abs(cur[0] - a[0]), 2) + ' × ' + fmt(Math.abs(cur[1] - a[1]), 2));
    } else if ((tl === 'ellipse' || tl === 'earc') && pts.length) {
      if (pts.length === 1) path([pts[0], cur]);
      else {
        const b = pts.length === 2 ? across(pts[0], pts[1], cur) : st.b;
        if (b > 0) {
          const el = CV.ellipseForm(pts[0], pts[1], b);
          const t0 = pts.length >= 4 ? CV.ellipseAngle(el, pts[3]) : 0;
          const sweep = pts.length >= 4 ? CV.sweepOf(t0, CV.ellipseAngle(el, cur)) : CV.TAU;
          path(Array.from({ length: 97 }, (_, i) => CV.ellipsePoint(el, t0 + sweep * i / 96)));
          if (pts.length === 2) { ed.tag(ctx, T, P(cur), fmt(el.a, 2) + ' × ' + fmt(b, 2)); }
        }
        path([pts[0], pts[1]]);
      }
    }
  } catch { /* points on top of each other */ }
  dots(pts);
}

// ---------------------------------------------------------------- typed coordinates

/** A box at the pointer for "x, y", "@dx, dy" or "d<a"; Enter places the point as a click there would. */
export function openCoordBox(ed, first = '') {
  const at = ed.toScreen(ed.cursor || [0, 0]);
  ed.askValue(at, 0, t('ui.sketch.coord.label'), () => {}, first);
  ed.inputRaw = (raw) => { typedPoint(ed, raw); return true; };
  ed.inputBlur = () => { ed.hideInput(); ed.draw(); };
  ed.host.status(t(commaRule() ? 'ui.sketch.coord.hint_semi' : 'ui.sketch.coord.hint'));
}

/** → true when the text was a coordinate (placed, or refused with the reason). */
export function typedPoint(ed, raw) {
  const text = pointText(raw), bad = () => ed.host.status(t(commaRule() ? 'ui.sketch.coord.bad_semi' : 'ui.sketch.coord.bad'));   // MW.1746
  if (!looksLikeCoord(text) && !/\S\s+\S/.test(text)) { if (!raw.trim()) return true; bad(); return true; }
  const p = parseCoord(text, ed.lastPt || [0, 0]);
  if (!p) { bad(); return true; }
  const sk = ed.sk, tol = 1e-9 * Math.max(1, S.extent(sk));
  const on = [S.ORIGIN, ...sk.entities.filter((e) => e.type === 'point').map((e) => e.id)].find((id) => d2(S.pointXY(sk, id), p.xy) <= tol);
  if (ed.step) ed.step.dd = {};
  const [x, y] = ed.toScreen(p.xy);
  ed.click(x, y, { ddPoint: p.xy, ref: ed.autoRelations ? on || null : null });
  ed.draw();
  return true;
}
