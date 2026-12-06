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

const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
const n = (v) => (Math.round(v * 1000) / 1000).toString();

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
    this.bind();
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

  show(sheet, { selected = null, hover = null, view = null, points = [], stale = [], multi = [] } = {}) {
    const first = !this.sheet;
    this.sheet = sheet;
    const g = mk('g');
    g.append(mk('rect', { x: 0, y: 0, width: sheet.w, height: sheet.h, class: 'pc-sheet-paper' }));
    for (const q of sheet.images || []) {   // ORS4.13: pictures, under the lines (the data is a checked JPEG data URL)
      const im = mk('image', { x: 0, y: 0, width: q.w, height: q.h, preserveAspectRatio: 'none', transform: `translate(${n(q.x)} ${n(q.y + q.h)}) scale(1 -1)`, 'data-picture': q.id });
      im.setAttribute('href', q.data);
      g.append(im);
    }
    for (const s of sheet.strokes) {
      if (!s.segs.length) continue;
      let d = '';
      for (const q of s.segs) d += `M${n(q[0])} ${n(q[1])}L${n(q[2])} ${n(q[3])}`;
      const p = mk('path', { d, class: 'pc-sheet-ink', 'stroke-width': Math.max(s.width, 0.13) });
      if (s.dash) p.setAttribute('stroke-dasharray', s.dash.join(' '));
      g.append(p);
    }
    if (sheet.fills.length) {
      let d = '';
      for (const f of sheet.fills) d += f.pts.map((p, i) => (i ? 'L' : 'M') + n(p[0]) + ' ' + n(p[1])).join('') + 'Z';
      g.append(mk('path', { d, class: 'pc-sheet-fill' }));
    }
    for (const t of sheet.texts) {
      // texts are drawn upright: flip each one back inside the y-up group
      const el = mk('text', { class: 'pc-sheet-text' + (t.bold ? ' is-bold' : ''), 'font-size': t.size, 'text-anchor': t.anchor === 'middle' ? 'middle' : t.anchor === 'end' ? 'end' : 'start', transform: `translate(${n(t.x)} ${n(t.y)}) scale(1 -1)${t.rot ? ' rotate(' + n(-t.rot) + ')' : ''}` });
      el.textContent = t.text;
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
    for (const nt of [...(sheet.items || []), ...(sheet.notes || []), ...(sheet.dims || [])]) {   // ORS4.13: the added things too
      if (!nt.box || nt.kind === 'guide') continue;
      const [x0, y0, x1, y1] = nt.box;
      const r = mk('rect', { x: x0 - 1, y: y0 - 1, width: x1 - x0 + 2, height: y1 - y0 + 2, class: 'pc-sheet-note' + (nt.id === selected || multi.includes(nt.id) ? ' is-selected' : nt.id === hover ? ' is-hover' : nt.lost ? ' is-lost' : ''), 'data-note': nt.id, ...(nt.lost ? { 'data-lost': '1' } : {}) });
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
    for (const [x, y] of points) g.append(mk('circle', { cx: x, cy: y, r: 1.2, class: 'pc-sheet-point' }));
    this.root.replaceChildren(g);
    if (first || !this.userMoved) this.fit(); else this.apply();
  }

  noteAt(cx, cy) {
    const [x, y] = this.toSheet(cx, cy);
    const pad = 1.5;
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
    for (const nt of [...(this.sheet?.notes || []), ...(this.sheet?.dims || []), ...(this.sheet?.items || [])].reverse()) {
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
      if (e.button === 1 || e.button === 2) { drag = { pan: true, x: e.clientX, y: e.clientY }; s.setPointerCapture(e.pointerId); return; }
      if (e.button !== 0) return;
      const id = this.cb.toolOn?.() ? null : this.noteAt(e.clientX, e.clientY);   // ORS4.11: while a tool waits for clicks, a figure does not take them
      drag = { note: id, x: e.clientX, y: e.clientY, moved: false };
      if (id) { drag.add = !!e.shiftKey; this.cb.onNoteDown?.(id, e); s.setPointerCapture(e.pointerId); return; }   // ORS4.13: Shift adds to the selection
      // ORS4.12: a view under the press can be selected (a click) or dragged
      const [sx, sy] = this.toSheet(e.clientX, e.clientY), held = this.cb.viewAt?.(sx, sy, e);
      if (held) { drag.view = held; s.setPointerCapture(e.pointerId); }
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
      if (!drag) { this.cb.onHover?.(this.noteAt(e.clientX, e.clientY)); return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (drag.pan) { this.panBy(dx, dy); drag.x = e.clientX; drag.y = e.clientY; return; }
      if (drag.note && (drag.moved || Math.hypot(dx, dy) > 3)) { drag.moved = true; this.cb.onNoteDrag?.(drag.note, dx / this.view.k, -dy / this.view.k); }
      if (drag.view && (drag.moved || Math.hypot(dx, dy) > 4)) {
        if (!drag.moved) { drag.moved = true; this.userMoved = true; this.cb.onViewDragStart?.(drag.view); }
        this.cb.onViewDrag?.(drag.view, dx / this.view.k, -dy / this.view.k);
      }
    });
    const lift = (e) => { fingers.delete(e.pointerId); if (fingers.size < 2 && pinch) { pinch = null; drag = null; return true; } return false; };
    s.addEventListener('pointercancel', (e) => { lift(e); if (drag?.view && drag.moved) this.cb.onViewDrop?.(drag.view, 0, 0); drag = null; });
    s.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' && (lift(e) || fingers.size)) return;   // the end of a pinch places nothing
      const d = drag; drag = null;
      if (!d || d.pan) return;
      if (d.view) { if (d.moved) this.cb.onViewDrop?.(d.view, (e.clientX - d.x) / this.view.k, -(e.clientY - d.y) / this.view.k); else this.cb.onViewDown?.(d.view); return; }
      if (d.note && d.moved) { this.cb.onNoteDrop?.(d.note, (e.clientX - d.x) / this.view.k, -(e.clientY - d.y) / this.view.k); return; }
      if (!d.note) { const [x, y] = this.toSheet(e.clientX, e.clientY); this.cb.onClick?.(x, y, e); }
    });
    s.addEventListener('keydown', (e) => {
      if (e.key === '+' || e.key === '=') { e.preventDefault(); const r = s.getBoundingClientRect(); this.zoomAt(1.25, r.left + r.width / 2, r.top + r.height / 2); }
      else if (e.key === '-') { e.preventDefault(); const r = s.getBoundingClientRect(); this.zoomAt(1 / 1.25, r.left + r.width / 2, r.top + r.height / 2); }
      else if (e.shiftKey && e.key.startsWith('Arrow')) { e.preventDefault(); this.panBy(e.key === 'ArrowLeft' ? 40 : e.key === 'ArrowRight' ? -40 : 0, e.key === 'ArrowUp' ? 40 : e.key === 'ArrowDown' ? -40 : 0); }
    });
  }
}
