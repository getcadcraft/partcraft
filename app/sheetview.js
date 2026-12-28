/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheetview.js — the drawing sheet on screen: drawing.js's display list (millimetres, y up) drawn as
 * SVG over the stage, with zoom (wheel, +/−, two-finger pinch), pan (middle or right drag, arrow keys with Shift, two fingers,
 * or one finger dragged on empty paper: 0.4 S.8) and
 * picking: clicks report sheet millimetres; notes (GD&T, datums, finish) can be dragged.
 * Text from the part (its name, note text) reaches the page only through textContent.
 *
 *   const sv = new SheetView(host, { onClick(x, y, e), onNoteDown(id, e), onNoteDrag(id, dx, dy), onNoteDrop(id, dx, dy) })
 *   sv.show(sheet, { selected })  ·  sv.fit()  ·  sv.toSheet(clientX, clientY)
 */
import { t } from './i18n.js';
import { FACES } from './font.js';   // MW.385
import { ordHandles } from './drawing-ordinate.js';   // MW.188: the numbers of ordinate dimensions

const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
const n = (v) => (Math.round(v * 1000) / 1000).toString();

const POINT_PX = 3.5, HANDLE_PX = 4;   // MW.311: the marks at points, on screen
const PX_PER_MM = 96 / 25.4;   // MW.1180: 100 % zoom, one millimetre of paper in CSS pixels
const MIN_TEXT_PX = 11, MIN_ARROW_PX = 9, ARROW_MAX_MM = 6;   // MW.311: Readable annotations: the smallest text and arrow shown, and what counts as an arrow (a small solid mark)
export class SheetView {
  constructor(host, cb = {}) {
    this.host = host;
    this.cb = cb;
    this.svg = mk('svg', { class: 'pc-sheet-svg', role: 'img', 'aria-label': t('ui.sheetview.aria') });
    this.svg.setAttribute('tabindex', '0');
    this.root = mk('g');
    this.svg.append(this.root);
    host.append(this.svg);
    this.sheet = null;
    this.view = { x: 0, y: 0, k: 1 };   // screen = (sheet − view) · k
    this.look = { thin: false, readable: false, hold: false };   // 0.14 MW.311 (setLook)
    this.bind();
    // MW.256: resting on a figure that is a rounded fraction shows the exact size
    window.ccTooltips?.hover?.(this.svg, (e) => {
      const r = this.roundedAt(e.clientX, e.clientY);
      return r ? { key: r.text + ' ' + r.inch, title: r.text, lines: [t('draw.units.exact', r)] } : null;
    });
    new ResizeObserver(() => { if (this.sheet && !this.userMoved) this.fit(); }).observe(host);
  }

  get size() { const r = this.svg.getBoundingClientRect(); return [Math.max(1, r.width), Math.max(1, r.height)]; }

  fit() {
    if (!this.sheet) return;
    const [w, h] = this.size;
    const k = Math.min(w / (this.sheet.w + 10), h / (this.sheet.h + 10));
    this.view = { k, x: this.sheet.w / 2 - w / 2 / k, y: this.sheet.h / 2 + h / 2 / k };
    this.userMoved = false;
    this.apply();
  }

  apply() {
    const { k, x, y } = this.view;
    // sheet y is up: screen = ((sx − x)·k, (y − sy)·k)
    this.root.setAttribute('transform', `matrix(${n(k)} 0 0 ${n(-k)} ${n(-x * k)} ${n(y * k)})`);
    this.holdScreenSizes();
  }

