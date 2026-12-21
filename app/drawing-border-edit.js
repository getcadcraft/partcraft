/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-border-edit.js (0.16 MW.1078): edits of a drawing's own border and title block (drawing-border.js's shape), as plain
 * functions. DOM-free. Millimeters, y up, in the border's own w × h (the sheet stretches it; the editor maps the pointer back).
 *
 * Every edit takes a border and returns { border } with a NEW border that readBorder accepts, or { border: null, reason }:
 *   reason: 'index' (no such word or line) · 'empty_text' · 'range' (a number out of range) · 'size' (too small) · 'rotated' (a turned word's
 *   alignment is not edited) · 'not_box' · 'limit_lines' · 'limit_texts' · 'empty' (nothing would be left).
 * The reads (hit, box, snapPoint, fieldUse, textBox) give plain answers.
 */
import { readBorder, FIELDS, MAX_BORDER_SEGS, MAX_BORDER_TEXTS, MAX_BORDER_WORDS } from './drawing-border.js';
import { textWidth } from './drawing-items-draw.js';

export const MIN_SIZE = 0.5;   // the smallest side of a box, mm
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').slice(0, MAX_BORDER_WORDS);
const copy = (b) => ({ ...b, lines: b.lines.map((g) => g.slice()), texts: b.texts.map((q) => ({ ...q })) });
const done = (b) => { const r = readBorder(b); return r ? { border: r } : { border: null, reason: anyRange(b) ? 'empty' : 'range' }; };
const anyRange = (b) => b.lines.every((g) => g.slice(0, 4).every((v) => Number.isFinite(v) && Math.abs(v) <= 20000)) && b.texts.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y) && Math.abs(q.x) <= 20000 && Math.abs(q.y) <= 20000);
const no = (reason) => ({ border: null, reason });
const finite = (...v) => v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** The box of a word, in border millimeters, before any turn: [x0, y0, x1, y1]. */
export function textBox(q) {
  const w = textWidth(q.text, q.size, !!q.bold);
  const x0 = q.anchor === 'middle' ? q.x - w / 2 : q.anchor === 'end' ? q.x - w : q.x;
  return [x0, q.y - 0.25 * q.size, x0 + w, q.y + 0.85 * q.size];
}

const segDist = (x, y, g) => {
  const dx = g[2] - g[0], dy = g[3] - g[1], L2 = dx * dx + dy * dy;
  const u = L2 > 0 ? Math.max(0, Math.min(1, ((x - g[0]) * dx + (y - g[1]) * dy) / L2)) : 0;
  return Math.hypot(x - g[0] - dx * u, y - g[1] - dy * u);
};

/** What is under (x, y) within `tol`: a word (by its box) first, else the nearest line and which part of it. */
export function hit(border, x, y, tol) {
  let best = null, area = Infinity;
  border.texts.forEach((q, i) => {
    let px = x - q.x, py = y - q.y;
    if (q.rot) { const a = -q.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); [px, py] = [px * c - py * s, px * s + py * c]; }
    const [x0, y0, x1, y1] = textBox({ ...q, x: 0, y: 0 });
    if (px >= x0 - tol && px <= x1 + tol && py >= y0 - tol && py <= y1 + tol) {
      const a = (x1 - x0 + 2 * tol) * (y1 - y0 + 2 * tol);
      if (a <= area) { area = a; best = { kind: 'text', i }; }
    }
  });
  if (best) return best;
  let near = tol, at = -1;
  border.lines.forEach((g, i) => { const d = segDist(x, y, g); if (d <= near) { near = d; at = i; } });
  if (at < 0) return null;
  const g = border.lines[at], da = Math.hypot(x - g[0], y - g[1]), db = Math.hypot(x - g[2], y - g[3]);
  return { kind: 'line', i: at, part: da <= tol && da <= db ? 'a' : db <= tol ? 'b' : 'mid' };
}

