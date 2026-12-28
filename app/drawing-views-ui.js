/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-views-ui.js (0.12 ORS4.12): the drawing sheet's tools and panels for sheets and views: sections (straight and
 * aligned), details, auxiliary views, broken-out sections, breaks, the flat pattern, standard views, moving and lining up
 * views, several sheets, first angle and upright paper. The model is drawing-model.js; every change here is one undo step
 * through commitDrawing. mountDrawingViews(h) is called once by drawing-export-ui.js with what it already has.
 */
import { sheetEndRows } from './drawing-ends-ui.js';   // MW.1725
import { words as tw } from './drive-sizes.js';   // MW.1580: English here until the language files hold the keys
import * as DU from './drawing-units.js';   // MW.256
import * as M from './drawing-model.js';
import { duplicateSheet } from './drawing-sheet-copy.js';   // MW.737
import { listViews, findView } from './named-views.js';   // MW.737: saved views as view orientations
const FONT_KEYS = M.FONT_KEYS;
import { viewHide, composeSheets, sheetLabel, scaleLabel, LINE_GROUP_THIN, SCALES_ALL as SCALES } from './drawing.js';
import { wrongSideViews, backPlace } from './drawing-view-side.js';   // MW.897
import { sectionSight, basisOf, turnFrame, frameFromCamera, followSaved, PROJ_SIDES } from './drawing-views.js';
import { exportBodies, bodyLabel } from './bodies.js';   // MW.1272
import * as G from './gdt.js';   // 0.14 MW.405
import { forDrawingView } from './part-annotations.js';
import { forDrawingView as dimsForView } from './part-dimensions.js';   // 0.14 MW.456
import { tables as topoTables } from './topo-refs.js';
import * as DD from './drawing-dims.js';
import { snapStep, steppedOk, outlinePoly, windowRound, MAX_STEP_POINTS, MAX_OUTLINE_POINTS } from './drawing-shapes2d.js';   // 0.14 MW.193
import { SHEET_KEYS, SHEET_AUTO, DETAIL_SCALES } from './part.js';
import { customDims, customKey, CUSTOM_MIN, CUSTOM_MAX } from './drawing-papers.js';   // MW.654
import { t } from './i18n.js';
import { ww } from './weld-std-words.js';   // MW.1605
import { DRAWING_LANGS, loadWords, langName, saveDefaults, readDefaults } from './drawing-lang.js';   // MW.385
import { el } from './ui-util.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const CLICKS = { section: 2, rsection: 2, vsection: 2, asection: 3, ssection: Infinity, break: 2, breakout: 1, breakrect: 2, breakpoly: Infinity, aux: 1, detail: 1 };   // detail: sheet 1's first one is kept by the caller
export const VIEW_TOOLS = ['section', 'rsection', 'vsection', 'asection', 'ssection', 'aux', 'breakout', 'breakrect', 'breakpoly', 'break', 'detail'];
const MANY = ['ssection', 'breakpoly'];   // MW.193: as many clicks as the person wants, then Enter
const OPENS = ['breakout', 'breakrect', 'breakpoly'];
const CROSS = { rsection: 'removed', vsection: 'revolved' };   // MW.752: tools that show the cut shape alone