  /** 0.14 MW.311: Thin lines and Readable annotations are for the screen only (the sheet prints and exports at its real widths and sizes).
   *  Thin lines: every line is one hair wide on screen (CSS, vector-effect), and the marks at points keep one small size (set here from the zoom).
   *  Readable annotations: text and the small solid marks (dimension arrows) are never smaller than MIN_TEXT_PX / MIN_ARROW_PX on screen.
   *  0.16 MW.1180, Hold line widths: each line keeps on screen the width it has on paper at 100 % zoom (thick and thin stay apart).
   *  The width is given in sheet units divided by the zoom, not by vector-effect, so dash patterns keep their lengths on the sheet. Thin lines wins. */
  setLook({ thin = false, readable = false, hold = false } = {}) {
    thin = !!thin; readable = !!readable; hold = !!hold && !thin;
    if (thin === this.look.thin && readable === this.look.readable && hold === this.look.hold) return;
    const redraw = readable !== this.look.readable;
    this.look = { thin, readable, hold };
    this.svg.classList.toggle('is-thin', thin);
    this.svg.toggleAttribute('data-thin', thin);
    this.svg.toggleAttribute('data-held', hold);
    if (redraw && this.last) this.show(this.last.sheet, this.last.opts); else this.apply();
  }

  holdScreenSizes() {
    const k = this.view.k;
    if (this.look.thin) {
      for (const c of this.root.querySelectorAll('.pc-sheet-point')) c.setAttribute('r', n(POINT_PX / k));
      for (const c of this.root.querySelectorAll('.pc-sheet-handle')) c.setAttribute('r', n(HANDLE_PX / k));
    } else {
      for (const c of this.root.querySelectorAll('.pc-sheet-point')) c.setAttribute('r', '1.2');
      for (const c of this.root.querySelectorAll('.pc-sheet-handle')) c.setAttribute('r', '1.4');
    }
    this.holdLineWidths(k);
    for (const e of this.root.querySelectorAll('[data-hold-text]')) {
      const size = Number(e.dataset.holdText);
      e.setAttribute('font-size', n(this.look.readable ? Math.max(size, MIN_TEXT_PX / k) : size));
    }
    for (const e of this.root.querySelectorAll('[data-hold-arrow]')) {
      const [cx, cy, side] = e.dataset.holdArrow.split(' ').map(Number);
      const f = this.look.readable ? Math.max(1, MIN_ARROW_PX / (side * k)) : 1;
      if (f === 1) e.removeAttribute('transform'); else e.setAttribute('transform', `translate(${n(cx)} ${n(cy)}) scale(${n(f)}) translate(${n(-cx)} ${n(-cy)})`);
    }
  }

  /** MW.1180: the sheet's lines (and those of a status stamp); selection, hover and on-screen aids are not touched. */
  holdLineWidths(k) {
    const { hold } = this.look;
    for (const e of this.root.querySelectorAll(hold ? '.pc-sheet-ink, [data-status-stamp] line' : '[data-paper-width]')) {
      e.dataset.paperWidth ??= e.getAttribute('stroke-width');
      const w = Number(e.dataset.paperWidth);
      e.setAttribute('stroke-width', hold ? String(Math.round((w * PX_PER_MM / k) * 1e5) / 1e5) : e.dataset.paperWidth);
      // below 100 % a round end, now wider on the sheet, would close the gaps of a dashed line
      if (e.hasAttribute('stroke-dasharray')) e.style.strokeLinecap = hold && k < PX_PER_MM * 0.999 ? 'butt' : '';
    }
  }

  toSheet(cx, cy) {
    const r = this.svg.getBoundingClientRect();
    return [this.view.x + (cx - r.left) / this.view.k, this.view.y - (cy - r.top) / this.view.k];
  }

  zoomAt(f, cx, cy) {
    const [sx, sy] = this.toSheet(cx, cy);
    const r = this.svg.getBoundingClientRect();
    this.view.k = Math.max(0.2, Math.min(this.view.k * f, 80));
    this.view.x = sx - (cx - r.left) / this.view.k;
    this.view.y = sy + (cy - r.top) / this.view.k;
    this.userMoved = true;
    this.apply();
  }
  panBy(dxPx, dyPx) { this.view.x -= dxPx / this.view.k; this.view.y += dyPx / this.view.k; this.userMoved = true; this.apply(); }

