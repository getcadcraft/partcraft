/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-dims-ui.js (0.12 ORS4.11 and ORS4.15): the drawing sheet's dimension tools and panels, and the tools that keep a
 * drawing with its part: Update drawing, Check drawing, Replace model. The engine is drawing-dims.js, drawing-dim-auto.js
 * and drawing-follow.js; every change is one undo step. mountDrawingDims(h) is called once by drawing-export-ui.js.
 */
import { endRows, extRows, drawingEndRows } from './drawing-ends-ui.js';   // MW.1725, MW.1755
import { ew } from './drawing-ends-words.js';
import { bodyHideTest } from './drawing-body-hide.js';   // MW.1580
import * as A from './drawing-anchors.js';
import * as DD from './drawing-dims.js';
import * as AU from './drawing-dim-auto.js';
import * as F from './drawing-follow.js';
import * as RA from './drawing-reattach.js';   // FX.1030
import * as DU from './drawing-units.js';   // MW.256
import { viewSheet, gridStep, snapTo, parentOf, addedView } from './drawing-model.js';
import { partHoles, composeSheets } from './drawing.js';
import { mountOrdinate, ORD_TOOL } from './drawing-ordinate-ui.js';   // MW.188
import { mountPickStack } from './drawing-pick-ui.js';   // MW.1579: one of several edges over each other
import { readPart } from './part.js';
import { t } from './i18n.js';
import { newAnnotation } from './gdt.js';   // MW.1755
import { keepPlace } from './drawing-frames.js';   // MW.1755
import { el } from './ui-util.js';

/** Tools that wait for clicks on the sheet (toolbar command 'dr-<tool>'). */
export const DIM_TOOLS = ['dim', 'dimh', 'dimv', 'dimaligned', 'dimangle', 'dimradius', 'dimdiameter', 'dimchain', 'dimbaseline', 'dimordinate', 'callout', 'centremark', 'centreline', 'boltcircle'];
/** Commands that act at once. */
/** MW.1433: the ones an assembly drawing takes too. */
export const ASM_DIM_TOOLS = ['dim', 'dimh', 'dimv', 'dimaligned', 'dimangle', 'dimradius', 'dimdiameter', 'dimchain', 'dimbaseline'];
export const DIM_ACTIONS = ['modeldims', 'autocallouts', 'automarks', 'tidy', 'checkdrawing', 'updatedrawing', 'replacemodel'];
const CLICK_KEY = { dim: 'draw.dim.click.smart', dimh: 'draw.dim.click.smart', dimv: 'draw.dim.click.smart', dimaligned: 'draw.dim.click.smart', dimangle: 'draw.dim.click.angle', dimradius: 'draw.dim.click.circle', dimdiameter: 'draw.dim.click.circle', dimchain: 'draw.dim.click.chain', dimbaseline: 'draw.dim.click.baseline', callout: 'draw.dim.click.callout', centremark: 'draw.dim.click.mark', centreline: 'draw.dim.click.line', boltcircle: 'draw.dim.click.boltcircle' };

const r2 = (v) => Math.round(v * 100) / 100;

