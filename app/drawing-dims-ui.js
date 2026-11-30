/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-dims-ui.js (0.12 ORS4.11 and ORS4.15): the drawing sheet's dimension tools and panels, and the tools that keep a
 * drawing with its part: Update drawing, Check drawing, Replace model. The engine is drawing-dims.js, drawing-dim-auto.js
 * and drawing-follow.js; every change is one undo step. mountDrawingDims(h) is called once by drawing-export-ui.js.
 */
import * as A from './drawing-anchors.js';
import * as DD from './drawing-dims.js';
import * as AU from './drawing-dim-auto.js';
import * as F from './drawing-follow.js';
import { viewSheet } from './drawing-model.js';
import { partHoles, composeSheets } from './drawing.js';
import { readPart } from './part.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';

/** Tools that wait for clicks on the sheet (toolbar command 'dr-<tool>'). */
export const DIM_TOOLS = ['dim', 'dimh', 'dimv', 'dimaligned', 'dimangle', 'dimradius', 'dimdiameter', 'dimchain', 'dimbaseline', 'callout', 'centremark', 'centreline'];
/** Commands that act at once. */
export const DIM_ACTIONS = ['modeldims', 'autocallouts', 'automarks', 'tidy', 'checkdrawing', 'updatedrawing', 'replacemodel'];
const CLICK_KEY = { dim: 'draw.dim.click.smart', dimh: 'draw.dim.click.smart', dimv: 'draw.dim.click.smart', dimaligned: 'draw.dim.click.smart', dimangle: 'draw.dim.click.angle', dimradius: 'draw.dim.click.circle', dimdiameter: 'draw.dim.click.circle', dimchain: 'draw.dim.click.chain', dimbaseline: 'draw.dim.click.baseline', callout: 'draw.dim.click.callout', centremark: 'draw.dim.click.mark', centreline: 'draw.dim.click.line' };

const r2 = (v) => Math.round(v * 100) / 100;