  show(sheet, { selected = null, hover = null, view = null, points = [], stale = [], multi = [], axis = null, picked = null, grips = [], grid = 0, sideWarns = [] } = {}) {
    this.grips = grips;   // MW.661: screen only, never exported
    const first = !this.sheet;
    this.sheet = sheet;
    this.last = { sheet, opts: { selected, hover, view, points, stale, multi, axis, picked, grips, grid, sideWarns } };   // setLook redraws with the same
    const g = mk('g');
    g.append(mk('rect', { x: 0, y: 0, width: sheet.w, height: sheet.h, class: 'pc-sheet-paper' }));
    if (grid > 0 && (sheet.w + sheet.h) / grid <= 4000) {   // MW.737: the snap grid, on screen only (never in the sheet, so no export has it)
      let d = '';
      for (let i = 1; i * grid < sheet.w; i++) d += `M${n(i * grid)} 0V${n(sheet.h)}`;
      for (let i = 1; i * grid < sheet.h; i++) d += `M0 ${n(i * grid)}H${n(sheet.w)}`;
      g.append(mk('path', { d, class: 'pc-sheet-grid', 'data-grid': grid, fill: 'none', stroke: '#8aa0b8', 'stroke-opacity': 0.35, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
    }
    for (const q of sheet.images || []) {   // ORS4.13: pictures, under the lines (the data is a checked JPEG data URL)
      const im = mk('image', { x: 0, y: 0, width: q.w, height: q.h, preserveAspectRatio: 'none', transform: `translate(${n(q.x)} ${n(q.y + q.h)}) scale(1 -1)`, 'data-picture': q.id });
      im.setAttribute('href', q.data);
      g.append(im);
    }
    const stamp = sheet.statusStamp;   // MW.131: the status stamp, under the lines
    if (stamp) {
      const sg = mk('g', { 'data-status-stamp': stamp.place, 'pointer-events': 'none' });
      for (const q of stamp.segs) sg.append(mk('line', { x1: q[0], y1: q[1], x2: q[2], y2: q[3], stroke: stamp.color.hex, 'stroke-width': stamp.width, 'stroke-linecap': 'round' }));
      for (const q of stamp.texts) {
        const el = mk('text', { 'font-family': 'Helvetica, Arial, sans-serif', 'font-weight': q.bold ? 700 : 400, 'font-size': q.size, 'text-anchor': 'middle', transform: `translate(${n(q.x)} ${n(q.y)}) scale(1 -1)${q.rot ? ' rotate(' + n(-q.rot) + ')' : ''}`,
          ...(stamp.outline ? { fill: 'none', stroke: stamp.color.hex, 'stroke-width': stamp.width } : { fill: stamp.color.hex }) });
        el.textContent = q.text;
        sg.append(el);
      }
      g.append(sg);
    }
    for (const s of sheet.strokes) {
      if (!s.segs.length) continue;
      let d = '', end = null;   // MW.161: a chained pen (tangent edges) runs on, so its dashes do too
      for (const [i, q] of s.segs.entries()) { d += (s.tangent || s.run) && end && end[2] === q[0] && end[3] === q[1] ? `L${n(q[2])} ${n(q[3])}` : `M${n(q[0])} ${n(q[1])}L${n(q[2])} ${n(q[3])}`; end = q; if (s.boxes && i % 4 === 3) { d += 'Z'; end = null; } }   // MW.1244: each box closed
      const p = mk('path', { d, class: 'pc-sheet-ink', 'stroke-width': Math.max(s.width, 0.13), ...(s.tangent ? { 'data-pen': 'tangent' } : {}), ...(s.boxes ? { 'data-pen': 'basic-box' } : {}) });
      if (s.dash) p.setAttribute('stroke-dasharray', s.dash.join(' '));
      if (s.color) { p.style.stroke = s.color; p.setAttribute('data-ink', s.color); }   // MW.178
      g.append(p);
    }
    const fillsBy = new Map();   // MW.178: one path for each color
    for (const f of sheet.fills) {
      const d1 = f.pts.map((p, i) => (i ? 'L' : 'M') + n(p[0]) + ' ' + n(p[1])).join('') + 'Z';
      const xs = f.pts.map((p) => p[0]), ys = f.pts.map((p) => p[1]);
      const side = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      if (this.look.readable && side > 0 && side <= ARROW_MAX_MM) {   // 0.14 MW.311: a dimension arrow is its own shape so that it can be held at a readable size
        const p = mk('path', { d: d1, class: 'pc-sheet-fill', 'data-hold-arrow': [f.pts[0][0], f.pts[0][1], side].map(n).join(' ') });   // scaled about its tip, which stays on the line;
        if (f.color) { p.style.fill = f.color; p.setAttribute('data-ink', f.color); }
        g.append(p);
        continue;
      }
      fillsBy.set(f.color || '', (fillsBy.get(f.color || '') || '') + d1);
    }
    for (const [color, d] of fillsBy) {
      const p = mk('path', { d, class: 'pc-sheet-fill' });
      if (color) { p.style.fill = color; p.setAttribute('data-ink', color); }
      g.append(p);
    }
    for (const t of sheet.texts) {
      // texts are drawn upright: flip each one back inside the y-up group
      const el = mk('text', { class: 'pc-sheet-text' + (t.bold ? ' is-bold' : ''), 'font-size': t.size, 'text-anchor': t.anchor === 'middle' ? 'middle' : t.anchor === 'end' ? 'end' : 'start', transform: `translate(${n(t.x)} ${n(t.y)}) scale(1 -1)${t.rot ? ' rotate(' + n(-t.rot) + ')' : ''}` });
      el.textContent = t.text;
      if (t.italic) el.setAttribute('font-style', 'italic');   // MW.1282
      if (FACES[sheet.font]) el.style.fontFamily = FACES[sheet.font].css;   // MW.385: the font pick
      el.dataset.holdText = String(t.size);   // 0.14 MW.311
      if (t.color) { el.style.fill = t.color; el.setAttribute('data-ink', t.color); }
      g.append(el);
    }
    // ORS4.11: dimension figures are taken hold of like notes; ORS4.15: what has lost its edge is outlined on screen
    // MW.79: alignment lines, on screen only (they are not in the strokes, so no export carries them); a selected one shows its end handles
    this.selected = selected;
    for (const gd of sheet.guides || []) {
      if (gd.hidden) continue;
      const on = gd.id === selected || multi.includes(gd.id);
      g.append(mk('line', { x1: gd.a[0], y1: gd.a[1], x2: gd.b[0], y2: gd.b[1], class: 'pc-sheet-guide' + (on ? ' is-selected' : ''), 'data-guide': gd.id, stroke: on ? '#e0701a' : '#1a9d7c', 'stroke-width': on ? 0.5 : 0.35, 'stroke-dasharray': '3 1.6', fill: 'none' }));
      if (on) for (const [k, p] of [['a', gd.a], ['b', gd.b]]) g.append(mk('circle', { cx: p[0], cy: p[1], r: 1.4, class: 'pc-sheet-handle', 'data-guide-handle': gd.id + '#' + k, fill: '#ffffff', stroke: '#e0701a', 'stroke-width': 0.4 }));
    }
    for (const nt of [...(sheet.items || []), ...(sheet.notes || []).filter((q) => !q.onDim), ...(sheet.dims || []), ...(sheet.notes || []).filter((q) => q.onDim), ...(sheet.viewLabels || []), ...ordHandles(sheet)]) {   // ORS4.13: the added things too
      if (!nt.box || nt.kind === 'guide') continue;
      const [x0, y0, x1, y1] = nt.box;
      const r = mk('rect', { x: x0 - 1, y: y0 - 1, width: x1 - x0 + 2, height: y1 - y0 + 2, class: 'pc-sheet-note' + (nt.id === selected || multi.includes(nt.id) || (nt.owner === selected && (!picked || picked === nt.id)) ? ' is-selected' : nt.id === hover ? ' is-hover' : nt.lost ? ' is-lost' : ''), 'data-note': nt.id, ...(nt.lost ? { 'data-lost': '1' } : {}) });
      g.append(r);
    }
    for (const mk2 of sheet.marks || []) {
      if (!mk2.lost && mk2.id !== selected) continue;
      g.append(mk('path', { d: mk2.segs.map((q) => `M${n(q[0])} ${n(q[1])}L${n(q[2])} ${n(q[3])}`).join(''), class: 'pc-sheet-mark ' + (mk2.id === selected ? 'is-selected' : 'is-lost'), 'data-mark': mk2.id }));
    }
    // ORS4.12: the outline of the selected view, and the points already clicked for a cutting line or a break
    for (const vb of sheet.viewBoxes || []) {
      const [x0, y0, x1, y1] = vb.box;
      g.append(mk('rect', { x: x0 - 2, y: y0 - 2, width: x1 - x0 + 4, height: y1 - y0 + 4, class: 'pc-sheet-view' + (vb.id === view ? ' is-selected' : stale.includes(vb.id) ? ' is-stale' : ''), 'data-view': vb.id }));
    }
    for (const id of sideWarns) {   // MW.897: a view on the wrong side of the view it was taken from; screen only, never in the sheet
      const lv = (sheet.viewLabels || []).find((q) => q.view === id), vb = (sheet.viewBoxes || []).find((q) => q.id === id);
      if (!lv && !vb) continue;
      const box = (lv || vb).box, x = box[2] + 1.5, y = lv ? (box[1] + box[3]) / 2 - 2.4 : box[3] - 4.8;
      const w = mk('g', { class: 'pc-sheet-sidewarn', 'data-side-warn': id, 'pointer-events': 'none', transform: `translate(${n(x)} ${n(y)})` });
      w.append(mk('path', { d: 'M0 0H5.6L2.8 4.8Z', fill: '#f59e0b', stroke: '#92400e', 'stroke-width': 0.25, 'stroke-linejoin': 'round' }),
        mk('path', { d: 'M2.8 3.3V1.7M2.8 1V0.8', fill: 'none', stroke: '#1f1300', 'stroke-width': 0.55, 'stroke-linecap': 'round' }));
      g.append(w);
    }
    for (const [x, y] of points) g.append(mk('circle', { cx: x, cy: y, r: 1.2, class: 'pc-sheet-point' }));
    for (const q of grips) g.append(mk('circle', { cx: q.at[0], cy: q.at[1], r: 1.4, class: 'pc-sheet-handle', 'data-grip': q.id, fill: '#ffffff', stroke: '#e0701a', 'stroke-width': 0.4 }));
    this.setPick(null);   // MW.1579: drawn again by the next pointer move
    this.root.replaceChildren(g);
    this.setAxis(axis);
    this.setOver(this.over);
    if (first || !this.userMoved) this.fit(); else this.apply();
  }

  /** MW.188: the thin line that shows which axis an ordinate series will measure (screen only), or none. */
  setAxis(seg) {
    this.axisEl?.remove();
    this.axisEl = seg ? mk('line', { x1: seg[0], y1: seg[1], x2: seg[2], y2: seg[3], class: 'pc-sheet-axis', stroke: '#e0701a', 'stroke-width': 0.6, 'stroke-dasharray': '5 1.2 1 1.2', 'pointer-events': 'none' }) : null;
    if (this.axisEl) this.root.append(this.axisEl);
  }

  /** MW.1765: lines marked on screen only: [{ segs: [[x1, y1, x2, y2]…] sheet mm, color, width (px), opacity, dash }], or none. */
  setOver(items) {
    this.over = items || null;
    this.overEl?.remove();
    this.overEl = null;
    if (!items?.length) return;
    this.overEl = mk('g', { 'data-line-over': '1', 'pointer-events': 'none' });
    for (const q of items) {
      if (!q.segs.length) continue;
      this.overEl.append(mk('path', { d: q.segs.map((g) => `M${n(g[0])} ${n(g[1])}L${n(g[2])} ${n(g[3])}`).join(''), fill: 'none', stroke: q.color, 'stroke-width': q.width, 'stroke-opacity': q.opacity ?? 1, 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke', 'data-over': q.what, ...(q.dash ? { 'stroke-dasharray': q.dash } : {}) }));
    }
    this.root.append(this.overEl);
  }

  /**
   * MW.1579: the one of several overlapping things a click would take (screen only): its edge drawn thick (dashed when hidden)
   * or a ring at its point, and beside the pointer a small mark. p = { line?, point?, hidden, mark?, at } in sheet mm, or null.
   */
  setPick(p) {
    this.pickEl?.remove(); this.pickEl = null;
    this.pickMark?.remove(); this.pickMark = null;
    if (!p) return;
    const look = { stroke: '#e0701a', fill: 'none', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' };
    this.pickEl = p.line
      ? mk('polyline', { points: p.line.map((q) => n(q[0]) + ',' + n(q[1])).join(' '), 'stroke-width': 5, 'stroke-linecap': 'butt', ...(p.hidden ? { 'stroke-dasharray': '9 5' } : {}), ...look })
      : mk('circle', { cx: n(p.point[0]), cy: n(p.point[1]), r: n(7 / this.view.k), 'stroke-width': 3, ...(p.hidden ? { 'stroke-dasharray': '4 3' } : {}), ...look });
    this.pickEl.setAttribute('data-pick-edge', p.hidden ? 'hidden' : 'seen');
    this.root.append(this.pickEl);
    if (!p.mark) return;
    const m = document.createElement('div');
    m.dataset.pickMark = '1';
    m.textContent = p.mark;
    const r = this.svg.getBoundingClientRect(), h = this.host.getBoundingClientRect();
    m.style.cssText = `position:absolute;z-index:5;pointer-events:none;left:${n((p.at[0] - this.view.x) * this.view.k + r.left - h.left + 14)}px;top:${n((this.view.y - p.at[1]) * this.view.k + r.top - h.top + 14)}px;padding:.05rem .35rem;font-size:.75rem;line-height:1.3;white-space:nowrap;color:var(--ink,#111);background:var(--sheet-2,#fff);border:1px solid var(--ink,#111);border-radius:var(--radius,4px)`;   // i18n-ignore: CSS text
    this.host.append(this.pickMark = m);
  }

  /** The rounded fraction under the pointer → { text, inch, mm } or null (MW.256). */
  roundedAt(cx, cy) {
    const [x, y] = this.toSheet(cx, cy);
    const inside = ([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    const d = (this.sheet?.dims || []).find((q) => q.rounded && q.box && inside(q.box));
    if (d) return { ...d.rounded, text: d.text };
    return (this.sheet?.rounded || []).find((q) => inside(q.box)) || null;
  }

  /** MW.661: the rectangle being dragged out, from a to b in sheet mm; nothing = take it away. */
  band(a, b) {
    this.bandEl?.remove();
    this.bandEl = a ? mk('rect', { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(b[0] - a[0]), height: Math.abs(b[1] - a[1]), fill: 'none', stroke: '#e0701a', 'stroke-width': 0.4, 'stroke-dasharray': '2 1', 'pointer-events': 'none', 'data-band': '1' }) : null;
    if (this.bandEl) this.root.append(this.bandEl);
  }

  noteAt(cx, cy) {
    const [x, y] = this.toSheet(cx, cy);
    const pad = 1.5;
    for (const q of this.grips || []) if (Math.hypot(x - q.at[0], y - q.at[1]) <= Math.max(2, 7 / this.view.k)) return q.id;   // MW.661
    // ORS4.13: of the boxes under the pointer the smallest wins, so a note on a picture or a hatch can still be taken hold of
    let best = null, small = Infinity;
    for (const gd of this.sheet?.guides || []) {   // MW.79: the end handles of the selected line first, then the line itself (the last choice, so what sits on it can still be taken)
      if (gd.hidden || gd.id !== this.selected) continue;
      for (const k of ['a', 'b']) if (Math.hypot(x - gd[k][0], y - gd[k][1]) <= 2.5) return gd.id + '#' + k;
    }
    for (const gd of this.sheet?.guides || []) {
      if (gd.hidden) continue;
      const dx = gd.b[0] - gd.a[0], dy = gd.b[1] - gd.a[1], L2 = dx * dx + dy * dy;
      const u = L2 > 0 ? Math.max(0, Math.min(1, ((x - gd.a[0]) * dx + (y - gd.a[1]) * dy) / L2)) : 0;
      if (Math.hypot(x - gd.a[0] - dx * u, y - gd.a[1] - dy * u) <= 1.5 && 1e9 < small + 1) { best = gd.id; small = 1e9; }
    }
    for (const nt of [...(this.sheet?.notes || []), ...(this.sheet?.dims || []), ...(this.sheet?.items || []), ...(this.sheet?.viewLabels || []), ...ordHandles(this.sheet)].reverse()) {
      if (!nt.box || nt.kind === 'guide') continue;
      const [x0, y0, x1, y1] = nt.box;
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      if (x >= x0 - pad && x <= x1 + pad && y >= y0 - pad && y <= y1 + pad && area < small) { best = nt.id; small = area; }
    }
    return best;
  }

  bind() {
    const s = this.svg;
    let drag = null;
    const fingers = new Map();   // touch pointers: id → [clientX, clientY]
    let pinch = null;            // { d, m } while two fingers are down
    s.addEventListener('wheel', (e) => { e.preventDefault(); if (!e.ctrlKey && this.cb.isPad?.(e)) { this.panBy(-e.deltaX * (e.deltaMode === 1 ? 16 : 1), -e.deltaY * (e.deltaMode === 1 ? 16 : 1)); return; } this.zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
    s.addEventListener('contextmenu', (e) => e.preventDefault());
    s.addEventListener('pointerdown', (e) => {
      s.focus({ preventScroll: true });
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        s.setPointerCapture?.(e.pointerId);
        if (fingers.size === 2) {
          // a second finger: whatever the first began stops (a note being dragged goes back), and the two pinch and pan
          if (drag?.note && drag.moved) this.cb.onNoteDrag?.(drag.note, 0, 0);
          if (drag?.view && drag.moved) this.cb.onViewDrop?.(drag.view, 0, 0);
          drag = null;
          const [a, b] = [...fingers.values()];
          pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
          return;
        }
        if (fingers.size > 2) return;
      }
      if (e.button === 1 || e.button === 2) { drag = { pan: true, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, menuNote: e.button === 2 && !this.cb.toolOn?.() ? this.noteAt(e.clientX, e.clientY) : null }; s.setPointerCapture(e.pointerId); return; }   // MW.439: a right press that does not move, on a label, opens its menu
      if (e.button !== 0) return;
      const id = this.cb.toolOn?.() ? null : this.noteAt(e.clientX, e.clientY);   // ORS4.11: while a tool waits for clicks, a figure does not take them
      drag = { note: id, x: e.clientX, y: e.clientY, moved: false };
      if (id && !this.cb.boxTool?.()) { drag.add = !!e.shiftKey; this.cb.onNoteDown?.(id, e); s.setPointerCapture(e.pointerId); return; }   // ORS4.13: Shift adds to the selection
      // ORS4.12: a view under the press can be selected (a click) or dragged
      const [sx, sy] = this.toSheet(e.clientX, e.clientY), held = this.cb.viewAt?.(sx, sy, e);
      if (held) { drag.view = held; s.setPointerCapture(e.pointerId); }
      // MW.737: a mouse or pen drag from empty paper, with no tool waiting, draws a selection box (a finger pans)
      else if (e.pointerType !== 'touch' && (!this.cb.toolOn?.() || this.cb.boxTool?.()) && this.cb.onBoxSelect) { drag.select = true; drag.add = !!e.shiftKey; s.setPointerCapture(e.pointerId); }
    });
    s.addEventListener('pointermove', (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && fingers.size === 2) {
        const [a, b] = [...fingers.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        this.panBy(m[0] - pinch.m[0], m[1] - pinch.m[1]);
        if (pinch.d > 0 && d > 0) this.zoomAt(d / pinch.d, m[0], m[1]);
        pinch = { d, m };
        return;
      }
      if (drag && !drag.note && !drag.view && !drag.pan && e.pointerType === 'touch' && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
        drag = { pan: true, x: drag.x, y: drag.y };   // one finger on empty paper: pan
      }
      if (drag?.select && (drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4)) { drag.moved = true; this.band(this.toSheet(drag.x, drag.y), this.toSheet(e.clientX, e.clientY)); return; }
      if (drag && !drag.note && !drag.pan && this.cb.boxDrag?.()) this.band(this.toSheet(drag.x, drag.y), this.toSheet(e.clientX, e.clientY));   // MW.661
      if (!drag) { this.cb.onHover?.(this.noteAt(e.clientX, e.clientY)); this.cb.onMove?.(...this.toSheet(e.clientX, e.clientY)); return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (drag.pan) { this.panBy(dx, dy); drag.x = e.clientX; drag.y = e.clientY; return; }
      if (drag.note && (drag.moved || Math.hypot(dx, dy) > 3)) { drag.moved = true; this.cb.onNoteDrag?.(drag.note, dx / this.view.k, -dy / this.view.k); }
      if (drag.view && (drag.moved || Math.hypot(dx, dy) > 4)) {
        if (!drag.moved) { drag.moved = true; this.userMoved = true; this.cb.onViewDragStart?.(drag.view); }
        this.cb.onViewDrag?.(drag.view, dx / this.view.k, -dy / this.view.k);
      }
    });
    const lift = (e) => { fingers.delete(e.pointerId); if (fingers.size < 2 && pinch) { pinch = null; drag = null; return true; } return false; };
    s.addEventListener('pointercancel', (e) => { lift(e); if (drag?.select) this.band(); if (e.pointerType === 'pen' && drag?.note && drag.moved) this.cb.onNoteDrag?.(drag.note, 0, 0); if (drag?.view && drag.moved) this.cb.onViewDrop?.(drag.view, 0, 0); drag = null; });
    s.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' && (lift(e) || fingers.size)) return;   // the end of a pinch places nothing
      const d = drag; drag = null;
      if (d?.pan && d.menuNote && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) { this.cb.onNoteMenu?.(d.menuNote, e); return; }
      if (!d || d.pan) return;
      if (d.view) { if (d.moved) this.cb.onViewDrop?.(d.view, (e.clientX - d.x) / this.view.k, -(e.clientY - d.y) / this.view.k); else this.cb.onViewDown?.(d.view); return; }
      if (d.note && d.moved) { this.cb.onNoteDrop?.(d.note, (e.clientX - d.x) / this.view.k, -(e.clientY - d.y) / this.view.k); return; }
      if (d.select && d.moved) { this.band(); this.cb.onBoxSelect(this.toSheet(d.x, d.y), this.toSheet(e.clientX, e.clientY), d.add); return; }
      if (!d.note) {
        this.band();
        // MW.661: a drag that draws a rectangle gives its first corner where the press was
        if (this.cb.boxDrag?.() && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) this.cb.onClick?.(...this.toSheet(d.x, d.y), e);
        const [x, y] = this.toSheet(e.clientX, e.clientY); this.cb.onClick?.(x, y, e);
      }
    });
    s.addEventListener('keydown', (e) => {
      if (e.key === '+' || e.key === '=') { e.preventDefault(); const r = s.getBoundingClientRect(); this.zoomAt(1.25, r.left + r.width / 2, r.top + r.height / 2); }
      else if (e.key === '-') { e.preventDefault(); const r = s.getBoundingClientRect(); this.zoomAt(1 / 1.25, r.left + r.width / 2, r.top + r.height / 2); }
      else if (e.shiftKey && e.key.startsWith('Arrow')) { e.preventDefault(); this.panBy(e.key === 'ArrowLeft' ? 40 : e.key === 'ArrowRight' ? -40 : 0, e.key === 'ArrowUp' ? 40 : e.key === 'ArrowDown' ? -40 : 0); }
    });
  }
}
