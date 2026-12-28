/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-ordinate-ui.js (0.14 MW.188): the Ordinate tool of a drawing sheet and the panel of a series. The engine is
 * drawing-ordinate.js. Mounted by drawing-dims-ui.js. Placing: click the origin; move (a line shows the axis, Tab takes
 * the other) and click where the numbers go; then click point after point. Every change is one undo step.
 * While the tool is on, drawingState.pts = { view, list: [the origin's pick], axis, forced, pointer, id (once placed) }.
 */
import * as DD from './drawing-dims.js';
import { measureOrdinate } from './drawing-ordinate.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';

export const ORD_TOOL = 'dimordinate';
const r2 = (v) => Math.round(v * 100) / 100;
const ORD_ID = /^(o\d+)(?:#(\d+))?$/;

export function mountOrdinate(h, { model, mapAt, pickAt, commit, attach, named, heightInput }) {
  const { ctx, drawingOf, composeShow, status, renderProps, updateTools, field, selectInput, check, btn, msg, ask } = h;
  const st = () => ctx.drawingState;
  const placing = () => (st()?.tool === ORD_TOOL ? st().pts : null);
  const seriesOf = (id) => DD.ordById(drawingOf(), id);
  const entryOf = (id) => st()?.sheet?.ordinates?.find((q) => q.id === id) || null;
  const axisWord = (a) => t(a === 'x' ? 'draw.ord.across' : 'draw.ord.up');

  const startTool = () => { st().pts = null; st().attach = null; st().ordPick = null; status(t('draw.ord.click.origin'), true); };

  /** Across or up: beside the view says which; else the way the pointer has gone further from the origin. */
  function axisAt(map, origin, [x, y]) {
    const inX = x >= map.x && x <= map.x + map.w, inY = y >= map.y && y <= map.y + map.h;
    if (inX !== inY) return inX ? 'x' : 'y';
    return Math.abs(x - origin[0]) >= Math.abs(y - origin[1]) ? 'x' : 'y';
  }
  /** The thin line through the origin that shows what will be measured, in sheet mm, or null. */
  function axisLine() {
    const P = placing(), map = P && !P.id && P.pointer && st().sheet?.maps?.[P.view];
    if (!map) return null;
    const o = map.toSheet(...P.list[0].uv), i = P.axis === 'x' ? 0 : 1;
    const a = Math.min([map.x, map.y][i], P.pointer[i]) - 5, b = Math.max([map.x + map.w, map.y + map.h][i], P.pointer[i]) + 5;
    return i === 0 ? [a, o[1], b, o[1]] : [o[0], a, o[0], b];
  }
  function move(x, y) {
    const P = placing(), map = P && !P.id && st().sheet?.maps?.[P.view];
    if (!map) return;
    P.pointer = [x, y];
    P.axis = P.forced || axisAt(map, map.toSheet(...P.list[0].uv), P.pointer);
    ctx.sheetView.setAxis(axisLine());
  }

  /** A point or a circle's center under the pointer, as chain and baseline take them. */
  function pickPoint(map, x, y) {
    const hit = pickAt(map, x, y, ['point', 'circle']);
    if (!hit || (hit.type !== 'point' && hit.anchor.k !== 'c')) return null;
    return hit.type === 'point' ? hit : { ...hit, uv: map.project(hit.anchor.o) };
  }

  function click(x, y) {
    const S = st();
    if (!model()) return;
    let P = S.pts;
    if (P?.id && !seriesOf(P.id)) P = S.pts = null;   // undone while placing
    if (!P) {
      const map = mapAt(x, y);
      if (!map) { status(t('app.drawing.click_on_view'), true); return; }
      if (map.kind === 'iso') { status(t('draw.ord.err.iso'), true); return; }
      const hit = pickPoint(map, x, y);
      if (!hit) { status(t('draw.dim.err.nothing'), true); return; }
      S.pts = { view: map.id, list: [hit], axis: 'x', forced: null };
      composeShow();
      status(t('draw.ord.click.place'), true);
      return;
    }
    const map = S.sheet.maps[P.view];
    if (!map) { S.pts = null; composeShow(); return; }
    if (!P.id) { place(P, map, x, y); return; }
    addAt(P, map, x, y);
  }

  /** Step 2: where the row of numbers goes. */
  function place(P, map, x, y) {
    const axis = P.forced || axisAt(map, map.toSheet(...P.list[0].uv), [x, y]);
    const j = axis === 'x' ? 1 : 0, at = [x, y][j], lo = [map.x, map.y][j], hi = lo + [map.w, map.h][j];
    const side = at > hi ? 1 : at < lo ? -1 : at >= (lo + hi) / 2 ? 1 : -1;
    const past = side > 0 ? at - hi : lo - at;
    const offset = r2(past > 0 ? Math.max(6, past) : 8);
    let id = null;
    try { commit(t('draw.ord.undo.add'), (d) => { id = DD.addOrdinate(d, { view: map.id, axis, origin: P.list[0].anchor, side, offset }); }); } catch (e) { status(e.message); return; }
    st().pts = { ...P, id, axis, pointer: null };
    composeShow(); renderProps();
    status(t('draw.ord.click.points', { axis: axisWord(axis) }), true);
  }

  /** Step 3: one more point. A straight edge square to the axis counts too. */
  function addAt(P, map, x, y) {
    if (mapAt(x, y)?.id !== P.view) { status(t('draw.ord.err.same_view', { view: h.viewName(P.view) }), true); return; }
    const series = seriesOf(P.id), i = series.axis === 'x' ? 0 : 1;
    let hit = pickPoint(map, x, y);
    if (!hit) {
      const edge = pickAt(map, x, y, ['line']);
      if (edge && Math.abs(edge.pts[1][i] - edge.pts[0][i]) < 1e-6) hit = edge;
    }
    if (!hit) { status(t('draw.dim.err.nothing'), true); return; }
    const now = measureOrdinate(series, model(), map, st().data);
    const uv = hit.type === 'line' ? null : hit.uv;
    const there = uv ? now?.uv.some((p) => Math.hypot(p[0] - uv[0], p[1] - uv[1]) < 1e-6) : [series.origin, ...series.points].some((a) => JSON.stringify(a) === JSON.stringify(hit.anchor));
    if (there) { status(t('draw.err.same_point'), true); return; }
    try { commit(t('draw.ord.undo.point'), (d) => { DD.addOrdPoint(d, P.id, hit.anchor); }); } catch (e) { status(e.message); return; }
    composeShow(); renderProps();
    const q = entryOf(P.id)?.numbers.at(-1);
    status(t('draw.ord.status.added', { text: q?.text || '' }), true);
  }

  function end() {
    const n = seriesOf(st().pts?.id)?.points.length;
    st().tool = null; st().pts = null;
    updateTools(); composeShow(); renderProps();
    if (n !== undefined) status(t('draw.ord.status.ended', { n: n + 1 }));
  }
  /** Backspace while placing: the last point goes; with none left, the series. */
  function back() {
    const P = st().pts, series = seriesOf(P.id);
    if (!series) { st().pts = null; composeShow(); return; }
    if (series.points.length) {
      commit(t('draw.ord.undo.remove_point'), (d) => { DD.removeOrdPoint(d, P.id, series.points.length); });
      status(t('draw.ord.status.removed'), true);
    } else {
      commit(t('draw.ord.undo.delete'), (d) => { DD.removeOrdinate(d, P.id); });
      st().pts = null;
      status(t('draw.ord.click.origin'), true);
    }
    composeShow(); renderProps();
  }

  /** The tool's keys → true when the key was its own. */
  function key(e) {
    const P = placing();
    if (!P || e.ctrlKey || e.metaKey || e.altKey) return false;
    if (!P.id) {
      if (e.key !== 'Tab' || e.shiftKey) return false;
      P.forced = P.axis === 'x' ? 'y' : 'x';
      P.axis = P.forced;
      ctx.sheetView.setAxis(axisLine());
      status(t('draw.ord.status.axis', { axis: axisWord(P.axis) }), true);
      return true;
    }
    if (e.key === 'Backspace') { back(); return true; }
    if (e.key === 'Enter' || e.key === 'Escape') { end(); return true; }
    return false;
  }

  // ------------------------------------------------ a series that is already there
  /** A press on a number remembers which one (0 = the origin). */
  function pressed(raw) {
    const m = ORD_ID.exec(String(raw || ''));
    st().ordPick = m && m[2] !== undefined ? { id: m[1], n: Number(m[2]) } : null;
  }
  const pickOf = (id) => {
    const p = st()?.ordPick;
    return p && p.id === id && p.n <= (seriesOf(id)?.points.length ?? -1) ? p.n : null;
  };

  function addPoints(id) {
    const series = seriesOf(id), map = series && st().sheet.maps[series.view];
    const now = map && measureOrdinate(series, model(), map, st().data);
    if (!now) { status(t('draw.dim.err.cannot')); return; }
    st().tool = ORD_TOOL; st().sel = null; st().also = []; st().ordPick = null;
    st().pts = { view: series.view, id, axis: series.axis, list: [{ anchor: series.origin, uv: now.uv[0] }] };
    updateTools(); composeShow(); renderProps();
    status(t('draw.ord.click.points', { axis: axisWord(series.axis) }), true);
    ctx.sheetView.svg.focus({ preventScroll: true });
  }

  function removeSeries(id) {
    commit(t('draw.ord.undo.delete'), (d) => { DD.removeOrdinate(d, id); });
    st().sel = null; st().ordPick = null; composeShow(); renderProps();
    status(t('draw.ord.status.deleted'));
  }
  function removeNumber(id, n) {
    commit(t('draw.ord.undo.remove_point'), (d) => { DD.removeOrdPoint(d, id, n); });
    st().ordPick = null; composeShow(); renderProps();
    status(t('draw.ord.status.removed'));
  }
  /** Delete: the picked number alone; the origin's 0 takes the series, after asking; with none picked, the series. */
  async function remove(id) {
    const n = pickOf(id);
    if (n > 0) { removeNumber(id, n); return; }
    if (n === 0) {
      const go = await ask({ title: t('draw.ord.delete.title'), text: t('draw.ord.delete.origin'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['go', t('draw.ord.delete.go'), 'pc-btn btn-line btn-danger btn-xs-cc is-danger']] });
      if (go !== 'go' || !seriesOf(id)) return;
    }
    removeSeries(id);
  }

  const words = (it) => (it?.numbers || []).map((q) => q.text).join(', ');

  /** The panel of the selected series → { head, out }. */
  function panel(id) {
    const series = seriesOf(id);
    if (!series) { st().sel = null; return null; }
    const it = entryOf(id), n = pickOf(id), out = [];
    if (it?.lost) out.push(msg(t('draw.ord.lost_attach'), 'is-error'));
    out.push(el('p', { className: 'pc-props-sub', dataset: { dimId: id } }, t('draw.ord.panel.reads', { axis: axisWord(series.axis), view: h.viewName(series.view), text: words(it) })));
    if (n !== null) out.push(el('p', { className: 'pc-note', dataset: { ordPick: String(n) } }, t(n ? 'draw.ord.panel.picked' : 'draw.ord.panel.picked_origin', { text: it?.numbers.find((q) => q.i === n)?.text || '' })));
    out.push(el('div', { className: 'pc-props' }, ...field(t('draw.dim.panel.height'), named('height', heightInput(series.th, drawingOf().textHeight || 2.5, (v) => commit(t('draw.dim.undo.height'), (d) => {   // MW.654
      const q = DD.ordById(d, id);
      if (!q) return;
      if (v === null) delete q.th; else q.th = v;
    })))), ...field(t('draw.dim.panel.decimals'), named('dec', selectInput([['', t('draw.dim.panel.decimals_auto')], ...[0, 1, 2, 3, 4].map((k) => [String(k), String(k)])], series.dec === undefined ? '' : String(series.dec), (v) => commit(t('draw.dim.undo.edit'), (d) => {
      const q = DD.ordById(d, id);
      if (!q) return;
      if (v === '') delete q.dec; else q.dec = Number(v);
    }))))));
    const basic = check(t('draw.dim.panel.basic'), !!series.basic, (v) => commit(t('draw.dim.undo.edit'), (d) => {   // MW.1244
      const q = DD.ordById(d, id);
      if (!q) return;
      if (v) q.basic = true; else delete q.basic;
    }));
    basic.dataset.dim = 'basic';
    out.push(el('div', { className: 'pc-props' }, basic));
    out.push(el('p', { className: 'pc-note' }, t('draw.ord.panel.drag')));
    out.push(el('div', { className: 'pc-block pc-actions' },
      named('ord-add', btn(t('draw.ord.panel.add'), () => addPoints(id), it?.lost ? 'pc-btn btn-line btn-xs-cc' : 'pc-btn btn-plot btn-xs-cc is-primary')),
      named('attach', btn(t('draw.dim.panel.attach'), () => attach(id), it?.lost ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc')),   // MW.1056
      n !== null ? named('ord-del-number', btn(t('draw.ord.panel.delete_number'), () => remove(id), 'pc-btn btn-line btn-danger btn-xs-cc is-danger')) : null,
      named('delete', btn(t('draw.ord.panel.delete_series'), () => removeSeries(id), 'pc-btn btn-line btn-danger btn-xs-cc is-danger')),
      named('done', btn(t('app.btn.done'), () => { st().sel = null; st().ordPick = null; composeShow(); renderProps(); }))));
    return { head: t('draw.ord.panel.head'), out };
  }

  /** The words of a series' line in the sheet's list of dimensions. */
  const rowWords = (it) => t('draw.dim.panel.row', { kind: t('draw.ord.panel.head'), text: words(it), view: h.viewName(it.view) });
  /** The picked number as sheetview.js names it, or null. */
  const picked = () => { const id = st()?.sel, n = id ? pickOf(id) : null; return n === null ? null : id + '#' + n; };

  return { startTool, click, move, key, axisLine, pressed, pickOf, picked, addPoints, remove, panel, rowWords };
}