/** The four lines that close a rectangle with line `i`: [i, the line at its first end, the line at its second end, the opposite line], or null. */
export function box(border, i, tol) {
  const L = border.lines, g = L[i];
  if (!g) return null;
  const eq = (a, b) => Math.abs(a - b) <= tol;
  const horiz = eq(g[1], g[3]) && !eq(g[0], g[2]), vert = eq(g[0], g[2]) && !eq(g[1], g[3]);
  if (!horiz && !vert) return null;
  const U = horiz ? 0 : 1, V = horiz ? 1 : 0;
  const u = (l, e) => l[U + 2 * e], v = (l, e) => l[V + 2 * e];
  // lines that run across line i (the other axis) with an end at u = uu, v = vv → the v of their far end
  const across = (uu, vv) => {
    const out = [];
    L.forEach((l, j) => {
      if (j === i || !eq(u(l, 0), u(l, 1)) || eq(v(l, 0), v(l, 1)) || !eq(u(l, 0), uu)) return;
      for (const e of [0, 1]) if (eq(v(l, e), vv)) out.push({ j, far: v(l, 1 - e) });
    });
    return out;
  };
  const along = (v1, u0, u1) => L.findIndex((l, j) => j !== i && eq(v(l, 0), v1) && eq(v(l, 1), v1) && ((eq(u(l, 0), u0) && eq(u(l, 1), u1)) || (eq(u(l, 0), u1) && eq(u(l, 1), u0))));
  const u0 = u(g, 0), u1 = u(g, 1), v0 = v(g, 0);
  let best = null, tall = Infinity;
  for (const a of across(u0, v0)) for (const b of across(u1, v0)) {
    if (a.j === b.j || !eq(a.far, b.far) || eq(a.far, v0) || Math.abs(a.far - v0) >= tall) continue;
    const m = along(a.far, u0, u1);
    if (m >= 0 && m !== a.j && m !== b.j) { best = [i, a.j, b.j, m]; tall = Math.abs(a.far - v0); }
  }
  return best;
}

