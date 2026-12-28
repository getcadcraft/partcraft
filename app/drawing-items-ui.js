/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-items-ui.js (0.12 ORS4.13, ORS4.14): the tools and panels of the things added to a sheet (notes, leaders, tables,
 * hatch, pictures, free lines, revision tags, welding symbols' copy and paste, align and space), of the revision table's
 * Issue revision step, and, on an assembly drawing, of balloons and the parts list. Mounted by drawing-export-ui.js; the
 * store is drawing-items.js, the geometry drawing-items-draw.js, the assembly side asm-sheet.js / asm-drawing-ui.js.
 */
import { dropFramesOf } from './drawing-dim-store.js';   // MW.1755
import { keepPlace } from './drawing-frames.js';   // MW.1755
import { endRows, extRows, drawingEndRows } from './drawing-ends-ui.js';   // MW.1725, MW.1755
import { ew } from './drawing-ends-words.js';
import { FIELDS } from './drawing-border.js';   // 0.16 MW.1021
import { moveOrdinate } from './drawing-ordinate.js';   // MW.188
import * as I from './drawing-items.js';
import * as SY from './drawing-symbols.js';   // ORS4.42
import * as D from './drawing-items-draw.js';
import * as PL from './asm-parts-list.js';
import { cutTableRows, hasDriveRows } from './drawing-cut-table.js';   // FX.1026
import * as BL from './drawing-body-list.js';   // 0.15 FX.1026: the bodies of a part: the list and balloons that point at them
import { pickColumns } from './partprops-ui.js';   // 0.14 MW.146
import { propColumns } from './bom.js';
import * as S from './asm-sheet.js';
import * as G from './gdt.js';
import { newTable, setCell, insertRows, deleteRows, insertCols, deleteCols, setColWidth, setRowHeight, setRowKind, moveCols, moveColsWhy, anchorOf, ALIGNS, parseDelimited, tableFromRows, toCsv, cellText } from './draftkit/tables.js';
import { nextRevision } from './drawing.js';
import { configRecord, assemblyRecord, parameterChoices, propChoices, asmPropChoices, TABLE_MAX_COLS } from './drawing-config-table.js';   // 0.14 MW.245
import { viewSheet, layoutOf, setLayout, gridStep, snapTo, snapMove } from './drawing-model.js';
import { noteAt } from './drawing-dims.js';
import { MAX_REVISIONS } from './part.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { parsePat } from './draftkit/patfile.js';   // ORS4.42
import { readBitmap, FILE_ACCEPT } from './picture-kind.js';   // 0.14 MW.546

export const ITEM_TOOLS = ['note', 'leader', 'table', 'hatch', 'hatchpoly', 'picture', 'line', 'polyline', 'rect', 'circle', 'guide', 'revtag', 'balloon', 'rebind'];
export const ITEM_ACTIONS = ['issuerev', 'autoballoon', 'partslist', 'partscsv', 'copy', 'paste', 'duplicate', ...I.ALIGN_HOW.map((h) => 'align-' + h)];
let CLIP = null;   // the copied symbols: kept while the page is open, so they paste into another drawing too

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const today = () => new Date().toISOString().slice(0, 10);
const shownText = (s) => String(s).replace(/\\P/g, '\n');

export function mountDrawingItems(h) {
  const { composeFor, ctx, drawingOf, commitDrawing, composeShow, status, renderProps, updateTools, field, numInput, textInput, selectInput, check, btn, msg, ask, download, viewAt } = h;
  const st = () => ctx.drawingState;
  const commit = (label, fn, opts) => commitDrawing(label, fn, opts);
  const sheetNow = () => st().sheetId || 's1';
  const refuse = (fn) => { try { return fn(); } catch (e) { status(e.message, true); return null; } };

  // ------------------------------------------------ the selection
  const selected = () => [...new Set([st()?.sel, ...(st()?.also || [])].filter(Boolean))];
  /** A press on something; with Shift it is added to (or taken from) what is selected. */
  function press(id0, add) {
    const id = String(id0).split('#')[0];   // MW.79: the end handle of an alignment line selects the line
    const S0 = st();
    if (add && S0.sel && S0.sel !== id) {
      const all = new Set(selected());
      if (all.has(id)) all.delete(id); else all.add(id);
      const list = [...all]; S0.sel = list[0] || null; S0.also = list.slice(1);
    } else if (!(S0.also || []).includes(id) && S0.sel !== id) { S0.sel = id; S0.also = []; }   // a press on one of several keeps them all (to drag them together)
  }
  const entriesOf = (sheet) => [...(sheet?.items || []), ...(sheet?.notes || []), ...(sheet?.dims || [])];
  /** MW.439: a view's label is picked as 'vl:<view>'; its place is layout[view].labelOffset, sheet mm from the usual place. */
  const labelView = (id) => (String(id).startsWith('vl:') ? String(id).slice(3) : null);
  const labelAt = (d, v, off) => setLayout(d, v, { labelOffset: off && (off[0] || off[1]) ? [r4(off[0]), r4(off[1])] : null });
  /** MW.439: a right-click on a view's label picks it and opens a small menu with Reset label position. → true when it opened. */
  function labelMenu(id, e) {
    const lv = labelView(String(id).split('#')[0]);
    if (!lv || !st().sheet?.viewLabels?.some((x) => x.id === String(id).split('#')[0])) return false;
    press(id, false);
    document.querySelector('[data-label-menu]')?.remove();
    const menu = el('div', { className: 'pc-ctxmenu', role: 'menu', dataset: { labelMenu: '1' }, style: `position:fixed;z-index:2000;left:${e.clientX}px;top:${e.clientY}px;background:var(--sheet-2,#fff);border:1px solid var(--line,#888);border-radius:4px;padding:.2rem;box-shadow:0 2px 8px #0004` },   // i18n-ignore: CSS text
      el('button', { type: 'button', role: 'menuitem', className: 'pc-btn btn-line btn-xs-cc', dataset: { labelMenuReset: '1' }, onclick: () => { menu.remove(); commit(t('draw.label.undo.reset'), (dd) => labelAt(dd, lv, null)); } }, t('draw.label.reset')));
    const gone = (ev) => { if (ev.type === 'keydown' && ev.key !== 'Escape') return; if (ev.type === 'pointerdown' && menu.contains(ev.target)) return; menu.remove(); document.removeEventListener('pointerdown', gone, true); document.removeEventListener('keydown', gone, true); };
    document.addEventListener('pointerdown', gone, true); document.addEventListener('keydown', gone, true);
    document.body.append(menu);
    return true;
  }
  const select = (id) => { st().sel = id; st().also = []; st().view = null; st().tool = null; st().pts = null; updateTools(); composeShow(); renderProps(); };

  /** Move one thing on the sheet by (dx, dy) mm, whatever it is. */
  function moveOne(d, id, dx, dy, sheet) {
    const ord = /^(o\d+)(?:#(\d+))?$/.exec(id);   // MW.188: a number slides along its row; a series moves its row
    if (ord) { moveOrdinate(d, ord[1], ord[2] === undefined ? null : Number(ord[2]), dx, dy, sheet); return; }
    const end = /^(a[1-9]\d*)#([ab])$/.exec(id);   // MW.79: one end of an alignment line
    if (end) {
      const g = I.itemById(d, end[1]);
      if (g?.kind !== 'guide') return;
      const p = [r4(g[end[2]][0] + dx), r4(g[end[2]][1] + dy)], o = g[end[2] === 'a' ? 'b' : 'a'];
      if (Math.hypot(p[0] - o[0], p[1] - o[1]) > I.GUIDE_MIN) g[end[2]] = p;
      return;
    }
    if (id === 'pl') {
      const box = sheet.items.find((q) => q.id === 'pl')?.box;
      if (!box || !d.partsList) return;
      d.partsList.at = [r4(box[2] + dx), r4(box[1] + dy)];
      if (sheet.sheetId !== 's1') d.partsList.sheet = sheet.sheetId;
      return;
    }
    const lv = labelView(id);
    // MW.724: a label not yet moved by hand may stand off its usual place (taller text, a dimension under the view): `rest`
    if (lv) { const o = layoutOf(d, lv).labelOffset || sheet?.viewLabels?.find((q) => q.id === id)?.rest || [0, 0]; labelAt(d, lv, [o[0] + dx, o[1] + dy]); return; }
    const item = I.itemById(d, id);
    if (item) { I.moveItem(item, dx, dy, item.view ? sheet.maps[item.view] : null); return; }
    const n = (d.notes || []).find((q) => q.id === id) || d.dims?.find((q) => q.id === id);
    if (!n || n.dim !== undefined) return;   // MW.1755: a frame on a dimension moves with the dimension, not by itself
    const shift = (q) => { q.off = [+(q.off[0] + dx).toFixed(4), +(q.off[1] + dy).toFixed(4)]; };
    shift(n);
    for (const q of d.notes || []) if (q.dim === id) shift(q);   // its kept place goes along
  }
  const dragged = (id) => (String(id).includes('#') ? [id] : selected().includes(id) ? selected() : [id]);
  // ------------------------------------------------ MW.737: the snap grid
  /** The point of a thing that the grid holds, in sheet mm, or null when it is not one that snaps. */
  function snapPoint(d, id, sheet) {
    const item = I.itemById(d, id), e = entriesOf(sheet).find((q) => q.id === id);
    if (item) {
      const m = item.view ? sheet.maps[item.view] : null;
      if (item.view && !m) return null;
      if (item.kind === 'leader' || item.kind === 'balloon') { const a = e?.anchor || m.toSheet(...item.at); return [a[0] + item.off[0], a[1] + item.off[1]]; }
      const p = item.kind === 'sketch' ? item.pts[0] : item.kind === 'hatch' ? item.loops[0] : item.kind === 'guide' ? item.a : item.at;
      return m ? m.toSheet(p[0], p[1]) : [p[0], p[1]];
    }
    if ((d.notes || []).some((q) => q.id === id)) return e?.place || null;
    const dim = d.dims?.find((q) => q.id === id);
    return dim && e?.ref ? [e.ref[0] + dim.off[0], e.ref[1] + dim.off[1]] : null;
  }
  /** The drag (dx, dy) of `id` changed so that it ends on the grid; several selected things move by the same amount. */
  function snapDrag(d, id, dx, dy) {
    const step = gridStep(d);
    if (!step || (!dx && !dy) || String(id).includes('#')) return [dx, dy];
    const p = snapPoint(d, id, st().baseSheet || st().sheet);
    return p ? snapMove(p, dx, dy, step) : [dx, dy];
  }
  /** The drawing as it would be with the drag in hand dropped here (for the picture while dragging). */
  function preview(d, drag) {
    const c = { ...d, notes: JSON.parse(JSON.stringify(d.notes || [])), ...(d.dims ? { dims: JSON.parse(JSON.stringify(d.dims)) } : {}), ...(d.ordinates ? { ordinates: JSON.parse(JSON.stringify(d.ordinates)) } : {}), ...(d.items ? { items: d.items.map((q) => (q.kind === 'picture' ? { ...q, at: [...q.at] } : JSON.parse(JSON.stringify(q)))) } : {}), ...(d.partsList ? { partsList: { ...d.partsList } } : {}) };
    const [dx, dy] = snapDrag(d, drag.id, drag.dx, drag.dy);
    for (const id of dragged(drag.id)) moveOne(c, id, dx, dy, st().baseSheet || st().sheet);
    return c;
  }
  function drop(id, dx0, dy0) {
    const ids = dragged(id), sheet = st().baseSheet || st().sheet;
    const [dx, dy] = snapDrag(drawingOf(), id, dx0, dy0);
    if (ids.every((k) => (drawingOf().notes || []).some((q) => q.id === k && q.dim !== undefined))) { composeShow(); status(t('mw1755.frame_drag')); return; }   // MW.1755
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) { composeShow(); return; }
    commit(ids.length > 1 ? t('draw.item.undo.move_many') : t('draw.item.undo.move'), (d) => { for (const k of ids) moveOne(d, k, dx, dy, sheet); snapToLines(d, ids, dx, dy, sheet); });
  }

  // ------------------------------------------------ alignment lines (MW.79)
  const guidesShown = (d) => !d.hideGuides;
  /** 3 mm on the screen: about twelve pixels, whatever the zoom (never under 1.5 or over 6 sheet millimetres). */
  const snapTol = () => Math.min(6, Math.max(1.5, 12 / (ctx.sheetView?.view?.k || 4)));
  /** After a drop: an attachable thing within reach of a visible line goes onto it; one dragged away from its line is let go. */
  function snapToLines(d, ids, dx, dy, sheet) {
    if (!I.guidesOf(d).length) return;
    const tol = snapTol(), here = I.guidesOf(d, sheetNow()).filter((g) => !g.hidden && guidesShown(d));
    for (const id of ids) {
      if (id.includes('#') || id === 'pl') continue;
      const q = I.itemById(d, id) || (d.notes || []).find((n) => n.id === id);
      if (!I.canAttach(q) || q.dim !== undefined) continue;
      const e = entriesOf(sheet).find((x) => x.id === id);
      if (!e?.box) continue;
      const was = e.place || I.refPoint(e.kind, e.box), p = [was[0] + dx, was[1] + dy];
      let best = null;
      for (const g of here) { if (ids.includes(g.id)) continue; const r = I.onGuide(g, p); if (r.dist <= tol && (!best || r.dist < best.dist)) best = { g, dist: r.dist }; }
      if (best) I.attach(d, id, best.g.id, p); else I.letGoIfFar(d, id, p, tol);
    }
  }
  /** Put everything that sits on a line back on it, with the moves Align uses; Even writes the new places. Several passes: a leader note's box changes sides. */
  function settle() {
    const d = drawingOf();
    if (!d || !st()?.data || !I.guidesOf(d).some((g) => [...(d.items || []), ...(d.notes || [])].some((q) => q.on === g.id))) return;
    const sheets = [...new Set(I.guidesOf(d).map((g) => g.sheet))];
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const sid of sheets) {
        let sheet;
        try { sheet = composeFor(d, sid); } catch { return; }
        const mine = new Set(I.guidesOf(d, sid).map((g) => g.id));
        const moves = I.allGuideMoves(d, entriesOf(sheet)).filter((m) => mine.has((I.itemById(d, m.id) || (d.notes || []).find((n) => n.id === m.id))?.on));
        for (const m of moves) moveOne(d, m.id, m.dx, m.dy, sheet);
        if (moves.length) { moved = true; I.setPlaces(d, moves); }
        else I.setPlaces(d, I.guidesOf(d, sid).flatMap((g) => I.guideMoves(d, g.id, entriesOf(sheet))));
      }
      if (!moved) break;
    }
  }
  function nudge(dx, dy) {
    if (!selected().length) return false;
    const sheet = st().sheet;
    // MW.188: with one number of an ordinate series picked, the arrow along the row moves that number
    const p = st().ordPick, row = p && sheet.ordinates?.find((q) => q.id === p.id);
    const ids = selected().map((k) => (row && k === p.id && (row.axis === 'x' ? dx : dy) ? k + '#' + p.n : k));
    commit(t('draw.item.undo.move'), (d) => { for (const k of ids) moveOne(d, k, dx, dy, sheet); });
    return true;
  }
  /** Delete everything selected (symbols, added things, dimensions, marks). */
  function removeSelected() {
    const ids = selected().filter((k) => k !== 'pl' && !labelView(k));
    if (!ids.length) { if (st().sel === 'pl') { commit(t('draw.pl.undo.hide'), (d) => { d.partsList.hidden = true; }); select(null); status(t('draw.pl.hidden')); } return; }
    commit(t('draw.item.undo.delete'), (d) => {
      d.notes = (d.notes || []).filter((q) => !ids.includes(q.id));
      for (const id of ids) I.removeItem(d, id);
      for (const key of ['dims', 'marks', 'ordinates']) if (d[key]) { d[key] = d[key].filter((q) => !ids.includes(q.id)); if (!d[key].length) delete d[key]; }
      dropFramesOf(d);   // MW.1755
    });
    select(null);
    status(t('draw.item.deleted', { n: ids.length }));
  }

  // ------------------------------------------------ copy, paste, align
  function copy(cut = false) {
    const c = I.copyObjects(drawingOf(), selected());
    anchorNow(c);
    const n = c.notes.length + c.items.length;
    if (!n) { status(t('draw.item.copy_none')); return false; }
    CLIP = c;
    if (cut) { removeSelected(); status(t('draw.item.cut', { n })); } else status(t('draw.item.copied', { n }));
    return true;
  }
  /** MW.737: a copied symbol's or leader's view point is brought up to date with the edge it holds. */
  function anchorNow(clip) {
    const model = h.model?.();
    for (const q of clip.notes) if (q.dim !== undefined) keepPlace(q, st().sheet?.notes?.find((x) => x.id === q.id), st().sheet?.maps?.[q.view]);   // MW.1755
    for (const q of [...clip.notes, ...clip.items]) {
      const m = q.ref && st().sheet?.maps?.[q.view];
      if (m) q.at = noteAt(q, model, m).at.map(r4);
    }
  }
  /** MW.737: pasted into another part, a symbol or leader lets go of an edge that is not there at the point it was copied from. */
  function letGoStrays(d, ids, maps) {
    const model = h.model?.();
    for (const q of [...(d.notes || []), ...(d.items || [])]) {
      if (!ids.includes(q.id) || !q.ref || !maps[q.view]) continue;
      const held = noteAt(q, model, maps[q.view]);
      if (held.lost || Math.hypot(held.at[0] - q.at[0], held.at[1] - q.at[1]) > 0.01) delete q.ref;
    }
  }
  function paste({ inPlace = false, clip = CLIP } = {}) {
    if (!clip) { status(t('draw.item.paste_none')); return; }
    let made = [];
    const maps = st().sheet.maps;
    refuse(() => commit(t('draw.item.undo.paste'), (d) => {
      made = I.pasteObjects(d, clip, { sheetId: sheetNow(), maps, shift: inPlace ? [0, 0] : [6, -6], hasInst: ctx.asm ? (id) => ctx.asm.hasInstance(id) : null });
      letGoStrays(d, made, maps);
    }, { asIs: true }));   // MW.178: a copy keeps its color, black included
    if (!made.length) { status(t('draw.item.paste_nothing_fits')); return; }
    st().sel = made[0]; st().also = made.slice(1); composeShow(); renderProps();
    status(t('draw.item.pasted', { n: made.length }));
  }
  /** MW.737: the notes, symbols and added things that lie wholly inside the box dragged from a to b (sheet mm); Shift adds. */
  function selectBox(a, b, add = false) {
    const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    const inside = [...(st().sheet.items || []).filter((q) => q.id !== 'pl'), ...(st().sheet.notes || [])]
      .filter((q) => q.box && q.box[0] >= x0 && q.box[2] <= x1 && q.box[1] >= y0 && q.box[3] <= y1).map((q) => q.id);
    const ids = [...new Set([...(add ? selected() : []), ...inside])];
    st().sel = ids[0] || null; st().also = ids.slice(1); st().view = null; st().tool = null; st().pts = null;
    updateTools(); composeShow(); renderProps();
    status(t('draw.item.selected', { n: ids.length }));
  }
  // MW.737: what was duplicated is also kept for Paste, so it can go on into another part's drawing
  const duplicate = () => { const c = I.copyObjects(drawingOf(), selected()); anchorNow(c); if (c.notes.length + c.items.length) { CLIP = c; paste({ clip: c }); } else status(t('draw.item.copy_none')); };
  function align(how) {
    const boxes = entriesOf(st().sheet).filter((q) => selected().includes(q.id));
    const moves = I.alignMoves(boxes, how);
    if (!moves.length) { status(t(how.endsWith('space') ? 'draw.item.align_need3' : 'draw.item.align_need2'), true); return; }
    const sheet = st().sheet;
    commit(t('draw.item.undo.align'), (d) => { for (const m of moves) moveOne(d, m.id, m.dx, m.dy, sheet); });
    status(t('draw.item.aligned', { n: moves.length }));
  }
  function selectAll() {
    const ids = [...(st().sheet.items || []).filter((q) => q.id !== 'pl'), ...(st().sheet.notes || [])].filter((q) => q.box).map((q) => q.id);
    st().sel = ids[0] || null; st().also = ids.slice(1); composeShow(); renderProps();
    status(t('draw.item.selected', { n: ids.length }));
  }

  // ------------------------------------------------ making things
  function add(label, def, said, also = null) {
    let id = null;
    if (!refuse(() => { commit(label, (d) => { id = I.addItem(d, def); also?.(d); }); return true; })) return null;
    select(id);
    if (said) status(said);
    return id;
  }
  const done = () => { st().pts = null; st().pend = null; };

  const words = { guide: 'draw.item.click.guide', note: 'draw.item.click.note', leader: 'draw.item.click.leader', table: 'draw.item.click.table', hatch: 'draw.item.click.hatch', hatchpoly: 'draw.item.click.hatchpoly', picture: 'draw.item.click.picture', line: 'draw.item.click.line', polyline: 'draw.item.click.polyline', rect: 'draw.item.click.rect', circle: 'draw.item.click.circle', revtag: 'draw.item.click.revtag', balloon: 'draw.item.click.balloon', rebind: 'draw.item.click.rebind' };
  function startTool(tool) {
    done();
    status(t(words[tool]), true);
    if (tool === 'picture') choosePicture();
  }

  /** A picture file → a JPEG on white, at most 1600 pixels on its long side and within the size a drawing keeps. */
  async function pictureData(file) {
    const { bitmap: bmp } = await readBitmap(file);   // 0.14 MW.546: the same formats as reference pictures, kind by first bytes
    let side = 1600, quality = 0.88;
    for (let i = 0; i < 8; i++) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bmp, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', quality);
      if (data.length <= I.MAX_PICTURE) return { data, px: c.width, py: c.height };
      side = Math.round(side * 0.75); quality = Math.max(0.6, quality - 0.06);
    }
    throw new Error(t('draw.item.err.picture_big'));
  }
  // ORS4.42: hatch patterns read from .pat files: remembered in this browser, and kept on each hatch that uses one
  const PAT_KEY = 'partcraft.drawingPatterns';
  const storedPatterns = () => { try { const a = JSON.parse(localStorage.getItem(PAT_KEY) || '[]'); return Array.isArray(a) ? a.map((q) => ({ name: String(q?.name || ''), lines: I.readPatDef(q?.lines) })).filter((q) => /^[A-Z0-9_-]{1,31}$/.test(q.name) && q.lines) : []; } catch { return []; } };
  const ownPatterns = (d) => new Map([...storedPatterns().map((q) => [q.name, q.lines]), ...(d?.items || []).filter((q) => q.kind === 'hatch' && q.patdef).map((q) => [q.pattern, q.patdef])]);
  function patternFileButton(use) {
    return btn(t('draw.pat.load'), () => {
      const input = el('input', { type: 'file', accept: '.pat,text/plain', hidden: true, dataset: { patFile: '1' } });
      input.addEventListener('change', async () => {
        const f = input.files?.[0];
        input.remove();
        if (!f) return;
        const read = f.size <= 2e6 ? parsePat(await f.text()) : { patterns: [], skipped: 0 };
        const found = read.patterns.map((q) => ({ name: q.name.replace(/[^A-Z0-9_-]/g, '_').slice(0, 31), lines: I.readPatDef(q.lines) })).filter((q) => q.name && q.lines && !D.patternNames().includes(q.name));
        if (!found.length) { status(t('draw.pat.none', { file: f.name }), true); return; }
        const rest = storedPatterns().filter((q) => !found.some((n) => n.name === q.name));
        try { localStorage.setItem(PAT_KEY, JSON.stringify([...found, ...rest].slice(0, 60))); } catch { /* full or blocked: the hatch still carries its own */ }
        use(found[0]);
        status(t('draw.pat.loaded', { n: found.length, name: found[0].name }));
      });
      for (const old of document.querySelectorAll('input[data-pat-file]')) old.remove();
      document.body.append(input);
      input.click();
    }, 'pc-btn btn-line btn-xs-cc span', { dataset: { patLoad: '1' } });
  }
  function choosePicture() {
    const input = el('input', { type: 'file', accept: FILE_ACCEPT, hidden: true, dataset: { pictureFile: '1' } });
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f || st()?.tool !== 'picture') return;
      try { st().pend = await pictureData(f); status(t('draw.item.click.picture_place'), true); }
      catch (e) { status(t('draw.item.err.picture', { error: e.code ? t(e.code, e.vars || {}) : e.message }), true); }
    });
    for (const old of document.querySelectorAll('input[data-picture-file]')) old.remove();
    document.body.append(input);
    input.click();
  }

  /** FX.1026: on a part drawing the Parts list button places the structural members' cut list (identical pieces grouped, with a quantity) as a table. */
  function partsListPart() {
    const bodies = hasDriveRows(ctx.part, ctx.regen) ? [] : BL.bodyListRows(ctx.part, ctx.regen);   // 0.16 MW.1174: a frame with drives lists its cut list; 0.15 FX.1026: two or more bodies: the bodies list (identical ones counted, with mass)
    const rows = bodies.length ? bodies : cutTableRows(ctx.part, ctx.regen);
    if (!rows.length) { status(t('draw.pl.part_none'), true); return; }
    st().cutNext = bodies.length ? 'bodies' : true; h.tool('table');
    status(t(bodies.length ? 'draw.bl.place' : 'draw.pl.part_place', { n: rows.length - 1 }), true);
  }
  async function newTableAt(x, y) {
    if (st().cutNext) {
      const bodies = st().cutNext === 'bodies';
      st().cutNext = false;
      const got = bodies ? BL.bodyListRows(ctx.part, ctx.regen) : cutTableRows(ctx.part, ctx.regen);
      if (got.length) {
        const measure = (s, hh) => D.textWidth(s, hh);
        const rec = bodies ? BL.bodyListRecord(got, { measure }) : tableFromRows(got, { h: 2.5, header: true, title: t('weld.ui.cut_list'), measure });
        if (rec) { add(t(bodies ? 'draw.bl.undo' : 'draw.pl.undo.part'), { kind: 'table', sheet: sheetNow(), at: [r4(x), r4(y)], table: rec, ...(bodies ? { bodies: true } : {}) }, t(bodies ? 'draw.bl.placed' : 'draw.pl.part_placed', { n: got.length - 1 })); return; }
      }
    }
    const body = el('div', { className: 'pc-props' });
    const rows = el('input', { type: 'number', className: 'pc-input', id: 'pc-table-rows', value: '3', min: '1', max: '60' });
    const cols = el('input', { type: 'number', className: 'pc-input', id: 'pc-table-cols', value: '3', min: '1', max: '12' });
    const title = el('input', { type: 'text', className: 'pc-input', id: 'pc-table-title', maxLength: 80, placeholder: t('draw.table.title_ph') });
    const paste = el('textarea', { className: 'pc-input span', id: 'pc-table-paste', rows: 4, 'aria-label': t('draw.table.paste'), placeholder: t('draw.table.paste_ph') });
    const typed = [...field(t('draw.table.rows'), rows), ...field(t('draw.table.cols'), cols), ...field(t('draw.table.title'), title), el('span', { className: 'span pc-note' }, t('draw.table.paste')), paste];
    // 0.14 MW.245: a part with configurations can have them listed
    const part = !ctx.asm && ctx.part?.configs?.rows.length ? ctx.part : null;
    const bom = ctx.asm ? ctx.asm.info(drawingOf()).bom : null;   // 0.14 MW.553: an assembly drawing can hold one too
    let kind = null, ticks = [], propTicks = [];
    if (part || bom?.length) {
      kind = el('select', { className: 'pc-input', id: 'pc-table-kind', dataset: { tableKind: '' } }, el('option', { value: 'typed' }, t('mw245.table.kind_typed')), el('option', { value: 'configs' }, t(bom ? 'mw553.table.kind_asm' : 'mw245.table.kind_configs')));
      ticks = part ? parameterChoices(part).map((p) => ({ name: p.name, box: el('input', { type: 'checkbox', checked: p.set, dataset: { tableParam: p.name } }) })) : [];
      propTicks = (part ? propChoices(part) : asmPropChoices(bom)).map((n) => ({ name: n, box: el('input', { type: 'checkbox', checked: false, dataset: { tableProp: n } }) }));
      const list = el('div', { className: 'span', hidden: true }, ...(ticks.length ? [el('p', { className: 'pc-note' }, t('mw245.table.columns')), ...ticks.map((x) => el('label', { className: 'pc-check' }, x.box, ' ', x.name))] : []), ...(propTicks.length ? [el('p', { className: 'pc-note' }, t('mw553.table.props')), ...propTicks.map((x) => el('label', { className: 'pc-check' }, x.box, ' ', x.name))] : []));
      kind.addEventListener('change', () => { for (const n of typed) n.hidden = kind.value === 'configs'; list.hidden = kind.value !== 'configs'; });
      body.append(...field(t('mw245.table.kind'), kind), list);
    }
    body.append(...typed);
    const key = await ask({ title: t('draw.table.new'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['make', t('draw.table.make'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key !== 'make' || !st()) return;
    if (kind?.value === 'configs') {
      const props = propTicks.filter((p) => p.box.checked).map((p) => p.name);
      const cols = ticks.filter((p) => p.box.checked).map((p) => p.name).slice(0, TABLE_MAX_COLS);
      const cfg = { cols, ...(props.length ? { props: props.slice(0, TABLE_MAX_COLS - cols.length) } : {}), ...(bom ? { asm: true } : {}), h: 2.5 };
      const measure = (s, hh) => D.textWidth(s, hh);
      add(t('mw245.table.undo.add'), { kind: 'table', sheet: sheetNow(), at: [r4(x), r4(y)], table: (bom ? assemblyRecord(bom, cfg, { measure }) : configRecord(part, cfg, { measure })).rec, cfg }, t('mw245.table.placed'));
      return;
    }
    let rec;
    if (paste.value.trim()) {
      const got = parseDelimited(paste.value).rows.slice(0, 100).map((r) => r.slice(0, 15));
      rec = tableFromRows(got, { h: 2.5, header: got.length > 1, title: title.value.trim(), measure: (s, hh) => D.textWidth(s, hh) });
    } else {
      const nr = Math.max(1, Math.min(60, Number(rows.value) || 3)), nc = Math.max(1, Math.min(12, Number(cols.value) || 3));
      rec = newTable({ rows: nr, cols: nc, h: 2.5, title: !!title.value.trim(), header: true, width: 26 });
      if (title.value.trim()) rec = setCell(rec, 0, 0, title.value.trim());
    }
    if (!rec) { status(t('draw.table.err'), true); return; }
    add(t('draw.item.undo.table'), { kind: 'table', sheet: sheetNow(), at: [r4(x), r4(y)], table: rec }, t('draw.item.placed.table'));
  }

  /** The straight lines on this sheet a hatch can be bounded by: the views' drawn lines and the free lines. */
  function boundaryLines(viewId) {
    const sh = st().sheet, out = [];
    const m = viewId ? sh.maps[viewId] : null;
    const src = m && st().data.views[m.kind === 'detail' ? null : m.id];
    if (m && src) for (const g of m.split([...src.visible, ...(src.cut || [])])) out.push([...m.toSheet(g[0], g[1]), ...m.toSheet(g[2], g[3])]);
    for (const q of sh.items || []) if (q.kind === 'sketch' && q.segs) out.push(...q.segs);   // free lines can close an area too
    return out;
  }
  function hatchAt(x, y) {
    const hit = viewAt(x, y);
    const m = hit ? st().sheet.maps[hit.view] : null;
    const lines = boundaryLines(hit?.view);
    const loops = lines.length ? D.hatchAreaAt(lines, [x, y]) : null;
    if (!loops) { status(t(m && !st().data.views[m.id] ? 'draw.item.err.no_area_view' : 'draw.item.err.no_area'), true); return; }
    const kept = loops.map((l) => { const o = []; for (let i = 0; i + 1 < l.length; i += 2) o.push(...(m ? m.fromSheet(l[i], l[i + 1]) : [l[i], l[i + 1]]).map(r4)); return o; });
    if (kept.reduce((s, l) => s + l.length / 2, 0) > I.MAX_POINTS) { status(t('draw.item.err.no_area'), true); return; }
    add(t('draw.item.undo.hatch'), { kind: 'hatch', ...(m ? { view: m.id } : { sheet: sheetNow() }), loops: kept, pattern: 'ANSI31', scale: 1, angle: 0 }, t('draw.item.placed.hatch'));
  }

  /** A free-line point: on a view it is kept in the view's millimetres (it moves with the view), else on the sheet. */
  function penPoint(x, y, viewId) {
    if (viewId === undefined) {
      const hit = viewAt(x, y);
      return hit ? { view: hit.view, p: hit.at, sheet: st().sheet.maps[hit.view].toSheet(...hit.at) } : { view: null, p: [r4(x), r4(y)], sheet: [x, y] };
    }
    if (!viewId) return { view: null, p: [r4(x), r4(y)], sheet: [x, y] };
    const m = st().sheet.maps[viewId], over = viewAt(x, y);
    const uv = over?.view === viewId ? over.at : m.fromSheet(x, y).map(r4);
    return { view: viewId, p: uv, sheet: m.toSheet(...uv) };
  }
  function finishLine(tool, closed) {
    const P = st().pts;
    if (!P || P.list.length < 2) return false;
    const shape = tool === 'rect' || tool === 'circle' || tool === 'line' ? tool : 'poly';
    const host = P.view ? { view: P.view } : { sheet: sheetNow() };
    if (tool === 'hatchpoly') {
      if (P.list.length < 3) return false;
      done();
      add(t('draw.item.undo.hatch'), { kind: 'hatch', ...host, loops: [P.list.flat()], pattern: 'ANSI31', scale: 1, angle: 0, outline: true }, t('draw.item.placed.hatch'));
    } else {
      done();
      add(t('draw.item.undo.line'), { kind: 'sketch', ...host, shape, pts: P.list, pen: 'visible', ends: 'none', ...(closed ? { closed: true } : {}) }, t('draw.item.placed.line'));
    }
    return true;
  }
  function lineClick(tool, x, y) {
    const S0 = st();
    if (!S0.pts) { const q = penPoint(x, y); S0.pts = { view: q.view, list: [q.p], sheetPts: [q.sheet] }; composeShow(); status(t(tool === 'circle' ? 'draw.item.click.circle2' : tool === 'rect' ? 'draw.item.click.rect2' : tool === 'line' ? 'draw.item.click.line2' : 'draw.item.click.polyline2'), true); return; }
    const q = penPoint(x, y, S0.pts.view);
    const near = (a) => Math.hypot(a[0] - x, a[1] - y) < 1.5;
    if (tool === 'polyline' || tool === 'hatchpoly') {
      if (S0.pts.list.length >= 3 && near(S0.pts.sheetPts[0])) { finishLine(tool, true); return; }
      if (near(S0.pts.sheetPts[S0.pts.sheetPts.length - 1])) { finishLine(tool, false); return; }
      if (S0.pts.list.length < 500) { S0.pts.list.push(q.p); S0.pts.sheetPts.push(q.sheet); }
      composeShow();
      return;
    }
    if (Math.hypot(q.sheet[0] - S0.pts.sheetPts[0][0], q.sheet[1] - S0.pts.sheetPts[0][1]) < 0.5) { status(t('draw.item.err.same_point'), true); return; }
    S0.pts.list.push(q.p); S0.pts.sheetPts.push(q.sheet);
    finishLine(tool, false);
  }

  // ------------------------------------------------ revision tags and Issue revision
  const nextRid = (d) => 'r' + (Math.max(0, ...(d.revisions || []).map((r) => Number(r.rid?.slice(1) || 0)), ...(d.items || []).map((q) => Number(q.rid?.slice(1) || 0))) + 1);
  const openRow = (d) => { const last = d.revisions?.[d.revisions.length - 1]; return last && !last.issued ? last : null; };
  function revtagAt(x, y) {
    const hit = viewAt(x, y);
    const host = hit ? { view: hit.view, at: hit.at } : { sheet: sheetNow(), at: [r4(x), r4(y)] };
    let id = null;
    const ok = refuse(() => { commit(t('draw.item.undo.revtag'), (d) => {
      // a tag belongs to the revision being worked on: the table's last row while it is not issued, else the next one
      const row = openRow(d);
      let rid = null;
      if (row) { row.rid ||= nextRid(d); rid = row.rid; }
      id = I.addItem(d, { kind: 'revtag', ...host, rid });
    }); return true; });
    if (!ok) return;
    select(id);
    const it = st().sheet.items.find((q) => q.id === id);
    status(t(it?.pending ? 'draw.rev.tag_pending' : 'draw.rev.tag_placed', { rev: it?.text || '' }));
  }
  /** The Issue revision step: a row in the revision table; the tags waiting for it are tied to it. */
  async function issueRevision(given = null) {
    const d = drawingOf(), revs = d.revisions || [];
    const pending = (d.items || []).filter((q) => q.kind === 'revtag' && !q.rid).length;
    const row = openRow(d);
    if (!row && revs.length >= MAX_REVISIONS) { status(t('drawing.panel.rev_full', { n: MAX_REVISIONS }), true); return; }
    const inp = (id, value, max) => el('input', { type: 'text', className: 'pc-input', id, value, maxLength: max });
    const rev = inp('pc-issue-rev', given?.rev ?? row?.rev ?? nextRevision(revs), 8), desc = inp('pc-issue-desc', given?.desc ?? row?.desc ?? '', 120), date = inp('pc-issue-date', given?.date ?? today(), 10), by = inp('pc-issue-by', given?.by ?? row?.by ?? d.title?.drawnBy ?? '', 40);
    const body = el('div', { className: 'pc-props', dataset: { issueDialog: '1' } },
      el('p', { className: 'pc-note span' }, row ? t('draw.rev.issue_row', { rev: row.rev, n: pending }) : t('draw.rev.issue_new', { n: pending })),
      ...field(t('drawing.panel.rev_rev'), rev), ...field(t('drawing.panel.rev_desc'), desc), ...field(t('drawing.panel.rev_date'), date), ...field(t('drawing.panel.rev_by'), by));
    const key = await ask({ title: t('draw.rev.issue_title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['pdf', t('draw.rev.issue_pdf'), 'pc-btn btn-line btn-xs-cc'], ['issue', t('draw.rev.issue'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if ((key !== 'issue' && key !== 'pdf') || !st()) return;
    const letter = rev.value.trim();
    if (!letter) { status(t('draw.rev.err_letter'), true); return; }
    if (revs.some((r) => r !== row && r.rev === letter)) { status(t('draw.rev.err_used', { rev: letter }), true); return; }
    if (date.value.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(date.value.trim())) { status(t('drawing.panel.date_bad'), true); return; }
    let tied = 0;
    commit(t('draw.rev.undo.issue'), (dd) => {
      const list = dd.revisions || [];
      const open = openRow(dd);
      const made = { ...(open || {}), rev: letter, desc: desc.value.trim().slice(0, 120), date: date.value.trim(), by: by.value.trim().slice(0, 40), issued: true };
      made.rid ||= nextRid(dd);
      dd.revisions = open ? [...list.slice(0, -1), made] : [...list, made];
      for (const q of dd.items || []) if (q.kind === 'revtag' && !q.rid) { q.rid = made.rid; tied++; }
      if (dd.title?.rev) { delete dd.title.rev; if (!Object.keys(dd.title).length) delete dd.title; }   // the title block follows the table's last row
    });
    status(t('draw.rev.issued', { rev: letter, n: tied }));
    if (key === 'pdf') await h.exportPdf(letter);
  }

  // ------------------------------------------------ balloons (assembly drawings)
  const balloonView = () => (st().view && st().sheet.maps[st().view] ? st().view : st().sheet.maps.iso ? 'iso' : st().sheet.maps.front ? 'front' : Object.keys(st().sheet.maps)[0]);
  function pickPart(x, y) {
    const hit = viewAt(x, y);
    const m = hit ? st().sheet.maps[hit.view] : null;
    if (!m) { status(t('app.drawing.click_on_view'), true); return null; }
    if (!S.canBalloon(m)) { status(t('draw.balloon.err.view'), true); return null; }
    if (ctx.asm.isFrozen) { status(t('mw1433.views_off'), true); return null; }   // MW.1433
    const got = S.hitInstance(ctx.asm.scene, m, hit.raw, 2 / m.s);
    if (!got) { status(t('draw.balloon.err.no_part'), true); return null; }
    return { map: m, ...got };
  }
  function balloonClick(x, y) {
    const S0 = st();
    if (!S0.pend) {
      const got = pickPart(x, y);
      if (!got) return;
      S0.pend = { view: got.map.id, inst: got.inst, p: S.localPoint(ctx.asm.scene, got.map.id, got.inst, got.point), at: got.uv.map(r4) };
      S0.pts = { view: got.map.id, list: [got.uv], sheetPts: [got.map.toSheet(...got.uv)] };
      composeShow();
      status(t('draw.item.click.balloon2', { name: ctx.asm.instanceName(got.inst) }), true);
      return;
    }
    const m = S0.sheet.maps[S0.pend.view];
    if (!m) { done(); return; }
    const a = m.toSheet(...S0.pend.at);
    const def = { kind: 'balloon', ...S0.pend, off: [r4(x - a[0]), r4(y - a[1])] };
    const name = ctx.asm.instanceName(def.inst);
    done();
    const id = add(t('draw.balloon.undo.add'), def, '');
    if (id) status(t('draw.balloon.placed', { n: st().sheet.items.find((q) => q.id === id)?.text || '?', name }));
  }
  function rebindClick(x, y) {
    const id = st().rebind;
    const got = pickPart(x, y);
    if (!got || !I.itemById(drawingOf(), id)) return;
    const centre = (() => { const e = st().sheet.items.find((q) => q.id === id); return e?.box ? [(e.box[0] + e.box[2]) / 2, (e.box[1] + e.box[3]) / 2] : null; })();
    const a = got.map.toSheet(...got.uv);
    commit(t('draw.balloon.undo.rebind'), (d) => {
      const q = I.itemById(d, id);
      Object.assign(q, { view: got.map.id, inst: got.inst, p: S.localPoint(ctx.asm.scene, got.map.id, got.inst, got.point), at: got.uv.map(r4) });
      if (centre) q.off = [r4(centre[0] - a[0]), r4(centre[1] - a[1])];
    });
    st().rebind = null;
    select(id);
    status(t('draw.balloon.rebound', { name: ctx.asm.instanceName(got.inst) }));
  }
  /** Auto balloons "On a line": the balloons go on a new even alignment line `side` of the view (above, below, left, right). */
  function autoBalloonLine(side) {
    if (!ctx.asm) return;
    const viewId = balloonView(), m = st().sheet.maps[viewId];
    const r = S.autoBalloons(ctx.asm.scene, ctx.asm.info(drawingOf()), drawingOf(), st().sheet, viewId);
    if (r.wrongView || !m) { status(t('draw.balloon.err.view'), true); return; }
    if (!r.made.length) { status(t('draw.balloon.auto_done', { n: 0, kept: r.already, view: h.viewName(viewId) }), true); return; }
    const gap = 14, horiz = side === 'above' || side === 'below';
    const a = horiz ? [m.x, side === 'above' ? m.y + m.h + gap : m.y - gap] : [side === 'right' ? m.x + m.w + gap : m.x - gap, m.y];
    const b = horiz ? [m.x + m.w, a[1]] : [a[0], m.y + m.h];
    const along = (q) => { const p = m.toSheet(q.at[0], q.at[1]); return horiz ? p[0] : p[1]; };
    const made = [...r.made].sort((p, q) => along(p) - along(q));
    if (!refuse(() => { commit(t('draw.balloon.undo.auto_line'), (d) => {
      const gid = I.addItem(d, { kind: 'guide', sheet: sheetNow(), a: a.map(r4), b: b.map(r4), spacing: 'even' });
      delete d.hideGuides;
      made.forEach((q, i) => {
        const id = I.addItem(d, q), want = I.guidePoint(I.itemById(d, gid), (i + 1) / (made.length + 1)), from = m.toSheet(q.at[0], q.at[1]);
        I.itemById(d, id).off = [r4(want[0] - from[0]), r4(want[1] - from[1])];
        I.attach(d, id, gid, want);
      });
    }); return true; })) return;
    status(t('draw.balloon.line_done', { n: made.length, side: t('draw.balloon.line.' + side).toLowerCase() }), true);
  }
  // ---- 0.15 FX.1026: balloons that point at a body of a part (the number is its line of the bodies list)
  function bodyBalloonDef(map, body, point, uv) { return { kind: 'balloon', view: map.id, body, p: point, at: uv.map(r4) }; }
  function bodyPick(x, y) {
    const hit = viewAt(x, y);
    const m = hit ? st().sheet.maps[hit.view] : null;
    if (!m) { status(t('app.drawing.click_on_view'), true); return null; }
    if (!m.basis || m.unfold || m.kind === 'section' || m.kind === 'flat') { status(t('draw.balloon.err.view'), true); return null; }
    const far = 1e5, [u, v] = hit.raw;
    const o = [0, 1, 2].map((k) => m.basis.right[k] * u + m.basis.up[k] * v + m.basis.dir[k] * far);
    const got = BL.bodyHit(ctx.part, ctx.regen, o, m.basis.dir.map((q) => -q));
    if (!got || m.bodyHide?.has(got.id)) { status(t('draw.bl.err.no_body'), true); return null; }   // MW.1580
    return { map: m, ...got, uv: [u, v] };
  }
  function bodyBalloonClick(x, y) {
    const S0 = st();
    if (!S0.pend) {
      const got = bodyPick(x, y);
      if (!got) return;
      S0.pend = bodyBalloonDef(got.map, got.id, got.point, got.uv);
      S0.pts = { view: got.map.id, list: [got.uv], sheetPts: [got.map.toSheet(...got.uv)] };
      composeShow();
      status(t('draw.bl.click2', { name: bodyName(got.id) }), true);
      return;
    }
    const m = S0.sheet.maps[S0.pend.view];
    if (!m) { done(); return; }
    const a = m.toSheet(...S0.pend.at);
    const def = { ...S0.pend, off: [r4(x - a[0]), r4(y - a[1])] };
    done();
    const id = add(t('draw.balloon.undo.add'), def, '');
    if (id) status(t('draw.bl.balloon_placed', { n: st().sheet.items.find((q) => q.id === id)?.text || '?', name: bodyName(def.body) }));
  }
  /** MW.1056: a balloon on a part drawing points at the body clicked instead; its place and the number's offset stay. */
  function rebindBodyClick(x, y) {
    const id = st().rebind;
    if (!I.itemById(drawingOf(), id)) return;
    const got = bodyPick(x, y);
    if (!got) return;
    const centre = (() => { const e = st().sheet.items.find((q) => q.id === id); return e?.box ? [(e.box[0] + e.box[2]) / 2, (e.box[1] + e.box[3]) / 2] : null; })();
    const a = got.map.toSheet(...got.uv);
    commit(t('draw.balloon.undo.rebind'), (d) => {
      const q = I.itemById(d, id);
      if (!q) return;
      Object.assign(q, { view: got.map.id, body: got.id, p: got.point, at: got.uv.map(r4) });
      if (centre) q.off = [r4(centre[0] - a[0]), r4(centre[1] - a[1])];
    });
    st().rebind = null;
    select(id);
    status(t('draw.balloon.rebound', { name: bodyName(got.id) }));
  }
  const bodyName = (id) => BL.bodyGroups(ctx.part, ctx.regen).find((g) => g.ids.includes(id))?.name || id;
  /** Auto balloons on a part: one for each line of the bodies list that has none yet, on the view chosen, stood on a ring just outside it. */
  function autoBalloonBodies() {
    const groups = BL.bodyGroups(ctx.part, ctx.regen);
    if (groups.reduce((n, g) => n + g.qty, 0) < 2) { status(t('draw.balloon.part_none'), true); return; }
    const viewId = balloonView(), m = st().sheet.maps[viewId];
    if (!m || !m.basis || m.unfold || m.kind === 'section' || m.kind === 'flat') { status(t('draw.balloon.err.view'), true); return; }
    const d = drawingOf(), have = new Set((d.items || []).filter((q) => q.kind === 'balloon' && q.body !== undefined).map((q) => q.body));
    const made = [], seen = [];
    const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
    for (const g of groups) {
      if (g.ids.some((id) => have.has(id))) continue;
      let best = null;
      if (g.ids.every((id) => m.bodyHide?.has(id))) continue;   // MW.1580
      for (const id of g.ids.filter((x) => !m.bodyHide?.has(x))) { const p = BL.bodyPointInView(ctx.part, ctx.regen, id, m.basis); if (p) { best = { id, ...p }; break; } }
      if (!best) { seen.push(g.name); continue; }
      const a = m.toSheet(...best.uv);
      let dx = a[0] - cx, dy = a[1] - cy; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const k = Math.min(...[dx ? (m.w / 2 + 12) / Math.abs(dx) : Infinity, dy ? (m.h / 2 + 12) / Math.abs(dy) : Infinity]);
      const c = [cx + dx * k, cy + dy * k];
      made.push({ ...bodyBalloonDef(m, best.id, best.point, best.uv), off: [r4(c[0] - a[0]), r4(c[1] - a[1])] });
    }
    if (made.length && !refuse(() => { commit(t('draw.balloon.undo.auto'), (dd) => { for (const b of made) I.addItem(dd, b); }); return true; })) return;
    status(t('draw.balloon.auto_done', { n: made.length, kept: groups.length - made.length - seen.length, view: h.viewName(viewId) }) + (seen.length ? ' ' + t('draw.balloon.hidden', { list: seen.slice(0, 8).join(', ') }) : ''), true);
  }
  function autoBalloon() {
    if (!ctx.asm) { autoBalloonBodies(); return; }
    const viewId = balloonView();
    const info = ctx.asm.info(drawingOf());
    const r = S.autoBalloons(ctx.asm.scene, info, drawingOf(), st().sheet, viewId);
    if (r.wrongView) { status(t('draw.balloon.err.view'), true); return; }
    if (r.made.length && !refuse(() => { commit(t('draw.balloon.undo.auto'), (d) => { for (const b of r.made) I.addItem(d, b); }); return true; })) return;
    const hidden = r.hidden.length ? ' ' + t('draw.balloon.hidden', { list: r.hidden.slice(0, 8).join(', ') + (r.hidden.length > 8 ? ' …' : '') }) : '';
    status(t('draw.balloon.auto_done', { n: r.made.length, kept: r.already, view: h.viewName(viewId) }) + hidden, true);
  }

  // ------------------------------------------------ the parts list
  const setPL = (label, fn) => commit(label, (d) => { d.partsList ||= PL.newPartsList(); const bom = ctx.asm.info(d).bom; PL.syncPartsList(d.partsList, bom); fn(d.partsList, bom); });
  async function editPartsList() {
    const info = ctx.asm.info(drawingOf());
    const cols = ['name', 'number', 'description', 'supplier', 'orderNo', 'material', 'qty', 'mass'];
    const inputs = [];
    const body = el('div', { className: 'pc-pl-edit', dataset: { plEdit: '1' } },
      el('p', { className: 'pc-note' }, t('draw.pl.edit_note')),
      el('table', { className: 'pc-bom' }, el('thead', {}, el('tr', {}, ...['item', ...cols].map((c) => el('th', { scope: 'col' }, t('draw.pl.col.' + c))))),
        el('tbody', {}, ...info.rows.filter((r) => !r.harness).map((r) => el('tr', { dataset: { plKey: r.key } }, el('td', {}, String(r.item)), ...cols.map((c) => {
          const i = el('input', { type: 'text', className: 'pc-input' + (r.edited.includes(c) ? ' is-own' : ''), value: r[c], maxLength: 120, 'aria-label': t('draw.pl.cell', { col: t('draw.pl.col.' + c), item: r.item }), dataset: { plCell: c } });
          inputs.push({ key: r.key, field: c, was: r[c], input: i });
          return el('td', {}, i);
        }))))));
    const key = await ask({ title: t('draw.pl.edit_title'), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['model', t('draw.pl.from_model'), 'pc-btn btn-line btn-xs-cc'], ['save', t('draw.pl.save'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (!st()) return;
    if (key === 'model') { setPL(t('draw.pl.undo.from_model'), (pl) => { for (const k of Object.keys(pl.edits)) if (!pl.extra.some((x) => x.key === k)) delete pl.edits[k]; }); status(t('draw.pl.from_model_done')); return; }
    if (key !== 'save') return;
    const changed = inputs.filter((q) => q.input.value !== q.was);
    if (!changed.length) return;
    setPL(t('draw.pl.undo.edit'), (pl, bom) => { for (const q of changed) PL.setPartText(pl, q.key, q.field, q.input.value, bom); });
    status(t('draw.pl.saved', { n: changed.length }));
  }
  /** 0.14 MW.146: the parts' own fields as columns after the fixed ones, saved with the drawing. */
  async function partsColumns() {
    const pl = drawingOf().partsList || PL.newPartsList();
    const next = await pickColumns({ ask, check }, propColumns(ctx.asm.info(drawingOf()).bom), pl.props || []);
    if (!next || !st()) return;
    setPL(t('draw.pl.undo.cols'), (p) => { if (next.length) p.props = next; else delete p.props; });
  }
  function partsCsv() {
    if (!ctx.asm) return;
    const pl = drawingOf().partsList || PL.newPartsList(), rows = ctx.asm.info(drawingOf()).rows;
    const cols = PL.listCols(pl, rows), safe = (v) => v.replace(/^(?=[=+@\t\r]|-(?![\d.]))/, "'");   // MW.146: a part's own words are never a formula
    const text = toCsv([cols.map((c) => (c.startsWith('p:') ? safe(c.slice(2)) : t('draw.pl.col.' + c))), ...PL.withFastenerHeading(rows, pl, t('fast.heading')).map((r) => cols.map((c) => (c.startsWith('p:') ? safe(String(r[c] ?? '')) : String(c === 'item' ? r.item : r[c] ?? ''))))]);
    const file = (ctx.part.name || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) + ' - parts list.csv';   // i18n-ignore: a file name
    download('﻿' + text, file, 'text/csv');
    status(t('draw.pl.csv_done', { file, n: rows.length }));
  }
  function partsListPanel(d) {
    const pl = d.partsList || PL.newPartsList(), rows = ctx.asm.info(d).rows;
    // i18n-ignore: icon class name
    const ib = (icon, label, onclick, extra = {}) => { const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick, title: label, 'aria-label': label, ...extra }, el('i', { className: 'bi bi-' + icon, 'aria-hidden': 'true' })); return b; };
    const list = el('ul', { className: 'pc-list pc-pl', dataset: { partsList: '1' } }, ...rows.map((r, i) => {
      if (r.harness) return el('li', { dataset: { plRow: r.key, plHarness: '1' } }, el('span', { className: 'pc-pl-no' }, String(r.item)), el('span', { className: 'grow' }, r.name + ' × ' + r.qty + (r.length ? ' · ' + r.length : '')));   // MW.520: the add-on's own, read only here
      const n = el('input', { type: 'number', className: 'pc-input pc-pl-no', value: String(r.item), min: '1', max: '9999', 'aria-label': t('draw.pl.number_of', { name: r.name }), dataset: { plNumber: r.key } });
      n.addEventListener('change', () => { try { setPL(t('draw.pl.undo.number'), (p, bom) => PL.setItemNumber(p, r.key, Number(n.value), bom)); } catch (e) { status(e.message); renderProps(); } });
      return el('li', { dataset: { plRow: r.key } }, n, el('span', { className: 'grow' }, (r.name || t('draw.pl.hand_row')) + ' × ' + (r.qty || '-') + (r.edited.length ? ' ' + t('draw.pl.typed') : '')),
        ib('arrow-up', t('draw.pl.up'), () => setPL(t('draw.pl.undo.order'), (p, bom) => PL.movePart(p, r.key, -1, bom)), { disabled: i === 0, dataset: { plUp: r.key } }),
        ib('arrow-down', t('draw.pl.down'), () => setPL(t('draw.pl.undo.order'), (p, bom) => PL.movePart(p, r.key, 1, bom)), { disabled: i === rows.length - 1, dataset: { plDown: r.key } }),
        r.hand ? ib('x', t('draw.pl.remove_row'), () => setPL(t('draw.pl.undo.row'), (p) => PL.removeHandRow(p, r.key)), { dataset: { plRemove: r.key } }) : '');
    }));
    const cols = el('div', { className: 'pc-pl-cols' }, ...PL.PL_COLUMNS.filter((c) => c !== 'item').map((c) => { const x = check(t('draw.pl.col.' + c), pl.cols.includes(c), (on) => setPL(t('draw.pl.undo.cols'), (p) => PL.setColumn(p, c, on))); x.dataset.plCol = c; return x; }));
    // 0.14 MW.142: fasteners grouped under a heading, or left off (offered once a part is marked)
    const fastChecks = [];
    if (pl.fasteners || ctx.asm.info(d).bom.some((r) => r.fastener)) {
      const from = rows.findIndex((r) => r.fastener);
      if (pl.fasteners === 'group' && from >= 0) list.insertBefore(el('li', { className: 'pc-props-sub', dataset: { plFastHead: '1' } }, t('fast.heading')), list.children[from]);
      for (const mode of ['group', 'omit']) {
        const x = check(t('fast.' + mode), pl.fasteners === mode, (on) => setPL(t('fast.undo.list'), (p) => { if (on) p.fasteners = mode; else delete p.fasteners; }));
        x.dataset.plFast = mode;
        fastChecks.push(x);
      }
    }
    return el('div', { className: 'pc-block', dataset: { partsPanel: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.pl.title')),
      list, ...fastChecks,
      el('div', { className: 'pc-actions' },
        btn(t('draw.pl.renumber'), () => { setPL(t('draw.pl.undo.renumber'), (p, bom) => PL.renumberParts(p, bom)); status(t('draw.pl.renumbered')); }, 'pc-btn btn-line btn-xs-cc', { dataset: { plRenumber: '1' } }),
        btn(t('draw.pl.sort'), () => setPL(t('draw.pl.undo.order'), (p, bom) => PL.sortByNumber(p, bom)), 'pc-btn btn-line btn-xs-cc', { dataset: { plSort: '1' } }),
        btn(t('draw.pl.edit'), () => editPartsList(), 'pc-btn btn-line btn-xs-cc', { dataset: { plEditOpen: '1' } }),
        btn(t('draw.pl.add_row'), async () => { setPL(t('draw.pl.undo.row'), (p, bom) => { const k = PL.addHandRow(p, bom); p.edits[k] = { name: t('draw.pl.hand_row'), qty: '1' }; }); }, 'pc-btn btn-line btn-xs-cc', { dataset: { plAdd: '1' } }),
        btn(t('draw.pl.csv'), () => partsCsv(), 'pc-btn btn-line btn-xs-cc', { dataset: { plCsv: '1' } })),
      cols,
      el('div', { className: 'pc-actions' }, btn(t('pprops.cols.open'), () => partsColumns(), 'pc-btn btn-line btn-xs-cc', { dataset: { plColumns: '1' } })),
      check(t('draw.pl.show'), !pl.hidden, (on) => setPL(t('draw.pl.undo.hide'), (p) => { if (on) delete p.hidden; else p.hidden = true; })),
      pl.at ? el('div', { className: 'pc-actions' }, btn(t('draw.pl.home'), () => setPL(t('draw.item.undo.move'), (p) => { delete p.at; delete p.sheet; }), 'pc-linkbtn')) : '',
      st().sheet?.partsTable?.more ? msg(t('draw.pl.too_long', { n: st().sheet.partsTable.more }), 'is-error') : '');
  }

  // ------------------------------------------------ clicks, keys, commands
  function guideClick(x, y, e) {
    const S0 = st();
    if (!S0.pts) { S0.pts = { view: null, list: [[r4(x), r4(y)]], sheetPts: [[x, y]] }; composeShow(); status(t('draw.item.click.guide2'), true); return; }
    const a = S0.pts.list[0];
    let b = [r4(x), r4(y)];
    if (e?.shiftKey) { if (Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1])) b[1] = a[1]; else b[0] = a[0]; }
    if (!(Math.hypot(b[0] - a[0], b[1] - a[1]) > I.GUIDE_MIN)) { status(t('draw.guide.err.short'), true); return; }
    done();
    add(t('draw.item.undo.guide'), { kind: 'guide', sheet: sheetNow(), a, b, spacing: 'free' }, t('draw.item.placed.guide'), (d) => { delete d.hideGuides; });
  }
  function click(tool, x, y, e = null) {
    if (tool === 'guide') { guideClick(x, y, e); return; }
    // MW.737: what is placed here (a note, table, tag, or the text of a leader or balloon) goes on the grid
    const step = gridStep(drawingOf());
    if (step && (['note', 'table', 'revtag'].includes(tool) || ((tool === 'leader' || tool === 'balloon') && st().pend))) { x = snapTo(x, step); y = snapTo(y, step); }
    if (tool === 'note') {
      const fav = st().fav?.kind === 'note' ? st().fav : null;   // 0.14 MW.330: placed from a favorite
      add(t('draw.item.undo.note'), { kind: 'note', sheet: sheetNow(), at: [r4(x), r4(y)], ...(fav ? { ...JSON.parse(JSON.stringify(fav.settings)), s: fav.text } : { s: t('draw.item.new_note'), h: 3.5 }) }, t('draw.item.placed.note'), fav ? (d) => h.favUsed?.(d, fav) : undefined);
      return;
    }
    if (tool === 'leader') {
      const S0 = st();
      if (!S0.pend) {
        const hit = viewAt(x, y);
        if (!hit) { status(t('app.drawing.click_on_view'), true); return; }
        const ref = h.noteRef(hit.view, hit.at);
        S0.pend = { view: hit.view, at: hit.at, ...(ref ? { ref } : {}) };
        S0.pts = { view: hit.view, list: [hit.at], sheetPts: [S0.sheet.maps[hit.view].toSheet(...hit.at)] };
        composeShow(); status(t('draw.item.click.leader2'), true);
        return;
      }
      const a = S0.sheet.maps[S0.pend.view].toSheet(...S0.pend.at);
      const fav = st().fav?.kind === 'leader' ? st().fav : null;   // 0.14 MW.330
      const def = { kind: 'leader', ...S0.pend, off: [r4(x - a[0]), r4(y - a[1])], ...(fav ? { ...JSON.parse(JSON.stringify(fav.settings)), s: fav.text } : { s: t('draw.item.new_note'), h: 3.5 }) };   // MW.1725: no head of its own = as the sheet
      done();
      add(t('draw.item.undo.leader'), def, t('draw.item.placed.leader'), fav ? (d) => h.favUsed?.(d, fav) : undefined);
      return;
    }
    if (tool === 'table') { newTableAt(x, y); return; }
    if (tool === 'hatch') { hatchAt(x, y); return; }
    if (['line', 'polyline', 'rect', 'circle', 'hatchpoly'].includes(tool)) { lineClick(tool, x, y); return; }
    if (tool === 'picture') {
      const p = st().pend;
      if (!p) { choosePicture(); return; }
      const [w, hh] = D.pictureSize(p.px, p.py);
      done();
      add(t('draw.item.undo.picture'), { kind: 'picture', sheet: sheetNow(), at: [r4(snapTo(x - w / 2, step)), r4(snapTo(y - hh / 2, step))], w, h: hh, data: p.data }, t('draw.item.placed.picture'));
      return;
    }
    if (tool === 'revtag') { revtagAt(x, y); return; }
    if (tool === 'balloon') { if (ctx.asm) balloonClick(x, y); else bodyBalloonClick(x, y); return; }
    if (tool === 'rebind') { if (ctx.asm) rebindClick(x, y); else rebindBodyClick(x, y); }   // MW.1056
  }
  function action(name) {
    if (name === 'issuerev') issueRevision();
    else if (name === 'autoballoon') autoBalloon();
    else if (name === 'partslist') { if (ctx.asm) select('pl'); else partsListPart(); }
    else if (name === 'partscsv') partsCsv();
    else if (name === 'copy') copy();
    else if (name === 'paste') paste();
    else if (name === 'duplicate') duplicate();
    else if (name.startsWith('align-')) align(name.slice(6));
  }
  /** The shared edit commands (Ctrl+C, X, V, D, A and the Edit menu). */
  function edit(cmd) {
    if (cmd === 'copy') copy();
    else if (cmd === 'cut') copy(true);
    else if (cmd === 'paste') paste();
    else if (cmd === 'paste-in-place') paste({ inPlace: true });
    else if (cmd === 'duplicate') duplicate();
    else if (cmd === 'delete') removeSelected();
    else if (cmd === 'select-all') selectAll();
    else if (cmd === 'select-none') select(null);
  }
  /** Enter finishes a polyline or an outline. */
  function key(e) {
    if (e.key === 'Enter' && ['polyline', 'hatchpoly'].includes(st()?.tool) && st().pts) return finishLine(st().tool, false);
    return false;
  }
  const picked = () => (ITEM_TOOLS.includes(st()?.tool) && st().pts?.sheetPts) || null;

  // ------------------------------------------------ my own symbols (ORS4.42)
  let symbolName = '';
  function symbolsPanel() {
    const list = SY.loadSymbols(), picked = selected().length;
    const rows = [];
    if (picked) {
      const name = textInput(symbolName, (v) => { symbolName = v; }, { max: 40, placeholder: t('draw.sym.name') });
      name.dataset.symbolName = '1';
      name.addEventListener('input', () => { symbolName = name.value; });
      rows.push(el('div', { className: 'pc-row-inline' }, name, btn(t('draw.sym.save'), () => {
        const c = I.copyObjects(drawingOf(), selected());
        anchorNow(c);
        const why = SY.saveSymbol(symbolName, c);
        if (why) { status(t('draw.sym.err.' + why, { n: SY.MAX_SYMBOLS }), true); return; }
        status(t('draw.sym.saved', { name: SY.cleanSymbolName(symbolName) }));
        symbolName = '';
        renderProps();
      }, 'pc-btn btn-line btn-xs-cc', { dataset: { symbolSave: '1' } })));
    }
    for (const sym of list) {
      rows.push(el('div', { className: 'pc-row-inline', dataset: { symbolRow: sym.name } }, el('span', {}, sym.name),
        btn(t('draw.sym.place'), () => paste({ clip: sym.clip }), 'pc-btn btn-line btn-xs-cc', { dataset: { symbolPlace: '1' } }),
        btn(t('app.btn.delete'), () => { SY.deleteSymbol(sym.name); renderProps(); }, 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { dataset: { symbolDelete: '1' } })));
    }
    return el('div', { className: 'pc-block', dataset: { symbolsBlock: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.sym.heading')),
      ...rows, el('p', { className: 'pc-note' }, t(list.length || picked ? 'draw.sym.note' : 'draw.sym.none')));
  }

  // ------------------------------------------------ the panel
  const endBlock = (d, ids) => { const shape = (id) => st().sheet?.dims?.find((q) => q.id === id)?.shape, at = { field, selectInput, commit }; const rows = [...endRows(d, ids, at, shape), ...extRows(d, ids, at, shape)]; return rows.length ? [el('div', { className: 'pc-props', dataset: { endsBlock: '1' } }, ...rows.flat())] : []; };   // MW.1725

  function itemPanel(d) {
    const ids = selected();
    if (ids.length > 1) {
      const names = { left: 'align-start', hcenter: 'align-center', right: 'align-end', top: 'align-top', vcenter: 'align-middle', bottom: 'align-bottom', hspace: 'distribute-horizontal', vspace: 'distribute-vertical' };
      return { head: t('draw.item.head.many', { n: ids.length }), out: [
        el('p', { className: 'pc-note' }, t('draw.item.many_note')),
        ...endBlock(d, ids),   // MW.1725: several dimensions change together
        // i18n-ignore: icon class name
        el('div', { className: 'pc-block pc-actions', dataset: { alignButtons: '1' } }, ...I.ALIGN_HOW.map((how) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => align(how), dataset: { align: how } }, el('i', { className: 'bi bi-' + names[how], 'aria-hidden': 'true' }), ' ' + t('draw.item.align.' + how)))),
        el('div', { className: 'pc-block pc-actions' }, btn(t('draw.item.copy'), () => copy(), 'pc-btn btn-line btn-xs-cc', { dataset: { itemCopy: '1' } }), btn(t('draw.item.paste'), () => paste()), btn(t('draw.item.duplicate'), () => duplicate(), 'pc-btn btn-line btn-xs-cc', { dataset: { itemDuplicate: '1' } }), btn(t('app.btn.delete'), () => removeSelected(), 'pc-btn btn-line btn-danger btn-xs-cc is-danger'), btn(t('app.btn.done'), () => select(null)))] };
    }
    const id = st()?.sel;
    if (id === 'pl' && ctx.asm) return { head: t('draw.pl.title'), out: [partsListPanel(d), el('p', { className: 'pc-note' }, t('draw.pl.drag_note')), el('div', { className: 'pc-block pc-actions' }, btn(t('app.btn.done'), () => select(null)))] };
    const lv = labelView(id);
    if (lv && st().sheet?.viewLabels?.some((x) => x.id === id)) {
      const moved = !!layoutOf(d, lv).labelOffset;
      return { head: t('draw.label.head'), out: [
        el('p', { className: 'pc-note' }, t('draw.label.note', { view: h.viewName(lv) })),
        el('div', { className: 'pc-block pc-actions' }, btn(t('draw.label.reset'), () => { commit(t('draw.label.undo.reset'), (dd) => labelAt(dd, lv, null)); }, 'pc-btn btn-line btn-xs-cc', { dataset: { labelReset: '1' }, disabled: !moved }), btn(t('app.btn.done'), () => select(null)))] };
    }
    const q = id && I.itemById(d, id);
    if (!q) return null;
    const entry = st().sheet?.items?.find((x) => x.id === id);
    const set = (label, fn) => commit(label || t('draw.item.undo.change'), (dd) => { const x = I.itemById(dd, id); if (x) fn(x); });
    const out = [], grid = [];
    const choose = (label, options, value, onchange, name) => { const s = selectInput(options, value, onchange); s.dataset.itemField = name; grid.push(...field(label, s)); };
    const number = (label, value, onchange, o, name) => { const i = numInput(value, onchange, o); i.dataset.itemField = name; grid.push(...field(label, i)); };
    if (q.kind === 'guide') {
      choose(t('draw.guide.spacing'), I.SPACINGS.map((k) => [k, t('draw.guide.' + k)]), q.spacing || 'free', (v) => set(t('draw.guide.undo.spacing'), (x) => I.setSpacing({ items: [x] }, id, v)), 'spacing');
      out.push(el('div', { className: 'pc-props' }, ...grid));
      const hide = check(t('draw.guide.hide'), !!q.hidden, (v) => commit(t('draw.guide.undo.hide'), (dd) => { const x = I.itemById(dd, id); if (v) x.hidden = true; else delete x.hidden; }));
      hide.dataset.guideHide = '1';
      out.push(el('div', { className: 'pc-block' }, hide));
      const n = [...(d.items || []), ...(d.notes || [])].filter((x) => x.on === id).length;
      out.push(el('p', { className: 'pc-note', dataset: { guideCount: String(n) } }, t('draw.guide.on_n', { n })), el('p', { className: 'pc-note' }, t('draw.guide.note')));
      out.push(el('div', { className: 'pc-block pc-actions' }, btn(t('app.btn.delete'), () => removeSelected(), 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { dataset: { itemDelete: '1' } }), btn(t('app.btn.done'), () => select(null))));
      return { head: t('draw.item.head.guide'), out };
    }
    if (q.kind === 'note' || q.kind === 'leader') {
      const area = el('textarea', { className: 'pc-input span', id: 'pc-item-text', rows: 4, maxLength: I.MAX_TEXT, value: shownText(q.s), 'aria-label': t('draw.item.text'), dataset: { itemField: 'text' } });
      area.value = shownText(q.s);
      area.addEventListener('change', () => set(t('draw.item.undo.text'), (x) => { x.s = I.cleanText(area.value); }));
      grid.push(el('span', { className: 'k' }, t('draw.item.text')), area);
      {   // MW.1021: put the code of a value where the cursor is
        const part = ctx.asm ? null : ctx.part;
        const codes = [...FIELDS, ...(part ? ['volume', 'area'] : [])].map((k) => ['{' + k + '}', '{' + k + '}']);
        for (const p of part?.props?.fields || []) codes.push(['{prop:' + p.name + '}', t('draw.item.insert_prop', { name: p.name })]);
        for (const v of part?.params?.vars || []) codes.push(['{param:' + v.name + '}', t('draw.item.insert_param', { name: v.name })]);
        const pick = selectInput([['', t('draw.item.insert_pick')], ...codes], '', (code) => {
          if (!code) return;
          const from = area.selectionStart ?? area.value.length, to = area.selectionEnd ?? from;
          const next = area.value.slice(0, from) + code + area.value.slice(to);
          set(t('draw.item.undo.text'), (x) => { x.s = I.cleanText(next); });
        });
        pick.dataset.itemField = 'value';
        grid.push(...field(t('draw.item.insert_value'), pick));
      }
      number(t('draw.item.height'), q.h, (v) => set(null, (x) => { x.h = v; }), { min: 1, max: 100 }, 'h');
      if (q.kind === 'note') number(t('draw.item.width'), q.w || 0, (v) => set(null, (x) => { if (v >= 5) x.w = v; else delete x.w; }), { min: 0, max: 2000 }, 'w');
      else choose(t('draw.item.arrowhead'), [['', ew('mw1725.as_sheet')], ...I.HEADS.map((k) => [k, ew('mw1725.end.' + k)])], q.head || '', (v) => set(null, (x) => { if (v) x.head = v; else delete x.head; }), 'head');
      for (const k of ['bold', 'italic', 'frame']) { const c = check(t('draw.item.' + k), !!q[k], (v) => set(null, (x) => { if (v) x[k] = true; else delete x[k]; })); c.dataset.itemField = k; grid.push(c); }
      out.push(el('div', { className: 'pc-props' }, ...grid), el('p', { className: 'pc-note' }, t('draw.item.codes')), el('p', { className: 'pc-note' }, t(ctx.asm ? 'draw.item.value_codes_asm' : 'draw.item.value_codes')));
    } else if (q.kind === 'table') {
      out.push(...(q.cfg && (!ctx.asm || q.cfg.asm) ? configTablePanel(q, set) : q.bodies && !ctx.asm ? bodiesTablePanel(q, set, entry) : tablePanel(q, set)));
    } else if (q.kind === 'hatch') {
      // ORS4.42: the built-in patterns, and those read from pattern files (in this browser, or on a hatch of this drawing)
      const own = ownPatterns(drawingOf());
      const builtIn = D.patternNames();
      choose(t('draw.item.pattern'), [...builtIn, ...[...own.keys()].filter((k) => !builtIn.includes(k))].map((k) => [k, k]), q.pattern,
        (v) => set(t('draw.item.undo.hatch_change'), (x) => { x.pattern = v; if (own.has(v) && !builtIn.includes(v)) x.patdef = own.get(v); else delete x.patdef; }), 'pattern');
      grid.push(patternFileButton((found) => set(t('draw.item.undo.hatch_change'), (x) => { x.pattern = found.name; x.patdef = found.lines; x.scale = 1; })));
      number(t('draw.item.scale'), q.scale, (v) => set(t('draw.item.undo.hatch_change'), (x) => { x.scale = v; }), { min: 0.01, max: 1000, kind: 'number' }, 'scale');
      number(t('draw.item.angle'), q.angle, (v) => set(t('draw.item.undo.hatch_change'), (x) => { x.angle = v; }), { min: -360, max: 360, kind: 'angle' }, 'angle');
      { const c = check(t('draw.item.outline'), !!q.outline, (v) => set(null, (x) => { if (v) x.outline = true; else delete x.outline; })); grid.push(c); }
      out.push(el('div', { className: 'pc-props' }, ...grid));
      if (entry?.dense) out.push(msg(t('draw.item.hatch_dense'), 'is-error'));
      if (q.view) out.push(el('p', { className: 'pc-note' }, t('draw.item.hatch_kept')));
    } else if (q.kind === 'picture') {
      const ratio = q.h / q.w;
      number(t('draw.item.pic_width'), q.w, (v) => set(null, (x) => { x.w = v; x.h = Math.max(1, +(v * ratio).toFixed(2)); }), { min: 1, max: 2000 }, 'w');
      out.push(el('div', { className: 'pc-props' }, ...grid), el('p', { className: 'pc-note' }, t('draw.item.pic_note', { kb: Math.round(q.data.length * 3 / 4 / 1024) })));
    } else if (q.kind === 'sketch') {
      choose(t('draw.item.pen'), I.PENS.map((k) => [k, t('draw.item.pens.' + k)]), q.pen, (v) => set(null, (x) => { x.pen = v; }), 'pen');
      if (q.shape === 'line' || (q.shape === 'poly' && !q.closed)) choose(t('draw.item.ends'), I.ENDS.map((k) => [k, t('draw.item.endsv.' + k)]), q.ends, (v) => set(null, (x) => { x.ends = v; }), 'ends');
      out.push(el('div', { className: 'pc-props' }, ...grid));
    } else if (q.kind === 'revtag') {
      const revs = d.revisions || [];
      const options = [['', t('draw.rev.next')], ...revs.map((r, i) => [String(i), t('draw.rev.row', { rev: r.rev, desc: r.desc })])];
      const now = q.rid ? String(revs.findIndex((r) => r.rid === q.rid)) : '';
      choose(t('draw.rev.of'), now === '-1' ? [['-1', t('draw.rev.gone')], ...options] : options, now, (v) => commit(t('draw.rev.undo.tie'), (dd) => {
        const x = I.itemById(dd, id);
        if (v === '') x.rid = null; else if (dd.revisions?.[+v]) { dd.revisions[+v].rid ||= nextRid(dd); x.rid = dd.revisions[+v].rid; }
      }), 'rev');
      out.push(el('div', { className: 'pc-props' }, ...grid));
      if (entry?.lost) out.push(msg(t('draw.rev.gone_note'), 'is-error'));
    } else if (q.kind === 'balloon') {
      if (q.body !== undefined) {   // 0.15 FX.1026: a balloon on a body: its number is the bodies list's line
        out.push(el('div', { className: 'pc-props' }, ...grid));
        out.push(el('p', { className: 'pc-note' }, t('draw.bl.on', { name: bodyName(q.body), n: entry?.text || '?' })));
        if (entry?.lost) out.push(msg(t('draw.bl.lost'), 'is-error'));
        out.push(el('div', { className: 'pc-block pc-actions' }, btn(t('draw.balloon.point_body'), () => { st().rebind = id; st().tool = 'rebind'; st().pts = null; updateTools(); status(t('draw.item.click.rebind_body'), true); }, entry?.lost ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { balloonRebind: '1' } })));   // MW.1056
      } else {
      const info = ctx.asm?.info(d), key = ctx.asm?.partOf(q.inst), row = info?.rows.find((r) => r.key === key);
      if (row) number(t('draw.balloon.item'), row.item, (v) => { try { setPL(t('draw.pl.undo.number'), (p, bom) => PL.setItemNumber(p, key, v, bom)); } catch (e) { status(e.message); renderProps(); } }, { min: 1, max: 9999, kind: 'count' }, 'item');
      out.push(el('div', { className: 'pc-props' }, ...grid));
      out.push(el('p', { className: 'pc-note' }, row ? t('draw.balloon.on', { part: ctx.asm.instanceName(q.inst), name: row.name }) : ''));
      if (entry?.lost) out.push(msg(t('draw.balloon.lost'), 'is-error'));
      out.push(el('div', { className: 'pc-block pc-actions' }, btn(t('draw.balloon.point_again'), () => { st().rebind = id; st().tool = 'rebind'; st().pts = null; updateTools(); status(t('draw.item.click.rebind'), true); }, 'pc-btn btn-line btn-xs-cc', { dataset: { balloonRebind: '1' } })));
      }
    }
    if (q.on) out.push(el('p', { className: 'pc-note', dataset: { onGuide: q.on } }, t('draw.guide.item_on'), ' ', btn(t('draw.guide.detach'), () => commit(t('draw.guide.undo.detach'), (dd) => I.detach(dd, id)), 'pc-linkbtn', { dataset: { guideDetach: '1' } })));
    out.push(el('p', { className: 'pc-note' }, t(q.view ? 'draw.item.on_view' : 'draw.item.on_sheet', { view: q.view ? h.viewName(q.view) : '' })));
    out.push(el('div', { className: 'pc-block pc-actions' }, ...(q.kind === 'leader' && q.view && !ctx.asm ? [btn(t('draw.dim.panel.attach'), () => h.attach(id), entry?.lost ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { attach: '1' } })] : []), btn(t('draw.item.copy'), () => copy(), 'pc-btn btn-line btn-xs-cc', { dataset: { itemCopy: '1' } }), btn(t('draw.item.duplicate'), () => duplicate(), 'pc-btn btn-line btn-xs-cc', { dataset: { itemDuplicate: '1' } }), btn(t('app.btn.delete'), () => removeSelected(), 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { dataset: { itemDelete: '1' } }), btn(t('app.btn.done'), () => select(null))));
    return { head: t('draw.item.head.' + q.kind), out };
  }

  /** 0.14 MW.245: which parameters the configuration table shows, and its text height. The cells come from the part. */
  function configTablePanel(q, set) {
    const part = ctx.part, bom = q.cfg.asm && ctx.asm ? ctx.asm.info(drawingOf()).bom : null;   // 0.14 MW.553
    const make = (cfg) => (bom ? assemblyRecord(bom, cfg, { measure: (s, hh) => D.textWidth(s, hh) }) : configRecord(part, cfg, { measure: (s, hh) => D.textWidth(s, hh) }));
    const remake = (fn) => set(t('mw245.table.undo.change'), (x) => { fn(x.cfg); x.table = make(x.cfg).rec; });
    const { gone } = make(q.cfg);
    const names = bom ? asmPropChoices(bom) : propChoices(part);
    const propTicks = names.map((n) => {
      const c = check(n, (q.cfg.props || []).some((m) => m.toLowerCase() === n.toLowerCase()), (v) => remake((cfg) => {
        const want = new Set((cfg.props || []).map((m) => m.toLowerCase()));
        if (v) want.add(n.toLowerCase()); else want.delete(n.toLowerCase());
        const keep = [...(cfg.props || []).filter((m) => want.has(m.toLowerCase())), ...(v && !(cfg.props || []).some((m) => m.toLowerCase() === n.toLowerCase()) ? [n] : [])].slice(0, TABLE_MAX_COLS - cfg.cols.length);
        if (keep.length) cfg.props = keep; else delete cfg.props;
      }));
      c.dataset.tableProp = n;
      return c;
    });
    const ticks = (bom ? [] : parameterChoices(part)).map((p) => {
      const c = check(p.name, q.cfg.cols.includes(p.name), (v) => remake((cfg) => { const want = new Set(cfg.cols); if (v) want.add(p.name); else want.delete(p.name); cfg.cols = parameterChoices(part).map((x) => x.name).filter((n) => want.has(n)).slice(0, TABLE_MAX_COLS); }));
      c.dataset.tableParam = p.name;
      return c;
    });
    const h = numInput(q.cfg.h, (v) => remake((cfg) => { cfg.h = v; }), { min: 1, max: 20 });
    h.dataset.itemField = 'h';
    let sourceTick = '';
    if (!bom && q.cfg.cols.length) {   // 0.16 MW.1568: a second header line saying what each parameter drives
      sourceTick = el('div', { className: 'pc-block' }, check(t('cfgsrc.table'), !!q.cfg.src, (v) => remake((cfg) => { if (v) cfg.src = true; else delete cfg.src; })));
      sourceTick.dataset.tableSources = '1';
    }
    return [el('div', { className: 'pc-block pc-props', dataset: { configTablePanel: '' } }, ...(ticks.length ? [el('span', { className: 'span pc-props-sub' }, t('mw245.table.columns')), ...ticks] : []), ...(propTicks.length ? [el('span', { className: 'span pc-props-sub' }, t('mw553.table.props')), ...propTicks] : []), ...field(t('draw.item.height'), h)),
      gone.length ? msg(t('mw245.table.gone', { names: gone.join(', ') }), 'is-error') : '',
      sourceTick,
      el('p', { className: 'pc-note' }, t(bom ? 'mw553.table.note_asm' : 'mw553.table.note'))];
  }

  /** The bodies list: its text height, and a way to make it a table of one's own. The lines come from the part. */
  function bodiesTablePanel(q, set, entry) {
    const now = (h) => { const rows = BL.bodyListRows(ctx.part, ctx.regen); return BL.bodyListRecord(rows.length ? rows : q.table.cells.slice(1).map((r) => r.map(cellText)), { h, measure: (s, hh) => D.textWidth(s, hh) }); };
    const height = numInput(q.table.style.data.h, (v) => set(null, (x) => { x.table = now(v); }), { min: 1, max: 20 });
    height.dataset.itemField = 'h';
    return [el('div', { className: 'pc-block pc-props', dataset: { bodiesTablePanel: '' } }, ...field(t('draw.item.height'), height)),
      entry?.lost ? msg(t('draw.bl.few'), 'is-error') : '',
      el('p', { className: 'pc-note' }, t('draw.bl.follows')),
      el('div', { className: 'pc-block pc-actions' }, btn(t('draw.bl.own'), () => set(t('draw.bl.undo.own'), (x) => { x.table = now(q.table.style.data.h); delete x.bodies; }), 'pc-btn btn-line btn-xs-cc', { dataset: { bodiesTableOwn: '1' } }))];
  }

  const cellRef = { id: null, r: 0, c: 0 };
  function tablePanel(q, set) {
    const rec = q.table;
    if (cellRef.id !== q.id) Object.assign(cellRef, { id: q.id, r: 0, c: 0 });
    cellRef.r = Math.min(cellRef.r, rec.rows.length - 1); cellRef.c = Math.min(cellRef.c, rec.cols.length - 1);
    const change = (label, fn) => { const next = fn(q.table); if (!next) { status(t('draw.table.cannot'), true); return; } set(label, (x) => { x.table = next; }); };
    const grid = el('div', { className: 'pc-table-grid', dataset: { tableGrid: '1' }, style: 'grid-template-columns:repeat(' + rec.cols.length + ',minmax(5rem,1fr))' });
    rec.cells.forEach((row, r) => row.forEach((cell, c) => {
      const merged = rec.merges.find(([r0, c0, r1, c1]) => r >= r0 && r <= r1 && c >= c0 && c <= c1);
      if (merged && (merged[0] !== r || merged[1] !== c)) return;
      const i = el('input', { type: 'text', className: 'pc-input', value: cellText(cell), 'aria-label': t('draw.table.cell', { r: r + 1, c: c + 1 }), dataset: { cell: r + ',' + c }, style: merged ? 'grid-column:span ' + (merged[3] - merged[1] + 1) : '' });
      i.addEventListener('focus', () => { cellRef.r = r; cellRef.c = c; sync(); });
      i.addEventListener('change', () => change(t('draw.table.undo.cell'), (tb) => setCell(tb, r, c, i.value)));
      grid.append(i);
    }));
    // the two size boxes are made again when the focus moves to another cell (a number box shows in the part's unit)
    const sizeBox = (value, how, mark) => { const i = numInput(value, (v) => change(t('draw.table.undo.shape'), (tb) => how(tb, v)), { min: 2, max: 1000 }); i.dataset[mark] = '1'; return i; };
    const widthBox = () => sizeBox(q.table.cols[cellRef.c], (tb, v) => setColWidth(tb, cellRef.c, v), 'tableWidth');
    const heightBox = () => sizeBox(q.table.rows[cellRef.r], (tb, v) => setRowHeight(tb, cellRef.r, v), 'tableHeight');
    let width = widthBox(), height = heightBox();
    const align = selectInput([['', t('draw.table.align.own_none')], ...ALIGNS.map((a) => [a, t('draw.table.align.' + a.toLowerCase())])], rec.cells[cellRef.r][cellRef.c]?.a || '',
      (v) => change(t('draw.table.undo.cell'), (tb) => setCell(tb, cellRef.r, cellRef.c, null, { a: v || null })));
    align.dataset.tableAlign = '1';
    const header = check(t('draw.table.header_row'), rec.kinds[cellRef.r] === 'h', (v) => change(t('draw.table.undo.shape'), (tb) => setRowKind(tb, cellRef.r, v ? 'h' : 'd')));
    header.dataset.tableHeader = '1';
    const b = (label, fn, name) => btn(label, () => change(t('draw.table.undo.shape'), fn), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { tableOp: name } });
    const move = (step, name) => btn(t('draw.table.' + name.replace('-', '_')), () => {
      const from = cellRef.c, to = from + step, next = moveCols(q.table, from, to);
      if (!next) { const why = moveColsWhy(q.table, from, to); status(t(why === 'merge' ? 'draw.table.move_merge' : why === 'range' ? 'draw.table.move_range' : 'draw.table.cannot'), true); return; }
      // the focus stays in the cell it was in, at that cell's new place (the top left one when a merged cell moved as one)
      cellRef.c = anchorOf(next, cellRef.r, to).c;
      set(t('draw.table.undo.shape'), (x) => { x.table = next; });
    }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { tableOp: name } });
    const left = move(-1, 'col-left'), right = move(1, 'col-right');
    function sync(sizes = true) {
      const x = q.table, cell = x.cells[cellRef.r][cellRef.c], box = header.querySelector('input') || header;
      if (sizes) for (const [old, next] of [[width, widthBox()], [height, heightBox()]]) { next.id = old.id; old.replaceWith(next); if (old === width) width = next; else height = next; }
      align.value = cell?.a || '';
      box.checked = x.kinds[cellRef.r] === 'h'; box.disabled = x.kinds[cellRef.r] === 't';
      left.disabled = cellRef.c <= 0; right.disabled = anchorOf(x, cellRef.r, cellRef.c).c1 >= x.cols.length - 1;
    }
    sync(false);
    return [el('div', { className: 'pc-block' }, grid),
      el('div', { className: 'pc-actions' },
        b(t('draw.table.row_add'), (tb) => insertRows(tb, cellRef.r + 1, 1), 'row-add'), b(t('draw.table.row_del'), (tb) => deleteRows(tb, cellRef.r, 1), 'row-del'),
        b(t('draw.table.col_add'), (tb) => insertCols(tb, cellRef.c + 1, 1), 'col-add'), b(t('draw.table.col_del'), (tb) => deleteCols(tb, cellRef.c, 1), 'col-del'), left, right),
      el('div', { className: 'pc-props' }, ...field(t('draw.table.col_width'), width), ...field(t('draw.table.row_height'), height), ...field(t('draw.table.align'), align), header),
      el('p', { className: 'pc-note' }, t('draw.table.formulas'))];
  }

  /** The sheet panel's own blocks: the parts list and balloons of an assembly drawing, the exploded view, Issue revision. */
  function mainPanel(d) {
    const out = [];
    if (ctx.asm) {
      const views = ctx.asm.explodeViews();
      const s = selectInput([['', t('draw.asm.assembled')], ...views.map((v) => [v.id, v.name])], d.explode && views.some((v) => v.id === d.explode) ? d.explode : '', (v) => commit(t('draw.asm.undo.explode'), (dd) => { if (v) dd.explode = v; else delete dd.explode; }, { refetch: true }));
      s.dataset.asmExplode = '1';
      out.push(el('div', { className: 'pc-block pc-props' }, ...field(t('draw.asm.iso_shows'), s)));
      out.push(el('div', { className: 'pc-block pc-props' }, ...drawingEndRows(d, { field, selectInput, commit }).flat()));   // MW.1725 (a part's drawing has these under Dimensions)
      const balloons = (d.items || []).filter((q) => q.kind === 'balloon').length;
      const lost = (st().sheet?.items || []).filter((q) => q.kind === 'balloon' && q.lost).length;
      out.push(el('div', { className: 'pc-block', dataset: { balloonBlock: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.balloon.title', { n: balloons })),
        el('div', { className: 'pc-actions' }, btn(t('draw.balloon.auto'), () => autoBalloon(), 'pc-btn btn-line btn-xs-cc', { dataset: { balloonAuto: '1' } }), btn(t('draw.balloon.by_hand'), () => h.tool('balloon'), 'pc-btn btn-line btn-xs-cc', { dataset: { balloonTool: '1' } })),
        el('div', { className: 'pc-actions', dataset: { balloonLine: '1' } }, el('span', { className: 'pc-note' }, t('draw.balloon.line')), ...['above', 'below', 'left', 'right'].map((side) => btn(t('draw.balloon.line.' + side), () => autoBalloonLine(side), 'pc-btn btn-line btn-xs-cc', { dataset: { balloonLineSide: side } }))),
        lost ? msg(t('draw.balloon.lost_n', { n: lost }), 'is-error') : ''));
      out.push(partsListPanel(d));
    }
    return out;
  }
  /** The sheet panel's block of alignment lines: the switch and one button per line. */
  function guidePanel(d) {
    const list = I.guidesOf(d, sheetNow());
    if (!list.length) return '';
    const sw = check(t('draw.guide.show'), !d.hideGuides, (v) => commit(t('draw.guide.undo.show'), (dd) => { if (v) delete dd.hideGuides; else dd.hideGuides = true; }));
    sw.dataset.guideShow = '1';
    return el('div', { className: 'pc-block', dataset: { guideBlock: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.guide.title', { n: list.length })), sw, el('p', { className: 'pc-note' }, t('draw.guide.show_note')),
      el('div', { className: 'pc-actions' }, ...list.map((g, i) => btn(t('draw.guide.pick', { n: i + 1 }), () => select(g.id), 'pc-btn btn-line btn-xs-cc', { dataset: { guidePick: g.id } }))));
  }
  const issueButton = () => btn(t('draw.rev.issue_button'), () => issueRevision(), 'pc-btn btn-line btn-xs-cc', { dataset: { revIssue: '1' } });

  return { symbolsPanel, guidePanel, settle, click, action, edit, key, startTool, press, labelMenu, select, selected, picked, preview, drop, nudge, selectBox, snapDrag, removeSelected, itemPanel, mainPanel, issueButton, done };
}
