/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-views-ui.js (0.12 ORS4.12): the drawing sheet's tools and panels for sheets and views: sections (straight and
 * aligned), details, auxiliary views, broken-out sections, breaks, the flat pattern, standard views, moving and lining up
 * views, several sheets, first angle and upright paper. The model is drawing-model.js; every change here is one undo step
 * through commitDrawing. mountDrawingViews(h) is called once by drawing-export-ui.js with what it already has.
 */
import * as DU from './drawing-units.js';   // MW.256
import * as M from './drawing-model.js';
const FONT_KEYS = M.FONT_KEYS;
import { composeSheets, sheetLabel, scaleLabel, LINE_GROUP_THIN, SCALES_ALL as SCALES } from './drawing.js';
import { sectionSight, basisOf } from './drawing-views.js';
import * as G from './gdt.js';   // 0.14 MW.405
import { forDrawingView } from './part-annotations.js';
import { forDrawingView as dimsForView } from './part-dimensions.js';   // 0.14 MW.456
import { tables as topoTables } from './topo-refs.js';
import * as DD from './drawing-dims.js';
import { snapStep, steppedOk, outlinePoly, windowRound, MAX_STEP_POINTS, MAX_OUTLINE_POINTS } from './drawing-shapes2d.js';   // 0.14 MW.193
import { SHEET_KEYS, SHEET_AUTO, DETAIL_SCALES } from './part.js';
import { t } from './i18n.js';
import { DRAWING_LANGS, loadWords, langName, saveDefaults } from './drawing-lang.js';   // MW.385
import { el } from './ui-util.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const CLICKS = { section: 2, asection: 3, ssection: Infinity, break: 2, breakout: 1, breakrect: 2, breakpoly: Infinity, aux: 1, detail: 1 };   // detail: sheet 1's first one is kept by the caller
export const VIEW_TOOLS = ['section', 'asection', 'ssection', 'aux', 'breakout', 'breakrect', 'breakpoly', 'break', 'detail'];
const MANY = ['ssection', 'breakpoly'];   // MW.193: as many clicks as the person wants, then Enter
const OPENS = ['breakout', 'breakrect', 'breakpoly'];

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
    if (v.type === 'aux' && v.face) return t('draw.label.aux_face', { l: v.letter });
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
  const startTool = (tool) => { st().pts = null; status(t('draw.click.' + tool) + (tool === 'aux' && !ctx.asm ? ' ' + t('draw.click.aux_face') : ''), true); };

  function parentOk(id, d) {
    const v = M.addedView(d, id);
    return !(id === 'iso' || id === 'detail' || (v && (v.type === 'flat' || v.type === 'detail' || (v.type === 'standard' && v.std === 'iso'))));
  }
  const done = (id, words) => { st().tool = null; st().pts = null; st().view = id; updateTools(); status(words); composeShow(); renderProps(); };

  /** A click while a view tool is on. hit = { view, at (snapped to a drawn line), raw }. → true when this module took it. */
  function click(tool, hit) {
    const d = drawingOf();
    if (!(tool in CLICKS) || (tool === 'detail' && !d.detail && !M.addedView(d, hit?.view))) return false;
    // MW.615: a broken-out section may also be opened on a section view (its depth is then measured from the cutting plane)
    if (!parentOk(hit.view, d)) { status(t('draw.err.not_from', { view: viewName(hit.view) })); return true; }
    if (MANY.includes(tool)) return clickMany(tool, hit);
    const pts = st().pts && st().pts.view === hit.view ? st().pts : { view: hit.view, list: [] };
    const p = [r3(hit.raw[0]), r3(hit.raw[1])];
    // a cutting line or a break within a few degrees of straight is made straight
    const last = pts.list[pts.list.length - 1];
    if (last && tool !== 'asection' && tool !== 'breakrect') {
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
      } else if (tool === 'breakrect') {
        addWindow(parent, { shape: 'rect', pts: pts.list });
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
      done(made, t('draw.status.added', { view: tool === 'break' ? t('draw.name.break') : OPENS.includes(tool) ? t('draw.name.breakout', { view: viewName(parent) }) : viewName(made) }));
    } catch (e) { st().pts = null; status(e.message); }
    return true;
  }

  // ------------------------------------------------ MW.193: stepped lines, outline windows, a view on a face
  /** A broken-out window; a window that crosses itself or is empty is refused before an undo step is made. */
  function addWindow(of, shape) {
    const def = { of, ...shape };
    M.addBreakout(JSON.parse(JSON.stringify(drawingOf())), def);
    commitDrawing(t('draw.undo.add_breakout'), (dd) => { M.addBreakout(dd, def); }, { refetch: true });
  }

  function clickMany(tool, hit) {
    const s = st().sheet.maps[hit.view].s;
    const pts = st().pts && st().pts.view === hit.view && st().pts.tool === tool ? st().pts : { view: hit.view, tool, list: [], raw: [] };
    let p = [r3(hit.raw[0]), r3(hit.raw[1])];
    const raw = [...p], near = (a) => !!a && Math.hypot(raw[0] - a[0], raw[1] - a[1]) * s < 1.5;   // 1.5 mm on paper
    // a double click ends it; a click on the first corner closes an outline
    if (near(pts.raw[pts.raw.length - 1]) || (tool === 'breakpoly' && pts.list.length >= 3 && near(pts.list[0]))) { finishTool(tool); return true; }
    let moved = null;
    if (tool === 'breakpoly') {
      if (pts.list.length >= MAX_OUTLINE_POINTS) { status(t('draw.err.too_many_points'), true); return true; }
    } else {
      if (pts.list.length >= MAX_STEP_POINTS) { status(t('draw.err.too_many_points'), true); return true; }
      const first = pts.list[0];
      if (pts.list.length === 1) {   // the first leg within a few degrees of straight is made straight
        const dx = Math.abs(p[0] - first[0]), dy = Math.abs(p[1] - first[1]);
        if (dy < dx * 0.105) p[1] = first[1]; else if (dx < dy * 0.105) p[0] = first[0];
      } else if (pts.list.length > 1) {
        const q = snapStep(pts.list, p);
        if (q.back) { status(t('draw.err.leg_back'), true); return true; }
        if (q.moved * s > 0.3) moved = t(pts.list.length % 2 ? 'draw.status.leg_squared' : 'draw.status.step_squared');
        p = [r3(q.p[0]), r3(q.p[1])];
      }
      const last = pts.list[pts.list.length - 1];
      if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.02) { status(t('draw.err.same_point'), true); return true; }
    }
    pts.list.push(p); pts.raw.push(raw); st().pts = pts;
    const n = pts.list.length;
    const next = tool === 'breakpoly' ? 'draw.click.breakpoly_more' : n === 1 ? 'draw.click.ssection_2' : n % 2 ? 'draw.click.ssection_leg' : n >= 4 ? 'draw.click.ssection_more' : 'draw.click.ssection_step';
    status((moved ? moved + ' ' : '') + t(next), true);
    composeShow();
    return true;
  }

  /** Enter, a double click or the panel's button: make the stepped section or close the outline. */
  function finishTool(tool = st()?.tool) {
    const pts = st()?.pts;
    if (!pts || pts.tool !== tool) return;
    const parent = pts.view;
    try {
      if (tool === 'breakpoly') {
        if (pts.list.length < 3) { status(t('draw.err.outline_short'), true); return; }
        addWindow(parent, { shape: 'outline', pts: pts.list, ...(st().smooth ? { smooth: true } : {}) });
        done(parent, t('draw.status.added', { view: t('draw.name.breakout', { view: viewName(parent) }) }));
        return;
      }
      if (pts.list.length < 4) { status(t('draw.err.step_needed'), true); return; }
      if (pts.list.length % 2) { status(t('draw.err.leg_needed'), true); return; }
      const line = pts.list.map((q) => [...q]);
      // the first leg runs left to right, or bottom to top, as a straight section's does
      if (line[0][0] > line[1][0] + 1e-9 || (Math.abs(line[0][0] - line[1][0]) <= 1e-9 && line[0][1] > line[1][1])) line.reverse();
      if (!steppedOk(line)) { st().pts = null; status(t('draw.err.leg_back'), true); composeShow(); return; }
      let made = null;
      const sheet = sheetNow();
      commitDrawing(t('draw.undo.add_section'), (dd) => { made = M.addView(dd, { type: 'section', of: parent, line }, sheet); }, { refetch: true });
      done(made, t('draw.status.added', { view: viewName(made) }));
    } catch (e) { st().pts = null; status(e.message); composeShow(); }
  }

  /** The face selected on the part when the drawing was opened (st().face) as an auxiliary view. */
  function addFaceView() {
    const face = st().face;
    st().face = null;
    if (!face.flat) { status(t('draw.err.face_curved'), true); return; }
    if (!face.ref) { status(t('draw.err.face_none'), true); return; }
    let made = null;
    const sheet = sheetNow();
    try { commitDrawing(t('draw.undo.add_aux'), (dd) => { made = M.addView(dd, { type: 'aux', face: face.ref }, sheet); }, { refetch: true }); } catch (e) { status(e.message); return; }
    done(made, t('draw.status.added', { view: viewName(made) }));
  }

  /** While a stepped line or an outline is being drawn: the Smooth tick and a button that finishes. */
  function toolPanel() {
    const tool = st()?.tool;
    if (!MANY.includes(tool)) return null;
    const kids = [];
    if (tool === 'breakpoly') {
      const sm = check(t('draw.panel.smooth'), !!st().smooth, (on) => { st().smooth = on; });
      sm.dataset.draw = 'smooth';
      kids.push(sm, el('p', { className: 'pc-note' }, t('draw.panel.smooth_note')));
    }
    kids.push(el('div', { className: 'pc-actions' }, named('tool-finish', btn(t(tool === 'breakpoly' ? 'draw.panel.close_outline' : 'draw.panel.finish_line'), () => finishTool(tool), 'pc-btn btn-plot btn-xs-cc is-primary'))));
    return block(t(tool === 'breakpoly' ? 'draw.menu.breakpoly' : 'draw.menu.ssection'), ...kids);
  }

  /** A sheet point as view coordinates of the view whose line or outline is being drawn, or null. */
  function hitOn(x, y) {
    const pts = st()?.pts, m = pts && MANY.includes(pts.tool) && pts.tool === st().tool ? st().sheet?.maps?.[pts.view] : null;
    if (!m) return null;
    const raw = m.fromSheet(x, y).map((v) => +v.toFixed(4));
    return { view: pts.view, kind: m.kind, at: raw, raw };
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
    // MW.385: the standard and the line group, one place
    rows.push(el('p', { className: 'pc-note' }, el('b', {}, t('draw.settings.head'))));
    rows.push(field(t('draw.settings.standard'), named('standard', selectInput([['iso', t('draw.settings.iso')], ['asme', t('draw.settings.asme')]], d.standard || 'iso', (v) => commitDrawing(t('draw.settings.undo'), (dd) => { if (v === 'asme') dd.standard = v; else delete dd.standard; })))));
    rows.push(field(t('draw.settings.line_group'), named('line-group', selectInput([['', t('draw.settings.line_group_now')], ...M.LINE_GROUPS.map((g) => [String(g), t('draw.settings.line_group_pair', { thick: g, thin: LINE_GROUP_THIN[g] })])], d.lineGroup ? String(d.lineGroup) : '', (v) => commitDrawing(t('draw.settings.undo'), (dd) => { if (v) dd.lineGroup = Number(v); else delete dd.lineGroup; })))));
    rows.push(field(t('draw.settings.font'), named('font', selectInput(FONT_KEYS.map((k) => [k, t('draw.settings.font_' + k)]), d.font || 'sans', (v) => commitDrawing(t('draw.settings.undo'), (dd) => { if (v !== 'sans') dd.font = v; else delete dd.font; })))));
    rows.push(field(t('draw.settings.language'), named('language', selectInput([['', t('draw.settings.language_app')], ...DRAWING_LANGS.map((c) => [c, langName(c)])], d.language || '', async (v) => {
      if (v) await loadWords(v);   // the words are read first, so the sheet is composed once in them
      commitDrawing(t('draw.settings.undo'), (dd) => { if (v) dd.language = v; else delete dd.language; });
    }))));
    rows.push(named('use-default', btn(t('draw.settings.use_default'), () => { saveDefaults(d); status(t('draw.settings.default_saved')); }, 'pc-btn btn-line btn-xs-cc')));
    rows.push(el('p', { className: 'pc-note' }, t('draw.settings.note')));
    // MW.161: tangent edges in every view of the drawing (a view can say otherwise, in its own panel)
    if (!ctx.asm) {
      rows.push(field(t('draw.tangent.label'), named('tangent', selectInput([['', t('draw.tangent.off')], ['thin', t('draw.tangent.thin')], ['on', t('draw.tangent.on')]], d.tangent && d.tangent !== 'off' ? d.tangent : '', (v) => commitDrawing(t('draw.tangent.undo'), (dd) => { if (v) dd.tangent = v; else delete dd.tangent; })))));
      if (d.tangent && st()?.data && !st().data.tangents) rows.push(tangentNone());
    }
    // MW.256: the unit of every sheet of this drawing (part drawings; an assembly drawing stays in millimeters)
    const U = d.units || null, choice = DU.choiceOf(U);
    const setUnits = (c, step, dual) => commitDrawing(t('draw.units.undo'), (dd) => { const u = DU.plain(DU.unitsFor(c, step, dual)); if (u) dd.units = u; else delete dd.units; });
    if (!ctx.asm) {
      rows.push(field(t('draw.units.label'), named('units', selectInput(DU.CHOICES.map((k) => [k, t('draw.units.choice.' + k)]), choice, (v) => setUnits(v, U?.step || 16, !!U?.dual)))));
      if (U?.style === 'fraction') rows.push(field(t('draw.units.step'), named('units-step', selectInput(DU.FRACTION_STEPS.map((n) => [String(n), t('draw.units.step_of', { n })]), String(U.step), (v) => setUnits(choice, Number(v), !!U.dual)))));
      const dual = check(t('draw.units.dual'), !!U?.dual, (v) => setUnits(choice, U?.step || 16, v));
      dual.dataset.units = 'dual';
      rows.push(dual);
      if (DU.plain(U)) rows.push(el('p', { className: 'pc-note', style: 'grid-column:1 / -1', dataset: { unitsNote: '1' } }, t('draw.units.sheet_note')));
    }
    if (id !== 's1') rows.push(field(t('draw.panel.sheet_name'), named('sheet-name', h.textInput(s.name, (v) => set(t('draw.undo.sheet_name'), { name: v }), { max: 40, placeholder: t('draw.sheet.n', { n: i + 1 }) }))));
    const actions = el('div', { className: 'pc-actions' }, named('sheet-add', btn(t('draw.panel.add_sheet'), () => addSheet(), 'pc-btn btn-line btn-xs-cc')),
      id !== 's1' ? named('sheet-delete', btn(t('draw.panel.delete_sheet'), () => {
        let moved = 0;
        commitDrawing(t('draw.undo.delete_sheet'), (dd) => { moved = M.removeSheet(dd, id); });
        showSheet('s1');
        status(t('draw.status.sheet_deleted', { n: moved }));
      }, 'pc-btn btn-line btn-danger btn-xs-cc is-danger')) : null);
    return el('div', { dataset: { drawSheets: String(sheets.length) } }, grid(...rows), actions);
  }

  const tangentNone = () => el('p', { className: 'pc-note', style: 'grid-column:1 / -1', dataset: { tangentNone: '1' } }, t('draw.tangent.none'));   // MW.161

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
    if ((v?.type === 'section' && v.line) || (v?.type === 'aux' && !v.face)) {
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
    // MW.161: tangent edges in this view (a flat pattern has none of its own to ask about)
    if (!ctx.asm && v?.type !== 'flat') {
      rows.push(field(t('draw.tangent.label'), named('view-tangent', selectInput([['', t('draw.tangent.sheet')], ['off', t('draw.tangent.off')], ['thin', t('draw.tangent.thin')], ['on', t('draw.tangent.on')]], lay.tangent || '', (x) => change(t('draw.tangent.undo'), (dd) => M.setLayout(dd, id, { tangent: x || null }))))));
      if (st().data && !st().data.tangents) rows.push(tangentNone());
    }
    // 0.14 MW.248: the part's reference bodies in this view, as phantom lines
    if (!ctx.asm && st().data?.references && st().data.views[id]?.reference) {
      const box = check(t('refbody.drawing.show'), !!lay.reference, (on) => change(t('refbody.drawing.undo'), (dd) => M.setLayout(dd, id, { reference: on || null })));
      box.dataset.viewReference = id;
      rows.push(el('div', { style: 'grid-column:1 / -1' }, box));
    }
    // 0.14 MW.396: other saved states of the assembly, over this view in phantom lines
    if (ctx.asm && st().data?.views[id]?.stateable) {
      const list = ctx.asm.asm?.states || [];
      const wrap = el('div', { style: 'grid-column:1 / -1', 'data-view-states': id }, el('div', { className: 'pc-note' }, t('mw396.label')));
      if (!list.length) wrap.append(el('div', { className: 'pc-note' }, t('mw396.none')));
      for (const s of list) {
        const on = (lay.states || []).includes(s.id);
        const box = check(s.name, on, (v) => change(t('mw396.undo'), (dd) => { const cur = (M.layoutOf(dd, id).states || []).filter((q) => q !== s.id); M.setLayout(dd, id, { states: v ? [...cur, s.id] : (cur.length ? cur : null) }); }, true));
        box.dataset.viewState = s.id;
        wrap.append(box);
      }
      rows.push(wrap);
    }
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
        if (b.shape) return windowBlock(b, change);   // MW.193
        return el('div', { dataset: { drawBreakout: b.id } }, grid(
          field(t('draw.panel.breakout_x'), named('breakout-x', numInput(b.at[0], (x) => setB(t('draw.undo.edit_breakout'), 'at', [x, b.at[1]])))),
          field(t('draw.panel.breakout_y'), named('breakout-y', numInput(b.at[1], (x) => setB(t('draw.undo.edit_breakout'), 'at', [b.at[0], x])))),
          field(t('app.drawing.detail_radius'), named('breakout-r', numInput(b.r, (x) => setB(t('draw.undo.edit_breakout'), 'r', x), { min: 0.001 }))),
          field(depthLabel(b), named('breakout-depth', numInput(b.depth ?? st().data?.breakouts?.[b.id]?.depth ?? 0, (x) => setB(t('draw.undo.edit_breakout'), 'depth', x))))),
        removeX('breakout-remove', t('draw.panel.remove_breakout'), () => change(t('draw.undo.remove_breakout'), (dd) => M.removeBreakout(dd, b.id), true)));
      })));
    }
    // 0.14 MW.405: the datum flags and tolerance frames on the part, onto this view as ordinary drawing symbols
    if (!ctx.asm && v?.type !== 'flat' && !isDetail && ctx.part?.annotations?.length) {
      out.push(el('div', { className: 'pc-block pc-actions' }, named('view-annotations', btn(t('ui.annot.to_drawing'), () => addPartAnnotations(id), 'pc-btn btn-line btn-xs-cc')), el('p', { className: 'pc-note' }, t('ui.annot.to_drawing.hint'))));
    }
    out.push(el('p', { className: 'pc-note' }, t('draw.panel.drag_note')));
    out.push(el('div', { className: 'pc-block pc-actions' }, named('view-delete', btn(t('app.btn.delete'), () => deleteView(id), 'pc-btn btn-line btn-danger btn-xs-cc is-danger')), named('view-done', btn(t('app.btn.done'), () => selectView(null)))));
    return out;
  }

  /** 0.14 MW.405: Add annotations: each datum flag and frame of the part whose face shows in this view becomes a drawing symbol (one undo step). */
  function addPartAnnotations(id) {
    const d = drawingOf(), basis = basisOf(d, id), data = st().data?.views?.[id];
    if (!basis || !ctx.regen?.faces) { status(t('app.drawing.build_first')); return; }
    const box = data?.box, size = box ? Math.max(box.u1 - box.u0, box.v1 - box.v0) : 100;
    const res = forDrawingView(ctx.part, ctx.regen, { id, basis, visible: data?.visible, size }, d.notes);
    const dr = dimsForView(ctx.part, topoTables(ctx.regen), { id, basis }, d);   // MW.456: dimensions and ordinate series whose plane faces this view
    const skipped = res.skipped + dr.skipped;
    const wrongTxt = res.wrong ? ' ' + t('ui.annot.to_drawing.wrong', { n: res.wrong }) : '';   // MW.478
    if (!res.add.length && !dr.dims.length && !dr.ords.length) { status(t('ui.annot.to_drawing.done', { added: 0, skipped }) + wrongTxt); return; }
    commitDrawing(t('ui.annot.to_drawing.undo'), (dd) => {
      for (const it of dr.dims) { try { DD.addDim(dd, it.def); } catch (e) { status(e.message); } }
      for (const it of dr.ords) { try { const oid = DD.addOrdinate(dd, it.def); DD.ordById(dd, oid).src = it.src; } catch (e) { status(e.message); } }
      dd.notes = dd.notes || [];
      const used = new Set(dd.notes.map((n) => n.id));
      res.add.forEach((it, k) => {
        let n = 1; while (used.has('g' + n)) n++;
        used.add('g' + n);
        const note = G.newAnnotation(it.kind, { ...it.props, id: 'g' + n, view: id, off: [12, 10 + 8 * k] });
        note.src = it.src;
        dd.notes.push(note);
      });
    });
    status((dr.dims.length || dr.ords.length ? t('ui.annot.to_drawing.dims', { added: res.add.length, dims: dr.dims.length, series: dr.ords.length, skipped }) : t('ui.annot.to_drawing.done', { added: res.add.length, skipped })) + wrongTxt);
  }

  /** MW.193: a rectangle or outline window: where its middle is, its size or Smooth, and the depth. */
  /** MW.615: on a section view the depth is below its cutting plane, elsewhere it is the place cut down to. */
  const depthLabel = (b) => t(b.of === 'section' || M.addedView(drawingOf(), b.of)?.type === 'section' ? 'draw.panel.depth_cut' : 'draw.panel.depth');
  function windowBlock(b, change) {
    const reshape = (fn) => {
      const q = JSON.parse(JSON.stringify(b));
      fn(q);
      try { M.setWindow(q); } catch (e) { status(e.message); renderProps(); return; }
      change(t('draw.undo.edit_breakout'), (dd) => { const i = dd.breakouts.findIndex((z) => z.id === b.id); if (i >= 0) dd.breakouts[i] = q; }, true);
    };
    const w = windowRound(b);
    const move = (k, x) => reshape((q) => { q.pts = q.pts.map((p) => { const out = [...p]; out[k] = r3(out[k] + x - w.at[k]); return out; }); });
    const resize = (k, x) => reshape((q) => { q.pts = [[0, 1].map((i) => r3(w.at[i] - (i === k ? x : w.size[i]) / 2)), [0, 1].map((i) => r3(w.at[i] + (i === k ? x : w.size[i]) / 2))]; });
    const rows = [
      field(t('draw.panel.breakout_x'), named('breakout-x', numInput(w.at[0], (x) => move(0, x)))),
      field(t('draw.panel.breakout_y'), named('breakout-y', numInput(w.at[1], (x) => move(1, x)))),
    ];
    if (b.shape === 'rect') rows.push(field(t('draw.panel.window_w'), named('breakout-w', numInput(w.size[0], (x) => resize(0, x), { min: 0.01 }))), field(t('draw.panel.window_h'), named('breakout-h', numInput(w.size[1], (x) => resize(1, x), { min: 0.01 }))));
    rows.push(field(depthLabel(b), named('breakout-depth', numInput(b.depth ?? st().data?.breakouts?.[b.id]?.depth ?? 0, (x) => reshape((q) => { q.depth = x; })))));
    if (b.shape === 'outline') {
      const sm = check(t('draw.panel.smooth'), !!b.smooth, (on) => reshape((q) => { if (on) q.smooth = true; else delete q.smooth; }));
      sm.dataset.draw = 'breakout-smooth';
      rows.push(sm);
    }
    return el('div', { dataset: { drawBreakout: b.id, shape: b.shape } }, grid(...rows), b.shape === 'outline' ? el('p', { className: 'pc-note' }, t('draw.panel.smooth_note')) : null,
      removeX('breakout-remove', t('draw.panel.remove_breakout'), () => change(t('draw.undo.remove_breakout'), (dd) => M.removeBreakout(dd, b.id), true)));
  }

  /** The flat pattern, from the same call the sheet metal panel's Lay flat uses, when the drawing asks for it. */
  async function withFlat(d, data) {
    if (!(d.views || []).some((v) => v.type === 'flat')) return data;
    try { data.flat = await h.flatPattern(); } catch (e) { data.flat = null; data.flatError = e && e.message ? e.message : String(e); }
    return data;
  }

  /** Arrow keys and Delete on a selected view (input-ui.js). → true when handled. */
  function key(e) {
    const tool = st()?.tool;
    if (MANY.includes(tool)) {   // MW.193
      if (e.key === 'Enter') { finishTool(tool); return true; }
      if (e.key === 'Backspace' && st().pts) { st().pts.list.pop(); st().pts.raw.pop(); if (!st().pts.list.length) st().pts = null; composeShow(); return true; }
    }
    const id = st()?.view;
    if (!id || st().sel) return false;
    if (e.key === 'Escape' && !st().tool) { selectView(null); return true; }
    if (e.key === 'Delete' || e.key === 'Backspace') { deleteView(id); return true; }
    if (!e.shiftKey && e.key.startsWith('Arrow')) { move(id, e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0); return true; }
    return false;
  }

  const sheetsForPdf = (data, opts) => composeSheets(data, opts);
  return { addFaceView, toolPanel, finishTool, hitOn, sheetNow, viewName, withDrag, selectView, viewUnder, viewDragStart, viewDragMove, viewDrop, startTool, click, addStandard, addFlat, addSheet, showSheet, deleteView, sheetPanel, viewsPanel, viewPanel, sheetMessages, withFlat, key, sheetsForPdf };
}
