/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-views-ui.js (0.12 ORS4.12): the drawing sheet's tools and panels for sheets and views: sections (straight and
 * aligned), details, auxiliary views, broken-out sections, breaks, the flat pattern, standard views, moving and lining up
 * views, several sheets, first angle and upright paper. The model is drawing-model.js; every change here is one undo step
 * through commitDrawing. mountDrawingViews(h) is called once by drawing-export-ui.js with what it already has.
 */
import * as M from './drawing-model.js';
import { composeSheets, sheetLabel, scaleLabel, SCALES } from './drawing.js';
import { sectionSight } from './drawing-views.js';
import { SHEET_KEYS, SHEET_AUTO, DETAIL_SCALES } from './part.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const CLICKS = { section: 2, asection: 3, break: 2, breakout: 1, aux: 1, detail: 1 };   // detail: sheet 1's first one is kept by the caller
export const VIEW_TOOLS = ['section', 'asection', 'aux', 'breakout', 'break', 'detail'];

export function mountDrawingViews(h) {
  const { ctx, drawingOf, commitDrawing, composeShow, status, keepFocus, renderProps, updateTools, field, numInput, selectInput, check, btn, msg } = h;
  const st = () => ctx.drawingState;

  const sheetNow = (d = drawingOf()) => (M.sheetsOf(d).some((s) => s.id === st()?.sheetId) ? st().sheetId : 's1');

  /** A view's name in words, as the sheet labels it. */
  function viewName(id, d = drawingOf()) {
    if (['front', 'top', 'right'].includes(id)) return t('draw.std.' + id);
    if (id === 'iso') return t('draw.std.iso');
    if (id === 'section') return t('model.drawing.section');
    if (id === 'detail') return t('model.drawing.detail');
    if (id === 'holes') return t('draw.name.holes');
    if (/^k\d+$/.test(id)) { const b = (d.breakouts || []).find((q) => q.id === id); return t('draw.name.breakout', { view: b ? viewName(b.of, d) : id }); }
    const v = M.addedView(d, id);
    if (!v) return id;
    if (v.type === 'standard') return t('draw.std.' + v.std);
    if (v.type === 'flat') return t('draw.name.flat');
    return t('draw.label.' + v.type, { l: v.letter });
  }

  const sheetName = (s, i) => (s.name ? s.name : t('draw.sheet.n', { n: i + 1 }));

  // ------------------------------------------------ composing (with a view being dragged), and every sheet for the PDF
  /** The drawing as it would be with every view of the shown sheet held where it is and view `id` moved by (dx, dy). */
  function pinned(d, sheet, id, dx, dy) {
    const out = JSON.parse(JSON.stringify(d));
    for (const m of Object.values(sheet.maps)) {
      const moved = m.id === id;
      // a view that could not be put in line (no room) is left free, so holding it does not make it jump into line
      const loose = !m.lined && !!M.defaultAlign(out, m.id) && !M.layoutOf(out, m.id).align;
      M.setLayout(out, m.id, { at: [r3(m.x + m.w / 2 + (moved ? dx : 0)), r3(m.y + m.h / 2 + (moved ? dy : 0))], ...(loose ? { free: true } : {}) });
    }
    return out;
  }
  const withDrag = (d) => { const g = st()?.viewDrag; return g ? pinned(d, g.sheet, g.id, g.dx, g.dy) : d; };

  function move(id, dx, dy, sheet = st().sheet) {
    if (!sheet?.maps?.[id]) return;
    commitDrawing(t('draw.undo.move_view'), (d) => { Object.assign(d, pinned(d, sheet, id, dx, dy)); });
  }

  const selectView = (id) => { if (!st()) return; st().view = id; st().sel = null; st().tool = null; st().pts = null; composeShow(); updateTools(); renderProps(); };
  /** What a press at a sheet point takes hold of: a view (the smallest outline round the point), or null. */
  function viewUnder(x, y) {
    const boxes = (st()?.sheet?.viewBoxes || []).filter((b) => x >= b.box[0] - 2 && x <= b.box[2] + 2 && y >= b.box[1] - 2 && y <= b.box[3] + 2);
    return boxes.sort((a, b) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]))[0]?.id || null;
  }
  const viewDragStart = (id) => { st().view = id; st().sel = null; st().viewDrag = { id, dx: 0, dy: 0, sheet: st().sheet }; composeShow(); renderProps(); };
  function viewDragMove(id, dx, dy) { if (st()?.viewDrag) { Object.assign(st().viewDrag, { dx, dy }); composeShow(); } }
  function viewDrop(id, dx, dy) {
    const g = st()?.viewDrag; if (!g) return;
    st().viewDrag = null;
    move(id, dx, dy, g.sheet);
    status(t('draw.status.moved', { view: viewName(id) }));
  }

  // ------------------------------------------------ tools: points clicked on a view
  const startTool = (tool) => { st().pts = null; status(t('draw.click.' + tool), true); };

  function parentOk(id, d) {
    const v = M.addedView(d, id);
    return !(id === 'iso' || id === 'detail' || (v && (v.type === 'flat' || v.type === 'detail' || (v.type === 'standard' && v.std === 'iso'))));
  }
  const done = (id, words) => { st().tool = null; st().pts = null; st().view = id; updateTools(); status(words); composeShow(); renderProps(); };

  /** A click while a view tool is on. hit = { view, at (snapped to a drawn line), raw }. → true when this module took it. */
  function click(tool, hit) {
    const d = drawingOf();
    if (!(tool in CLICKS) || (tool === 'detail' && !d.detail && !M.addedView(d, hit?.view))) return false;
    // a broken-out section opens a view of the whole part, not one that is already cut
    const cutAlready = tool === 'breakout' && (hit.view === 'section' || M.addedView(d, hit.view)?.type === 'section');
    if (!parentOk(hit.view, d) || cutAlready) { status(t('draw.err.not_from', { view: viewName(hit.view) })); return true; }
    const pts = st().pts && st().pts.view === hit.view ? st().pts : { view: hit.view, list: [] };
    const p = [r3(hit.raw[0]), r3(hit.raw[1])];
    // a cutting line or a break within a few degrees of straight is made straight
    const last = pts.list[pts.list.length - 1];
    if (last && tool !== 'asection') {
      const dx = Math.abs(p[0] - last[0]), dy = Math.abs(p[1] - last[1]);
      if (dy < dx * 0.105) p[1] = last[1]; else if (dx < dy * 0.105) p[0] = last[0];
    }
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 1e-3) { status(t('draw.err.same_point')); return true; }
    pts.list.push(p);
    if (pts.list.length < CLICKS[tool]) { st().pts = pts; status(t('draw.click.' + tool + '_' + (pts.list.length + 1)), true); composeShow(); return true; }
    const sheet = sheetNow(d), parent = hit.view, box = st().sheet.maps[parent].box;
    const wide = Math.max(box.u1 - box.u0, box.v1 - box.v0);
    try {
      let made = null;
      if (tool === 'section' || tool === 'asection') {
        const line = pts.list;
        // a level line runs left to right and an upright one bottom to top, so the arrows start the same way every time
        if (line.length === 2 && (line[0][0] > line[1][0] + 1e-9 || (Math.abs(line[0][0] - line[1][0]) <= 1e-9 && line[0][1] > line[1][1]))) line.reverse();
        if (line.length === 3) {
          const a = [line[1][0] - line[0][0], line[1][1] - line[0][1]], b = [line[2][0] - line[1][0], line[2][1] - line[1][1]];
          if (a[0] * b[0] + a[1] * b[1] <= 1e-9) { st().pts = null; status(t('draw.err.bend')); return true; }
        }
        commitDrawing(t('draw.undo.add_section'), (dd) => { made = M.addView(dd, { type: 'section', of: parent, line }, sheet); }, { refetch: true });
      } else if (tool === 'aux') {
        const src = st().data.views[parent];
        let best = null, near = 3 / st().sheet.maps[parent].s;
        for (const g of [...(src?.visible || []), ...(src?.cut || [])]) {
          const dx = g[2] - g[0], dy = g[3] - g[1], L = dx * dx + dy * dy;
          if (!(L > 1e-12)) continue;
          const k = Math.max(0, Math.min(1, ((hit.raw[0] - g[0]) * dx + (hit.raw[1] - g[1]) * dy) / L));
          const dist = Math.hypot(hit.raw[0] - g[0] - dx * k, hit.raw[1] - g[1] - dy * k);
          if (dist < near) { near = dist; best = g; }
        }
        if (!best) { st().pts = null; status(t('draw.err.no_edge')); return true; }
        const edge = [[best[0], best[1]], [best[2], best[3]]];
        // look at the edge from outside the view
        const n = sectionSight(edge, false), mid = [(edge[0][0] + edge[1][0]) / 2, (edge[0][1] + edge[1][1]) / 2];
        const flip = (mid[0] - (box.u0 + box.u1) / 2) * n[0] + (mid[1] - (box.v0 + box.v1) / 2) * n[1] < 0;
        commitDrawing(t('draw.undo.add_aux'), (dd) => { made = M.addView(dd, { type: 'aux', of: parent, edge, ...(flip ? { flip: true } : {}) }, sheet); }, { refetch: true });
      } else if (tool === 'breakout') {
        commitDrawing(t('draw.undo.add_breakout'), (dd) => { M.addBreakout(dd, { of: parent, at: p, r: r3(wide / 8) }); }, { refetch: true });
        made = parent;
      } else if (tool === 'break') {
        const [a, b] = pts.list;
        const axis = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 'u' : 'v', i = axis === 'u' ? 0 : 1;
        const probe = JSON.parse(JSON.stringify(d));
        M.addBreak(probe, { of: parent, axis, from: a[i], to: b[i] });   // refused here, before an undo step is made
        commitDrawing(t('draw.undo.add_break'), (dd) => { M.addBreak(dd, { of: parent, axis, from: a[i], to: b[i] }); });
        made = parent;
      } else {
        commitDrawing(t('app.undo.detail_view'), (dd) => { made = M.addView(dd, { type: 'detail', of: parent, at: [r3(hit.at[0]), r3(hit.at[1])], r: r3(wide / 8), scale: 2 }, sheet); });
      }
      done(made, t('draw.status.added', { view: tool === 'break' ? t('draw.name.break') : tool === 'breakout' ? t('draw.name.breakout', { view: viewName(parent) }) : viewName(made) }));
    } catch (e) { st().pts = null; status(e.message); }
    return true;
  }

  // ------------------------------------------------ whole views and sheets
  function addStandard(kind) {
    const sheet = sheetNow();
    let made = null;
    commitDrawing(t('draw.undo.add_view'), (d) => { made = M.addView(d, kind === 'flat' ? { type: 'flat' } : { type: 'standard', std: kind }, sheet); }, { refetch: true });
    done(null, t('draw.status.added', { view: viewName(made) }));   // the sheet's panel stays, so another can be added
  }
  function addFlat() {
    if (!ctx.part.features.some((f) => f.type === 'sheetbase' || f.type === 'sheetconvert')) { status(t('draw.err.no_sheet_metal')); return; }   // ORS4.3: or a converted solid
    addStandard('flat');
  }
  function addSheet() {
    let id = null;
    try { commitDrawing(t('draw.undo.add_sheet'), (d) => { id = M.addSheet(d, d.portrait ? { portrait: true } : {}); }); } catch (e) { status(e.message); return; }
    showSheet(id);
    status(t('draw.status.sheet_added'));
  }
  function showSheet(id) {
    st().sheetId = id; st().view = null; st().sel = null; st().pts = null;
    composeShow(); renderProps(); ctx.sheetView.fit();
  }
  function deleteView(id = st()?.view) {
    if (!id) return;
    const name = viewName(id);
    let gone = [];
    commitDrawing(t('draw.undo.delete_view'), (d) => { gone = M.removeView(d, id); }, { refetch: true });
    st().view = null; composeShow(); renderProps();
    status(t(gone.length > 1 ? 'draw.status.deleted_with' : 'draw.status.deleted', { view: name, n: gone.length - 1 }));
  }

  // ------------------------------------------------ panels
  const scaleOptions = (first) => [['', first], ...SCALES.map((s) => [String(s), scaleLabel(s)])];
  const pickScale = (v) => (v === '' ? null : SCALES.find((s) => String(s) === v));
  const grid = (...kids) => el('div', { className: 'pc-props' }, ...kids.flat());
  const block = (title, ...kids) => el('div', { className: 'pc-block' }, title ? el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, title) : null, ...kids);
  const named = (name, input) => { input.setAttribute('data-draw', name); return input; };
  const removeX = (name, label, fn) => el('button', { type: 'button', className: 'pc-linkbtn', title: label, 'aria-label': label, 'data-draw': name, onclick: fn }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }));

  /** The sheet being shown, the sheet list and the drawing-wide choices. */
  function sheetPanel(d) {
    const sheets = M.sheetsOf(d), id = sheetNow(d), s = sheets.find((q) => q.id === id), i = sheets.indexOf(s);
    const sh = st()?.sheet;
    const set = (label, patch, again = false) => commitDrawing(label, (dd) => M.setSheet(dd, id, patch), { refetch: again });
    const rows = [
      field(t('draw.panel.showing'), named('sheet-pick', selectInput(sheets.map((q, k) => [q.id, t('draw.sheet.of', { name: sheetName(q, k), n: k + 1, of: sheets.length })]), id, (v) => showSheet(v)))),
      field(t('drawing.panel.sheet'), named('sheet-size', selectInput([SHEET_AUTO, ...SHEET_KEYS].map((k) => [k, k === 'auto' ? t('drawing.sheet.auto', { size: sh && s.size === 'auto' ? sheetLabel(sh.paper) : '' }) : sheetLabel(k)]), s.size, (v) => set(t('drawing.undo.sheet'), { size: v })))),
      field(t('draw.panel.orientation'), named('orientation', selectInput([['', t('draw.panel.landscape')], ['p', t('draw.panel.portrait')]], s.portrait ? 'p' : '', (v) => set(t('draw.undo.orientation'), { portrait: !!v })))),
      field(t('draw.panel.sheet_scale'), named('sheet-scale', selectInput(scaleOptions(id === 's1' ? t('draw.panel.scale_auto') : t('draw.panel.scale_as_first')), s.scale ? String(SCALES.find((q) => M.sameScale(q, s.scale))) : '', (v) => set(t('draw.undo.sheet_scale'), { scale: pickScale(v) })))),
      field(t('draw.panel.projection'), named('projection', selectInput([['', t('draw.panel.third')], ['first', t('draw.panel.first')]], d.projection || '', (v) => commitDrawing(t('draw.undo.projection'), (dd) => {
        if (v) dd.projection = v; else delete dd.projection;
        // positions were chosen for the other side of the parent: let the layout place the views again
        for (const k of Object.keys(dd.layout || {})) M.setLayout(dd, k, { at: null });
      })))),
    ];
    if (id !== 's1') rows.push(field(t('draw.panel.sheet_name'), named('sheet-name', h.textInput(s.name, (v) => set(t('draw.undo.sheet_name'), { name: v }), { max: 40, placeholder: t('draw.sheet.n', { n: i + 1 }) }))));
    const actions = el('div', { className: 'pc-actions' }, named('sheet-add', btn(t('draw.panel.add_sheet'), () => addSheet(), 'pc-btn')),
      id !== 's1' ? named('sheet-delete', btn(t('draw.panel.delete_sheet'), () => {
        let moved = 0;
        commitDrawing(t('draw.undo.delete_sheet'), (dd) => { moved = M.removeSheet(dd, id); });
        showSheet('s1');
        status(t('draw.status.sheet_deleted', { n: moved }));
      }, 'pc-btn is-danger')) : null);
    return el('div', { dataset: { drawSheets: String(sheets.length) } }, grid(...rows), actions);
  }

  /** "Add a view" and the list of the views on the shown sheet. */
  function viewsPanel(d) {
    const id = sheetNow(d);
    const add = named('add-view', selectInput([['', t('draw.panel.add_view_pick')], ...M.STANDARD_VIEWS.map((k) => [k, t('draw.std.' + k)]), ['flat', t('draw.name.flat')]], '', (v) => { if (v === 'flat') addFlat(); else if (v) addStandard(v); }));
    const here = M.viewIds(d).filter((k) => M.viewSheet(d, k) === id);
    const hidden = ['front', 'top', 'right', 'iso'].filter((k) => M.layoutOf(d, k).hidden);
    const items = here.map((k) => el('li', { dataset: { viewRow: k } }, el('span', { className: 'grow' }, viewName(k, d)), btn(t('app.btn.select'), () => selectView(k), 'pc-linkbtn')))
      .concat(hidden.map((k) => el('li', { dataset: { viewHidden: k } }, el('span', { className: 'grow pc-muted' }, t('draw.panel.hidden_view', { view: viewName(k, d) })), btn(t('draw.panel.show_view'), () => commitDrawing(t('draw.undo.show_view'), (dd) => M.showView(dd, k)), 'pc-linkbtn'))));
    return block(t('draw.panel.views_here'), items.length ? el('ul', { className: 'pc-list' }, ...items) : el('p', { className: 'pc-note' }, t('draw.panel.no_views')),
      grid(field(t('draw.panel.add_view'), add)));
  }

  /** Messages about this sheet: views left out, and why the flat pattern is not there. */
  function sheetMessages(d, sheet) {
    const out = [];
    if (!sheet) return out;
    const flatIds = (d.views || []).filter((v) => v.type === 'flat').map((v) => v.id);
    if (sheet.omitted.some((k) => flatIds.includes(k))) out.push(msg(t('draw.err.flat', { why: st().data?.flatError || '' }), 'is-error'));
    const noRoom = sheet.omitted.filter((k) => !flatIds.includes(k) && !st().data?.missing?.includes(k));
    if (noRoom.length) out.push(msg(t('app.drawing.no_room', { list: noRoom.map((k) => viewName(k, d)).join(', ') })));
    const notMade = (st().data?.missing || []).filter((k) => M.viewSheet(d, (d.breakouts || []).find((b) => b.id === k)?.of || k) === sheet.sheetId);
    if (notMade.length) out.push(msg(t('draw.err.not_made', { list: notMade.map((k) => viewName(k, d)).join(', ') }), 'is-error'));
    return out;
  }

  /** The panel of the selected view → [elements] (empty when no view is selected). */
  function viewPanel(d) {
    const id = st()?.view, sheet = st()?.sheet;
    if (!id) return null;
    if (!M.viewIds(d).includes(id)) { st().view = null; return null; }
    const v = M.addedView(d, id), m = sheet?.maps?.[id], lay = M.layoutOf(d, id), sheets = M.sheetsOf(d);
    const change = (label, fn, again = false) => commitDrawing(label, fn, { refetch: again });
    const setV = (label, fn, again = true) => change(label, (dd) => { const q = M.addedView(dd, id); if (q) fn(q); }, again);
    const rows = [];
    const isDetail = id === 'detail' || v?.type === 'detail';
    if (!isDetail) rows.push(field(t('draw.panel.view_scale'), named('view-scale', selectInput(scaleOptions(t('draw.panel.scale_sheet')), lay.scale ? String(SCALES.find((q) => M.sameScale(q, lay.scale))) : '', (x) => change(t('draw.undo.view_scale'), (dd) => M.setLayout(dd, id, { scale: pickScale(x), at: m ? [r3(m.x + m.w / 2), r3(m.y + m.h / 2)] : null }))))));
    if (v?.type === 'detail') {
      rows.push(field(t('app.drawing.detail_radius'), named('detail-r', numInput(v.r, (x) => setV(t('app.undo.detail_size'), (q) => { q.r = x; }, false), { min: 0.001 }))));
      rows.push(field(t('app.drawing.detail_scale'), named('detail-scale', selectInput(DETAIL_SCALES.map((k) => [String(k), t('app.drawing.times_sheet', { k })]), String(v.scale), (x) => setV(t('app.drawing.detail_scale'), (q) => { q.scale = Number(x); }, false)))));
    }
    if (v?.type === 'section' && v.line?.length === 2) {
      const level = Math.abs(v.line[0][1] - v.line[1][1]) < 1e-9, upright = Math.abs(v.line[0][0] - v.line[1][0]) < 1e-9;
      if (level || upright) {
        const i = level ? 1 : 0;
        rows.push(field(t(level ? 'draw.panel.cut_y' : 'draw.panel.cut_x'), named('cut-at', numInput(v.line[0][i], (x) => setV(t('app.undo.section_position'), (q) => { q.line[0][i] = x; q.line[1][i] = x; })))));
      }
    }
    if (v?.type === 'section' && v.look) rows.push(field(t('app.drawing.cut_at'), named('cut-at', numInput(v.at ?? st().data?.views[id]?.at ?? 0, (x) => setV(t('app.undo.section_position'), (q) => { q.at = x; })))));
    if ((v?.type === 'section' && v.line) || v?.type === 'aux') {
      const flip = check(t(v.type === 'aux' ? 'draw.panel.flip_aux' : 'draw.panel.flip'), !!v.flip, (on) => setV(t('draw.undo.flip'), (q) => { if (on) q.flip = true; else delete q.flip; }));
      flip.dataset.draw = 'flip';
      rows.push(flip);
    }
    if (sheets.length > 1) {
      rows.push(field(t('draw.panel.on_sheet'), named('move-sheet', selectInput(sheets.map((q, k) => [q.id, sheetName(q, k)]), M.viewSheet(d, id), (x) => { change(t('draw.undo.move_sheet'), (dd) => M.moveToSheet(dd, id, x)); showSheet(x); selectView(id); }))));
    }
    rows.push(field(t('draw.panel.copy_to'), named('copy-sheet', selectInput([['', t('draw.panel.copy_pick')], ...sheets.map((q, k) => [q.id, sheetName(q, k)])], '', (x) => {
      if (!x) return;
      let made = null;
      try { change(t('draw.undo.copy_view'), (dd) => { made = M.copyView(dd, id, x); }, true); } catch (e) { status(e.message); return; }
      showSheet(x); selectView(made); status(t('draw.status.copied', { view: viewName(made) }));
    }))));
    // lining up
    const al = M.alignOf(d, id), others = M.viewIds(d).filter((k) => k !== id && M.viewSheet(d, k) === M.viewSheet(d, id) && M.alignOf(d, k)?.to !== id);
    const alValue = al ? (al.axis === 'fold' ? 'fold' : al.axis + ':' + al.to) : '';
    const lineOptions = [['', t('draw.panel.line_none')], ...(M.defaultAlign(d, id) ? [['fold', t('draw.panel.line_fold', { view: viewName(M.defaultAlign(d, id).to, d) })]] : []),
      ...others.flatMap((k) => [['h:' + k, t('draw.panel.line_h', { view: viewName(k, d) })], ['v:' + k, t('draw.panel.line_v', { view: viewName(k, d) })]])];
    rows.push(field(t('draw.panel.line_up'), named('line-up', selectInput(lineOptions, alValue, (x) => change(t('draw.undo.line_up'), (dd) => {
      if (x === '') M.setLayout(dd, id, { align: null, free: !!M.defaultAlign(dd, id), at: m ? [r3(m.x + m.w / 2), r3(m.y + m.h / 2)] : null });
      else if (x === 'fold') M.setLayout(dd, id, { align: null, free: null });
      else M.setLayout(dd, id, { align: { to: x.slice(2), axis: x.slice(0, 1) }, free: null });
    })))));
    if (m) {
      const centre = [m.x + m.w / 2, m.y + m.h / 2];
      for (const [k, key] of [[0, 'draw.panel.pos_x'], [1, 'draw.panel.pos_y']]) rows.push(field(t(key), named('pos-' + 'xy'[k], numInput(r3(centre[k]), (x) => move(id, k ? 0 : x - centre[0], k ? x - centre[1] : 0)))));
    }
    const out = [el('p', { className: 'pc-props-sub', dataset: { drawView: id } }, m ? t('draw.panel.view_is', { view: viewName(id, d), scale: scaleLabel(m.s) }) : t('draw.panel.view_not_shown', { view: viewName(id, d) })), grid(...rows)];
    // breaks and broken-out sections of this view
    const breaks = (d.breaks || []).filter((b) => b.of === id);
    if (breaks.length) {
      out.push(block(t('draw.panel.breaks'), ...breaks.map((b) => {
        const setB = (key, x) => {
          const next = { ...b, [key]: x };
          if (!(next.to - next.from > 1e-6)) { status(t('draw.err.break_empty')); renderProps(); return; }
          change(t('draw.undo.edit_break'), (dd) => { const q = dd.breaks.find((z) => z.id === b.id); if (q) q[key] = x; });
        };
        return el('div', { dataset: { drawBreak: b.id } }, grid(field(t(b.axis === 'u' ? 'draw.panel.break_from_x' : 'draw.panel.break_from_y'), named('break-from', numInput(b.from, (x) => setB('from', x)))),
          field(t('draw.panel.break_to'), named('break-to', numInput(b.to, (x) => setB('to', x))))),
        removeX('break-remove', t('draw.panel.remove_break'), () => change(t('draw.undo.remove_break'), (dd) => M.removeBreak(dd, b.id))));
      })));
    }
    const outs = (d.breakouts || []).filter((b) => b.of === id);
    if (outs.length) {
      out.push(block(t('draw.panel.breakouts'), ...outs.map((b) => {
        const setB = (label, key, x) => change(label, (dd) => { const q = dd.breakouts.find((z) => z.id === b.id); if (q) q[key] = x; }, true);
        return el('div', { dataset: { drawBreakout: b.id } }, grid(
          field(t('draw.panel.breakout_x'), named('breakout-x', numInput(b.at[0], (x) => setB(t('draw.undo.edit_breakout'), 'at', [x, b.at[1]])))),
          field(t('draw.panel.breakout_y'), named('breakout-y', numInput(b.at[1], (x) => setB(t('draw.undo.edit_breakout'), 'at', [b.at[0], x])))),
          field(t('app.drawing.detail_radius'), named('breakout-r', numInput(b.r, (x) => setB(t('draw.undo.edit_breakout'), 'r', x), { min: 0.001 }))),
          field(t('draw.panel.depth'), named('breakout-depth', numInput(b.depth ?? st().data?.breakouts?.[b.id]?.depth ?? 0, (x) => setB(t('draw.undo.edit_breakout'), 'depth', x))))),
        removeX('breakout-remove', t('draw.panel.remove_breakout'), () => change(t('draw.undo.remove_breakout'), (dd) => M.removeBreakout(dd, b.id), true)));
      })));
    }
    out.push(el('p', { className: 'pc-note' }, t('draw.panel.drag_note')));
    out.push(el('div', { className: 'pc-block pc-actions' }, named('view-delete', btn(t('app.btn.delete'), () => deleteView(id), 'pc-btn is-danger')), named('view-done', btn(t('app.btn.done'), () => selectView(null)))));
    return out;
  }

  /** The flat pattern, from the same call the sheet metal panel's Lay flat uses, when the drawing asks for it. */
  async function withFlat(d, data) {
    if (!(d.views || []).some((v) => v.type === 'flat')) return data;
    try { data.flat = await h.flatPattern(); } catch (e) { data.flat = null; data.flatError = e && e.message ? e.message : String(e); }
    return data;
  }

  /** Arrow keys and Delete on a selected view (input-ui.js). → true when handled. */
  function key(e) {
    const id = st()?.view;
    if (!id || st().sel) return false;
    if (e.key === 'Escape' && !st().tool) { selectView(null); return true; }
    if (e.key === 'Delete' || e.key === 'Backspace') { deleteView(id); return true; }
    if (!e.shiftKey && e.key.startsWith('Arrow')) { move(id, e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0); return true; }
    return false;
  }

  const sheetsForPdf = (data, opts) => composeSheets(data, opts);
  return { sheetNow, viewName, withDrag, selectView, viewUnder, viewDragStart, viewDragMove, viewDrop, startTool, click, addStandard, addFlat, addSheet, showSheet, deleteView, sheetPanel, viewsPanel, viewPanel, sheetMessages, withFlat, key, sheetsForPdf };
}