/** The corners of the rectangle of `idx` (from box) → { x0, y0, x1, y1 }. */
export function boxBounds(border, idx) {
  const xs = idx.flatMap((k) => [border.lines[k][0], border.lines[k][2]]), ys = idx.flatMap((k) => [border.lines[k][1], border.lines[k][3]]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** The rectangle of `idx` with `corner` ('bl' | 'br' | 'tl' | 'tr') dragged to (x, y); the opposite corner stays. Every line end that sat on a moved side (within `tol`) follows. */
export function resizeBox(border, idx, corner, x, y, tol = 0.2) {
  if (!idx || idx.some((k) => !border.lines[k]) || !/^[bt][lr]$/.test(corner || '')) return no('index');
  if (!finite(x, y)) return no('range');
  const o = boxBounds(border, idx), left = corner[1] === 'l', bottom = corner[0] === 'b';
  const n = { x0: left ? x : o.x0, x1: left ? o.x1 : x, y0: bottom ? y : o.y0, y1: bottom ? o.y1 : y };
  if (n.x1 - n.x0 < MIN_SIZE || n.y1 - n.y0 < MIN_SIZE) return no('size');
  const out = copy(border), fx = left ? o.x0 : o.x1, fy = bottom ? o.y0 : o.y1, nx = left ? n.x0 : n.x1, ny = bottom ? n.y0 : n.y1;
  const inX = (px) => px >= o.x0 - tol && px <= o.x1 + tol, inY = (py) => py >= o.y0 - tol && py <= o.y1 + tol;
  for (const g of out.lines) for (const e of [0, 2]) {
    const px = g[e], py = g[e + 1];
    if (Math.abs(px - fx) <= tol && inY(py)) g[e] = nx;
    if (Math.abs(py - fy) <= tol && inX(px)) g[e + 1] = ny;
  }
  return done(out);
}

export function moveText(border, i, x, y) {
  if (!border.texts[i]) return no('index');
  if (!finite(x, y)) return no('range');
  const out = copy(border); out.texts[i].x = x; out.texts[i].y = y;
  return done(out);
}

/** A change to a word: any of { text, size, anchor, bold }. */
export function setText(border, i, patch) {
  const q = border.texts[i];
  if (!q) return no('index');
  const out = copy(border), w = out.texts[i];
  if ('text' in patch) { w.text = clean(patch.text); if (!w.text.trim()) return no('empty_text'); }
  if ('size' in patch) { if (!finite(patch.size) || patch.size < 0.1 || patch.size > 500) return no('range'); w.size = patch.size; }
  if ('anchor' in patch && patch.anchor !== q.anchor) { if (q.rot) return no('rotated'); w.anchor = patch.anchor === 'middle' || patch.anchor === 'end' ? patch.anchor : 'start'; }
  if ('bold' in patch) { if (patch.bold) w.bold = true; else delete w.bold; }
  return done(out);
}

export function moveLine(border, i, dx, dy) {
  if (!border.lines[i]) return no('index');
  if (!finite(dx, dy)) return no('range');
  const out = copy(border), g = out.lines[i];
  g[0] += dx; g[1] += dy; g[2] += dx; g[3] += dy;
  return done(out);
}

/** One end ('a' | 'b') of a line to (x, y). */
export function moveLineEnd(border, i, end, x, y) {
  if (!border.lines[i]) return no('index');
  if (!finite(x, y)) return no('range');
  const out = copy(border), g = out.lines[i], e = end === 'b' ? 2 : 0;
  g[e] = x; g[e + 1] = y;
  return done(out);
}

export function setHeavy(border, i, heavy) {
  if (!border.lines[i]) return no('index');
  const out = copy(border); out.lines[i][4] = heavy ? 1 : 0;
  return done(out);
}

export function addLine(border, x1, y1, x2, y2, heavy = 0) {
  if (!finite(x1, y1, x2, y2)) return no('range');
  if (border.lines.length + 1 > MAX_BORDER_SEGS) return no('limit_lines');
  const out = copy(border); out.lines.push([x1, y1, x2, y2, heavy ? 1 : 0]);
  return done(out);
}

/** A rectangle of four lines, drawn so that box() finds it again. */
export function addBox(border, x1, y1, x2, y2, heavy = 0) {
  if (!finite(x1, y1, x2, y2)) return no('range');
  const a = Math.min(x1, x2), b = Math.max(x1, x2), c = Math.min(y1, y2), d = Math.max(y1, y2);
  if (b - a < MIN_SIZE || d - c < MIN_SIZE) return no('size');
  if (border.lines.length + 4 > MAX_BORDER_SEGS) return no('limit_lines');
  const h = heavy ? 1 : 0, out = copy(border);
  out.lines.push([a, c, b, c, h], [b, c, b, d, h], [b, d, a, d, h], [a, d, a, c, h]);
  return done(out);
}

export function addText(border, { x, y, size = 3.5, text = '', anchor = 'start', bold = false }) {
  if (!finite(x, y, size)) return no('range');
  if (border.texts.length + 1 > MAX_BORDER_TEXTS) return no('limit_texts');
  const s = clean(text);
  if (!s.trim()) return no('empty_text');
  if (size < 0.1 || size > 500) return no('range');
  const out = copy(border); out.texts.push({ x, y, size, text: s, anchor: anchor === 'middle' || anchor === 'end' ? anchor : 'start', ...(bold ? { bold: true } : {}) });
  return done(out);
}

/** Take away words and lines: { texts: [index], lines: [index] }. */
export function remove(border, { texts = [], lines = [] } = {}) {
  if (texts.some((k) => !border.texts[k]) || lines.some((k) => !border.lines[k])) return no('index');
  const out = copy(border), tx = new Set(texts), ln = new Set(lines);
  out.texts = out.texts.filter((_, k) => !tx.has(k)); out.lines = out.lines.filter((_, k) => !ln.has(k));
  if (!out.texts.length && !out.lines.length) return no('empty');
  return done(out);
}

/** The nearest thing a point at (x, y) snaps to within `tol`: line ends and middles, then a word's base line (y) or anchor (x). `skip` = { texts, lines } left out. */
export function snapPoint(border, x, y, tol, skip = {}) {
  const st = new Set(skip.texts || []), sl = new Set(skip.lines || []);
  let best = null, bd = tol + 1e-9;
  border.lines.forEach((g, i) => {
    if (sl.has(i)) return;
    for (const [px, py, why] of [[g[0], g[1], 'end'], [g[2], g[3], 'end'], [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2, 'mid']]) {
      const d = Math.hypot(px - x, py - y);
      if (d < bd - 1e-12) { bd = d; best = { x: px, y: py, why }; }
    }
  });
  if (best) return best;
  border.texts.forEach((q, i) => {
    if (st.has(i)) return;
    const dy = Math.abs(q.y - y), dx = Math.abs(q.x - x);
    if (dy < bd - 1e-12) { bd = dy; best = { x, y: q.y, why: 'baseline' }; }
    if (dx < bd - 1e-12) { bd = dx; best = { x: q.x, y, why: 'x' }; }
  });
  return best;
}

/** Every field of FIELDS: how many words hold {field} and what it shows (from `values`) on this drawing. */
export function fieldUse(border, values = {}) {
  return FIELDS.map((field) => ({ field, used: border.texts.filter((q) => q.text.includes('{' + field + '}')).length, shows: Object.hasOwn(values, field) ? String(values[field] ?? '') : '' }));
}