export function mountDrawingDims(h) {
  const { ctx, drawingOf, commitDrawing, composeShow, status, renderProps, updateTools, field, numInput, textInput, selectInput, check, btn, msg } = h;
  const st = () => ctx.drawingState;

  let cached = null;
  /** The part as dimensions see it, worked out once per rebuild. */
  function model() {
    const r = ctx.regen;
    if (!r) return null;
    if (cached?.regen !== r || cached.part !== ctx.part) cached = { regen: r, part: ctx.part, m: DD.dimModel(ctx.part, r, partHoles(ctx.part, r)) };
    return cached.m;
  }

  /** A change that begins to depend on the part remembers how the views look now, so later changes are named. */
  function commit(label, fn) {
    commitDrawing(label, (d) => {
      fn(d);
      if (!ctx.asm && !d.stamp && st()?.data && (d.dims?.length || d.marks?.length || d.notes?.length)) d.stamp = F.stampOf(d, st().data);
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
    if (!c) { c = A.viewCandidates(m.ix, map.basis, { cutAt: cutOf(map) }); byViewCandidates.set(map, c); }
    return c;
  }
  const usesPoints = (map) => !map.basis || map.unfold || !model().ix.edges.length;
  /** What a click takes hold of in a view → { type, anchor (as stored), uv, closed, face, edgeOn, ends } or null. */
  function pickAt(map, x, y, want = ['point', 'circle', 'line']) {
    const uv = map.fromSheet(x, y), tol = 2.5 / map.s;
    if (!usesPoints(map)) {
      const hit = A.pickAnchor(candidates(map), uv, tol, want);
      if (hit) return { ...hit, anchor: A.stored(hit.anchor) };
    }
    if (!want.includes('point')) return null;
    // a flat pattern, an aligned section, or a drawn line that is no edge of the part: a point of the view itself
    if (map.kind === 'flat' && st().data.flat && !st().data.flatSegs) composeShow();
    const snap = A.snapUv(DD.viewSegments(st().data, map.id, map), uv, usesPoints(map) ? tol : tol * 0.6);
    return snap ? { type: 'point', anchor: { k: 'uv', uv: snap.uv.map((v) => Math.round(v * 1e4) / 1e4) }, uv: snap.uv, free: true } : null;
  }

  // ------------------------------------------------ making a dimension from picks and the place the figure is put
  function finish(def, map, L, label = t('draw.dim.undo.add')) {
    const m = { view: map.id, ...def, off: [0, 0] };
    const g = DD.measureDim(m, model(), map, st().data);
    if (!g) { status(t('draw.dim.err.cannot')); reset(); return null; }
    if (L) { const ref = DD.refPoint(g, map); m.off = [r2(L[0] - ref[0]), r2(L[1] - ref[1])]; }
    if (!DD.drawDim(m, g, map)) { status(t('draw.dim.err.cannot')); reset(); return null; }
    let id = null;
    try { commit(label, (d) => { id = DD.addDim(d, m); }); } catch (e) { status(e.message); reset(); return null; }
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

  /** A click while a dimension tool is on. */
  function click(tool, x, y) {
    const S = st();
    if (!model()) return;
    if (tool === 'attach') { attachClick(x, y); return; }
    const P = S.pts;
    const map = P ? S.sheet.maps[P.view] : mapAt(x, y);
    if (!map) { status(t('app.drawing.click_on_view'), true); return; }
    const miss = (key = 'draw.dim.err.nothing') => status(t(key), true);
    const keep = (list, words) => { S.pts = { view: map.id, list }; composeShow(); status(t(words), true); };
    const inside = !!mapAt(x, y) && mapAt(x, y).id === map.id;
    const take = (want) => (inside ? pickAt(map, x, y, want) : null);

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
        const hit = take(['circle', 'point']);
        if (!hit || hit.anchor.k !== 'c') { miss('draw.dim.err.need_circle'); return; }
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
      if (hit && (hit.type === 'point' || hit.anchor.k === 'c')) {
        if (list.some((q) => Math.hypot(q.uv[0] - hit.uv[0], q.uv[1] - hit.uv[1]) < 1e-6)) { status(t('draw.err.same_point'), true); return; }
        const point = hit.type === 'point' ? hit : { ...hit, uv: map.project(hit.anchor.o) };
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
        const hit = take(['line']) || take(['point']);
        if (!hit) { miss('draw.dim.err.need_edge'); return; }
        keep([hit], hit.type === 'line' ? 'draw.dim.click.angle_line2' : 'draw.dim.click.angle_point2');
        return;
      }
      const three = list[0].type !== 'line';
      if (list.length < (three ? 3 : 2)) {
        const hit = take(three ? ['point'] : ['line']);
        if (!hit) { miss(three ? 'draw.dim.err.nothing' : 'draw.dim.err.need_edge'); return; }
        if (!three && parallel(list[0], hit)) { miss('draw.dim.err.parallel'); return; }
        keep([...list, hit], list.length + 1 === (three ? 3 : 2) ? 'draw.dim.click.place' : 'draw.dim.click.angle_point3');
        return;
      }
      finish({ type: 'angle', refs: list.map((q) => q.anchor) }, map, [x, y]);
      return;
    }
    // the smart dimension and its level, upright and aligned forms
    if (!P) {
      const hit = take(['point', 'circle', 'line']);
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
  function series(tool, map, list, L) {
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
    try { commit(t(tool === 'dimchain' ? 'draw.dim.undo.chain' : 'draw.dim.undo.baseline'), (d) => { for (const m of made) DD.addDim(d, m); }); } catch (e) { status(e.message); reset(); return; }
    st().tool = null; st().pts = null; updateTools(); composeShow(); renderProps();
    status(t('draw.dim.status.series', { n: made.length }));
  }

  // ------------------------------------------------ attaching a lost dimension again
  const NEEDS = (m, i) => (m.type === 'radius' || m.type === 'diameter' || m.type === 'callout' ? 'circle' : m.refs[i].k === 'l' ? 'line' : m.refs[i].k === 'axis' ? 'axis' : 'point');
  function attach(id) {
    const d = drawingOf(), item = DD.dimById(d, id) || DD.markById(d, id);
    if (!item || item.type === 'model') return;
    const it = [...(st().sheet.dims || []), ...(st().sheet.marks || [])].find((q) => q.id === id);
    const lost = it?.lostRefs?.length ? it.lostRefs : item.refs.map((_, i) => i);
    st().tool = 'attach'; st().attach = { id, todo: [...lost], got: {} }; st().pts = null; st().sel = null;
    composeShow(); updateTools(); renderProps();
    askAttach(item, lost[0]);
  }
  const askAttach = (item, i) => status(t('draw.dim.click.attach_' + NEEDS(item, i), { n: st().attach.todo.length }), true);
  function attachClick(x, y) {
    const S = st(), job = S.attach, d = drawingOf(), item = job && (DD.dimById(d, job.id) || DD.markById(d, job.id));
    if (!item) { S.tool = null; renderProps(); return; }
    const map = S.sheet.maps[item.view];
    if (!map || mapAt(x, y)?.id !== item.view) { status(t('draw.dim.err.attach_view', { view: h.viewName(item.view) }), true); return; }
    const i = job.todo[0], need = NEEDS(item, i);
    const hit = pickAt(map, x, y, need === 'line' ? ['line'] : need === 'axis' ? ['axis'] : need === 'circle' ? ['circle', 'point'] : ['point', 'circle']);
    if (!hit || (need === 'circle' && hit.anchor.k !== 'c') || (item.type === 'callout' && !DD.holeInfo(model(), hit.anchor, map.basis))) { askAttach(item, i); return; }
    job.got[i] = need === 'axis' ? A.stored(hit.anchor) : hit.anchor;
    job.todo.shift();
    if (job.todo.length) { askAttach(item, job.todo[0]); return; }
    commit(t('draw.dim.undo.attach'), (dd) => {
      const q = DD.dimById(dd, job.id) || DD.markById(dd, job.id);
      q.refs = q.refs.map((a, k) => job.got[k] || a);
      delete q.last;
    });
    S.tool = null; S.attach = null; S.sel = job.id; updateTools(); composeShow(); renderProps();
    const now = [...st().sheet.dims, ...st().sheet.marks].find((q) => q.id === job.id);
    status(t(now?.lost ? 'draw.dim.status.still_lost' : 'draw.dim.status.attached', { text: now?.text || '' }));
  }

  /** The anchor a GD&T or finish symbol placed at view point `at` holds, or null (it then stays at its view point). */
  function noteRef(viewId, at) {
    const map = st().sheet.maps[viewId];
    if (!map || usesPoints(map)) return null;
    const hit = A.pickAnchor(candidates(map), at, 0.6 / map.s, ['point', 'circle', 'line']);
    if (!hit) return null;
    if (hit.type === 'point') return hit.anchor.k === 'q' ? null : A.stored(hit.anchor);
    const ref = hit.type === 'line' ? A.onEdge(hit) : hit.face ? A.onCircle(hit.anchor, map.basis, at) : null;
    return ref ? A.stored(ref) : null;
  }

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
    try { other = readPart(text); } catch (err) { await h.ask({ title: t('draw.follow.replace.title'), text: t('draw.follow.replace.bad', { name: fileName, error: err.message }), buttons: [['cancel', t('app.btn.ok'), 'pc-btn is-primary']] }); return; }
    const kin = F.kinship(ctx.part, other);
    const go = await h.ask({ title: t('draw.follow.replace.title'), text: t(kin.shared ? 'draw.follow.replace.text' : 'draw.follow.replace.stranger', { name: other.name, shared: kin.shared, total: kin.total }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn'], ['go', t('draw.follow.replace.go'), 'pc-btn is-primary']] });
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
  const itemOf = (id) => [...(st()?.sheet?.dims || []), ...(st()?.sheet?.marks || [])].find((q) => q.id === id);

  function remove(id) {
    commitDrawing(t('draw.dim.undo.delete'), (d) => { DD.removeDim(d, id); DD.removeMark(d, id); });
    st().sel = null; composeShow(); renderProps();
    status(t('draw.dim.status.deleted'));
  }
  function select(id, view) {
    const sheet = viewSheet(drawingOf(), view);
    if (sheet !== st().sheetId) h.showSheet(sheet);
    st().sel = id; st().view = null; st().tool = null; st().pts = null;
    composeShow(); updateTools(); renderProps();
  }

  /** The panel of the selected dimension or mark → { head, out } or null when the selection is neither. */
  function itemPanel(d) {
    const id = st()?.sel;
    if (!id || !/^[mc]\d+$/.test(id)) return null;
    const m = DD.dimById(d, id), mark = m ? null : DD.markById(d, id), q = m || mark;
    if (!q) { st().sel = null; return null; }
    const it = itemOf(id), out = [];
    const set = (label, fn) => commitDrawing(label, (dd) => { const x = DD.dimById(dd, id); if (x) fn(x); });
    if (it?.lost) out.push(msg(t(m?.type === 'model' ? 'draw.dim.lost.model' : 'draw.dim.lost.text'), 'is-error'));
    if (m) {
      out.push(el('p', { className: 'pc-props-sub', dataset: { dimId: id } }, t('draw.dim.panel.reads', { text: it?.text || '', view: h.viewName(q.view) })));
      const rows = [];
      if (DD.LINEAR.includes(m.type)) rows.push(field(t('draw.dim.panel.direction'), named('type', selectInput(DD.LINEAR.map((k) => [k, t('draw.dim.type.' + k)]), m.type, (v) => set(t('draw.dim.undo.edit'), (x) => { x.type = v; })))));
      if (m.type === 'radius' || m.type === 'diameter') rows.push(field(t('draw.dim.panel.shows'), named('type', selectInput(['radius', 'diameter'].map((k) => [k, t('draw.dim.type.' + k)]), m.type, (v) => set(t('draw.dim.undo.edit'), (x) => { x.type = v; })))));
      if (m.type !== 'callout') {
        const o = m.tol || {};
        rows.push(field(t('draw.dim.panel.tol'), named('tol', selectInput([['', t('draw.dim.tol.none')], ...DD.TOL_KINDS.map((k) => [k, t('draw.dim.tol.' + k)])], o.kind || '', (v) => set(t('draw.dim.undo.tol'), (x) => {
          if (!v) delete x.tol; else x.tol = v === 'sym' ? { kind: v, v: 0.1 } : v === 'fit' ? { kind: v, code: 'H7' } : { kind: v, plus: x.tol?.plus ?? 0.1, minus: x.tol?.minus ?? -0.1 };
        })))));
        if (o.kind === 'sym') rows.push(field(t('draw.dim.panel.tol_value'), named('tol-v', numInput(o.v, (v) => set(t('draw.dim.undo.tol'), (x) => { x.tol.v = v; }), { min: 0 }))));
        if (o.kind === 'dev' || o.kind === 'limits') {
          rows.push(field(t('draw.dim.panel.tol_plus'), named('tol-plus', numInput(o.plus, (v) => set(t('draw.dim.undo.tol'), (x) => { x.tol.plus = v; })))));
          rows.push(field(t('draw.dim.panel.tol_minus'), named('tol-minus', numInput(o.minus, (v) => set(t('draw.dim.undo.tol'), (x) => { x.tol.minus = v; })))));
        }
        if (o.kind === 'fit') rows.push(field(t('draw.dim.panel.tol_fit'), named('tol-fit', textInput(o.code, (v) => set(t('draw.dim.undo.tol'), (x) => { x.tol.code = v.slice(0, 12); }), { max: 12 }))));
        rows.push(field(t('draw.dim.panel.decimals'), named('dec', selectInput([['', t('draw.dim.panel.decimals_auto')], ...[0, 1, 2, 3, 4].map((n) => [String(n), String(n)])], m.dec === undefined ? '' : String(m.dec), (v) => set(t('draw.dim.undo.edit'), (x) => { if (v === '') delete x.dec; else x.dec = Number(v); })))));
      }
      for (const [k, key] of [['pre', 'draw.dim.panel.before'], ['post', 'draw.dim.panel.after']]) rows.push(field(t(key), named(k, textInput(m[k] || '', (v) => set(t('draw.dim.undo.edit'), (x) => { if (v.trim()) x[k] = v.trim().slice(0, 40); else delete x[k]; }), { max: 40 }))));
      const paren = check(t('draw.dim.panel.brackets'), !!m.paren, (v) => set(t('draw.dim.undo.edit'), (x) => { if (v) x.paren = true; else delete x.paren; }));
      paren.dataset.dim = 'paren';
      rows.push(paren);
      out.push(grid(...rows));
      if (m.type === 'model') out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.from_part', { name: ctx.part.features.find((f) => f.id === m.src.f)?.name || m.src.f })));
      else if (m.refs.some((a) => a.k === 'uv')) out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.free')));
      if (it?.foreshortened) out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.foreshortened')));
      out.push(el('p', { className: 'pc-note' }, t('draw.dim.panel.drag')));
    } else out.push(el('p', { className: 'pc-props-sub', dataset: { dimId: id } }, t('draw.dim.panel.mark_on', { view: h.viewName(q.view) })));
    const actions = [named('delete', btn(t('app.btn.delete'), () => remove(id), 'pc-btn is-danger'))];
    if (q.type !== 'model') actions.push(named('attach', btn(t('draw.dim.panel.attach'), () => attach(id), it?.lost ? 'pc-btn is-primary' : 'pc-btn')));
    actions.push(named('done', btn(t('app.btn.done'), () => { st().sel = null; composeShow(); renderProps(); })));
    out.push(el('div', { className: 'pc-block pc-actions' }, ...actions));
    return { head: m ? t('draw.dim.panel.head', { kind: kindWord(m) }) : t('draw.dim.panel.mark_head', { kind: t('draw.dim.mark.' + mark.kind) }), out };
  }

  const problemWords = (p) => t('draw.check.' + p.kind, { view: p.view ? h.viewName(p.view) : '', text: p.text || '', n: p.n || 0, names: (p.names || []).map((x) => (p.kind === 'title_empty' ? t('drawing.panel.' + x.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())) : x)).join(', ') });
  function selectProblem(p) {
    if (p.id && /^[mcg]\d+$/.test(p.id) && p.kind !== 'dim_no_view' && p.kind !== 'mark_no_view') { select(p.id, p.view); return; }
    if (p.sheet && p.sheet !== st().sheetId) h.showSheet(p.sheet);
    if (p.view && st().sheet.maps[p.view]) h.selectView(p.view);
  }

  /** What the main drawing panel shows about dimensions and about following the part. */
  function mainPanel(d) {
    const out = [];
    const sheet = st()?.sheet;
    const s = stale();
    const lost = [...(sheet?.dims || []), ...(sheet?.marks || []), ...(sheet?.notes || [])].filter((q) => q.lost);
    // following the part
    const follow = [];
    if (s?.changed) follow.push(el('div', { className: 'pc-msg is-warn', dataset: { drawStale: s.views.join(' ') } }, el('p', {}, s.views.length ? t('draw.follow.stale', { list: s.views.map((v) => h.viewName(v)).join(', ') }) : t('draw.follow.stale_part'))));
    else if (s?.otherKernel) follow.push(el('p', { className: 'pc-note' }, t('draw.follow.other_kernel')));
    if (lost.length) follow.push(el('div', { dataset: { drawLost: String(lost.length) } }, msg(t('draw.follow.lost', { n: lost.length }), 'is-error')));
    follow.push(el('div', { className: 'pc-actions' },
      named('update', btn(t('draw.follow.update'), () => action('updatedrawing'), s?.changed ? 'pc-btn is-primary' : 'pc-btn')),
      named('check', btn(t('draw.follow.check'), () => action('checkdrawing'), 'pc-btn')),
      named('replace', btn(t('draw.follow.replace'), () => action('replacemodel'), 'pc-btn'))));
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
      return el('li', { dataset: { dimRow: it.id } }, el('span', { className: 'grow' + (it.lost ? ' is-bad' : '') }, t('draw.dim.panel.row', { kind: m ? kindWord(m) : '', text: it.text || '', view: h.viewName(it.view) })), btn(t('app.btn.select'), () => select(it.id, it.view), 'pc-linkbtn'));
    }).concat((sheet?.marks || []).map((it) => {
      const m = DD.markById(d, it.id);
      return el('li', { dataset: { dimRow: it.id } }, el('span', { className: 'grow' + (it.lost ? ' is-bad' : '') }, t('draw.dim.panel.mark_row', { kind: m ? t('draw.dim.mark.' + m.kind) : '', view: h.viewName(it.view) })), btn(t('app.btn.select'), () => select(it.id, it.view), 'pc-linkbtn'));
    }));
    const overall = check(t('draw.dim.panel.overall'), !d.noOverall, (v) => commitDrawing(t('draw.dim.undo.overall'), (dd) => { if (v) delete dd.noOverall; else dd.noOverall = true; }));
    overall.dataset.dim = 'overall';
    out.push(el('div', { dataset: { drawDims: String(sheet?.dims?.length || 0) } }, block(t('draw.dim.panel.list_head'),
      el('div', { className: 'pc-actions' },
        named('modeldims', btn(t('draw.dim.menu.modeldims'), () => action('modeldims'), 'pc-btn')),
        named('autocallouts', btn(t('draw.dim.menu.autocallouts'), () => action('autocallouts'), 'pc-btn')),
        named('automarks', btn(t('draw.dim.menu.automarks'), () => action('automarks'), 'pc-btn')),
        named('tidy', btn(t('draw.dim.menu.tidy'), () => action('tidy'), 'pc-btn'))),
      grid(overall),
      items.length ? el('details', { open: items.length <= 8 || undefined }, el('summary', {}, t('draw.dim.panel.count', { n: items.length })), el('ul', { className: 'pc-list' }, ...items)) : el('p', { className: 'pc-note' }, t('draw.dim.panel.none')))));
    return out;
  }

  /** The points already clicked, in sheet mm. */
  const picked = () => { const P = st()?.pts, m = P && st().sheet?.maps?.[P.view]; return m && P.list?.[0]?.anchor ? P.list.filter((q) => q.uv).map((q) => m.toSheet(...q.uv)) : null; };

  const startTool = (tool) => { st().pts = null; st().attach = null; status(t(CLICK_KEY[tool]), true); };

  return { model, commit, click, action, startTool, attach, noteRef, picked, itemPanel, mainPanel, remove, select, stale, problems, replaceWith };
}