export function mountDrawingViews(h) {
  const { ctx, drawingOf, commitDrawing, composeShow, status, keepFocus, renderProps, updateTools, field, numInput, selectInput, check, btn, msg } = h;
  const st = () => ctx.drawingState;

  const sheetNow = (d = drawingOf()) => (M.sheetsOf(d).some((s) => s.id === st()?.sheetId) ? st().sheetId : 's1');

  /** A view's name in words, as the sheet labels it: the person's own (MW.829) or, with `auto`, the automatic one. */
  function viewName(id, d = drawingOf(), auto = false) {
    const own = !auto && !ctx.asm && M.viewNameOf(d, id);
    if (own) return own;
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
    if (v.cross) return t('mw752.name.' + v.cross, { l: v.letter });   // MW.752
    if (v.type === 'proj') return t('mw674.name.proj', { view: viewName(v.of, d), side: t('mw674.side.' + v.side) });   // MW.674
    return t('draw.label.' + v.type, { l: v.letter });
  }

  // ------------------------------------------------ MW.829: a name of the person's own for a view (empty = automatic)
  function rename(id, text, pastedLines = false) {
    const { name, cut, lines } = M.cleanViewName(text);
    if (name !== M.viewNameOf(drawingOf(), id)) commitDrawing(t('mw829.undo.rename'), (dd) => M.setViewName(dd, id, name));
    else keepFocus(() => renderProps());
    const said = [cut ? t('mw829.status.cut', { n: M.VIEW_NAME_MAX }) : '', lines || pastedLines ? t('mw829.status.lines') : ''].filter(Boolean);
    status(said.length ? said.join(' ') : t(name ? 'mw829.status.named' : 'mw829.status.automatic', { view: viewName(id) }), said.length > 0);
  }
  /** A one-line box for the name of view `id`; take(text, pastedLines) when the person is done with it. No maxLength: a long name is cut in words, not silently. */
  function nameBox(id, d, take) {
    let pasted = false;
    const i = h.textInput(M.viewNameOf(d, id), (v) => take(v, pasted), { max: 100000, placeholder: viewName(id, d, true), attrs: { autocomplete: 'off', 'aria-label': t('mw829.name') } });
    i.removeAttribute('maxlength');
    i.addEventListener('paste', (e) => { if (/[\r\n]/.test((e.clipboardData?.getData('text') || '').trim())) pasted = true; });
    return i;
  }
  function renameRow(k, d) {
    let over = false;
    const finish = (keep, pasted) => {
      if (over) return;
      over = true; st().renaming = null;
      if (keep) rename(k, box.value, pasted); else keepFocus(() => renderProps());
    };
    let lines = false;
    const box = nameBox(k, d, (v, pasted) => { lines = lines || pasted; });
    box.classList.add('grow');
    box.dataset.viewRenameBox = k;
    box.addEventListener('paste', (e) => { if (/[\r\n]/.test((e.clipboardData?.getData('text') || '').trim())) lines = true; });
    box.addEventListener('keydown', (e) => {
      e.stopPropagation();   // the box's keys are its own: Delete, arrows and Undo do not reach the sheet
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); finish(e.key === 'Enter', lines); }
    });
    box.addEventListener('blur', () => setTimeout(() => { if (box.isConnected) finish(true, lines); }, 0));
    setTimeout(() => { if (box.isConnected && !over) { box.focus({ preventScroll: true }); box.select(); } }, 0);
    return el('li', { dataset: { viewRow: k } }, box);
  }
  const startRename = (k) => { st().renaming = k; renderProps(); };
  /** A row of the sheet's view list: the name (double click renames), Rename and Select. */
  function viewRow(k, d) {
    const n = hiddenCount(k, d), count = n ? el('span', { className: 'pc-muted', dataset: { viewHiddenCount: k } }, tw('mw1580.row_hidden', '{n} hidden', { n })) : null;   // MW.1580
    if (ctx.asm) return el('li', { dataset: { viewRow: k } }, el('span', { className: 'grow' }, viewName(k, d)), count, btn(t('app.btn.select'), () => selectView(k), 'pc-linkbtn'));
    if (st().renaming === k) return renameRow(k, d);
    const word = el('span', { className: 'grow' }, viewName(k, d));
    word.addEventListener('dblclick', () => startRename(k));
    const again = btn(t('mw829.rename'), () => startRename(k), 'pc-linkbtn');
    again.dataset.viewRename = k;
    return el('li', { dataset: { viewRow: k } }, word, count, again, btn(t('app.btn.select'), () => selectView(k), 'pc-linkbtn'));
  }

  const sheetName = (s, i) => (s.name ? s.name : t('draw.sheet.n', { n: i + 1 }));

  // ------------------------------------------------ composing (with a view being dragged), and every sheet for the PDF
  /** The drawing as it would be with every view of the shown sheet held where it is and view `id` moved by (dx, dy). */
  function pinned(d, sheet, id, dx, dy) {
    const out = JSON.parse(JSON.stringify(d));
    for (const m of Object.values(sheet.maps)) {
      if (isRevolved(m.id, out)) continue;
      const moved = m.id === id;
      // a view that could not be put in line (no room) is left free, so holding it does not make it jump into line
      const loose = !m.lined && !!M.defaultAlign(out, m.id) && !M.layoutOf(out, m.id).align;
      M.setLayout(out, m.id, { at: [r3(m.x + m.w / 2 + (moved ? dx : 0)), r3(m.y + m.h / 2 + (moved ? dy : 0))], ...(loose ? { free: true } : {}) });
    }
    return out;
  }
  const withDrag = (d) => {
    const g = st()?.viewDrag, q = st()?.gripDrag;
    if (q) {   // MW.661: a grip being dragged shows its region as it would be, crossing or not; the drop refuses a bad one
      const out = JSON.parse(JSON.stringify(d)), def = defOf(out, q.id);
      if (def) { Object.assign(def, regrip(def, q.k, q.dx, q.dy, q.m)); if (def.shape) { const w = windowRound(def); def.at = w.at; def.r = w.r || 0.001; } }
      return out;
    }
    return g ? pinned(d, g.sheet, g.id, g.dx, g.dy) : d;
  };

  function move(id, dx, dy, sheet = st().sheet) {
    if (!sheet?.maps?.[id]) return;
    if (isRevolved(id)) { status(t('mw752.status.sits')); return; }
    commitDrawing(t('draw.undo.move_view'), (d) => { Object.assign(d, pinned(d, sheet, id, dx, dy)); });
  }

  const selectView = (id) => { if (!st()) return; st().renaming = null; st().view = id; st().sel = null; st().tool = null; st().pts = null; composeShow(); updateTools(); renderProps(); };
  /** What a press at a sheet point takes hold of: a view (the smallest outline round the point), or null. */
  function viewUnder(x, y) {
    const boxes = (st()?.sheet?.viewBoxes || []).filter((b) => x >= b.box[0] - 2 && x <= b.box[2] + 2 && y >= b.box[1] - 2 && y <= b.box[3] + 2);
    return boxes.sort((a, b) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]))[0]?.id || null;
  }
  const isRevolved = (id, d = drawingOf()) => M.addedView(d, id)?.cross === 'revolved';   // MW.752: it sits on its cut
  const viewDragStart = (id) => { st().view = id; st().sel = null; if (isRevolved(id)) status(t('mw752.status.sits')); else st().viewDrag = { id, dx: 0, dy: 0, sheet: st().sheet }; composeShow(); renderProps(); };
  /** MW.737: with the snap grid on, a dragged view's middle goes from grid line to grid line. */
  function snapView(sheet, id, dx, dy) {
    const m = sheet?.maps?.[id];
    return m ? M.snapMove([m.x + m.w / 2, m.y + m.h / 2], dx, dy, M.gridStep(drawingOf())) : [dx, dy];
  }
  function viewDragMove(id, dx0, dy0) {
    const g = st()?.viewDrag; if (!g) return;
    const [dx, dy] = dx0 || dy0 ? snapView(g.sheet, id, dx0, dy0) : [0, 0];
    Object.assign(g, { dx, dy }); composeShow();
  }
  function viewDrop(id, dx, dy) {
    const g = st()?.viewDrag; if (!g) return;
    st().viewDrag = null;
    const [sx, sy] = snapView(g.sheet, id, dx, dy);
    if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) { composeShow(); return; }
    move(id, sx, sy, g.sheet);
    status(t('draw.status.moved', { view: viewName(id) }));
  }

  // ------------------------------------------------ MW.897: a view on the wrong side of the view it was taken from
  const sideWords = (f, d) => t(`mw897.${f.angle}.${f.from}`, { view: viewName(f.parent, d) });
  function putBack(id) {
    const sheet = st()?.sheet, d = drawingOf();
    const f = sheet && wrongSideViews(d, sheet).find((q) => q.view === id);
    const place = f && backPlace(d, sheet, f);
    if (!place) return;
    commitDrawing(t('mw897.undo'), (dd) => {
      const out = pinned(dd, sheet, id, 0, 0);
      const [dx, dy] = place.move;
      for (const k of place.views) {
        const m = sheet.maps[k];
        M.setLayout(out, k, { at: [r3(m.x + m.w / 2 + dx), r3(m.y + m.h / 2 + dy)] });
      }
      M.setLayout(out, id, { align: place.align, free: null });
      Object.assign(dd, out);
    });
    status(t('mw897.status.back', { view: viewName(id) }));
  }

  // ------------------------------------------------ tools: points clicked on a view
  const startTool = (tool) => { st().pts = null; if (tool === 'detail') { status(detailWords(), true); return; } status(t('draw.click.' + tool) + (tool === 'aux' && !ctx.asm ? ' ' + t('draw.click.aux_face') : ''), true); };

  function parentOk(id, d) {
    const v = M.addedView(d, id);
    if (v?.cross) return false;   // MW.752: nothing more is made from a cut shape
    return !(id === 'iso' || id === 'detail' || (v && (v.type === 'flat' || v.type === 'detail' || (v.type === 'standard' && v.std === 'iso'))));
  }
  const done = (id, words) => { st().tool = null; st().pts = null; st().view = id; updateTools(); status(words); composeShow(); renderProps(); };

  /** A click while a view tool is on. hit = { view, at (snapped to a drawn line), raw }. → true when this module took it. */
  function click(tool, hit) {
    const d = drawingOf();
    // sheet 1's first round detail is kept by the caller
    if (!(tool in CLICKS) || (tool === 'detail' && detailShape() === 'circle' && !st().redraw && !d.detail && !M.addedView(d, hit?.view))) return false;
    // MW.615: a broken-out section may also be opened on a section view (its depth is then measured from the cutting plane)
    // MW.752: a removed section is a view of its own, so it may still be enlarged or broken
    if (!parentOk(hit.view, d) && !(M.addedView(d, hit.view)?.cross === 'removed' && (tool === 'detail' || tool === 'break'))) { status(t('draw.err.not_from', { view: viewName(hit.view) })); return true; }
    if (tool === 'detail') return clickDetail(hit);
    if (MANY.includes(tool)) return clickMany(tool, hit);
    const pts = st().pts && st().pts.view === hit.view ? st().pts : { view: hit.view, list: [] };
    const p = [r3(hit.raw[0]), r3(hit.raw[1])];
    if (CROSS[tool]) pts.tool = tool;   // MW.752: the far end of the line may be anywhere past the part (hitOn)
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
      if (tool === 'section' || tool === 'asection' || CROSS[tool]) {
        const line = pts.list;
        // a level line runs left to right and an upright one bottom to top, so the arrows start the same way every time
        if (line.length === 2 && (line[0][0] > line[1][0] + 1e-9 || (Math.abs(line[0][0] - line[1][0]) <= 1e-9 && line[0][1] > line[1][1]))) line.reverse();
        if (line.length === 3) {
          const a = [line[1][0] - line[0][0], line[1][1] - line[0][1]], b = [line[2][0] - line[1][0], line[2][1] - line[1][1]];
          if (a[0] * b[0] + a[1] * b[1] <= 1e-9) { st().pts = null; status(t('draw.err.bend')); return true; }
        }
        commitDrawing(t('draw.undo.add_section'), (dd) => { made = M.addView(dd, { type: 'section', of: parent, line, ...(CROSS[tool] ? { cross: CROSS[tool] } : {}) }, sheet); }, { refetch: true });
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
      } else {
        const [a, b] = pts.list;
        const axis = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 'u' : 'v', i = axis === 'u' ? 0 : 1;
        const probe = JSON.parse(JSON.stringify(d));
        M.addBreak(probe, { of: parent, axis, from: a[i], to: b[i] });   // refused here, before an undo step is made
        commitDrawing(t('draw.undo.add_break'), (dd) => { M.addBreak(dd, { of: parent, axis, from: a[i], to: b[i] }); });
        made = parent;
      }
      done(made, t('draw.status.added', { view: tool === 'break' ? t('draw.name.break') : OPENS.includes(tool) ? t('draw.name.breakout', { view: viewName(parent) }) : viewName(made) }));
    } catch (e) { st().pts = null; status(e.message); }
    return true;
  }

  // ------------------------------------------------ MW.661: the region of a detail view (circle, rectangle, outline) and its grips
  const detailShape = () => st()?.detailShape || 'circle';
  /** Tools that take as many clicks as the person wants. */
  const isMany = (tool) => MANY.includes(tool) || (tool === 'detail' && detailShape() === 'outline');
  const detailWords = () => t({ circle: 'app.drawing.click_detail', rect: 'mw661.click.rect', outline: 'mw661.click.outline' }[detailShape()]);
  const defOf = (d, id) => (id === 'detail' ? d.detail : M.addedView(d, id)?.type === 'detail' ? M.addedView(d, id) : null);

  function clickDetail(hit) {
    if (st().redraw && hit.view !== defOf(drawingOf(), st().redraw)?.of) { status(t('mw661.err.same_view'), true); return true; }
    const shape = detailShape();
    if (shape === 'outline') return clickMany('detail', hit);
    const parent = hit.view;
    try {
      if (shape === 'rect') {
        const p = [r3(hit.raw[0]), r3(hit.raw[1])];
        const pts = st().pts && st().pts.view === parent && st().pts.tool === 'detail' ? st().pts : null;
        if (!pts) { st().pts = { view: parent, tool: 'detail', list: [p] }; status(t('mw661.click.rect_2'), true); composeShow(); return true; }
        makeDetail(parent, { shape: 'rect', pts: [pts.list[0], p] });
      } else {
        const box = st().sheet.maps[parent].box;
        makeDetail(parent, { at: [r3(hit.at[0]), r3(hit.at[1])], r: r3(Math.max(box.u1 - box.u0, box.v1 - box.v0) / 8) });
      }
    } catch (e) { st().pts = null; status(e.message); composeShow(); }
    return true;
  }

  /** A new detail view of `parent`, or the region of the one being drawn again. A crossing or empty region throws first. */
  function makeDetail(parent, region) {
    const d = drawingOf(), redraw = st().redraw, def = {};
    M.reshapeDetail(def, region);
    let made = redraw;
    const sheet = sheetNow(d);
    if (redraw) commitDrawing(t('mw661.undo.region'), (dd) => { const q = defOf(dd, redraw); if (q) M.reshapeDetail(q, region); });
    else if (!d.detail && !M.addedView(d, parent)) { commitDrawing(t('app.undo.detail_view'), (dd) => { dd.detail = { of: parent, ...def, scale: 2 }; M.setHideBodies(dd, 'detail', M.ownHidden(dd, parent)); }); made = 'detail'; }
    else commitDrawing(t('app.undo.detail_view'), (dd) => { made = M.addView(dd, { type: 'detail', of: parent, ...def, scale: 2 }, sheet); });
    st().redraw = null;
    done(made, t(redraw ? 'mw661.status.reshaped' : 'draw.status.added', { view: viewName(made) }));
  }

  /** Draw the region of detail `id` again as a rectangle or an outline; the old one stays until the new one is closed. */
  function startRedraw(id, shape) {
    const def = defOf(drawingOf(), id);
    if (!def) return;
    if (!st().sheet?.maps?.[def.of]) { status(t('mw661.err.other_sheet', { view: viewName(def.of) })); renderProps(); return; }
    Object.assign(st(), { detailShape: shape, redraw: id, tool: 'detail', pts: null, view: null, sel: null });
    composeShow(); updateTools(); renderProps();
    status(detailWords(), true);
    ctx.sheetView.svg.focus({ preventScroll: true });
  }

  /** The panel rows of a detail view: region, border, size and scale. */
  function detailRows(id, def) {
    const shape = def.shape || 'circle';
    const edit = (label, fn) => commitDrawing(label, (dd) => { const q = defOf(dd, id); if (q) fn(q); });
    const rows = [
      field(t('mw661.panel.region'), named('detail-shape', selectInput(['circle', 'rect', 'outline'].map((k) => [k, t('mw661.region.' + k)]), shape, (v) => {
        if (v === 'circle') { st().detailShape = 'circle'; edit(t('mw661.undo.region'), (q) => M.reshapeDetail(q, { shape: 'circle' })); } else startRedraw(id, v);
      }))),
      field(t('mw661.panel.border'), named('detail-border', selectInput([['', t('mw661.border.shape')], ...(def.shape ? [['circle', t('mw661.border.circle')]] : []), ['none', t('mw661.border.none')]], def.border || '', (v) => edit(t('mw661.undo.border'), (q) => { if (v) q.border = v; else delete q.border; })))),
    ];
    if (shape === 'circle') rows.push(field(t('app.drawing.detail_radius'), named('detail-r', numInput(def.r, (x) => edit(t('app.undo.detail_size'), (q) => { q.r = x; }), { min: 0.001 }))));
    else if (shape === 'rect') {
      const w = windowRound(def);
      const resize = (k, x) => {
        const region = { shape: 'rect', pts: [[0, 1].map((i) => r3(w.at[i] - (i === k ? x : w.size[i]) / 2)), [0, 1].map((i) => r3(w.at[i] + (i === k ? x : w.size[i]) / 2))] };
        try { M.reshapeDetail({}, region); } catch (e) { status(e.message); renderProps(); return; }
        edit(t('app.undo.detail_size'), (q) => M.reshapeDetail(q, region));
      };
      rows.push(field(t('draw.panel.window_w'), named('detail-w', numInput(w.size[0], (x) => resize(0, x), { min: 0.01 }))), field(t('draw.panel.window_h'), named('detail-h', numInput(w.size[1], (x) => resize(1, x), { min: 0.01 }))));
    }
    rows.push(field(t('app.drawing.detail_scale'), named('detail-scale', selectInput(DETAIL_SCALES.map((k) => [String(k), t('app.drawing.times_sheet', { k })]), String(def.scale), (x) => edit(t('app.drawing.detail_scale'), (q) => { q.scale = Number(x); })))));
    const tail = [el('p', { className: 'pc-note', style: 'grid-column:1 / -1' }, t('mw661.panel.grips'))];
    if (def.shape) tail.push(el('div', { className: 'pc-actions', style: 'grid-column:1 / -1' }, named('detail-redraw', btn(t('mw661.panel.redraw'), () => startRedraw(id, def.shape), 'pc-btn btn-line btn-xs-cc'))));
    return [...rows, ...tail];
  }

  /** The grips on the parent view's mark of the selected detail: rectangle corners, outline points, or a circle's middle and edge. */
  function grips(sheet, d) {
    const id = st()?.view, def = id && !st().tool ? defOf(d, id) : null, m = def && sheet?.maps?.[def.of];
    if (!m) return [];
    const pts = def.shape === 'rect' ? outlinePoly(def) : def.shape === 'outline' ? def.pts : [def.at, [def.at[0] + def.r, def.at[1]]];
    return pts.map((p, k) => ({ id: 'dg:' + id + '#' + k, at: m.toSheet(p[0], p[1]) }));
  }

  /** The region with grip k moved by (dx, dy) sheet mm on the parent's map m. */
  function regrip(def, k, dx, dy, m) {
    const moved = (p) => { const s = m.toSheet(p[0], p[1]); return m.fromSheet(s[0] + dx, s[1] + dy).map(r3); };
    if (def.shape === 'rect') { const poly = outlinePoly(def); return { shape: 'rect', pts: [moved(poly[k]), poly[(k + 2) % 4]] }; }
    if (def.shape === 'outline') return { shape: 'outline', pts: def.pts.map((p, i) => (i === k ? moved(p) : p)) };
    if (k === 0) return { at: moved(def.at), r: def.r };
    const e = moved([def.at[0] + def.r, def.at[1]]);
    return { at: def.at, r: Math.max(0.001, r3(Math.hypot(e[0] - def.at[0], e[1] - def.at[1]))) };
  }

  const gripOf = (gripId) => { const [id, k] = gripId.slice(3).split('#'); return { id, k: Number(k) }; };
  function gripDrag(gripId, dx, dy) {
    const { id, k } = gripOf(gripId), def = defOf(drawingOf(), id);
    const m = st().gripDrag?.m || (def && st().sheet?.maps?.[def.of]);
    if (!m) return;
    st().gripDrag = dx || dy ? { id, k, dx, dy, m } : null;
    composeShow();
  }
  function gripDrop(gripId, dx, dy) {
    const { id, k } = gripOf(gripId), g = st().gripDrag, def = defOf(drawingOf(), id);
    st().gripDrag = null;
    if (!g || !def || (!dx && !dy)) { composeShow(); return; }
    const region = regrip(def, k, dx, dy, g.m);
    try { M.reshapeDetail({}, region); } catch (e) { status(e.message); composeShow(); return; }
    commitDrawing(t('mw661.undo.region'), (dd) => { const q = defOf(dd, id); if (q) M.reshapeDetail(q, region); });
    status(t('mw661.status.reshaped', { view: viewName(id) }));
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
    const outline = tool === 'breakpoly' || tool === 'detail';
    if (near(pts.raw[pts.raw.length - 1]) || (outline && pts.list.length >= 3 && near(pts.list[0]))) { finishTool(tool); return true; }
    let moved = null;
    if (outline) {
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
    const next = tool === 'detail' ? 'mw661.click.outline_more' : tool === 'breakpoly' ? 'draw.click.breakpoly_more' : n === 1 ? 'draw.click.ssection_2' : n % 2 ? 'draw.click.ssection_leg' : n >= 4 ? 'draw.click.ssection_more' : 'draw.click.ssection_step';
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
      if (tool === 'detail') {
        if (pts.list.length < 3) { status(t('draw.err.outline_short'), true); return; }
        makeDetail(parent, { shape: 'outline', pts: pts.list });
        return;
      }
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
    if (tool === 'detail') {   // MW.661: what shape the region is drawn as
      const pick = named('detail-tool-shape', selectInput(['circle', 'rect', 'outline'].map((k) => [k, t('mw661.region.' + k)]), detailShape(), (v) => { st().detailShape = v; st().pts = null; composeShow(); renderProps(); status(detailWords(), true); }));
      const close = detailShape() === 'outline' ? el('div', { className: 'pc-actions' }, named('tool-finish', btn(t('draw.panel.close_outline'), () => finishTool(tool), 'pc-btn btn-plot btn-xs-cc is-primary'))) : null;
      return block(t('model.drawing.detail'), grid(field(t('mw661.panel.region'), pick)), close);
    }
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
    const pts = st()?.pts, tool = st()?.tool;
    // MW.661: a detail being drawn again, or a rectangle's second corner, stays on its view too
    const view = tool === 'detail' && st().redraw ? defOf(drawingOf(), st().redraw)?.of : pts && pts.tool === tool ? pts.view : null;
    const m = view ? st().sheet?.maps?.[view] : null;
    if (!m) return null;
    const raw = m.fromSheet(x, y).map((v) => +v.toFixed(4));
    return { view, kind: m.kind, at: raw, raw };
  }

  // ------------------------------------------------ whole views and sheets
  /** MW.737: a view just added goes on the snap grid once its lines are made (part of the step that added it). */
  async function placeOnGrid(id) {
    if (!M.gridStep(drawingOf())) return;
    await h.drawingRefresh();
    const d = drawingOf(), sheet = st()?.sheet;
    if (!sheet?.maps?.[id] || !M.addedView(d, id)) return;
    const [dx, dy] = snapView(sheet, id, 0, 0);
    Object.assign(d, pinned(d, sheet, id, dx, dy));
    composeShow(); renderProps();
  }
  /** The document whose views are saved by name (View › Views): the part, or the assembly being drawn. */
  const namedViews = () => listViews(ctx.asm ? ctx.asm.asm : ctx.part);
  /** MW.737: a view looking the way a saved view does; MW.1272: it leaves out what that view hides, and follows it unless unticked. */
  function addSaved(savedId) {
    const saved = findView(ctx.asm ? ctx.asm.asm : ctx.part, savedId);
    if (saved) addFree(frameFromCamera(saved.cam), { id: saved.id, follow: true, hide: { bodies: [...(saved.hide?.bodies || [])] } });
  }
  function addStandard(kind) {
    const sheet = sheetNow();
    let made = null;
    commitDrawing(t('draw.undo.add_view'), (d) => { made = M.addView(d, kind === 'flat' ? { type: 'flat' } : { type: 'standard', std: kind }, sheet); }, { refetch: true });
    done(null, t('draw.status.added', { view: viewName(made) }));   // the sheet's panel stays, so another can be added
    placeOnGrid(made);
  }
  // ------------------------------------------------ MW.674: a view in any orientation
  /** The way the 3D view looks now, as a view's frame. */
  const cameraFrame = () => frameFromCamera(ctx.view.camState());
  const addFrom3d = () => addFree(cameraFrame());
  function addFree(frame, saved = null) {
    const sheet = sheetNow();
    let made = null;
    commitDrawing(t('draw.undo.add_view'), (d) => { made = M.addView(d, { type: 'standard', std: 'free', frame }, sheet); if (saved) M.setLayout(d, made, { saved }); }, { refetch: true });
    done(made, t('draw.status.added', { view: viewName(made) }));
    placeOnGrid(made);
  }
  function addProjected(of, side) {
    const sheet = M.viewSheet(drawingOf(), of);
    let made = null;
    try { commitDrawing(t('draw.undo.add_view'), (d) => { made = M.addView(d, { type: 'proj', of, side }, sheet); }, { refetch: true }); } catch (e) { status(e.message); return; }
    done(made, t('draw.status.added', { view: viewName(made) }));
    placeOnGrid(made);
  }
  /** Give view `id` another orientation (a standard view becomes a turned one; its place on the sheet is kept). */
  function setFrame(id, frame) {
    commitDrawing(t('mw674.undo.turn'), (d) => { const q = M.addedView(d, id); if (q) { Object.assign(q, { std: 'free', frame }); delete q.main; } }, { refetch: true });
  }
  /** The orientation block of a standard or turned view. */
  function orientationRows(id, v) {
    const step = () => st().turnDeg ?? 15;
    const input = el('input', { type: 'number', className: 'pc-input', step: 'any', inputMode: 'decimal', value: String(step()), 'aria-label': t('mw674.panel.angle') });
    input.addEventListener('change', () => { const x = Number(input.value); if (input.value.trim() !== '' && Number.isFinite(x)) st().turnDeg = x; else input.value = String(step()); });
    const turn = (axis, sign) => {
      const x = input.value.trim() === '' ? NaN : Number(input.value);
      if (!Number.isFinite(x)) { status(t('mw674.err.angle')); return; }
      st().turnDeg = x;
      const q = M.addedView(drawingOf(), id);
      if (q) setFrame(id, turnFrame(basisOf(drawingOf(), id), axis, sign * x));
    };
    const buttons = (axis, name) => el('div', { className: 'pc-actions' }, ...[[-1, 'bi-dash-lg', 'mw674.panel.back'], [1, 'bi-plus-lg', 'mw674.panel.forward']].map(([sign, icon, word]) => {
      const label = t(word, { axis: t('mw674.axis.' + name) });
      return el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', 'aria-label': label, title: label, 'data-draw': 'turn-' + name + (sign > 0 ? '-plus' : '-minus'), onclick: () => turn(axis, sign) }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }));
    }));
    return [
      field(t('mw674.panel.angle'), named('turn-angle', input)),
      ...[['right', 'across'], ['up', 'up'], ['dir', 'looking']].map(([axis, name]) => field(t('mw674.axis.' + name), buttons(axis, name))),
      el('div', { className: 'pc-actions', style: 'grid-column:1 / -1' }, named('view-from-3d', btn(t('mw674.panel.from3d'), () => setFrame(id, cameraFrame()), 'pc-btn btn-line btn-xs-cc'))),
      el('p', { className: 'pc-note', style: 'grid-column:1 / -1' }, t('mw674.panel.note')),
    ];
  }

  function addFlat() {
    if (!ctx.part.features.some((f) => f.type === 'sheetbase' || f.type === 'sheetloft' || f.type === 'sheetconvert' || (f.type === 'sheetroll' && f.t !== undefined))) { status(t('draw.err.no_sheet_metal')); return; }   // ORS4.3: or a converted solid
    addStandard('flat');
  }
  function addSheet() {
    let id = null;
    try { commitDrawing(t('draw.undo.add_sheet'), (d) => { id = M.addSheet(d, d.portrait ? { portrait: true } : {}); }); } catch (e) { status(e.message); return; }
    showSheet(id);
    status(t('draw.status.sheet_added'));
  }
  /** MW.737: the shown sheet again, with everything on it, as one undo step. */
  function copySheet() {
    const id = sheetNow(), maps = st().sheet?.maps || {};
    const scale = st().sheet?.scale || null;
    const run = (d) => duplicateSheet(d, id, { maps, scale, copyName: (name) => t('mw737.sheet.copy_name', { name }) });
    let made = null;
    try {
      run(JSON.parse(JSON.stringify(drawingOf())));   // refused here, before an undo step is made
      commitDrawing(t('mw737.sheet.undo'), (d) => { made = run(d); }, { refetch: true, asIs: true });
    } catch (e) { status(e.message); return; }
    showSheet(made.id);
    status(t('mw737.sheet.done', { views: Object.keys(made.views).length }));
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
  /** A scale list with Other… at the end (MW.1011): `cur` is the stored number or nothing, `apply(number | null)`. */
  function scaleSelect(first, cur, name, apply) {
    const std = cur ? SCALES.find((q) => M.sameScale(q, cur)) : undefined;
    const options = [...scaleOptions(first), ...(cur && !std ? [[String(cur), scaleLabel(cur)]] : []), ['other', t('draw.panel.scale_other')]];
    const value = cur ? String(std ?? cur) : '';
    const select = named(name, selectInput(options, value, (v) => {
      if (v === 'other') typeScale(select, cur, value, apply);
      else apply(v === '' ? null : SCALES.find((s) => String(s) === v) ?? Number(v));
    }));
    return select;
  }
  /** The text box that takes the list's place: Enter or leaving it applies, Esc goes back to the list, nonsense applies nothing. */
  function typeScale(select, cur, value, apply) {
    const start = cur ? scaleLabel(cur) : '';
    const input = el('input', { type: 'text', className: 'pc-input', id: select.id, value: start, maxLength: 24, placeholder: t('draw.panel.scale_other_hint'), autocomplete: 'off', spellcheck: false, 'aria-describedby': select.id + '-hint' });
    named(select.getAttribute('data-draw'), input);
    const hint = el('small', { className: 'pc-note', id: select.id + '-hint' }, t('draw.panel.scale_other_hint'));
    const box = el('div', { 'data-scale-type': '' }, input, hint);
    let done = false;
    const back = () => { done = true; select.value = value; box.replaceWith(select); };
    const take = () => {
      if (done) return;
      const typed = input.value.trim();
      if (!typed || typed === start) { back(); return; }
      const s = M.parseScale(typed);
      if (s === null) { input.setAttribute('aria-invalid', 'true'); hint.classList.add('is-bad'); return; }
      back();
      if (!cur || !M.sameScale(s, cur)) apply(SCALES.find((q) => M.sameScale(q, s)) ?? s);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); take(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); select.focus(); }
    });
    input.addEventListener('input', () => { input.removeAttribute('aria-invalid'); hint.classList.remove('is-bad'); });
    input.addEventListener('blur', () => { if (input.isConnected) take(); });
    select.replaceWith(box);
    input.focus(); input.select();
  }
  const grid = (...kids) => el('div', { className: 'pc-props' }, ...kids.flat());
  const block = (title, ...kids) => el('div', { className: 'pc-block' }, title ? el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, title) : null, ...kids);
  const named = (name, input) => { input.setAttribute('data-draw', name); return input; };
  const removeX = (name, label, fn) => el('button', { type: 'button', className: 'pc-linkbtn', title: label, 'aria-label': label, 'data-draw': name, onclick: fn }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }));

  /** MW.654: the sheet on screen as a size of one's own, to start from. */
  const startCustom = (sh) => customKey(Math.min(CUSTOM_MAX, Math.max(CUSTOM_MIN, sh?.w || 420)), Math.min(CUSTOM_MAX, Math.max(CUSTOM_MIN, sh?.h || 297)));
  let customUnit = null;   // 'mm' | 'in' for the two boxes; the file is in millimeters either way
  function customRows(d, s, put) {
    const size = customDims(s.size), unit = customUnit || (DU.isInch(DU.plain(d.units)) ? 'in' : 'mm'), per = unit === 'in' ? 25.4 : 1;
    const box = (i, name, label) => {
      const input = el('input', { type: 'number', className: 'pc-input', id: 'pc-' + name, 'aria-label': t(label), step: 'any', inputMode: 'decimal', value: String(Number((size[i] / per).toFixed(4))) });
      input.addEventListener('change', () => {
        const next = [...size];
        next[i] = input.value.trim() === '' ? NaN : Number(input.value) * per;
        const key = customKey(next[0], next[1]);
        if (!key) { status(t('draw.panel.size_range', { min: Number((CUSTOM_MIN / per).toFixed(2)), max: Number((CUSTOM_MAX / per).toFixed(2)), unit })); renderProps(); return; }
        put(key);
      });
      return field(t(label), named(name, input));
    };
    return [box(0, 'custom-w', 'draw.panel.size_width'), box(1, 'custom-h', 'draw.panel.size_height'),
      field(t('draw.panel.size_unit'), named('custom-unit', selectInput([['mm', 'mm'], ['in', 'in']], unit, (v) => { customUnit = v; renderProps(); })))];
  }

  /** MW.1253: the four margins of the sheet shown, in the drawing's inches or in millimeters. */
  function marginRows(d, s, sh, id) {
    const inch = DU.isInch(DU.plain(d.units)), per = inch ? 25.4 : 1, unit = inch ? 'in' : 'mm';
    const own = !!d.border && sh?.ownBorder === 'drawn', now = M.frameBox(s, sh?.w || 420, sh?.h || 297);
    const wide = 'grid-column:1 / -1';
    const box = (k) => {
      const shown = String(Number((now[k] / per).toFixed(4)));
      const input = el('input', { type: 'number', className: 'pc-input', min: 0, step: 'any', inputMode: 'decimal', value: own ? String(Number((M.BUILT_MARGIN / per).toFixed(4))) : shown, disabled: own || undefined, 'aria-label': t('mw1253.margins.' + k + '_aria') });
      input.addEventListener('change', () => {
        const v = input.value.trim() === '' || input.validity.badInput ? NaN : Number(input.value) * per;
        if (!(v >= 0 && Number.isFinite(v))) { status(t('mw1253.margins.number')); renderProps(); return; }
        const next = { l: now.l, r: now.r, t: now.t, b: now.b, [k]: Math.round(v * 1e6) / 1e6 };
        if (!M.marginsFit(next, sh?.w || 420, sh?.h || 297)) { status(t('mw1253.margins.range')); renderProps(); return; }
        commitDrawing(t('mw1253.margins.undo'), (dd) => M.setSheet(dd, id, { margins: M.readMargins(next) || null }));
      });
      return field(t('mw1253.margins.' + k, { unit }), named('margin-' + k, input));
    };
    return [el('p', { className: 'pc-note', style: wide }, el('b', {}, t('mw1253.margins.head'))), ...M.MARGIN_KEYS.map(box),
      el('p', { className: 'pc-note', style: wide, dataset: { marginsNote: '1' } }, t(own ? 'mw1253.margins.own' : s.margins && !now.own ? 'mw1253.margins.no_fit' : 'mw1253.margins.note'))];
  }

  /** The sheet being shown, the sheet list and the drawing-wide choices. */
  function sheetPanel(d) {
    const sheets = M.sheetsOf(d), id = sheetNow(d), s = sheets.find((q) => q.id === id), i = sheets.indexOf(s);
    const sh = st()?.sheet;
    const set = (label, patch, again = false) => commitDrawing(label, (dd) => M.setSheet(dd, id, patch), { refetch: again });
    const rows = [
      field(t('draw.panel.showing'), named('sheet-pick', selectInput(sheets.map((q, k) => [q.id, t('draw.sheet.of', { name: sheetName(q, k), n: k + 1, of: sheets.length })]), id, (v) => showSheet(v)))),
      field(t('drawing.panel.sheet'), named('sheet-size', selectInput([...[SHEET_AUTO, ...SHEET_KEYS].map((k) => [k, k === 'auto' ? t('drawing.sheet.auto', { size: sh && s.size === 'auto' ? sheetLabel(sh.paper) : '' }) : sheetLabel(k)]), ['custom', t('draw.panel.size_custom')]], customDims(s.size) ? 'custom' : s.size, (v) => set(t('drawing.undo.sheet'), { size: v === 'custom' ? startCustom(sh) : v })))),
      ...(customDims(s.size) ? customRows(d, s, (size) => set(t('drawing.undo.sheet'), { size })) : []),   // MW.654: a size of one's own is width × height as typed
      ...(customDims(s.size) ? [] : [field(t('draw.panel.orientation'), named('orientation', selectInput([['', t('draw.panel.landscape')], ['p', t('draw.panel.portrait')]], s.portrait ? 'p' : '', (v) => set(t('draw.undo.orientation'), { portrait: !!v }))))]),
      field(t('draw.panel.sheet_scale'), scaleSelect(id === 's1' ? t('draw.panel.scale_auto') : t('draw.panel.scale_as_first'), s.scale, 'sheet-scale', (v) => set(t('draw.undo.sheet_scale'), { scale: v }))),
      field(t('draw.panel.projection'), named('projection', selectInput([['', t('draw.panel.third')], ['first', t('draw.panel.first')]], d.projection || '', (v) => commitDrawing(t('draw.undo.projection'), (dd) => {
        if (v) dd.projection = v; else delete dd.projection;
        // positions were chosen for the other side of the parent: let the layout place the views again
        for (const k of Object.keys(dd.layout || {})) M.setLayout(dd, k, { at: null });
      })))),
    ];
    rows.push(...marginRows(d, s, sh, id));   // MW.1253
    rows.push(...sheetEndRows(s, { field, selectInput }, set));   // MW.1725
    // MW.737: the snap grid of the drawing
    const step = M.gridStep(d);
    const setGrid = (v) => commitDrawing(t('mw737.grid.undo'), (dd) => { if (v) dd.grid = { step: v }; else delete dd.grid; });
    const gridBox = check(t('mw737.grid.on'), !!step, (on) => { setGrid(on ? st().gridStep || M.GRID_DEFAULT : 0); });
    gridBox.dataset.draw = 'grid-on';
    gridBox.style.gridColumn = '1 / -1';
    const stepInput = el('input', { type: 'number', className: 'pc-input', min: M.GRID_MIN, max: M.GRID_MAX, step: 'any', inputMode: 'decimal', value: String(step || st()?.gridStep || M.GRID_DEFAULT), 'aria-label': t('mw737.grid.step') });
    stepInput.addEventListener('change', () => {
      const v = stepInput.value.trim() === '' ? NaN : Number(stepInput.value);
      if (!(v >= M.GRID_MIN && v <= M.GRID_MAX)) { status(t('mw737.grid.range', { min: M.GRID_MIN, max: M.GRID_MAX })); renderProps(); return; }
      st().gridStep = v;
      if (step) setGrid(v);
    });
    rows.push(gridBox, field(t('mw737.grid.step'), named('grid-step', stepInput)));
    if (step) rows.push(el('p', { className: 'pc-note', style: 'grid-column:1 / -1', dataset: { gridNote: '1' } }, t('mw737.grid.note')));
    // MW.385: the standard and the line group, one place
    const wide = 'grid-column:1 / -1';   // a line of its own in the two-column grid
    rows.push(el('p', { className: 'pc-note', style: wide }, el('b', {}, t('draw.settings.head'))));
    // the standard fills the settings below it; each can then be changed by itself
    rows.push(field(t('draw.settings.standard'), named('standard', selectInput([['iso', t('draw.settings.iso')], ['asme', t('draw.settings.asme')]], d.standard || 'iso', (v) => {
      commitDrawing(t('draw.settings.undo'), (dd) => {
        const was = dd.projection || '';
        for (const k of ['dimText', 'viewNames', 'zeros']) delete dd[k];
        if (v === 'asme') { dd.standard = v; delete dd.projection; delete dd.decimal; } else { delete dd.standard; dd.projection = 'first'; dd.decimal = 'lang'; }
        if ((dd.projection || '') !== was) for (const k of Object.keys(dd.layout || {})) M.setLayout(dd, k, { at: null });
      });
      status(t(v === 'asme' ? 'draw.settings.filled_asme' : 'draw.settings.filled_iso'));
    }))));
    // MW.1605: the welding symbol standard is the design's (part or assembly), not the drawing's
    const weldSelect = named('weld-standard', selectInput([['', ww('mw1605.none')], ['iso', ww('mw1605.iso')], ['aws', ww('mw1605.aws')]], ctx.part.weldStandard || '', (v) => commitDrawing(ww('mw1605.undo'), () => { if (v) ctx.part.weldStandard = v; else delete ctx.part.weldStandard; })));
    const inFile = !!(ctx.asm && ctx.drawingFileOpen?.());
    if (inFile) weldSelect.disabled = true;
    rows.push(field(ww('mw1605.label'), weldSelect));
    rows.push(el('p', { className: 'pc-note', style: wide, dataset: { weldStandardHint: '1' } }, ww(inFile ? 'mw1605.hint_file' : 'mw1605.hint')));
    const mix = (name, label, choices, value, patch) => rows.push(field(t(label), named(name, selectInput(choices, value, (v) => commitDrawing(t('draw.settings.undo'), (dd) => patch(dd, v))))));
    const asme = d.standard === 'asme';
    mix('dim-text', 'draw.settings.dim_text', [['aligned', t('draw.settings.dim_text_aligned')], ['level', t('draw.settings.dim_text_level')]], d.dimText || (asme ? 'level' : 'aligned'),
      (dd, v) => { if (v === ((dd.standard === 'asme') ? 'level' : 'aligned')) delete dd.dimText; else dd.dimText = v; });
    mix('decimal', 'draw.settings.decimal', [['', t('draw.settings.decimal_point')], ['comma', t('draw.settings.decimal_comma')], ['lang', t('draw.settings.decimal_lang')]], d.decimal || '',
      (dd, v) => { if (v) dd.decimal = v; else delete dd.decimal; });
    mix('view-names', 'draw.settings.view_names', [['iso', t('draw.settings.view_names_iso')], ['asme', t('draw.settings.view_names_asme')]], d.viewNames || (asme ? 'asme' : 'iso'),
      (dd, v) => { if (v === (dd.standard || 'iso')) delete dd.viewNames; else dd.viewNames = v; });
    const zeros = check(t('draw.settings.zeros'), d.zeros !== 'trim', (on) => commitDrawing(t('draw.settings.undo'), (dd) => { if (on) delete dd.zeros; else dd.zeros = 'trim'; }));
    zeros.dataset.draw = 'zeros';
    zeros.style.gridColumn = '1 / -1';
    rows.push(zeros);
    rows.push(field(t('draw.settings.line_group'), named('line-group', selectInput([['', t('draw.settings.line_group_now')], ...M.LINE_GROUPS.map((g) => [String(g), t('draw.settings.line_group_pair', { thick: g, thin: LINE_GROUP_THIN[g] })])], d.lineGroup ? String(d.lineGroup) : '', (v) => commitDrawing(t('draw.settings.undo'), (dd) => { if (v) dd.lineGroup = Number(v); else delete dd.lineGroup; })))));
    rows.push(field(t('draw.settings.font'), named('font', selectInput(FONT_KEYS.map((k) => [k, t('draw.settings.font_' + k)]), d.font || 'sans', (v) => commitDrawing(t('draw.settings.undo'), (dd) => { if (v !== 'sans') dd.font = v; else delete dd.font; })))));
    rows.push(field(t('draw.settings.language'), named('language', selectInput([['', t('draw.settings.language_app')], ...DRAWING_LANGS.map((c) => [c, langName(c)])], d.language || '', async (v) => {
      if (v) await loadWords(v);   // the words are read first, so the sheet is composed once in them
      commitDrawing(t('draw.settings.undo'), (dd) => { if (v) dd.language = v; else delete dd.language; });
    }))));
    // MW.1136: new drawings of a part with configurations (or an assembly with parts) start with the configuration table
    rows.push(named('auto-table', check(t('mw1136.settings.auto_table'), !!d.autoTable, (on) => {
      if (!(ctx.asm ? ctx.asm.asm?.drawing : ctx.part.drawing)) { saveDefaults({ ...readDefaults(), autoTable: on ? true : undefined }); renderProps(); status(t('draw.settings.default_saved')); return; }   // no drawing yet: the drawing made next starts with it
      commitDrawing(t('mw1136.settings.undo'), (dd) => { if (on) dd.autoTable = true; else delete dd.autoTable; }, { noTable: true });
    })));
    rows.push(el('p', { className: 'pc-note', style: wide }, t('mw1136.settings.auto_table_note')));
    const useDefault = named('use-default', btn(t('draw.settings.use_default'), () => { saveDefaults(d); status(t('draw.settings.default_saved')); }, 'pc-btn btn-line btn-xs-cc'));
    useDefault.style.cssText = 'grid-column:1 / -1; justify-self:start';
    rows.push(useDefault);
    rows.push(el('p', { className: 'pc-note', style: wide }, t('draw.settings.note')));
    // MW.161: tangent edges in every view of the drawing (a view can say otherwise, in its own panel)
    {   // MW.1136: an assembly drawing has the setting too
      rows.push(field(t('draw.tangent.label'), named('tangent', selectInput([['', t('draw.tangent.off')], ['thin', t('draw.tangent.thin')], ['on', t('draw.tangent.on')]], d.tangent && d.tangent !== 'off' ? d.tangent : '', (v) => commitDrawing(t('draw.tangent.undo'), (dd) => { if (v) dd.tangent = v; else delete dd.tangent; }, { refetch: !!ctx.asm })))));
      if (d.tangent && st()?.data && !st().data.tangents) rows.push(tangentNone());
    }
    // MW.1131: hidden (dashed) edges in every view of the drawing
    if (!ctx.asm) rows.push(field(t('draw.hidden.label'), named('hidden-edges', selectInput([['', t('draw.hidden.on')], ['off', t('draw.hidden.off')]], d.hiddenEdges === 'off' ? 'off' : '', (v) => commitDrawing(t('draw.hidden.undo'), (dd) => { if (v) dd.hiddenEdges = 'off'; else delete dd.hiddenEdges; })))));
    // MW.256: the unit of every sheet of this drawing (part drawings; an assembly drawing stays in millimeters)
    const U = d.units || null, choice = DU.choiceOf(U);
    const own = U?.unit === 'own' ? U : DU.readOwnUnit(ctx.part?.ownUnit || (ctx.part?.sizeUnits?.unit === 'own' ? ctx.part.sizeUnits : null));   // 0.15 MW.745: the part's named unit
    const setUnits = (c, step, dual) => commitDrawing(t('draw.units.undo'), (dd) => { const u = DU.plain(DU.unitsFor(c, step, dual, own)); if (u) dd.units = u; else delete dd.units; });
    if (!ctx.asm) {
      rows.push(field(t('draw.units.label'), named('units', selectInput([...DU.CHOICES.map((k) => [k, t('draw.units.choice.' + k)]), ...(own ? [['own', own.name]] : [])], choice, (v) => setUnits(v, U?.step || 16, !!U?.dual)))));
      if (U?.style === 'fraction') rows.push(field(t('draw.units.step'), named('units-step', selectInput(DU.FRACTION_STEPS.map((n) => [String(n), t('draw.units.step_of', { n })]), String(U.step), (v) => setUnits(choice, Number(v), !!U.dual)))));
      const dual = check(t('draw.units.dual'), !!U?.dual, (v) => setUnits(choice, U?.step || 16, v));
      dual.dataset.units = 'dual';
      rows.push(dual);
      if (DU.plain(U)) rows.push(el('p', { className: 'pc-note', style: 'grid-column:1 / -1', dataset: { unitsNote: '1' } }, t('draw.units.sheet_note')));
    }
    if (id !== 's1') rows.push(field(t('draw.panel.sheet_name'), named('sheet-name', h.textInput(s.name, (v) => set(t('draw.undo.sheet_name'), { name: v }), { max: 40, placeholder: t('draw.sheet.n', { n: i + 1 }) }))));
    const actions = el('div', { className: 'pc-actions' }, named('sheet-add', btn(t('draw.panel.add_sheet'), () => addSheet(), 'pc-btn btn-line btn-xs-cc')),
      named('sheet-duplicate', btn(t('mw737.sheet.duplicate'), () => copySheet(), 'pc-btn btn-line btn-xs-cc')),
      id !== 's1' ? named('sheet-delete', btn(t('draw.panel.delete_sheet'), () => {
        let moved = 0;
        commitDrawing(t('draw.undo.delete_sheet'), (dd) => { moved = M.removeSheet(dd, id); });
        showSheet('s1');
        status(t('draw.status.sheet_deleted', { n: moved }));
      }, 'pc-btn btn-line btn-danger btn-xs-cc is-danger')) : null);
    return el('div', { dataset: { drawSheets: String(sheets.length) } }, grid(...rows), actions);
  }

  /** MW.1272: "Follow this saved view", for a view added from a view saved by name. */
  function savedRows(id, saved) {
    const doc = () => (ctx.asm ? ctx.asm.asm : ctx.part);
    const found = !saved.gone && findView(doc(), saved.id);
    const wide = 'grid-column:1 / -1';
    if (!found) return [el('p', { className: 'pc-note', style: wide, dataset: { savedGone: id } }, t('mw1272.saved.gone'))];
    const box = check(t('mw1272.saved.follow'), !!saved.follow, (on) => commitDrawing(t('mw1272.saved.undo'), (dd) => {
      M.setLayout(dd, id, { saved: { ...M.layoutOf(dd, id).saved, follow: on } });
      if (on) followSaved(dd, found, [id]);
    }, { refetch: true }));
    box.dataset.savedFollow = id;
    box.style.gridColumn = '1 / -1';
    return [box, el('p', { className: 'pc-note', style: wide }, t('mw1272.saved.note', { name: found.name }))];
  }

  /**
   * MW.1272: the bodies of view `id`: a part's bodies, or an assembly's parts. MW.1580: all of them, each with `off`
   * ('' shown, 'own' its eye is closed, 'saved' the view's saved view hides it).
   */
  function bodiesForView(id, d) {
    const hide = viewHide(d, id), own = new Set(M.ownHidden(d, id));
    const off = (b) => (own.has(b) ? 'own' : hide.has(b) ? 'saved' : '');
    if (ctx.asm) {
      // MW.1479: one row for each placed copy, a copy inside a sub-assembly under its name
      const a = ctx.asm.asm, within = (i) => (i.sub ? (a.subs || []).find((g) => g.id === i.sub)?.name : '');
      return a.instances.filter((i) => !i.out).map((i) => ({ id: i.id, part: i.part, off: off(i.id), name: (within(i) ? within(i) + ' / ' : '') + (i.name || a.parts[i.part]?.name || i.id) }));
    }
    const list = exportBodies(ctx.part, ctx.regen, { hidden: false }).kept.map((b) => ({ id: b.id, off: off(b.id), name: bodyLabel(ctx.part, b.id) }));
    // a part the kernel keeps as one solid: one row, whose eye cannot close
    return list.length || !ctx.regen?.mesh?.indices?.length ? list : [{ id: '', whole: true, off: '', name: ctx.part.name }];
  }
  /** MW.1580: how many of its bodies view `id` leaves out. */
  const hiddenCount = (id, d) => (viewHide(d, id).size ? bodiesForView(id, d).filter((b) => b.off).length : 0);
  function setEye(id, body, closed) {
    commitDrawing((closed ? tw('mw1580.eye.hide_undo', 'Hide body in view') : tw('mw1580.eye.show_undo', 'Show body in view')), (dd) => {
      const rest = M.ownHidden(dd, id).filter((x) => x !== body);
      M.setHideBodies(dd, id, closed ? [...rest, body] : rest);
    }, { refetch: true });
  }
  /** MW.1580: the eye of one row. The last shown body's eye cannot be closed. */
  function eyeButton(id, b, last) {
    const off = !!b.off, why = b.off === 'saved' ? tw('mw1580.eye.saved', 'Hidden by the saved view') : !off && last ? tw('mw1580.eye.last', 'A view needs one body.') : '';
    const said = off ? tw('mw1580.eye.show', 'Show {body} in this view', { body: b.name }) : tw('mw1580.eye.hide', 'Hide {body} in this view', { body: b.name });
    const eye = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', title: why || said, dataset: { bodyEye: b.id }, onclick: () => setEye(id, b.id, !off) },
      el('i', { className: 'bi ' + (off ? 'bi-eye-slash' : 'bi-eye'), 'aria-hidden': 'true' }));
    eye.setAttribute('aria-label', said);
    eye.setAttribute('aria-pressed', off ? 'true' : 'false');
    eye.disabled = !!b.whole || b.off === 'saved' || (!off && last);
    return eye;
  }
  /** MW.1272: the fold "Per body" (an assembly: "Per part") under a view's Hidden lines and Tangent edges. MW.1580: with an eye on each. */
  function perBodyRows(id, d, lay) {
    const list = bodiesForView(id, d), said = lay.perBody || {};
    if (!list.length) return [];
    const shown = list.filter((b) => !b.off).length, last = shown <= 1;
    const open = (st().perBodyOpen ||= new Set());
    const change = (label, body, patch) => commitDrawing(label, (dd) => {
      // MW.1479: a say kept under a part's id (an earlier lab drawing) is handed to its copies before one of them changes
      const old = body.part && dd.layout?.[id]?.perBody?.[body.part];
      if (old) { for (const c of list.filter((x) => x.part === body.part)) M.setPerBody(dd, id, c.id, { ...old, ...(dd.layout[id].perBody[c.id] || {}) }); M.setPerBody(dd, id, body.part, { hiddenEdges: null, tangent: null }); }
      M.setPerBody(dd, id, body.id, patch);
    }, { refetch: true });
    const items = list.map((b) => {
      const mine = { ...(said[b.part] || {}), ...(said[b.id] || {}) };
      const head = el('div', { className: 'pc-note', style: 'grid-column:1 / -1;display:flex;gap:.4rem;align-items:center' },   // i18n-ignore: CSS text
        eyeButton(id, b, last), el('span', { className: 'grow' + (b.off ? ' pc-muted' : '') }, b.name), b.off === 'saved' ? el('span', { className: 'pc-muted', dataset: { bodySaved: b.id } }, tw('mw1580.eye.saved', 'Hidden by the saved view')) : null);
      const rows = [head];
      const pick = (name, label, choices, value, undo, key) => {
        const input = selectInput(choices, value, (x) => change(t(undo), b, { [key]: x || null }));
        input.setAttribute('aria-label', t('mw1272.body.aria', { body: b.name, what: t(label) }));
        input.dataset[name] = b.id;
        input.disabled = !!b.off;
        rows.push(field(t(label), input));
      };
      if (!b.whole) {
        pick('bodyHidden', 'draw.hidden.label', [['', t('mw1272.body.view')], ['on', t('mw1272.body.show')], ['off', t('mw1272.body.leave')]], mine.hiddenEdges || '', 'draw.hidden.undo', 'hiddenEdges');
        pick('bodyTangent', 'draw.tangent.label', [['', t('mw1272.body.view')], ['on', t('mw1272.body.show')], ['thin', t('draw.tangent.thin')], ['off', t('mw1272.body.leave')]], mine.tangent || '', 'draw.tangent.undo', 'tangent');
      }
      return el('div', { dataset: { perBodyRow: b.id, bodyOff: b.off }, style: b.off ? 'opacity:.6' : '' }, grid(...rows));
    });
    const reset = btn(t('mw1272.body.reset'), () => commitDrawing(t('mw1272.body.reset_undo'), (dd) => M.setLayout(dd, id, { perBody: null }), { refetch: true }), 'pc-btn btn-line btn-xs-cc');
    reset.dataset.draw = 'per-body-reset';
    reset.disabled = !lay.perBody;
    const showAll = M.ownHidden(d, id).length ? btn(tw('mw1580.show_all', 'Show all'), () => commitDrawing(tw('mw1580.eye.show_undo', 'Show body in view'), (dd) => M.setHideBodies(dd, id, []), { refetch: true }), 'pc-btn btn-line btn-xs-cc') : null;
    if (showAll) showAll.dataset.draw = 'bodies-show-all';
    const fold = el('details', { dataset: { perBody: id }, style: 'grid-column:1 / -1' }, el('summary', {}, t(ctx.asm ? 'mw1272.body.fold_parts' : 'mw1272.body.fold')),
      showAll, ...items, last ? el('p', { className: 'pc-note', dataset: { bodiesLast: id } }, tw('mw1580.eye.last', 'A view needs one body.')) : null, reset);
    fold.open = open.has(id);
    fold.addEventListener('toggle', () => { if (fold.open) open.add(id); else open.delete(id); });
    return [fold];
  }
  /** MW.1580: what kind of thing is left out. */
  const kindWord = (k) => ({ dim: tw('mw1580.kind.dim', 'Dimension'), mark: tw('mw1580.kind.mark', 'Center mark'), ordinate: tw('mw1580.kind.ordinate', 'Ordinate dimensions'),
    symbol: tw('mw1580.kind.symbol', 'Symbol'), leader: tw('mw1580.kind.leader', 'Leader'), balloon: tw('mw1580.kind.balloon', 'Balloon') })[k] || k;
  /** MW.1580: what view `id` does not show because it sits on a body hidden there. */
  function hiddenOnBodies(id, sheet) {
    const list = (sheet?.bodyHidden || []).filter((q) => q.view === id);
    if (!list.length) return [];
    return [el('div', { dataset: { bodyHidden: String(list.length) } }, block(tw('mw1580.not_shown', 'Not shown: body hidden'),
      el('ul', { className: 'pc-list' }, ...list.map((q) => el('li', { dataset: { bodyHiddenRow: q.id } }, el('span', { className: 'grow pc-muted' }, kindWord(q.kind) + (q.text ? ' ' + q.text : '')))))))];
  }

  const tangentNone = () => el('p', { className: 'pc-note', style: 'grid-column:1 / -1', dataset: { tangentNone: '1' } }, t('draw.tangent.none'));   // MW.161

  /** "Add a view" and the list of the views on the shown sheet. */
  function viewsPanel(d) {
    const id = sheetNow(d);
    const add = named('add-view', selectInput([['', t('draw.panel.add_view_pick')], ['from3d', t('mw674.menu.from3d')], ...M.STANDARD_VIEWS.map((k) => [k, t('draw.std.' + k)]), ['flat', t('draw.name.flat')], ...namedViews().map((v) => ['named:' + v.id, t('mw737.views.saved', { name: v.name })])], '', (v) => { if (v === 'flat') addFlat(); else if (v === 'from3d') addFrom3d(); else if (v.startsWith('named:')) addSaved(v.slice(6)); else if (v) addStandard(v); }));
    const here = M.viewIds(d).filter((k) => M.viewSheet(d, k) === id);
    const hidden = ['front', 'top', 'right', 'iso'].filter((k) => M.layoutOf(d, k).hidden);
    const items = here.map((k) => viewRow(k, d))
      .concat(hidden.map((k) => el('li', { dataset: { viewHidden: k } }, el('span', { className: 'grow pc-muted' }, t('draw.panel.hidden_view', { view: viewName(k, d) })), btn(t('draw.panel.show_view'), () => commitDrawing(t('draw.undo.show_view'), (dd) => M.showView(dd, k)), 'pc-linkbtn'))));
    return block(t('draw.panel.views_here'), items.length ? el('ul', { className: 'pc-list' }, ...items) : el('p', { className: 'pc-note' }, t('draw.panel.no_views')),
      grid(field(t('draw.panel.add_view'), add)));
  }

  /** Messages about this sheet: views left out, and why the flat pattern is not there. */
  function sheetMessages(d, sheet, shown = null) {
    const out = [];
    if (!sheet) return out;
    // MW.897: one line for each view on the wrong side (the selected view says it in its own panel)
    for (const f of wrongSideViews(d, sheet)) if (f.view !== shown) out.push(msg(t('mw897.line', { view: viewName(f.view, d), why: sideWords(f, d) })));
    const flatIds = (d.views || []).filter((v) => v.type === 'flat').map((v) => v.id);
    if (sheet.omitted.some((k) => flatIds.includes(k))) out.push(msg(t('draw.err.flat', { why: st().data?.flatError || '' }), 'is-error'));
    const noRoom = sheet.omitted.filter((k) => !flatIds.includes(k) && !st().data?.missing?.includes(k));
    if (noRoom.length) out.push(msg(t('app.drawing.no_room', { list: noRoom.map((k) => viewName(k, d)).join(', ') })));
    const refused = st().data?.refused || {};   // MW.803
    for (const [k, why] of Object.entries(refused)) if (M.addedView(d, k)?.cross === 'revolved' && M.viewSheet(d, k) === sheet.sheetId) out.push(msg(t('mw803.msg.refused', { view: viewName(k, d), why: t('mw803.err.' + why) }), 'is-error'));
    const notMade = (st().data?.missing || []).filter((k) => !refused[k] && M.viewSheet(d, (d.breakouts || []).find((b) => b.id === k)?.of || k) === sheet.sheetId);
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
    const onCut = v?.cross === 'revolved';   // MW.752: no place, scale or sheet of its own
    if (!ctx.asm) {   // MW.829
      rows.push(field(t('mw829.name'), named('view-name', nameBox(id, d, (x, pasted) => rename(id, x, pasted)))));
      if (onCut) rows.push(el('p', { className: 'pc-note', style: 'grid-column:1 / -1' }, t('mw829.panel.no_label')));
    }
    if (v?.type === 'section' && v.line) rows.push(...crossRows(id, v));
    if (!isDetail && !onCut) rows.push(field(t('draw.panel.view_scale'), scaleSelect(t('draw.panel.scale_sheet'), lay.scale, 'view-scale', (x) => change(t('draw.undo.view_scale'), (dd) => M.setLayout(dd, id, { scale: x, at: m ? [r3(m.x + m.w / 2), r3(m.y + m.h / 2)] : null })))));
    if (v?.type === 'standard') rows.push(...orientationRows(id, v));   // MW.674
    if (parentOk(id, d) && basisOf(d, id)) {
      rows.push(field(t('mw674.panel.projected'), named('projected', selectInput([['', t('mw674.panel.projected_pick')], ...Object.keys(PROJ_SIDES).map((k) => [k, t('mw674.side.' + k)])], '', (x) => { if (x) addProjected(id, x); }))));
    }
    if (isDetail && defOf(d, id)) rows.push(...detailRows(id, defOf(d, id)));   // MW.661: sheet 1's detail has them here too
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
    if (sheets.length > 1 && !onCut) {
      rows.push(field(t('draw.panel.on_sheet'), named('move-sheet', selectInput(sheets.map((q, k) => [q.id, sheetName(q, k)]), M.viewSheet(d, id), (x) => { change(t('draw.undo.move_sheet'), (dd) => M.moveToSheet(dd, id, x)); showSheet(x); selectView(id); }))));
    }
    if (!onCut) rows.push(field(t('draw.panel.copy_to'), named('copy-sheet', selectInput([['', t('draw.panel.copy_pick')], ...sheets.map((q, k) => [q.id, sheetName(q, k)])], '', (x) => {
      if (!x) return;
      let made = null;
      try { change(t('draw.undo.copy_view'), (dd) => { made = M.copyView(dd, id, x); }, true); } catch (e) { status(e.message); return; }
      showSheet(x); selectView(made); status(t('draw.status.copied', { view: viewName(made) }));
    }))));
    // MW.161: tangent edges in this view (a flat pattern has none of its own to ask about)
    if (v?.type !== 'flat' && !v?.cross) {
      rows.push(field(t('draw.tangent.label'), named('view-tangent', selectInput([['', t('draw.tangent.sheet')], ['off', t('draw.tangent.off')], ['thin', t('draw.tangent.thin')], ['on', t('draw.tangent.on')]], lay.tangent || '', (x) => change(t('draw.tangent.undo'), (dd) => M.setLayout(dd, id, { tangent: x || null }), !!ctx.asm)))));
      if (st().data && !st().data.tangents) rows.push(tangentNone());
    }
    // MW.1131: hidden (dashed) edges in this view (own key: layout.hidden means the view is off the sheet)
    if (v?.type !== 'flat' && !v?.cross) {   // MW.1479: an assembly's views too
      rows.push(field(t('draw.hidden.label'), named('view-hidden-edges', selectInput([['', t('draw.hidden.sheet')], ['on', t('draw.hidden.on')], ['off', t('draw.hidden.off')]], lay.hiddenEdges || '', (x) => change(t('draw.hidden.undo'), (dd) => M.setLayout(dd, id, { hiddenEdges: x || null }))))));
    }
    // MW.1272: the saved view this view uses, and what it says for each body by itself
    if (lay.saved) rows.push(...savedRows(id, lay.saved));
    if (v?.type !== 'flat' && !v?.cross) rows.push(...perBodyRows(id, d, lay));
    // MW.1051: shown as lines, shaded with its lines, or shaded (a part's own views; a section, a detail or a flat pattern have no such choice)
    if (!ctx.asm && M.canShade(d, id)) {
      rows.push(field(t('draw.shade.label'), named('view-shade', selectInput([['', t('draw.shade.lines')], ['lines', t('draw.shade.with_lines')], ['only', t('draw.shade.only')]], M.shadeOf(d, id) || '', (x) => change(t('draw.undo.shade'), (dd) => M.setLayout(dd, id, { shade: x || null }))))));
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
    if (!onCut) rows.push(field(t('draw.panel.line_up'), named('line-up', selectInput(lineOptions, alValue, (x) => change(t('draw.undo.line_up'), (dd) => {
      if (x === '') M.setLayout(dd, id, { align: null, free: !!M.defaultAlign(dd, id), at: m ? [r3(m.x + m.w / 2), r3(m.y + m.h / 2)] : null });
      else if (x === 'fold') M.setLayout(dd, id, { align: null, free: null });
      else M.setLayout(dd, id, { align: { to: x.slice(2), axis: x.slice(0, 1) }, free: null });
    })))));
    if (m && !onCut) {
      const centre = [m.x + m.w / 2, m.y + m.h / 2];
      for (const [k, key] of [[0, 'draw.panel.pos_x'], [1, 'draw.panel.pos_y']]) rows.push(field(t(key), named('pos-' + 'xy'[k], numInput(r3(centre[k]), (x) => move(id, k ? 0 : x - centre[0], k ? x - centre[1] : 0)))));
    }
    const out = [el('p', { className: 'pc-props-sub', dataset: { drawView: id } }, m ? t('draw.panel.view_is', { view: viewName(id, d), scale: scaleLabel(m.s) }) : t('draw.panel.view_not_shown', { view: viewName(id, d) })), grid(...rows), ...hiddenOnBodies(id, sheet)];
    const wrong = sheet ? wrongSideViews(d, sheet).find((f) => f.view === id) : null;   // MW.897
    if (wrong) {
      out.push(el('div', { className: 'pc-block', dataset: { sideWarnPanel: id } }, msg(sideWords(wrong, d)),
        el('div', { className: 'pc-actions' }, named('view-put-back', btn(t('mw897.put_back'), () => putBack(id), 'pc-btn btn-line btn-xs-cc')))));
    }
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
    out.push(el('p', { className: 'pc-note' }, t(onCut ? 'mw752.panel.sits' : 'draw.panel.drag_note')));
    out.push(el('div', { className: 'pc-block pc-actions' }, named('view-delete', btn(t('app.btn.delete'), () => deleteView(id), 'pc-btn btn-line btn-danger btn-xs-cc is-danger')), named('view-done', btn(t('app.btn.done'), () => selectView(null)))));
    return out;
  }

  /** MW.752, MW.803: what a section along a line shows: the whole section, or the cut shape alone (removed or revolved). */
  function crossRows(id, v) {
    const set = (cross) => {
      const d = drawingOf();
      // a view, break or window made from this one has nowhere to be on a cut shape that sits on its parent or shows no body
      const used = cross && ((d.breakouts || []).some((b) => b.of === id) || (d.views || []).some((q) => q.of === id && !(cross === 'removed' && q.type === 'detail'))
        || (cross === 'revolved' && (M.descendants(d, id).length > 1 || (d.breaks || []).some((b) => b.of === id))));
      if (used) { status(t('mw752.err.used')); renderProps(); return; }
      const apply = () => commitDrawing(t('mw752.undo.show'), (dd) => {
        const q = M.addedView(dd, id);
        if (!q) return;
        if (cross) q.cross = cross; else delete q.cross;
        if (cross !== 'revolved') delete q.keepLines;
        M.setLayout(dd, id, { at: null, align: null, free: null, ...(cross === 'revolved' ? { scale: null, sheet: null, labelOffset: null } : {}) });
      }, { refetch: true });
      if (cross !== 'revolved' || v.line.length === 2) { apply(); return; }
      // MW.803: a stepped or aligned line is made first as it would be; where it cannot be placed truthfully, nothing changes
      const probe = JSON.parse(JSON.stringify(d)), before = JSON.stringify(d);
      M.addedView(probe, id).cross = cross;
      h.viewsOf(probe).then((data) => {
        if (!st() || JSON.stringify(drawingOf()) !== before) return;
        const why = data?.refused?.[id];
        if (why) { status(t('mw803.err.' + why), true); renderProps(); } else apply();
      }).catch((e) => { status(e.message); renderProps(); });
    };
    const rows = [field(t('mw752.panel.shows'), named('cross', selectInput([['', t('mw752.shows.whole')], ['removed', t('mw752.shows.removed')], ['revolved', t('mw752.shows.revolved')]], v.cross || '', set)))];
    if (v.cross === 'revolved') {
      const box = check(t('mw752.panel.break_lines'), !v.keepLines, (on) => commitDrawing(t('mw752.undo.lines'), (dd) => { const q = M.addedView(dd, id); if (q) { if (on) delete q.keepLines; else q.keepLines = true; } }));
      box.dataset.draw = 'break-under';
      box.style.gridColumn = '1 / -1';
      rows.push(box);
    }
    if (v.cross) rows.push(el('p', { className: 'pc-note', style: 'grid-column:1 / -1' }, t('mw752.panel.note')));
    if (v.line.length > 2) rows.push(el('p', { className: 'pc-note', style: 'grid-column:1 / -1' }, t('mw803.panel.legs')));
    return rows;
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
    if (isMany(tool)) {   // MW.193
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
  return { snapView, addFrom3d, detailRows, detailShape, detailWords, grips, gripDrag, gripDrop, addFaceView, toolPanel, finishTool, hitOn, sheetNow, viewName, withDrag, selectView, viewUnder, viewDragStart, viewDragMove, viewDrop, startTool, click, addStandard, addFlat, addSheet, showSheet, deleteView, sheetPanel, viewsPanel, viewPanel, sheetMessages, withFlat, key, sheetsForPdf };
}
