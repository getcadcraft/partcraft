/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-border-edit-ui.js (0.16 MW.1078): edit the drawing's own border and title block on the sheet. A layer over the sheet dims the
 * drawing and shows the border's words and lines; they are picked, dragged (snapping to the border), nudged with the arrow keys and
 * changed in a block of the Drawing panel. The edits are drawing-border-edit.js's; every change is one Undo step through commitDrawing.
 * mountBorderEdit(h) is called once by drawing-template-ui.js; it gives { button(), block(), active(), leave() }.
 */
import { t, has } from './i18n.js';
import { FIELDS, fillFields } from './drawing-border.js';
import * as E from './drawing-border-edit.js';

const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
const num = (v) => (Math.round(v * 1000) / 1000).toString();
const NUDGE = 0.5, NUDGE_BIG = 5, PICK_PX = 7;

export function mountBorderEdit({ ctx, btn, status, drawingOf, commitDrawing, renderProps }) {
  let on = false, sel = { texts: [], lines: [] }, snapOn = true, said = '', mark = null, drag = null, preview = null, layer = null, watch = null;
  const border = () => drawingOf()?.border || null;
  const sheet = () => ctx.drawingState?.sheet || null;
  const sv = () => ctx.sheetView;
  /** the stretch the sheet gives the border (placeBorder's own) → { kx, ky, k } or null when the sheet is another shape */
  const stretch = () => { const b = border(), s = sheet(); return b && s && s.ownBorder === 'drawn' ? { kx: s.w / b.w, ky: s.h / b.h, k: Math.min(s.w / b.w, s.h / b.h) } : null; };
  const word = (key, args) => t(key, args);
  const fieldName = (f) => (has('draw.border.field.' + f) ? t('draw.border.field.' + f) : f.replace(/_/g, ' '));
  const tolMm = () => PICK_PX / Math.max(0.05, (sv()?.view.k || 4) * (stretch()?.k || 1));   // pick distance, in border mm

  // ---------------------------------------------------------------- the layer on the sheet
  function enter() {
    if (on || !stretch() || !sv()) return;
    on = true; sel = { texts: [], lines: [] }; said = ''; drag = null; preview = null; mark = null;
    layer = mk('svg', { class: 'pc-bedit-svg', role: 'application', 'aria-label': t('draw.border.edit.aria'), tabindex: '0', 'data-border-edit-layer': '1' });
    layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:default';
    sv().svg.parentElement.append(layer);
    wire();
    watch = new MutationObserver(() => refresh());
    watch.observe(sv().root, { childList: true });
    watch.observe(sv().root, { attributes: true, attributeFilter: ['transform'] });
    watch.observe(sv().svg.parentElement, { attributes: true, attributeFilter: ['hidden'] });
    paint(); renderProps(); layer.focus({ preventScroll: true });
    status(t('draw.border.edit.on'), true);
  }

  function leave(quiet) {
    if (!on) return;
    on = false; watch?.disconnect(); watch = null; layer?.remove(); layer = null; drag = null; preview = null; mark = null;
    sv()?.svg.focus({ preventScroll: true });
    if (!quiet) { status(t('draw.border.edit.off'), true); renderProps(); }
  }

  /** the sheet or the border changed (Undo, Redo, a view move): keep the layer true to what is there now */
  function refresh() {
    if (!on) return;
    if (!stretch() || !ctx.drawingState || sv().svg.parentElement.hidden) { leave(); return; }
    const b = border();
    sel = { texts: sel.texts.filter((i) => b.texts[i]), lines: sel.lines.filter((i) => b.lines[i]) };
    paint();
  }

  const cur = () => preview || border();

  function paint() {
    if (!on || !layer) return;
    const b = cur(), s = sheet(), st = stretch(), view = sv();
    if (!b || !s || !st) return;
    sel = { texts: sel.texts.filter((i) => b.texts[i]), lines: sel.lines.filter((i) => b.lines[i]) };
    const k = view.view.k, px = (n) => n / k;
    layer.replaceChildren();
    const root = mk('g', { transform: view.root.getAttribute('transform') || '' });
    root.append(mk('rect', { x: 0, y: 0, width: s.w, height: s.h, fill: '#ffffff', 'fill-opacity': 0.78, 'pointer-events': 'none' }));
    const { kx, ky } = st, vals = s.borderValues || {};
    const thin = [], heavy = [];
    b.lines.forEach((g, i) => (g[4] ? heavy : thin).push(`M${num(g[0] * kx)} ${num(g[1] * ky)}L${num(g[2] * kx)} ${num(g[3] * ky)}`));
    if (thin.length) root.append(mk('path', { d: thin.join(''), fill: 'none', stroke: '#111111', 'stroke-width': 0.18, 'stroke-linecap': 'round', 'data-bedit-thin': thin.length }));
    if (heavy.length) root.append(mk('path', { d: heavy.join(''), fill: 'none', stroke: '#111111', 'stroke-width': 0.7, 'stroke-linecap': 'round', 'data-bedit-heavy': heavy.length }));
    b.texts.forEach((q, i) => {
      const shown = fillFields(q.text, vals);
      if (!shown.trim()) return;
      const el = mk('text', { 'font-size': q.size * st.k, 'text-anchor': q.anchor === 'middle' ? 'middle' : q.anchor === 'end' ? 'end' : 'start', 'font-family': 'Helvetica, Arial, sans-serif', 'font-weight': q.bold ? 700 : 400, fill: '#111111', 'data-bedit-text': i,
        transform: `translate(${num(q.x * kx)} ${num(q.y * ky)}) scale(1 -1)${q.rot ? ' rotate(' + num(-q.rot) + ')' : ''}` });
      el.textContent = shown;
      root.append(el);
    });
    // what is picked: an outline round each word, each line heavier in orange; end grips for a line, corner grips for a box
    const accent = '#e0701a';
    for (const i of sel.texts) {
      const q = b.texts[i]; if (!q) continue;
      const [x0, y0, x1, y1] = E.textBox({ ...q, x: 0, y: 0 });
      const r = mk('rect', { x: (x0 - 0.5) * st.k, y: (y0 - 0.5) * st.k, width: (x1 - x0 + 1) * st.k, height: (y1 - y0 + 1) * st.k, fill: 'none', stroke: accent, 'stroke-width': px(1.4), 'stroke-dasharray': `${px(5)} ${px(3)}`, 'data-bedit-pick': 'text', 'pointer-events': 'none',
        transform: `translate(${num(q.x * kx)} ${num(q.y * ky)})${q.rot ? ' rotate(' + num(q.rot) + ')' : ''}` });
      root.append(r);
    }
    for (const i of sel.lines) { const g = b.lines[i]; if (g) root.append(mk('line', { x1: g[0] * kx, y1: g[1] * ky, x2: g[2] * kx, y2: g[3] * ky, stroke: accent, 'stroke-width': px(3), 'stroke-linecap': 'round', 'stroke-opacity': 0.8, 'data-bedit-pick': 'line', 'pointer-events': 'none' })); }
    for (const gr of grips(b)) root.append(mk('circle', { cx: gr.x * kx, cy: gr.y * ky, r: px(5), fill: '#ffffff', stroke: accent, 'stroke-width': px(1.6), 'data-bedit-grip': gr.id, 'pointer-events': 'none' }));
    if (mark) {
      const mx = mark.x * kx, my = mark.y * ky;
      root.append(mk('path', { d: `M${num(mx - px(6))} ${num(my)}H${num(mx + px(6))}M${num(mx)} ${num(my - px(6))}V${num(my + px(6))}`, stroke: '#1a9d7c', 'stroke-width': px(2), fill: 'none', 'data-bedit-snap': mark.why, 'pointer-events': 'none' }));
      const lab = mk('text', { x: 0, y: 0, 'font-size': px(11), fill: '#0d6b52', 'font-family': 'Helvetica, Arial, sans-serif', transform: `translate(${num(mx + px(8))} ${num(my + px(8))}) scale(1 -1)`, 'pointer-events': 'none', 'data-bedit-snap-label': mark.why });
      lab.textContent = t('draw.border.edit.snap.' + mark.why);
      root.append(lab);
    }
    layer.append(root);
  }

  /** end grips of one picked line, or the four corner grips of a picked line that closes a box */
  function grips(b) {
    if (sel.texts.length || sel.lines.length !== 1) return [];
    const i = sel.lines[0], g = b.lines[i];
    if (!g) return [];
    const idx = E.box(b, i, tol());
    if (idx) { const o = E.boxBounds(b, idx); return [{ id: 'bl', x: o.x0, y: o.y0 }, { id: 'br', x: o.x1, y: o.y0 }, { id: 'tl', x: o.x0, y: o.y1 }, { id: 'tr', x: o.x1, y: o.y1 }]; }
    return [{ id: 'a', x: g[0], y: g[1] }, { id: 'b', x: g[2], y: g[3] }];
  }
  const tol = () => 0.2;   // how close lines must meet to count as joined, border mm

  // ---------------------------------------------------------------- pointer and keys
  const toBorder = (e) => { const st = stretch(), [sx, sy] = sv().toSheet(e.clientX, e.clientY); return [sx / st.kx, sy / st.ky]; };
  const say = (reason) => { said = reason ? t('draw.border.edit.err.' + reason) : ''; if (reason) status(said, true); };

  /** the border with `lead` moved by (dx, dy), snapped; also the snap mark */
  function moved(b0, dx, dy) {
    mark = null;
    let ax = dx, ay = dy;
    if (snapOn && drag.lead) {
      const skip = { texts: sel.texts, lines: sel.lines }, tl = tolMm();
      const tries = drag.lead.kind === 'text' ? [[drag.lead.x + dx, drag.lead.y + dy]] : [[drag.lead.x + dx, drag.lead.y + dy], [drag.lead.x2 + dx, drag.lead.y2 + dy]];
      let best = null;
      for (const [x, y] of tries) { const s = E.snapPoint(b0, x, y, tl, skip); if (s && (!best || Math.hypot(s.x - x, s.y - y) < best.d)) best = { s, x, y, d: Math.hypot(s.x - x, s.y - y) }; }
      if (best) { ax = dx + (best.s.x - best.x); ay = dy + (best.s.y - best.y); mark = best.s; }
    }
    let b = b0;
    for (const i of sel.texts) { const r = E.moveText(b, i, b0.texts[i].x + ax, b0.texts[i].y + ay); if (!r.border) return { reason: r.reason }; b = r.border; }
    for (const i of sel.lines) { const r = E.moveLine(b, i, ax, ay); if (!r.border) return { reason: r.reason }; b = r.border; }
    return { border: b };
  }

  function gripAt(b, x, y) {
    const tl = tolMm() * 1.2;
    return grips(b).find((g) => Math.hypot(g.x - x, g.y - y) <= tl) || null;
  }

  function down(e) {
    layer.focus({ preventScroll: true });
    if (e.button === 1 || e.button === 2) { drag = { pan: true, x: e.clientX, y: e.clientY }; layer.setPointerCapture(e.pointerId); return; }
    if (e.button !== 0 || !stretch()) return;
    const b = border(), [x, y] = toBorder(e);
    const gr = gripAt(b, x, y);
    if (gr) { drag = { grip: gr, x, y, moved: false, base: b, idx: sel.lines.length === 1 ? E.box(b, sel.lines[0], tol()) : null, line: sel.lines[0] }; layer.setPointerCapture(e.pointerId); return; }
    const h = E.hit(b, x, y, tolMm());
    if (!h) { if (!e.shiftKey) sel = { texts: [], lines: [] }; said = ''; mark = null; paint(); renderProps(); return; }
    const key = h.kind === 'text' ? 'texts' : 'lines', has_ = sel[key].includes(h.i);
    if (e.shiftKey) sel = { ...sel, [key]: has_ ? sel[key].filter((i) => i !== h.i) : [...sel[key], h.i] };
    else if (!has_) sel = h.kind === 'text' ? { texts: [h.i], lines: [] } : { texts: [], lines: [h.i] };
    const q = h.kind === 'text' ? b.texts[h.i] : b.lines[h.i];
    drag = { lead: h.kind === 'text' ? { kind: 'text', x: q.x, y: q.y } : { kind: 'line', x: q[0], y: q[1], x2: q[2], y2: q[3] }, x, y, moved: false, base: b };
    said = ''; layer.setPointerCapture(e.pointerId); paint(); renderProps();
  }

  function move(e) {
    if (!drag) return;
    if (drag.pan) { sv().panBy(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; return; }
    const [x, y] = toBorder(e), dx = x - drag.x, dy = y - drag.y;
    if (!drag.moved && Math.hypot(dx * stretch().kx, dy * stretch().ky) * sv().view.k < 3) return;
    drag.moved = true;
    if (drag.grip) {
      mark = null;
      let gx = drag.grip.x + dx, gy = drag.grip.y + dy;   // by how far the pointer went, so a grip taken off its middle does not jump
      if (snapOn) { const s = E.snapPoint(drag.base, gx, gy, tolMm(), { lines: drag.idx || [drag.line] }); if (s) { gx = s.x; gy = s.y; mark = s; } }
      const r = drag.idx ? E.resizeBox(drag.base, drag.idx, drag.grip.id, gx, gy, tol()) : E.moveLineEnd(drag.base, drag.line, drag.grip.id, gx, gy);
      if (r.border) { preview = r.border; said = ''; } else say(r.reason);
    } else {
      const r = moved(drag.base, dx, dy);
      if (r.border) { preview = r.border; said = ''; } else say(r.reason);
    }
    paint();
  }

  function up(e) {
    const d = drag; drag = null;
    if (!d || d.pan) return;
    const p = preview; preview = null;
    if (d.moved && p) {
      mark = null;
      commitDrawing(t(d.grip ? (d.idx ? 'draw.border.edit.undo.resize' : 'draw.border.edit.undo.move_end') : 'draw.border.edit.undo.move'), (dd) => { dd.border = p; });
    } else { mark = null; paint(); renderProps(); }
  }

  function wire() {
    layer.addEventListener('pointerdown', down);
    layer.addEventListener('pointermove', move);
    layer.addEventListener('pointerup', up);
    layer.addEventListener('pointercancel', () => { drag = null; preview = null; mark = null; paint(); });
    layer.addEventListener('contextmenu', (e) => e.preventDefault());
    layer.addEventListener('wheel', (e) => { e.preventDefault(); sv().zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
    layer.addEventListener('keydown', key);
  }

  function key(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (drag) { drag = null; preview = null; mark = null; paint(); } else if (sel.texts.length || sel.lines.length) { sel = { texts: [], lines: [] }; paint(); renderProps(); } else leave(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); deleteSel(); return; }
    if (e.key.startsWith('Arrow') && (sel.texts.length || sel.lines.length)) {
      e.preventDefault(); e.stopPropagation();
      const st = stretch(), step = e.shiftKey ? NUDGE_BIG : NUDGE;
      const dx = (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0) / st.kx, dy = (e.key === 'ArrowDown' ? -step : e.key === 'ArrowUp' ? step : 0) / st.ky;
      drag = { base: border(), lead: null };
      const r = moved(border(), dx, dy); drag = null; mark = null;
      if (r.border) { said = ''; commitDrawing(t('draw.border.edit.undo.nudge'), (dd) => { dd.border = r.border; }); } else say(r.reason);
    }
  }

  // ---------------------------------------------------------------- changes from the block
  const apply = (label, r, after) => {
    if (!r.border) { say(r.reason); renderProps(); return false; }
    said = '';
    commitDrawing(label, (dd) => { dd.border = r.border; });
    if (after) { after(r.border); renderProps(); }
    return true;
  };
  const deleteSel = () => { if (sel.texts.length || sel.lines.length) { const gone = sel; sel = { texts: [], lines: [] }; if (!apply(t('draw.border.edit.undo.delete'), E.remove(border(), gone))) sel = gone; } };
  /** the middle of what is on screen, in border mm */
  const centre = () => {
    const st = stretch(), r = sv().svg.getBoundingClientRect(), [sx, sy] = sv().toSheet(r.left + r.width / 2, r.top + r.height / 2), s = sheet();
    return [Math.min(Math.max(sx, 0), s.w) / st.kx, Math.min(Math.max(sy, 0), s.h) / st.ky];
  };
  function addLine() { const [x, y] = centre(); const b = border(); apply(t('draw.border.edit.undo.add_line'), E.addLine(b, x - 20, y, x + 20, y, 0), (nb) => { sel = { texts: [], lines: [nb.lines.length - 1] }; refresh(); }); }
  function addBox() { const [x, y] = centre(); const b = border(); apply(t('draw.border.edit.undo.add_box'), E.addBox(b, x - 20, y - 7, x + 20, y + 7, 0), (nb) => { sel = { texts: [], lines: [nb.lines.length - 4] }; refresh(); }); }
  function addWords() { const [x, y] = centre(); const b = border(); apply(t('draw.border.edit.undo.add_text'), E.addText(b, { x, y, size: 3.5, text: t('draw.border.edit.new_text') }), (nb) => { sel = { texts: [nb.texts.length - 1], lines: [] }; refresh(); }); }
  function pickNext(kind) {
    const b = border(), list = kind === 'text' ? b.texts : b.lines, now = sel[kind === 'text' ? 'texts' : 'lines'][0];
    if (!list.length) return;
    const i = now === undefined ? 0 : (now + 1) % list.length;
    sel = kind === 'text' ? { texts: [i], lines: [] } : { texts: [], lines: [i] };
    paint(); renderProps(); layer?.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- the block of the Drawing panel
  const make = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'dataset') Object.assign(n.dataset, v); else if (k === 'style') n.style.cssText = v; else if (k in n) n[k] = v; else n.setAttribute(k, v); } n.append(...kids.flat().filter((c) => c !== null && c !== false && c !== undefined)); return n; };
  const row = (label, input) => make('label', { className: 'pc-field', style: 'display:flex;gap:6px;align-items:center;margin:3px 0' }, make('span', { style: 'min-width:72px' }, label), input);

  function wordBlock(b, i) {
    const q = b.texts[i], text = make('input', { type: 'text', className: 'pc-input grow', value: q.text, maxLength: 200, ariaLabel: t('draw.border.edit.text'), dataset: { bEditText: '1' } });
    text.addEventListener('change', () => apply(t('draw.border.edit.undo.text'), E.setText(border(), i, { text: text.value })));
    const size = make('input', { type: 'number', className: 'pc-input', min: 0.1, max: 500, step: 0.5, value: String(+q.size.toFixed(3)), ariaLabel: t('draw.border.edit.height'), dataset: { bEditHeight: '1' }, style: 'width:80px' });
    size.addEventListener('change', () => { const v = Number(size.value); apply(t('draw.border.edit.undo.height'), E.setText(border(), i, { size: v })); });
    const al = make('select', { className: 'pc-input', ariaLabel: t('draw.border.edit.align'), dataset: { bEditAlign: '1' } }, ...[['start', 'left'], ['middle', 'middle'], ['end', 'right']].map(([v, k]) => make('option', { value: v, textContent: t('draw.border.edit.align.' + k) })));
    al.value = q.anchor; al.disabled = !!q.rot;
    al.addEventListener('change', () => apply(t('draw.border.edit.undo.align'), E.setText(border(), i, { anchor: al.value })));
    const bold = make('input', { type: 'checkbox', checked: !!q.bold, ariaLabel: t('draw.border.edit.bold'), dataset: { bEditBold: '1' } });
    bold.addEventListener('change', () => apply(t('draw.border.edit.undo.bold'), E.setText(border(), i, { bold: bold.checked })));
    const field = make('select', { className: 'pc-input', ariaLabel: t('draw.border.edit.insert'), dataset: { bEditInsert: '1' } }, make('option', { value: '', textContent: t('draw.border.edit.insert') }), ...FIELDS.map((f) => make('option', { value: f, textContent: fieldName(f) })));
    field.addEventListener('change', () => {
      if (!field.value) return;
      const a = text.selectionStart ?? text.value.length, z = text.selectionEnd ?? a, v = text.value.slice(0, a) + '{' + field.value + '}' + text.value.slice(z);
      apply(t('draw.border.edit.undo.insert'), E.setText(border(), i, { text: v }));
    });
    return [row(t('draw.border.edit.text'), text), row(t('draw.border.edit.height'), size), row(t('draw.border.edit.align'), al), row(t('draw.border.edit.bold'), bold), row(t('draw.border.edit.insert'), field),
      ...(q.rot ? [make('p', { className: 'pc-note', dataset: { bEditRot: '1' } }, t('draw.border.edit.rotated'))] : [])];
  }

  function lineBlock(b, i) {
    const heavy = make('input', { type: 'checkbox', checked: !!b.lines[i][4], ariaLabel: t('draw.border.edit.heavy'), dataset: { bEditHeavy: '1' } });
    heavy.addEventListener('change', () => apply(t('draw.border.edit.undo.heavy'), E.setHeavy(border(), i, heavy.checked)));
    return [row(t('draw.border.edit.heavy'), heavy), make('p', { className: 'pc-note' }, t(E.box(b, i, tol()) ? 'draw.border.edit.box_grips' : 'draw.border.edit.line_grips'))];
  }

  function block() {
    const b = border(), s = sheet();
    if (!on || !b) return null;
    sel = { texts: sel.texts.filter((i) => b.texts[i]), lines: sel.lines.filter((i) => b.lines[i]) };   // after an Undo or a delete the border may be shorter than the pick
    const one = sel.texts.length === 1 && !sel.lines.length ? 'text' : sel.lines.length === 1 && !sel.texts.length ? 'line' : '';
    const snap = make('input', { type: 'checkbox', checked: snapOn, ariaLabel: t('draw.border.edit.snap'), dataset: { bEditSnap: '1' } });
    snap.addEventListener('change', () => { snapOn = snap.checked; });
    const use = E.fieldUse(b, s?.borderValues || {});
    const bt = (key, fn, data, cls) => btn(t(key), fn, cls || 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: data });
    return make('div', { className: 'pc-block', dataset: { borderEdit: '1' } },
      make('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.border.edit.title')),
      make('p', { className: 'pc-note' }, t('draw.border.edit.help')),
      ...(said ? [make('p', { className: 'pc-note', role: 'alert', dataset: { bEditSaid: '1' }, style: 'color:#b42318' }, said)] : []),
      make('label', { style: 'display:flex;gap:6px;align-items:center;margin:3px 0' }, snap, make('span', {}, t('draw.border.edit.snap'))),
      make('div', { className: 'pc-actions' }, bt('draw.border.edit.add_line', addLine, { bEditAddLine: '1' }), bt('draw.border.edit.add_box', addBox, { bEditAddBox: '1' }), bt('draw.border.edit.add_words', addWords, { bEditAddWords: '1' })),
      make('div', { className: 'pc-actions' }, bt('draw.border.edit.next_word', () => pickNext('text'), { bEditNextWord: '1' }), bt('draw.border.edit.next_line', () => pickNext('line'), { bEditNextLine: '1' }),
        ...(sel.texts.length || sel.lines.length ? [bt('app.btn.delete', deleteSel, { bEditDelete: '1' }, 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm')] : [])),
      ...(one === 'text' ? wordBlock(b, sel.texts[0]) : one === 'line' ? lineBlock(b, sel.lines[0]) : [make('p', { className: 'pc-note' }, t(sel.texts.length + sel.lines.length ? 'draw.border.edit.several' : 'draw.border.edit.none_picked'))]),
      make('p', { className: 'pc-props-sub' }, t('draw.border.edit.fields')),
      make('table', { className: 'pc-note', dataset: { bEditFields: '1' }, style: 'width:100%;border-collapse:collapse;font-size:12px' },
        ...use.map((u) => make('tr', { dataset: { bEditField: u.field, bEditUsed: String(u.used) } },
          make('td', {}, fieldName(u.field) + ' {' + u.field + '}'),
          make('td', { style: 'text-align:right;white-space:nowrap' }, u.used ? t('draw.border.edit.used', { n: u.used }) : t('draw.border.edit.unused')),
          make('td', { style: 'padding-left:6px' }, u.shows)))),
      make('div', { className: 'pc-actions' }, bt('draw.border.edit.done', () => leave(), { bEditDone: '1' }, 'pc-btn btn-plot btn-xs-cc is-primary')));
  }

  /** the Edit border… button (only when the drawing's own border is drawn on this sheet) */
  function button() {
    if (!stretch()) return null;
    return btn(t('draw.border.edit.open'), () => (on ? leave() : enter()), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { borderEdit: 'open' } });
  }

  return { button, block, active: () => on, leave, enter };
}