export function mountDrawingDims(h) {
  const { ctx, drawingOf, commitDrawing, composeShow, status, renderProps, updateTools, field, numInput, textInput, selectInput, check, btn, msg } = h;
  const st = () => ctx.drawingState;

  let cached = null;
  /** The part as dimensions see it, worked out once per rebuild. */
  function model() {
    if (ctx.asm) return ctx.asm.dims(drawingOf());   // MW.1433: the placed parts
    const r = ctx.regen;
    if (!r) return null;
    if (cached?.regen !== r || cached.part !== ctx.part) cached = { regen: r, part: ctx.part, m: DD.dimModel(ctx.part, r, partHoles(ctx.part, r)) };
    return cached.m;
  }

  /** A change that begins to depend on the part remembers how the views look now, so later changes are named. */
  function commit(label, fn) {
    commitDrawing(label, (d) => {
      fn(d);
      if (!ctx.asm && !d.stamp && st()?.data && (d.dims?.length || d.marks?.length || d.ordinates?.length || d.notes?.length)) d.stamp = F.stampOf(d, st().data);
    });
  }

  const allSheets = (d = drawingOf()) => composeSheets(st().data, h.composeOpts(d));
  const allMaps = (sheets) => Object.assign({}, ...sheets.map((s) => s.maps));

  // ------------------------------------------------ what is under the pointer
  /** The view a sheet point is on or beside (the smallest outline round it). */
  function mapAt(x, y) {
    return Object.values(st().sheet.maps).filter((m) => x >= m.x - 3 && x <= m.x + m.w + 3 && y >= m.y - 3 && y <= m.y + m.h + 3).sort((a, b) => a.w * a.h - b.w * b.h)[0] || null;
  }
  const cutOf = (map) => {
    const key = map.kind === 'detail' ? map.parent : map.id;
    const v = st().data.views[key];
    return v && Number.isFinite(v.at) && v.cut ? v.at : null;
  };
  const byViewCandidates = new WeakMap();
  function candidates(map) {
    const m = model();
    let c = byViewCandidates.get(map);
    if (!c) {
      c = m.candidates ? m.candidates(map.basis, { cutAt: cutOf(map) }) : A.viewCandidates(m.ix, map.basis, { cutAt: cutOf(map) });
      // MW.1580: nothing is picked on a body this view leaves out
      const hid = bodyHideTest(drawingOf(), m);
      if (hid.view(map.id).size) { const keep = (q) => !hid.ref(map.id, q.anchor); c = { ...c, points: c.points.filter(keep), curves: c.curves.filter(keep), axes: c.axes.filter(keep) }; }
      byViewCandidates.set(map, c);
    }
    return c;
  }
  const usesPoints = (map) => !map.basis || map.unfold || !model().ix.edges.length;
  /** What a click takes hold of in a view → { type, anchor (as stored), uv, closed, face, edgeOn, ends } or null. */
  const CARRY_MM = 60;   // MW.1136: how far past its end (on the sheet) an edge's line is still taken
  function pickAt(map, x, y, want = ['point', 'circle', 'line'], drawn = false) {
    const uv = map.fromSheet(x, y), tol = 2.5 / map.s;
    if (!usesPoints(map)) {
      const hit = PK.choose(map, uv, tol, want);   // MW.1579
      if (hit) return { ...hit, anchor: PK.keep(map, hit) };
    }
    const own = drawn && !ctx.asm ? drawnShapeAt(map, uv, tol, want) : null;   // MW.1057: after the part's own points, before the free snap
    if (own) return own;
    if (map.kind === 'flat' && !map.basis && !ctx.asm && st().data.flat) {   // MW.1109: its circles and arcs, straight edges and bend lines
      if (!st().data.flatSegs) composeShow();
      const hit = A.pickFlat(DD.flatParts(st().data), DD.viewSegments(st().data, map.id, map), drawingOf().items, map.id, uv, tol, want);
      if (hit) return hit;
    }
    if (!want.includes('point') || ctx.asm) return null;   // MW.1433: on an assembly a dimension always holds a part
    // a flat pattern, an aligned section, or a drawn line that is no edge of the part: a point of the view itself
    if (map.kind === 'flat' && st().data.flat && !st().data.flatSegs) composeShow();
    const snap = A.snapUv(DD.viewSegments(st().data, map.id, map), uv, usesPoints(map) ? tol : tol * 0.6);
    return snap ? { type: 'point', anchor: { k: 'uv', uv: snap.uv.map((v) => Math.round(v * 1e4) / 1e4) }, uv: snap.uv, free: true } : null;
  }

  /**
   * MW.1057: what a click takes hold of on the shapes drawn in the view → a pick like pickAt's, or null: a point of a shape
   * (vertex, side middle, circle center), the rim of a drawn circle, or (when a line is wanted) a side of a drawn line.
   */
  function drawnShapeAt(map, uv, tol, want) {
    let best = null, d = tol;
    for (const q of drawingOf().items || []) {
      if (q.kind !== 'sketch' || q.view !== map.id) continue;
      for (const p of A.itemPoints(q)) {
        if (!want.includes('point') && !(p.r && want.includes('circle'))) continue;
        const e = Math.hypot(p.uv[0] - uv[0], p.uv[1] - uv[1]);
        if (e <= d) { d = e; best = { type: 'point', anchor: A.stored({ k: 'sk', item: q.id, i: p.i, uv: p.uv, ...(p.r ? { r: p.r } : {}) }), uv: [...p.uv], drawn: true }; }
      }
    }
    if (best) return best;
    if (want.includes('circle')) {   // the rim of a drawn circle
      for (const q of drawingOf().items || []) {
        if (q.kind !== 'sketch' || q.view !== map.id || q.shape !== 'circle') continue;
        const p = A.itemPoints(q)[0];
        if (!p) continue;
        const e = Math.abs(Math.hypot(p.uv[0] - uv[0], p.uv[1] - uv[1]) - p.r);
        if (e <= d) { d = e; best = { type: 'circle', anchor: A.stored({ k: 'sk', item: q.id, i: 0, uv: p.uv, r: p.r }), uv: [...uv], closed: true, face: true, drawn: true }; }
      }
      if (best) return best;
    }
    if (want.includes('line')) {   // a side of a drawn line, away from its ends: the length of that one line
      const hit = A.drawnLineAt(drawingOf().items, map.id, [], uv, tol);
      if (hit) { const anchor = A.stored(hit.anchor); return { type: 'line', anchor, uv: hit.near, pts: anchor.uv, drawn: true }; }
    }
    return null;
  }

  /** MW.1011: a straight line drawn in the view that is no edge of the part, for an angle. Near its ends a click still takes the point. */
  function drawnAt(map, x, y) {
    if (ctx.asm) return null;
    const uv = map.fromSheet(x, y), tol = 2.5 / map.s;
    if (map.kind === 'flat' && st().data.flat && !st().data.flatSegs) composeShow();
    const hit = A.drawnLineAt(drawingOf().items, map.id, DD.viewSegments(st().data, map.id, map), uv, tol, 4 / map.s);
    if (!hit || hit.anchor.uv.some((p) => Math.hypot(p[0] - hit.near[0], p[1] - hit.near[1]) <= tol * 0.6)) return null;
    const anchor = A.stored(hit.anchor);
    return { type: 'line', anchor, uv: hit.near, pts: anchor.uv };
  }

  // MW.188: ordinate dimensions (drawing-ordinate-ui.js)
  const ORD = mountOrdinate(h, { model, mapAt, pickAt, commit, attach: (id) => attach(id), heightInput: (value, usual, onSet) => mmInput(value, usual, DD.TEXT_HEIGHT_LIMITS, onSet), named: (name, input) => { input.setAttribute('data-dim', name); return input; } });

  // ------------------------------------------------ MW.165: rings of holes and bolt circles
  /** The ring of holes the circle anchor `a` is one of, in a view, or null. */
  const ringWith = (map, a) => { const p = map.project(a.o); return AU.ringsIn(model(), map).find((r) => r.holes.some((h) => Math.hypot(h.uv[0] - p[0], h.uv[1] - p[1]) <= 0.05)) || null; };
  /** The bolt circle drawn under the pointer, taken hold of as a circle → a pick like pickAt's, or null. */
  function ringAt(map, x, y) {
    if (!map.basis) return null;
    let best = null, near = 2;
    for (const mk of (drawingOf().marks || []).filter((q) => q.view === map.id && q.kind === 'boltCircle')) {
      const a = A.resolveAnchor(model().ix, mk.refs[0], map.basis.dir);
      if (!a) continue;
      const c = map.toSheet(...map.project(a.o)), d = Math.abs(Math.hypot(x - c[0], y - c[1]) - a.r * map.s);
      if (d <= near) { near = d; best = a; }
    }
    return best ? { type: 'circle', anchor: A.stored(best), uv: map.fromSheet(x, y), closed: true, face: true } : null;
  }

  // ------------------------------------------------ making a dimension from picks and the place the figure is put
  /** MW.1433: a dimension as the file keeps it (on an assembly its ends name the placed parts they are on). */
  const kept = (m) => { const keep = model().keep; return keep ? { ...m, refs: m.refs.map(keep) } : m; };
  /** MW.1433: does a view of an assembly drawing take no dimension: an isometric one and its details (lengths are not true there, and the parts can be drawn pulled apart), an aligned section. */
  const ofIso = (id, n = 0) => id === 'iso' || addedView(drawingOf(), id)?.std === 'iso' || (!!id && n < 50 && ofIso(parentOf(drawingOf(), id), n + 1));
  const noDims = (map) => !!ctx.asm && (ofIso(map.id) || usesPoints(map));
  /** MW.737: where a figure is put, on the snap grid. */
  const onGrid = (L) => { const step = gridStep(drawingOf()); return step ? [snapTo(L[0], step), snapTo(L[1], step)] : L; };
  function finish(def, map, L0, label = t('draw.dim.undo.add')) {
    const L = L0 && onGrid(L0);
    const m = { view: map.id, ...def, off: [0, 0] };
    const g = DD.measureDim(m, model(), map, st().data);
    if (!g) { status(t('draw.dim.err.cannot')); reset(); return null; }
    if (L) { const ref = DD.refPoint(g, map), r = gridStep(drawingOf()) ? (v) => Math.round(v * 1e4) / 1e4 : r2; m.off = [r(L[0] - ref[0]), r(L[1] - ref[1])]; }
    if (!DD.drawDim(m, g, map)) { status(t('draw.dim.err.cannot')); reset(); return null; }
    let id = null;
    try { commit(label, (d) => { id = DD.addDim(d, kept(m)); }); } catch (e) { status(e.message); reset(); return null; }
    st().tool = null; st().pts = null; st().sel = id; updateTools(); composeShow(); renderProps();
    const it = st().sheet.dims.find((q) => q.id === id);
    status(t(def.refs.some((a) => a.k === 'uv') ? 'draw.dim.status.added_free' : 'draw.dim.status.added', { text: it?.text || '' }));
    return id;
  }
  const reset = () => { st().pts = null; composeShow(); };

  /** 'h', 'v' or 'aligned' from where the figure is put round the two points. */
  function directionAt(tool, def, map, L) {
    if (tool === 'dimh') return 'h';
    if (tool === 'dimv') return 'v';
    if (tool === 'dimaligned') return 'aligned';
    const g = DD.measureDim({ view: map.id, type: 'aligned', refs: def, off: [0, 0] }, model(), map, st().data);
    if (!g) return 'aligned';
    if (g.along) return 'aligned';
    const a = map.toSheet(...g.a), b = map.toSheet(...g.b);
    if (Math.abs(a[0] - b[0]) < 0.05) return 'v';
    if (Math.abs(a[1] - b[1]) < 0.05) return 'h';
    if (map.kind === 'iso') return 'aligned';
    const within = (v, p, q) => v >= Math.min(p, q) - 2 && v <= Math.max(p, q) + 2;
    const inX = within(L[0], a[0], b[0]), inY = within(L[1], a[1], b[1]);
    return inX && !inY ? 'h' : inY && !inX ? 'v' : 'aligned';
  }

  const parallel = (p, q) => {
    const d = (c) => [c.pts[1][0] - c.pts[0][0], c.pts[1][1] - c.pts[0][1]];
    const a = d(p), b = d(q);
    return Math.abs(a[0] * b[1] - a[1] * b[0]) <= 1e-6 * Math.hypot(...a) * Math.hypot(...b);
  };

  /** MW.1109: is the click over a round face seen end-on (a hole looked into)? Then the Angle tool says it needs the face from the side. */
  const endOn = (map, x, y) => !!map.basis && !usesPoints(map) && !!A.pickAnchor(candidates(map), map.fromSheet(x, y), 2.5 / map.s, ['circle'])?.face;
  const DRAWN_TOOLS = ['dim', 'dimh', 'dimv', 'dimaligned', 'dimradius', 'dimdiameter', 'dimchain', 'dimbaseline'];   // MW.1057: tools that take shapes drawn in the view
  /** A click while a dimension tool is on. */
  function click(tool, x, y) {
    if (PK.holding()) return;   // MW.1579: the button of the held click that opened the list comes up
    try { clickAt(tool, x, y); } finally { PK.clear(); }
  }
  function clickAt(tool, x, y) {
    const S = st();
    if (!model()) return;
    if (tool === 'attach') { attachClick(x, y); return; }
    if (tool === ORD_TOOL) { ORD.click(x, y); return; }   // MW.188
    const P = S.pts;
    const map = P ? S.sheet.maps[P.view] : mapAt(x, y);
    if (!map) { status(t('app.drawing.click_on_view'), true); return; }
    if (noDims(map)) { status(t('draw.asm.dim_view'), true); return; }   // MW.1433
    const miss = (key = 'draw.dim.err.nothing') => status(t(key), true);
    let carriedNote = '';   // MW.1136
    const keep = (list, words) => { S.pts = { view: map.id, list }; composeShow(); status(carriedNote + t(words), true); };
    const inside = !!mapAt(x, y) && mapAt(x, y).id === map.id;
    /** MW.1136: the line of an edge a click lies in line with, past its end (not for a flat pattern or a free point) */
    const carried = () => {
      if (!inside || usesPoints(map)) return null;
      const hit = A.pickCarried(candidates(map), map.fromSheet(x, y), 2.5 / map.s, CARRY_MM / map.s);
      if (hit) carriedNote = t('mw1136.dim.status.carried') + ' ';
      return hit ? { ...hit, anchor: A.stored(hit.anchor) } : null;
    };
    const take = (want) => (inside ? pickAt(map, x, y, want, DRAWN_TOOLS.includes(tool)) : null);   // MW.1057

    if (tool === 'boltcircle') {
      const hit = take(['circle', 'point']);
      if (!hit || hit.anchor.k !== 'c') { miss('draw.dim.err.need_circle'); return; }
      const ring = ringWith(map, hit.anchor), ref = ring && AU.ringAnchor(ring);
      if (!ref) { miss('draw.dim.err.no_ring'); return; }
      const there = (drawingOf().marks || []).some((q) => q.view === map.id && q.kind === 'boltCircle' && Math.abs(q.refs[0].r - ref.r) < 0.01 && Math.hypot(...q.refs[0].o.map((v, i) => v - ref.o[i])) < 0.01);
      if (there) { status(t('draw.dim.status.ring_there'), true); return; }
      try { commit(t('draw.dim.undo.ring'), (d) => { DD.addMark(d, { view: map.id, kind: 'boltCircle', refs: [ref] }); }); } catch (e) { status(e.message); return; }
      composeShow(); renderProps();
      status(t('draw.dim.status.ring', { n: ring.holes.length, d: DD.fmtNum(2 * ref.r) }), true);
      return;
    }
    if (tool === 'centremark') {
      const hit = take(['circle', 'point']);
      if (!hit || hit.anchor.k !== 'c') { miss('draw.dim.err.need_circle'); return; }
      commit(t('draw.dim.undo.mark'), (d) => { DD.addMark(d, { view: map.id, kind: 'center', refs: [hit.anchor] }); });
      status(t('draw.dim.status.mark'), true);
      return;
    }
    if (tool === 'centreline') {
      if (!P) {
        const axis = take(['axis']);
        const point = take(['point']);
        if (point && (point.anchor.k === 'c' || point.anchor.k === 'q')) { keep([point], 'draw.dim.click.line_2'); return; }
        if (axis) { commit(t('draw.dim.undo.mark'), (d) => { DD.addMark(d, { view: map.id, kind: 'axis', refs: [A.stored(axis.anchor)] }); }); status(t('draw.dim.status.mark'), true); return; }
        if (point) { keep([point], 'draw.dim.click.line_2'); return; }
        miss('draw.dim.err.need_axis'); return;
      }
      const q = take(['point', 'circle']);
      if (!q) { miss(); return; }
      commit(t('draw.dim.undo.mark'), (d) => { DD.addMark(d, { view: map.id, kind: 'line', refs: [P.list[0].anchor, q.anchor] }); });
      S.pts = null; composeShow(); status(t('draw.dim.status.mark'), true);
      return;
    }
    if (tool === 'callout' || tool === 'dimradius' || tool === 'dimdiameter') {
      if (!P) {
        let hit = take(['circle', 'point']);
        if (tool !== 'callout' && inside && hit?.anchor.k !== 'c') hit = ringAt(map, x, y) || hit;   // MW.165
        if (!hit || (hit.anchor.k !== 'c' && hit.anchor.k !== 'ring' && hit.anchor.k !== 'fc' && !(hit.anchor.k === 'sk' && hit.anchor.r > 0))) { miss('draw.dim.err.need_circle'); return; }
        if (tool === 'callout' && hit.anchor.k === 'fc') { miss('draw.dim.err.need_circle'); return; }
        if (tool === 'callout' && !DD.holeInfo(model(), hit.anchor, map.basis)) { miss('draw.dim.err.not_hole'); return; }
        keep([hit], 'draw.dim.click.place');
        return;
      }
      finish({ type: tool === 'callout' ? 'callout' : tool === 'dimradius' ? 'radius' : 'diameter', refs: [P.list[0].anchor] }, map, [x, y]);
      return;
    }
    if (tool === 'dimchain' || tool === 'dimbaseline') {
      const hit = take(['point', 'circle']);
      const list = P ? P.list : [];
      if (hit && (hit.type === 'point' || hit.anchor.k === 'c' || hit.drawn)) {
        if (list.some((q) => Math.hypot(q.uv[0] - hit.uv[0], q.uv[1] - hit.uv[1]) < 1e-6)) { status(t('draw.err.same_point'), true); return; }
        const point = hit.type === 'point' ? hit : hit.drawn ? { ...hit, type: 'point', anchor: { ...hit.anchor, i: 0 }, uv: [...hit.anchor.uv] } : { ...hit, uv: map.project(hit.anchor.o) };
        S.pts = { view: map.id, list: [...list, point] }; composeShow();
        status(t('draw.dim.click.chain_more', { n: S.pts.list.length }), true);
        return;
      }
      if (list.length < 2) { miss('draw.dim.err.two_first'); return; }
      series(tool, map, list, [x, y]);
      return;
    }
    if (tool === 'dimangle') {
      const list = P ? P.list : [];
      if (!list.length) {
        const hit = take(['line']) || (inside ? drawnAt(map, x, y) : null) || take(['axis']) || take(['point']) || carried();   // MW.1109: an edge wins over the round face behind it; MW.1136: the line of an edge, carried on
        if (!hit) { miss(endOn(map, x, y) ? 'draw.dim.err.angle_end_on' : 'draw.dim.err.need_edge'); return; }
        keep([hit], hit.type === 'axis' ? 'draw.dim.click.angle_leg2' : hit.type === 'line' ? 'draw.dim.click.angle_line2' : 'draw.dim.click.angle_point2');
        return;
      }
      const leg = (q) => q.type === 'line' || q.type === 'axis';
      const three = !leg(list[0]);
      if (list.length < (three ? 3 : 2)) {
        const hit = take(three ? ['point'] : ['line']) || (!three && inside ? drawnAt(map, x, y) : null) || (!three ? take(['axis']) : null) || (!three ? carried() : null);
        if (!hit) { miss(three ? 'draw.dim.err.nothing' : endOn(map, x, y) ? 'draw.dim.err.angle_end_on' : 'draw.dim.err.need_edge'); return; }
        if (!three && parallel(list[0], hit)) { miss('draw.dim.err.parallel'); return; }
        keep([...list, hit], list.length + 1 === (three ? 3 : 2) ? 'draw.dim.click.place' : 'draw.dim.click.angle_point3');
        return;
      }
      finish({ type: 'angle', refs: list.map((q) => q.anchor) }, map, [x, y]);
      return;
    }
    // the smart dimension and its level, upright and aligned forms
    if (!P) {
      const hit = take(['point', 'circle', 'line']) || (inside ? ringAt(map, x, y) : null);   // MW.165: or a bolt circle
      if (!hit) { miss(); return; }
      keep([hit], hit.type === 'circle' ? 'draw.dim.click.after_circle' : hit.type === 'line' ? 'draw.dim.click.after_line' : 'draw.dim.click.after_point');
      return;
    }
    const [first] = P.list;
    if (P.list.length === 1) {
      const next = take(['point', 'circle', 'line']);
      const same = next && JSON.stringify(next.anchor) === JSON.stringify(first.anchor);
      if (next && !same) {
        // a circle stands for its center once there is a second thing
        const asRef = (q) => (q.type === 'circle' && !q.edgeOn ? { ...q, type: 'point' } : q);
        keep([asRef(first), asRef(next)], 'draw.dim.click.place');
        return;
      }
      if (first.type === 'point') { miss('draw.dim.err.second_point'); return; }
      if (first.type === 'line') { finish({ type: directionAt(tool, [first.anchor], map, [x, y]), refs: [first.anchor] }, map, [x, y]); return; }
      if (first.edgeOn) {
        const refs = first.ends.map((e) => A.stored(e));
        finish({ type: directionAt(tool, refs, map, [x, y]), refs }, map, [x, y]);
        return;
      }
      finish({ type: first.closed ? 'diameter' : 'radius', refs: [first.anchor] }, map, [x, y]);
      return;
    }
    const [a, b] = P.list;
    if (a.type === 'line' && b.type === 'line' && !parallel(a, b)) { finish({ type: 'angle', refs: [a.anchor, b.anchor] }, map, [x, y]); return; }
    const refs = [a.anchor, b.anchor];
    finish({ type: directionAt(tool, refs, map, [x, y]), refs }, map, [x, y]);
  }

  /** Chain and baseline: several dimensions at once, in rows through the clicked place. */
  function series(tool, map, list, L0) {
    const L = onGrid(L0);
    const sheet = list.map((q) => map.toSheet(...q.uv));
    const xs = sheet.map((p) => p[0]), ys = sheet.map((p) => p[1]);
    const outsideX = L[0] < Math.min(...xs) || L[0] > Math.max(...xs), outsideY = L[1] < Math.min(...ys) || L[1] > Math.max(...ys);
    const level = outsideY && !outsideX ? true : outsideX && !outsideY ? false : Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
    const i = level ? 0 : 1, j = 1 - i, type = level ? 'h' : 'v';
    const order = list.map((q, k) => k).sort((p, q) => sheet[p][i] - sheet[q][i]);
    let pairs;
    if (tool === 'dimchain') pairs = order.slice(1).map((k, n) => [order[n], k, 0]);
    else {
      // from the first point clicked, the nearest first so the longer ones go further out
      const rest = list.map((q, k) => k).slice(1).sort((p, q) => Math.abs(sheet[p][i] - sheet[0][i]) - Math.abs(sheet[q][i] - sheet[0][i]));
      pairs = rest.map((k, n) => [0, k, n]);
    }
    const away = L[j] >= (level ? ys : xs).reduce((a, b) => a + b, 0) / list.length ? 1 : -1;
    const made = [];
    for (const [p, q, row] of pairs) {
      if (Math.abs(sheet[p][i] - sheet[q][i]) < 0.05) continue;
      const m = { view: map.id, type, refs: [list[p].anchor, list[q].anchor], off: [0, 0] };
      const g = DD.measureDim(m, model(), map, st().data);
      if (!g) continue;
      const ref = DD.refPoint(g, map), at = [ref[0], ref[1]];
      at[j] = L[j] + away * row * 8;
      m.off = [r2(at[0] - ref[0]), r2(at[1] - ref[1])];
      made.push(m);
    }
    if (!made.length) { status(t('draw.dim.err.cannot')); reset(); return; }
    try { commit(t(tool === 'dimchain' ? 'draw.dim.undo.chain' : 'draw.dim.undo.baseline'), (d) => { for (const m of made) DD.addDim(d, kept(m)); }); } catch (e) { status(e.message); reset(); return; }
    st().tool = null; st().pts = null; updateTools(); composeShow(); renderProps();
    status(t('draw.dim.status.series', { n: made.length }));
  }

  /** MW.1011: the angle dimension moves to the other angle of the pair (its figure's place only; one undo step). */
  function flip(id) {
    const m = DD.dimById(drawingOf(), id), map = m && st().sheet.maps[m.view];
    const g = map && DD.measureDim(m, model(), map, st().data);
    const off = g && DD.flipAngle(m, { lines: g.lines.map((l) => l.map((p) => map.toSheet(...p))) });
    if (!off) return;
    commitDrawing(t('draw.dim.flip_undo'), (dd) => { const x = DD.dimById(dd, id); if (x) x.off = off; });
    const now = st().sheet.dims.find((q) => q.id === id);
    status(t('draw.dim.flipped', { value: now?.text || '' }));
  }

  // ------------------------------------------------ attaching a lost dimension again
  const NEEDS = (m, i) => (m.type === 'along' && i === m.refs.length ? 'dir' : m.refs[i].k === 'ring' ? 'ring' : m.type === 'radius' || m.type === 'diameter' || m.type === 'callout' ? 'circle' : m.refs[i].k === 'l' || m.refs[i].k === 'il' || m.refs[i].k === 'fb' ? 'line' : m.refs[i].k === 'axis' ? 'axis' : m.refs[i].k === 'ring' ? 'ring' : 'point');
  /** MW.1056: what is held by an id: a dimension, center mark, ordinate series, symbol or leader note → { hd, kind, need(i) } or null. */
  function heldBy(d, id) {
    const hd = RA.holderById(d, id);
    if (!hd) return null;
    if (hd.list === 'dims' || hd.list === 'marks') return hd.model ? null : { hd, kind: 'dim', need: (i) => NEEDS(hd.item, i) };
    if (hd.list === 'ordinates') return { hd, kind: 'ord', need: () => 'point' };
    return ctx.asm ? null : { hd, kind: 'note', need: () => 'edge' };
  }
  /** The sheet's entry (with lost flags) of the holder → the indexes the hand tool asks for. */
  function lostIndexes(hd) {
    const sheet = st().sheet, all = hd.get().map((_, i) => i);
    const it = [...(sheet.dims || []), ...(sheet.marks || []), ...(sheet.ordinates || []), ...(sheet.notes || []), ...(sheet.items || [])].find((q) => q.id === hd.id);
    if (it?.lostRefs?.length) return [...it.lostRefs];
    if (it?.lost && (hd.list === 'notes' || hd.list === 'items')) return [0];
    return all;
  }
  function attach(id) {
    if (ctx.asm?.isFrozen) { status(t('mw1433.views_off')); return; }   // MW.1433: there are no parts to attach it to
    const held = heldBy(drawingOf(), id);
    if (!held) return;
    let lost = lostIndexes(held.hd);
    st().tool = 'attach'; st().attach = { id, todo: [...lost], got: {}, total: held.hd.get().length }; st().pts = null; st().sel = null;
    composeShow(); updateTools(); renderProps();
    askAttach(held, lost[0]);
  }
  function askAttach(held, i) {
    const job = st().attach;
    if (held.kind === 'ord') status(t(i === 0 ? 'draw.ord.click.attach_origin' : 'draw.ord.click.attach_point', { n: i, of: job.total - 1 }), true);
    else if (held.kind === 'note') status(t('draw.note.click.attach'), true);
    else if (held.need(i) === 'dir') status(t('mw1253.dim.click_again'), true);
    else status(t('draw.dim.click.attach_' + held.need(i), { n: job.todo.length }), true);
  }

  // ------------------------------------------------ MW.1253: along an edge, or square to it
  /** May this dimension take its direction from an edge: two points (no edge among them), in a view that is not pictorial. */
  function canDirect(m) {
    const map = st().sheet?.maps?.[m.view];
    return !ctx.asm && !!map && map.kind !== 'iso' && m.refs.length === 2 && !m.refs.some((a) => a.k === 'l' || a.k === 'il' || a.k === 'fb');
  }
  function pickDirection(id, square) {
    st().tool = 'attach'; st().attach = { id, dir: true, square }; st().pts = null; st().sel = null;
    composeShow(); updateTools(); renderProps();
    status(t(square ? 'mw1253.dim.click_square' : 'mw1253.dim.click_along'), true);
  }
  /** The straight edge under a sheet point → { anchor } | { endOn: true } | null. */
  function edgeAt(map, x, y) {
    if (mapAt(x, y)?.id !== map.id) return null;
    const hit = pickAt(map, x, y, ['line'], true);
    if (hit && DD.DIR_KINDS.includes(hit.anchor.k)) return DD.edgeDir(map, hit.anchor, hit.anchor).u ? { anchor: hit.anchor } : { endOn: true };
    if (!map.basis) return null;
    const uv = map.fromSheet(x, y), tol = 2.5 / map.s;   // an edge seen end on draws as a point: say why it cannot be taken
    const end = model().ix.edges.some((e) => e.type === 'line' && [e.a, e.b].every((p) => { const q = map.project(p); return Math.hypot(q[0] - uv[0], q[1] - uv[1]) <= tol; }));
    return end ? { endOn: true } : null;
  }
  const sheetSeg = (map, anchor) => (anchor.k === 'l' ? [anchor.a, anchor.b].map((p) => map.project(p)) : anchor.uv).flatMap((p) => map.toSheet(...p));
  /** The edge to light up on screen: the one under the pointer while one is being picked, else the selected dimension's own. */
  function dirLine() {
    const S = st();
    if (!S?.sheet) return null;
    if (S.tool === 'attach' && S.attach) return S.attach.lit || null;
    const m = S.sel && DD.dimById(drawingOf(), S.sel), map = m?.type === 'along' && S.sheet.maps[m.view];
    if (!map || !m.dir.ref || !model()) return null;
    const r = DD.resolveRefs({ view: m.view, refs: [m.dir.ref] }, model(), map, S.data).refs[0];
    return r ? sheetSeg(map, r) : null;
  }
  /** The pointer moves while an edge is being asked for. */
  function move(x, y) {
    PK.ensureList(); PK.move(x, y);   // MW.1579
    const S = st(), job = S?.tool === 'attach' ? S.attach : null;
    if (!job || !model()) return;
    const m = DD.dimById(drawingOf(), job.id);
    const asked = job.dir || (m?.type === 'along' && job.todo?.[0] === m.refs.length);
    if (!asked) return;
    const map = S.sheet.maps[m.view], hit = map && edgeAt(map, x, y);
    job.lit = hit?.anchor ? sheetSeg(map, hit.anchor) : null;
    ctx.sheetView.setAxis(job.lit);
  }
  /** A click while the edge of a direction is asked for → the anchor to keep, or null (said why). */
  function takeEdge(map, x, y) {
    const hit = edgeAt(map, x, y);
    if (!hit) { status(t('mw1253.dim.need_edge'), true); return null; }
    if (hit.endOn) { status(t('mw1253.dim.end_on'), true); return null; }
    return hit.anchor;
  }
  function directionClick(x, y) {
    const S = st(), job = S.attach, m = DD.dimById(drawingOf(), job.id), map = m && S.sheet.maps[m.view];
    if (!map) { S.tool = null; S.attach = null; updateTools(); renderProps(); return; }
    if (mapAt(x, y)?.id !== m.view) { status(t('draw.dim.err.attach_view', { view: h.viewName(m.view) }), true); return; }
    const ref = takeEdge(map, x, y);
    if (!ref) return;
    commit(t('draw.dim.undo.edit'), (d) => { const q = DD.dimById(d, job.id); if (!q) return; q.type = 'along'; delete q.tan; q.dir = { ref, ...(job.square ? { square: true } : {}) }; });
    S.tool = null; S.attach = null; S.sel = job.id; updateTools(); composeShow(); renderProps();
    status(t('mw1253.dim.done', { text: S.sheet.dims.find((q) => q.id === job.id)?.text || '' }));
  }
  function attachClick(x, y) {
    if (st().attach?.dir) { directionClick(x, y); return; }   // MW.1253
    const S = st(), job = S.attach, d = drawingOf(), held = job && heldBy(d, job.id);
    if (!held) { S.tool = null; renderProps(); return; }
    const item = held.hd.item, map = S.sheet.maps[item.view];
    if (!map || mapAt(x, y)?.id !== item.view) { status(t('draw.dim.err.attach_view', { view: h.viewName(item.view) }), true); return; }
    const i = job.todo[0], need = held.need(i);
    if (held.kind === 'note') {   // a corner, an edge middle or a round edge of the view the thing is on, by the rule of placing
      const uv = map.fromSheet(x, y).map((v) => +v.toFixed(4)), ref = noteRef(item.view, uv);
      const r = ref && model().ix.edges.length ? A.resolveAnchor(model().ix, ref, map.basis.dir) : null;
      if (!r) { askAttach(held, i); return; }
      job.got[i] = ref; job.at = map.project(r.pt).map((v) => Math.round(v * 1e4) / 1e4);
    } else if (need === 'dir') {   // MW.1253: the new edge of the direction
      const ref = takeEdge(map, x, y);
      if (!ref) return;
      job.got[i] = ref; job.lit = null;
    } else {
      let hit = pickAt(map, x, y, need === 'line' ? ['line'] : need === 'axis' ? ['axis'] : need === 'circle' || need === 'ring' ? ['circle', 'point'] : ['point', 'circle'], held.kind === 'dim' && need !== 'axis' && need !== 'ring');
      if (need === 'line' && item.type === 'angle') hit ||= drawnAt(map, x, y);   // MW.1011: a drawn line, deleted and drawn again
      if (need === 'ring') {   // MW.165: a hole of the ring, or (for a dimension) the bolt circle itself
        const ring = hit?.anchor.k === 'c' ? ringWith(map, hit.anchor) : null;
        const ref = ring ? AU.ringAnchor(ring) : ringAt(map, x, y)?.anchor;
        if (!ref) { askAttach(held, i); return; }
        hit = { anchor: ref };
      }
      if (!hit || (need === 'circle' && hit.anchor.k !== 'c' && hit.anchor.k !== 'fc' && !(hit.anchor.k === 'sk' && hit.anchor.r > 0)) || (held.kind === 'ord' && hit.type !== 'point' && hit.anchor.k !== 'c') || (item.type === 'callout' && !DD.holeInfo(model(), hit.anchor, map.basis))) { askAttach(held, i); return; }
      job.got[i] = need === 'axis' ? A.stored(hit.anchor) : hit.anchor;
    }
    job.todo.shift();
    if (job.todo.length) { askAttach(held, job.todo[0]); return; }
    commit(t('draw.dim.undo.attach'), (dd) => {
      const q = RA.holderById(dd, job.id);
      if (!q) return;
      q.get().forEach((a, k) => { if (job.got[k]) q.set(k, kept({ refs: [job.got[k]] }).refs[0], held.kind === 'note' ? job.at : undefined); });
      if (q.item.type === 'along' && job.got[q.item.refs.length]) q.item.dir.ref = job.got[q.item.refs.length];   // MW.1253: also when the old one could not be read
      delete q.item.last;
    });
    S.tool = null; S.attach = null; S.sel = job.id; updateTools(); composeShow(); renderProps();
    const sh = S.sheet, now = [...(sh.dims || []), ...(sh.marks || []), ...(sh.ordinates || []), ...(sh.notes || []), ...(sh.items || [])].find((q) => q.id === job.id);
    status(t(now?.lost ? 'draw.dim.status.still_lost' : 'draw.dim.status.attached', { text: now?.text || '' }));
  }

  /** The anchor a GD&T or finish symbol placed at view point `at` holds, or null (it then stays at its view point). */
  function noteRef(viewId, at) {
    const map = st().sheet.maps[viewId];
    if (!map || usesPoints(map)) return null;
    const hit = PK.choose(map, at, 0.6 / map.s, ['point', 'circle', 'line']);   // MW.1579
    if (!hit) return null;
    if (hit.type === 'point') return hit.anchor.k === 'q' ? null : PK.keep(map, hit);
    const ref = hit.type === 'line' ? A.onEdge(hit) : hit.face ? A.onCircle(hit.anchor, map.basis, at) : null;
    return ref ? PK.keep(map, hit, ref) : null;
  }

  // ------------------------------------------------ MW.1579: edges and points over each other
  const NOTE_TOOLS = ['datum', 'fcf', 'finish', 'edge', 'weld'];
  /** Is the tool one that holds an edge as a symbol or leader does (and not a dimension)? */
  function noteNow() {
    const S = st(), tool = S?.tool;
    if (ctx.asm || !S?.sheet) return false;
    if (NOTE_TOOLS.includes(tool)) return true;
    if (tool === 'leader') return !S.pend;
    return tool === 'attach' && !!S.attach && !S.attach.dir && heldBy(drawingOf(), S.attach.id)?.kind === 'note';
  }
  /** What the tool on now would take at a sheet point → { map, wants: [kinds, …] } (tried in order), or null (not asking). */
  function wantNow(x, y) {
    const S = st(), tool = S?.tool;
    if (ctx.asm || !S?.sheet) return null;
    const P = S.pts, list = P?.list || [];
    const on = (id, ...wants) => { const map = id ? S.sheet.maps[id] : mapAt(x, y); return map && mapAt(x, y)?.id === map.id ? { map, wants } : null; };
    if (tool === 'attach') {
      const job = S.attach, held = job && heldBy(drawingOf(), job.id), item = held?.hd.item;
      if (!item) return null;
      if (job.dir) return on(item.view, ['line']);
      const need = held.need(job.todo[0]);
      return on(item.view, need === 'line' || need === 'dir' ? ['line'] : need === 'axis' ? ['axis'] : need === 'circle' || need === 'ring' ? ['circle', 'point'] : ['point', 'circle']);
    }
    if (tool === ORD_TOOL) return !P ? on(null, ['point', 'circle']) : P.id ? on(P.view, ['point', 'circle'], ['line']) : null;
    if (!DIM_TOOLS.includes(tool)) return null;
    const view = P?.view;
    if (tool === 'boltcircle' || tool === 'centremark') return on(view, ['circle', 'point']);
    if (tool === 'centreline') return P ? on(view, ['point', 'circle']) : on(view, ['point'], ['axis']);
    if (tool === 'callout' || tool === 'dimradius' || tool === 'dimdiameter') return P ? null : on(view, ['circle', 'point']);
    if (tool === 'dimchain' || tool === 'dimbaseline') return on(view, ['point', 'circle']);
    if (tool === 'dimangle') {
      if (!list.length) return on(view, ['line'], ['axis'], ['point']);
      const three = list[0].type !== 'line' && list[0].type !== 'axis';
      return list.length >= (three ? 3 : 2) ? null : three ? on(view, ['point']) : on(view, ['line'], ['axis']);
    }
    return list.length >= 2 ? null : on(view, ['point', 'circle', 'line']);
  }
  const PK = mountPickStack({ ctx, status, model, candidates, cutOf, usesPoints, wantNow, noteNow, viewAt: (x, y) => h.viewAt(x, y), click: (x, y) => h.sheetClick(x, y) });

  // ------------------------------------------------ commands that act at once
  const clone = (x) => JSON.parse(JSON.stringify(x));
  /** Run an automatic command on a copy, lay the new dimensions out, then take it as one step. */
  function automatic(label, run) {
    const d = clone(drawingOf());
    const maps = st().sheet.maps;
    let res;
    try { res = run(d, maps); } catch (e) { status(e.message); return null; }
    if (!res.added.length) return res;
    const ids = new Set(res.added);
    if (d.dims?.some((m) => ids.has(m.id))) {
      const sheet = h.composeOne(d, st().sheetId);
      AU.tidy(d, sheet.dims, sheet.maps, { ids, overall: !d.noOverall, bounds: AU.insideBorder(sheet) });
    }
    commit(label, (dd) => { for (const k of ['dims', 'marks', 'nextId']) if (d[k] !== undefined) dd[k] = d[k]; });
    return res;
  }
  const selectedView = () => (st().view && st().sheet.maps[st().view] ? st().view : null);

  function action(name) {
    const S = st();
    if (!S?.sheet || !model()) return;
    S.tool = null; S.pts = null;
    const only = selectedView();
    if (name === 'modeldims') {
      const r = automatic(t('draw.dim.undo.model'), (d, maps) => AU.bringModelDims(d, maps, model(), only));
      if (r) status(t(r.added.length ? 'draw.dim.status.model' : 'draw.dim.status.model_none', { n: r.added.length, left: r.left.length }) + (r.left.length ? ' ' + t('draw.dim.status.model_left', { list: [...new Set(r.left.map((q) => q.name))].join(', ') }) : ''), true);
    } else if (name === 'autocallouts') {
      if (!model().holes.length) { status(t('draw.dim.err.no_holes')); return; }
      const r = automatic(t('draw.dim.undo.callouts'), (d, maps) => AU.autoCallouts(d, maps, model(), only));
      if (r) status(t(r.added.length ? 'draw.dim.status.callouts' : r.noView ? 'draw.dim.status.callouts_noview' : 'draw.dim.status.callouts_done', { n: r.added.length, left: r.noView }), true);
    } else if (name === 'automarks') {
      const r = automatic(t('draw.dim.undo.marks'), (d, maps) => AU.autoMarks(d, maps, model(), only));
      if (r) status(t(r.added.length ? 'draw.dim.status.marks' : 'draw.dim.status.marks_none', { n: r.added.length }), true);
    } else if (name === 'tidy') {
      if (!drawingOf().dims?.length) { status(t('draw.dim.err.no_dims')); return; }
      const d = clone(drawingOf());
      const n = AU.tidy(d, S.sheet.dims.filter((it) => !only || it.view === only), S.sheet.maps, { overall: !d.noOverall, bounds: AU.insideBorder(S.sheet) });
      if (n) commit(t('draw.dim.undo.tidy'), (dd) => { dd.dims = d.dims; });
      status(t(n ? 'draw.dim.status.tidy' : 'draw.dim.status.tidy_none', { n }), true);
    } else if (name === 'checkdrawing') { S.checkOn = true; S.sel = null; S.view = null; status(checkWords(problems()), true); }
    else if (name === 'updatedrawing') update();
    else if (name === 'replacemodel') chooseModel();
    updateTools(); composeShow(); renderProps();
  }

  // ------------------------------------------------ ORS4.15: update, check, replace
  let staleWas = null;
  /** F.staleness, kept until the views, the remembered look or the view list change (the sheet is composed on every drag step). */
  function stale() {
    const data = st()?.data, d = drawingOf();
    if (!data || !d.stamp) return null;
    const key = JSON.stringify([d.stamp, d.views, d.detail, d.section]);
    if (staleWas?.data !== data || staleWas.key !== key) staleWas = { data, key, out: F.staleness(d, data) };
    return staleWas.out;
  }
  function problems() {
    const d = drawingOf(), sheets = allSheets(d);
    return F.checkDrawing({ drawing: d, data: st().data, model: model(), sheets });
  }
  const checkWords = (list) => {
    const n = (l) => list.filter((p) => p.level === l).length;
    return list.length ? t('draw.check.summary', { errors: n('error'), warnings: n('warn'), notes: n('info') }) : t('draw.check.clean');
  };
  function update() {
    let r = null;
    const sheets = allSheets();
    commitDrawing(t('draw.follow.undo.update'), (d) => { r = F.acceptPart(d, st().data, model(), allMaps(sheets)); });
    status(t(r.lost ? 'draw.follow.status.updated_lost' : 'draw.follow.status.updated', { n: r.attached, lost: r.lost }), true);
    composeShow(); renderProps();
  }
  /** FX.1030: move what is left "(?)" to the part's corners, edges and circles that stand where the old ones did. */
  function reattachLost() {
    let r = null;
    const sheets = allSheets();
    commit(t('draw.follow.undo.reattach'), (d) => { r = RA.reattachLost(d, st().data, model(), allMaps(sheets)); });
    status(t(r.left ? 'draw.follow.status.reattached_left' : 'draw.follow.status.reattached', { n: r.attached, left: r.left }), true);
    composeShow(); renderProps();
  }
  /** FX.1030: one click deletes every dimension, mark, symbol and note that is still "(?)". */
  function removeLost() {
    let r = null;
    const sheets = allSheets();
    commit(t('draw.follow.undo.remove_lost'), (d) => { r = RA.removeLost(d, st().data, model(), allMaps(sheets)); });
    st().sel = null;
    status(t('draw.follow.status.removed_lost', { n: r.removed }), true);
    composeShow(); renderProps();
  }
  function chooseModel() {
    const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { drawReplaceFile: '1' } });
    input.addEventListener('change', async () => {
      const f = input.files[0];
      input.remove();
      if (f) await replaceWith(await f.text(), f.name);
    });
    document.querySelector('[data-drawreplacefile], [data-draw-replace-file]')?.remove();
    document.body.append(input);
    input.click();
  }
  async function replaceWith(text, fileName) {
    let other;
    try { other = readPart(text); } catch (err) { await h.ask({ title: t('draw.follow.replace.title'), text: t('draw.follow.replace.bad', { name: fileName, error: err.message }), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return; }
    const kin = F.kinship(ctx.part, other);
    const go = await h.ask({ title: t('draw.follow.replace.title'), text: t(kin.shared ? 'draw.follow.replace.text' : 'draw.follow.replace.stranger', { name: other.name, shared: kin.shared, total: kin.total }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['go', t('draw.follow.replace.go'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (go !== 'go' || ctx.mode !== 'drawing') return;
    h.commit(t('draw.follow.undo.replace'), () => { F.replaceModel(ctx.part, other); });
    cached = null;
    await h.built();
    await h.drawingRefresh();
    if (ctx.mode !== 'drawing' || !st()?.sheet) return;
    const lost = allSheets().flatMap((s) => [...s.dims, ...s.marks, ...s.notes]).filter((q) => q.lost || q.missing).length;
    status(t(lost ? 'draw.follow.status.replaced_lost' : 'draw.follow.status.replaced', { name: other.name, lost }), true);
  }

  // ------------------------------------------------ panels
  const named = (name, input) => { input.setAttribute('data-dim', name); return input; };
  const grid = (...kids) => el('div', { className: 'pc-props' }, ...kids.flat());
  const block = (title, ...kids) => el('div', { className: 'pc-block' }, title ? el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, title) : null, ...kids);
  const kindWord = (m) => t('draw.dim.type.' + m.type);
  const markWord = (kind) => 'draw.dim.mark.' + (kind === 'boltCircle' ? 'bolt_circle' : kind);
  /** MW.165: a length in sheet millimeters that may be left empty (empty = `usual`, shown faintly) → onSet(number or null). */
  function mmInput(value, usual, [lo, hi], onSet) {
    const i = el('input', { type: 'number', className: 'pc-input', min: lo, max: hi, step: 'any', placeholder: String(usual), value: value === undefined ? '' : String(value) });
    i.addEventListener('change', () => {
      if (i.value.trim() === '' && !i.validity.badInput) { onSet(null); composeShow(); renderProps(); return; }
      const v = Number(i.value);
      if (i.validity.badInput || !Number.isFinite(v) || v < lo || v > hi) { status(t('draw.center.err.range', { min: lo, max: hi })); renderProps(); return; }
      onSet(v); composeShow(); renderProps();
    });
    return i;
  }
  /** MW.165: Sheet settings, Center marks and lines. Only what differs from the usual sizes is written. */
  function centersBlock(d) {
    const c = d.centers || {};
    const put = (key, v) => commitDrawing(t('draw.center.undo'), (dd) => {
      const next = { ...(dd.centers || {}) };
      if (v === null) delete next[key]; else next[key] = v;
      if (Object.keys(next).length) dd.centers = next; else delete dd.centers;
    });
    const dash = (i) => mmInput(c.pattern?.[i], DD.CENTER_PATTERN[i], DD.CENTER_LIMITS.dash, (v) => {
      const p = [...(drawingOf().centers?.pattern || DD.CENTER_PATTERN)];
      p[i] = v === null ? DD.CENTER_PATTERN[i] : v;
      put('pattern', p.every((x, k) => x === DD.CENTER_PATTERN[k]) ? null : p);
    });
    const rows = [
      field(t('draw.center.past'), named('center-past', mmInput(c.past, t('draw.center.past_usual'), DD.CENTER_LIMITS.past, (v) => put('past', v)))),
      field(t('draw.center.cross'), named('center-cross', mmInput(c.cross, t('draw.center.cross_usual'), DD.CENTER_LIMITS.cross, (v) => put('cross', v)))),
      ...['long', 'gap', 'short', 'gap2'].map((k, i) => field(t('draw.center.dash.' + k), named('center-dash-' + i, dash(i)))),
    ];
    const rings = check(t('draw.center.rings'), !!d.rings, (v) => commitDrawing(t('draw.center.undo'), (dd) => { if (v) dd.rings = true; else delete dd.rings; }));
    rings.dataset.dim = 'rings';
    return el('div', { dataset: { drawCenters: '1' } }, el('details', { open: st()?.centersOpen || undefined, ontoggle: (e) => { if (st()) st().centersOpen = e.target.open; } },
      el('summary', {}, t('draw.center.head')), grid(...rows, rings), el('p', { className: 'pc-note' }, t('draw.center.note'))));
  }
  const itemOf = (id) => [...(st()?.sheet?.dims || []), ...(st()?.sheet?.marks || [])].find((q) => q.id === id);

  function remove(id) {
    commitDrawing(t('draw.dim.undo.delete'), (d) => { DD.removeDim(d, id); DD.removeMark(d, id); });
    st().sel = null; composeShow(); renderProps();
    status(t('draw.dim.status.deleted'));
  }
  function select(id, view) {
    const sheet = viewSheet(drawingOf(), view);
    if (sheet !== st().sheetId) h.showSheet(sheet);
    st().sel = id; st().view = null; st().tool = null; st().pts = null; st().ordPick = null;
    composeShow(); updateTools(); renderProps();
  }

  /** The panel of the selected dimension or mark → { head, out } or null when the selection is neither. */
  function itemPanel(d) {
    const id = st()?.sel;
    if (id && /^o\d+$/.test(id)) return ORD.panel(id);   // MW.188
    if (!id || !/^[mc]\d+$/.test(id)) return null;
    const m = DD.dimById(d, id), mark = m ? null : DD.markById(d, id), q = m || mark;
    if (!q) { st().sel = null; return null; }
    const it = itemOf(id), out = [];
    const set = (label, fn) => commitDrawing(label, (dd) => { const x = DD.dimById(dd, id); if (x) fn(x); });
    if (it?.lost) out.push(msg(t(m?.type === 'model' ? 'draw.dim.lost.model' : 'draw.dim.lost.text'), 'is-error'));
    if (m) {
      out.push(el('p', { className: 'pc-props-sub', dataset: { dimId: id } }, t('draw.dim.panel.reads', { text: it?.text || '', view: h.viewName(q.view) })));
      const rows = [];
      // MW.654: this dimension's own text height (empty = the drawing's)
      rows.push(field(t('draw.dim.panel.height'), named('height', mmInput(m.th, d.textHeight || DD.TEXT_HEIGHT, DD.TEXT_HEIGHT_LIMITS, (v) => set(t('draw.dim.undo.height'), (x) => { if (v === null) delete x.th; else x.th = v; })))));
      if (DD.LINEAR.includes(m.type) || m.type === 'along') {
        const edge = m.type === 'along' || canDirect(m);   // MW.1253: two points in a flat view may be measured along an edge
        const value = m.type === 'along' ? (m.dir.square ? 'square' : 'along') : m.type;
        rows.push(field(t('draw.dim.panel.direction'), named('type', selectInput([...DD.LINEAR.map((k) => [k, t('draw.dim.type.' + k)]), ...(edge ? [['along', t('draw.dim.type.along')], ['square', t('mw1253.dim.square')]] : [])], value, (v) => {
          if (v !== 'along' && v !== 'square') { set(t('draw.dim.undo.edit'), (x) => { x.type = v; delete x.dir; }); return; }
          if (m.type === 'along' && m.dir.ref && !it?.lostRefs?.includes(m.refs.length)) { set(t('draw.dim.undo.edit'), (x) => { x.dir = { ref: x.dir.ref, ...(v === 'square' ? { square: true } : {}) }; }); return; }
          pickDirection(id, v === 'square');
        }))));
      }
      // MW.737: beside a circle: to its center, its near side or its far side
      if (it?.tangent || m.tan) rows.push(field(t('mw737.side.label'), named('side', selectInput([['', t('mw737.side.centre')], ['near', t('mw737.side.near')], ['far', t('mw737.side.far')]], m.tan || '', (v) => set(t('mw737.side.undo'), (x) => { if (v) x.tan = v; else delete x.tan; })))));
      if (m.type === 'radius' || m.type === 'diameter') rows.push(field(t('draw.dim.panel.shows'), named('type', selectInput(['radius', 'diameter'].map((k) => [k, t('draw.dim.type.' + k)]), m.type, (v) => set(t('draw.dim.undo.edit'), (x) => { x.type = v; })))));
      if (m.type !== 'callout') {
        // MW.1169: a dimension of the part shows the sketch's tolerance until one is given (or None chosen) here
        const o = m.tol || (!m.noTol && it?.srcTol) || {}, tolKind = m.type === 'angle' ? 'angle' : 'length';
        const setTol = (fn) => set(t('draw.dim.undo.tol'), (x) => { if (!x.tol) x.tol = { ...o }; delete x.noTol; fn(x.tol); });
        rows.push(field(t('draw.dim.panel.tol'), named('tol', selectInput([['', t('draw.dim.tol.none')], ...DD.TOL_KINDS.map((k) => [k, t('draw.dim.tol.' + k)])], o.kind || '', (v) => set(t('draw.dim.undo.tol'), (x) => {
          delete x.noTol;
          if (!v) { delete x.tol; if (it?.srcTol) x.noTol = true; } else x.tol = v === 'sym' ? { kind: v, v: 0.1 } : v === 'fit' ? { kind: v, code: 'H7' } : { kind: v, plus: o.plus ?? 0.1, minus: o.minus ?? -0.1 };
        })))));
        if (o.kind === 'sym') rows.push(field(t('draw.dim.panel.tol_value'), named('tol-v', numInput(o.v, (v) => setTol((q) => { q.v = v; }), { min: 0, kind: tolKind }))));
        if (o.kind === 'dev' || o.kind === 'limits') {
          rows.push(field(t('draw.dim.panel.tol_plus'), named('tol-plus', numInput(o.plus, (v) => setTol((q) => { q.plus = v; }), { kind: tolKind }))));
          rows.push(field(t('draw.dim.panel.tol_minus'), named('tol-minus', numInput(o.minus, (v) => setTol((q) => { q.minus = v; }), { kind: tolKind }))));
        }
        if (o.kind === 'fit') rows.push(field(t('draw.dim.panel.tol_fit'), named('tol-fit', textInput(o.code, (v) => setTol((q) => { q.code = v.slice(0, 12); }), { max: 12 }))));
        if (!(DU.unitsOfDim(d, m).units?.style === 'fraction')) rows.push(field(t('draw.dim.panel.decimals'), named('dec', selectInput([['', t(DU.isInch(DU.unitsOfDim(d, m).units) ? 'draw.units.decimals_auto' : 'draw.dim.panel.decimals_auto')], ...[0, 1, 2, 3, 4].map((n) => [String(n), String(n)])], m.dec === undefined ? '' : String(m.dec), (v) => set(t('draw.dim.undo.edit'), (x) => { if (v === '') delete x.dec; else x.dec = Number(v); })))));
      }
      // MW.256: this dimension's own unit, or the drawing's (not an angle; an assembly drawing stays in millimeters)
      if (!ctx.asm && it?.shape !== 'angle') {
        const own = m.units || null, c = own ? DU.choiceOf(own) : '';
        const setOwn = (u) => set(t('draw.units.undo'), (x) => { if (u) x.units = u; else delete x.units; });
        const named1 = [own, d.units].find((u) => u?.unit === 'own') || DU.readOwnUnit(ctx.part?.ownUnit || (ctx.part?.sizeUnits?.unit === 'own' ? ctx.part.sizeUnits : null));   // 0.15 MW.745
        rows.push(field(t('draw.units.dim_label'), named('units', selectInput([['', t('draw.units.as_sheet')], ...DU.CHOICES.map((k) => [k, t('draw.units.choice.' + k)]), ...(named1 ? [['own', named1.name]] : [])], c, (v) => setOwn(v ? DU.unitsFor(v, own?.step || d.units?.step || 16, own ? !!own.dual : !!d.units?.dual, named1) : null)))));
        if (own) {
          if (own.style === 'fraction') rows.push(field(t('draw.units.step'), named('units-step', selectInput(DU.FRACTION_STEPS.map((n) => [String(n), t('draw.units.step_of', { n })]), String(own.step), (v) => setOwn(DU.unitsFor(c, Number(v), !!own.dual))))));
          const both = check(t('draw.units.dual'), !!own.dual, (v) => setOwn(DU.unitsFor(c, own.step || 16, v, named1)));
          both.dataset.dim = 'units-dual';
          rows.push(both);
        }
      }
      for (const [k, key] of [['pre', 'draw.dim.panel.before'], ['post', 'draw.dim.panel.after']]) rows.push(field(t(key), named(k, textInput(m[k] || '', (v) => set(t('draw.dim.undo.edit'), (x) => { if (v.trim()) x[k] = v.trim().slice(0, 40); else delete x[k]; }), { max: 40 }))));
      const paren = check(t('draw.dim.panel.brackets'), !!m.paren, (v) => set(t('draw.dim.undo.edit'), (x) => { if (v) { x.paren = true; delete x.basic; } else delete x.paren; }));
      paren.dataset.dim = 'paren';
      rows.push(paren);
      if (m.type !== 'callout') {   // MW.1244: a driven dimension keeps its brackets by rule, so it cannot be boxed
        const basic = check(t('draw.dim.panel.basic'), !!m.basic && !it?.driven, (v) => set(t('draw.dim.undo.edit'), (x) => { if (v) { x.basic = true; delete x.paren; } else delete x.basic; }));
        basic.dataset.dim = 'basic';
        if (it?.driven) basic.querySelector('input').disabled = true;
        rows.push(basic);
      }
      rows.push(...endRows(d, [id], { field, selectInput, commit: commitDrawing }, () => it?.shape));   // MW.1725
      rows.push(...extRows(d, [id], { field, selectInput, commit: commitDrawing }, () => it?.shape));   // MW.1755
      const box = grid(...rows);
      if (m.type === 'along') out.push(el('p', { className: 'pc-note', dataset: { dimDirection: '1' } }, t(!m.dir.ref || it?.lostRefs?.includes(m.refs.length) ? 'mw1253.dim.line_lost' : m.dir.square ? 'mw1253.dim.line_square' : 'mw1253.dim.line_along')));
      const boxed = !!m.basic && !it?.driven && m.type !== 'callout';
      if (boxed) for (const c of box.querySelectorAll('[data-dim^="tol"]')) for (const i of c.matches('input, select') ? [c] : c.querySelectorAll('input, select')) i.disabled = true;   // MW.1244
      out.push(box);
      if (boxed) out.push(el('p', { className: 'pc-note', dataset: { dimBasic: '1' } }, t('draw.dim.panel.basic_note')));
      else if (it?.driven && m.type !== 'callout') out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.basic_driven')));
      if (it?.rounded) out.push(el('p', { className: 'pc-note', dataset: { dimExact: '1' } }, t('draw.units.exact', it.rounded)));
      { const q = DD.tolOfDim(m, { tol: it?.srcTol }); if (q && !boxed && q.kind !== 'fit' && DU.isInch(DU.unitsOfDim(d, m).units)) out.push(el('p', { className: 'pc-note' }, t('draw.units.tol_note'))); }
      if (m.type === 'model') out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.from_part', { name: ctx.part.features.find((f) => f.id === m.src.f)?.name || m.src.f })));
      else if (m.refs.some((a) => a.k === 'uv' || (a.k === 'il' && !a.item))) out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.free')));
      else if (m.refs.some((a) => a.k === 'sk' || (a.k === 'il' && a.item))) out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.drawn')));   // MW.1057
      if (it?.foreshortened) out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.foreshortened')));
      out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.drag')));
    } else {
      out.push(el('p', { className: 'pc-props-sub', dataset: { dimId: id } }, t('draw.dim.panel.mark_on', { view: h.viewName(q.view) })));
      const sheetPast = d.centers?.past ?? (mark.kind === 'center' || mark.kind === 'boltCircle' ? 2 : 3);   // MW.165
      out.push(grid(field(t('draw.center.past'), named('mark-past', mmInput(mark.past, sheetPast, DD.CENTER_LIMITS.past, (v) => commitDrawing(t('draw.center.undo'), (dd) => { const x = DD.markById(dd, id); if (!x) return; if (v === null) delete x.past; else x.past = v; }))))));
    }
    const actions = [named('delete', btn(t('app.btn.delete'), () => remove(id), 'pc-btn btn-line btn-danger btn-xs-cc is-danger'))];
    if (m?.type === 'angle') actions.push(named('flip', btn(t('draw.dim.flip'), () => flip(id), 'pc-btn btn-line btn-xs-cc')));   // MW.1011
    if (m && it?.box) actions.push(named('add-frame', btn(t('mw1755.add_frame'), () => addFrame(id), 'pc-btn btn-line btn-xs-cc')));   // MW.1755
    if (q.type !== 'model') actions.push(named('attach', btn(t('draw.dim.panel.attach'), () => attach(id), it?.lost ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc')));
    actions.push(named('done', btn(t('app.btn.done'), () => { st().sel = null; composeShow(); renderProps(); })));
    out.push(el('div', { className: 'pc-block pc-actions' }, ...actions));
    return { head: m ? t('draw.dim.panel.head', { kind: kindWord(m) }) : t('draw.dim.panel.mark_head', { kind: t(markWord(mark.kind)) }), out };
  }

  const problemWords = (p) => t('draw.check.' + p.kind, { view: p.view ? h.viewName(p.view) : '', text: p.text || '', n: p.n || 0, names: (p.names || []).map((x) => (p.kind === 'title_empty' ? t('drawing.panel.' + x.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())) : x)).join(', ') });
  function selectProblem(p) {
    if (p.id && /^[mcgo]\d+$/.test(p.id) && p.kind !== 'dim_no_view' && p.kind !== 'mark_no_view') { select(p.id, p.view); return; }
    if (p.sheet && p.sheet !== st().sheetId) h.showSheet(p.sheet);
    if (p.view && st().sheet.maps[p.view]) h.selectView(p.view);
  }

  /** What the main drawing panel shows about dimensions and about following the part. */
  function mainPanel(d) {
    const out = [];
    const sheet = st()?.sheet;
    const s = stale();
    const lost = [...(sheet?.dims || []), ...(sheet?.marks || []), ...(sheet?.ordinates || []), ...(sheet?.notes || [])].filter((q) => q.lost);
    // following the part
    const follow = [];
    if (s?.changed) follow.push(el('div', { className: 'pc-msg is-warn', dataset: { drawStale: s.views.join(' ') } }, el('p', {}, s.views.length ? t('draw.follow.stale', { list: s.views.map((v) => h.viewName(v)).join(', ') }) : t('draw.follow.stale_part'))));
    else if (s?.otherKernel) follow.push(el('p', { className: 'pc-note' }, t('draw.follow.other_kernel')));
    if (lost.length) follow.push(el('div', { dataset: { drawLost: String(lost.length) } }, msg(t('draw.follow.lost', { n: lost.length }), 'is-error'),
      el('div', { className: 'pc-actions' },
        named('reattach-lost', btn(t('draw.follow.reattach'), reattachLost, 'pc-btn btn-plot btn-xs-cc is-primary')),   // FX.1030
        named('remove-lost', btn(t('draw.follow.remove_lost'), removeLost, 'pc-btn btn-line btn-xs-cc')))));
    follow.push(el('div', { className: 'pc-actions' },
      named('update', btn(t('draw.follow.update'), () => action('updatedrawing'), s?.changed ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc')),
      named('check', btn(t('draw.follow.check'), () => action('checkdrawing'), 'pc-btn btn-line btn-xs-cc')),
      named('replace', btn(t('draw.follow.replace'), () => action('replacemodel'), 'pc-btn btn-line btn-xs-cc'))));
    out.push(el('div', { dataset: { drawFollow: '1' } }, block(t('draw.follow.head'), ...follow)));
    if (st()?.checkOn && sheet) {
      const list = problems();
      out.push(el('div', { dataset: { drawCheck: String(list.length) } }, block(checkWords(list),
        list.length ? el('ul', { className: 'pc-list pc-check' }, ...list.map((p) => el('li', { dataset: { problem: p.kind, level: p.level } },
          el('i', { className: 'bi ' + (p.level === 'error' ? 'bi-x-octagon' : p.level === 'warn' ? 'bi-exclamation-triangle' : 'bi-info-circle'), 'aria-hidden': 'true' }),
          el('span', { className: 'grow' }, problemWords(p)), p.id || p.view ? btn(t('app.btn.select'), () => selectProblem(p), 'pc-linkbtn') : null))) : null,
        el('div', { className: 'pc-actions' }, named('check-close', btn(t('app.btn.close'), () => { st().checkOn = false; renderProps(); }, 'pc-linkbtn'))))));
    }
    // dimensions
    const items = (sheet?.dims || []).map((it) => {
      const m = DD.dimById(d, it.id);
      return el('li', { dataset: { dimRow: it.id } }, el('span', { className: 'grow' + (it.lost ? ' is-bad' : ''), title: it.rounded ? t('draw.units.exact', it.rounded) : '' }, t('draw.dim.panel.row', { kind: m ? kindWord(m) : '', text: it.text || '', view: h.viewName(it.view) })), btn(t('app.btn.select'), () => select(it.id, it.view), 'pc-linkbtn'));
    }).concat((sheet?.marks || []).map((it) => {
      const m = DD.markById(d, it.id);
      return el('li', { dataset: { dimRow: it.id } }, el('span', { className: 'grow' + (it.lost ? ' is-bad' : '') }, t('draw.dim.panel.mark_row', { kind: m ? t(markWord(m.kind)) : '', view: h.viewName(it.view) })), btn(t('app.btn.select'), () => select(it.id, it.view), 'pc-linkbtn'));
    })).concat((sheet?.ordinates || []).map((it) => el('li', { dataset: { dimRow: it.id } }, el('span', { className: 'grow' + (it.lost ? ' is-bad' : '') }, ORD.rowWords(it)), btn(t('app.btn.select'), () => select(it.id, it.view), 'pc-linkbtn'))));   // MW.188
    const overall = check(t('draw.dim.panel.overall'), !d.noOverall, (v) => commitDrawing(t('draw.dim.undo.overall'), (dd) => { if (v) delete dd.noOverall; else dd.noOverall = true; }));
    overall.dataset.dim = 'overall';
    const height = field(t('draw.dim.height'), named('text-height', mmInput(d.textHeight, DD.TEXT_HEIGHT, DD.TEXT_HEIGHT_LIMITS, (v) => commitDrawing(t('draw.dim.undo.height'), (dd) => { if (v === null) delete dd.textHeight; else dd.textHeight = v; }))));   // MW.654
    const labelHeight = field(t('draw.label.height'), named('label-height', mmInput(d.labelHeight, DD.LABEL_HEIGHT, DD.LABEL_HEIGHT_LIMITS, (v) => {
      const next = v === DD.LABEL_HEIGHT ? null : v;
      if ((next ?? undefined) !== d.labelHeight) commitDrawing(t('draw.label.undo.height'), (dd) => { if (next === null) delete dd.labelHeight; else dd.labelHeight = next; });
    })));   // MW.724
    out.push(el('div', { dataset: { drawDims: String(sheet?.dims?.length || 0) } }, block(t('draw.dim.panel.list_head'),
      el('div', { className: 'pc-actions' },
        named('modeldims', btn(t('draw.dim.menu.modeldims'), () => action('modeldims'), 'pc-btn btn-line btn-xs-cc')),
        named('autocallouts', btn(t('draw.dim.menu.autocallouts'), () => action('autocallouts'), 'pc-btn btn-line btn-xs-cc')),
        named('automarks', btn(t('draw.dim.menu.automarks'), () => action('automarks'), 'pc-btn btn-line btn-xs-cc')),
        named('tidy', btn(t('draw.dim.menu.tidy'), () => action('tidy'), 'pc-btn btn-line btn-xs-cc'))),
      grid(...height, ...labelHeight, overall, ...drawingEndRows(d, { field, selectInput, commit: commitDrawing })),
      el('p', { className: 'pc-note', dataset: { endsNote: '1' } }, ew('mw1725.ends_note')),
      el('p', { className: 'pc-note' }, t('draw.dim.height_note')),
      el('p', { className: 'pc-note' }, t('draw.label.height_note')),
      items.length ? el('details', { open: items.length <= 8 || undefined }, el('summary', {}, t('draw.dim.panel.count', { n: items.length })), el('ul', { className: 'pc-list' }, ...items)) : el('p', { className: 'pc-note' }, t('draw.dim.panel.none')))));
    out.push(centersBlock(d));   // MW.165
    return out;
  }

  /** The points already clicked, in sheet mm. */
  const picked = () => { const P = st()?.pts, m = P && st().sheet?.maps?.[P.view]; return m && P.list?.[0]?.anchor ? P.list.filter((q) => q.uv).map((q) => m.toSheet(...q.uv)) : null; };

  const startTool = (tool) => { if (tool === ORD_TOOL) { ORD.startTool(); return; } st().pts = null; st().attach = null; status(t(CLICK_KEY[tool]), true); };

  // ------------------------------------------------ MW.1755: a tolerance frame on a dimension
  /** The dimensions of one view that a frame can hang on → [[id, words]]. */
  function frameDims(viewId) {
    const d = drawingOf();
    return (st()?.sheet?.dims || []).filter((it) => it.view === viewId && it.box).map((it) => { const m = DD.dimById(d, it.id); return [it.id, (m ? kindWord(m) + ' ' : '') + (it.text || '')]; });
  }
  /** Where a frame hung on `it` would be if it were let go at once: under the dimension. */
  const placeUnder = (it) => ({ anchor: it.s?.[0] || it.target || it.ref, place: [it.box[0], it.box[1] - 6] });
  function hang(q, it) {
    q.dim = it.id; delete q.ref; delete q.on; delete q.t; delete q.head;
    keepPlace(q, placeUnder(it), st().sheet.maps[it.view]);
  }
  function addFrame(dimId) {
    const it = st()?.sheet?.dims?.find((q) => q.id === dimId);
    if (!it?.box) return;
    const used = new Set((drawingOf().notes || []).map((n) => n.id));
    let k = 1; while (used.has('g' + k)) k++;
    const note = newAnnotation('fcf', { id: 'g' + k, view: it.view });
    hang(note, it);
    commitDrawing(t('app.undo.add_fcf'), (d) => { d.notes = [...(d.notes || []), note]; });
    st().sel = note.id; st().also = []; st().view = null; st().tool = null;
    composeShow(); updateTools(); renderProps();
    status(t('mw1755.frame_added'));
  }
  function attachFrame(noteId, dimId) {
    const it = st()?.sheet?.dims?.find((q) => q.id === dimId);
    if (!it?.box) return;
    commitDrawing(t('mw1755.undo.attach'), (d) => { const q = d.notes.find((x) => x.id === noteId); if (q && q.view === it.view) hang(q, it); });
    status(t('mw1755.frame_added'));
  }
  /** Let go: a free frame with a leader, where it is drawn now; it holds the edge of the part under its leader's end. */
  function detachFrame(noteId) {
    const entry = st()?.sheet?.notes?.find((x) => x.id === noteId), n = drawingOf()?.notes?.find((x) => x.id === noteId);
    if (!n) return;
    const map = st().sheet.maps[n.view], trial = { ...n };
    keepPlace(trial, entry, map);
    const held = ctx.asm ? null : noteRef(n.view, trial.at);
    commitDrawing(t('mw1755.undo.detach'), (d) => {
      const q = d.notes.find((x) => x.id === noteId);
      if (!q) return;
      q.at = trial.at; q.off = trial.off; delete q.dim;
      if (held) q.ref = held;
    });
  }

  return { frameDims, addFrame, attachFrame, detachFrame, ord: ORD, model, commit, click, move, dirLine, action, startTool, attach, noteRef, stackKey: PK.key, holding: PK.holding, picked, itemPanel, mainPanel, remove, select, stale, problems, replaceWith };
}
