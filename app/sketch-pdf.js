/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-pdf.js: a page of a PDF, or an EPS drawing, as sketch curves. Pure functions (no DOM); the panel is sketch-pdf-ui.js.
 *
 *   pageData(page, { scale, clips })  page = extractPage() of pdf-vector.js (points, y up) → the data shape of readSvg()
 *   epsData(bytes, { scale })         readEps() → SVG → readSvg(), the same shape
 *   scaleText(n) / readScale(text)    the drawing scale 1:n ("1:50", "2:1", "50")
 *   sniff(bytes, name)                'pdf' | 'eps' | 'svg' | 'step' | null
 *
 * The result goes to addSvg(sk, data, at, width) of sketch-svg.js, so lines, splines, closing and undo are the SVG insert's.
 * Sizes are mm on the page (a point is 1/72 inch) times `scale`. A curve drawn twice (filled, then stroked) comes in once.
 * data.left = { text, pictures, shaded, clipping, background } counts what was left out.
 */
import * as SVG from './sketch-svg.js';
import { readEps } from './cvt2d/eps.js';
import { t as tr } from './i18n.js';

export const MAX_PAGE_CURVES = 20000;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const PT_MM = 25.4 / 72;

export const pdfError = (key, vars) => Object.assign(new Error(tr('sketch.pdf.' + key, vars)), { code: key });

export function sniff(bytes, name = '') {
  const b = bytes.subarray(0, 1024);
  let head = '';
  for (let i = 0; i < b.length; i++) head += String.fromCharCode(b[i]);
  if (b[0] === 0xc5 && b[1] === 0xd0 && b[2] === 0xd3 && b[3] === 0xc6) return 'eps';
  if (head.startsWith('%!')) return 'eps';
  if (head.includes('%PDF-')) return 'pdf';
  if (/\.(step|stp)$/i.test(name)) return 'step';
  if (/\.svg$/i.test(name) || /<svg[\s>]/i.test(head)) return 'svg';
  return null;
}

/** "1:50" → 50, "2:1" → 0.5, "50" → 50; null when it is not a scale above zero. */
export function readScale(text) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:[:/]\s*(\d+(?:[.,]\d+)?)\s*)?$/.exec(String(text ?? ''));
  if (!m) return null;
  const a = Number(m[1].replace(',', '.')), b = m[2] === undefined ? null : Number(m[2].replace(',', '.'));
  const n = b === null ? a : b / a;
  return n > 0 && Number.isFinite(n) ? n : null;
}
export function scaleText(n) {
  const s = (v) => String(+v.toPrecision(6));
  return n >= 1 ? `1:${s(n)}` : `${s(1 / n)}:1`;
}

/** Drop curves of no length and curves already there (the same points, either way round). */
function once(curves) {
  const b = SVG.boundsOf(curves);
  const tol = Math.max(b.x1 - b.x0, b.y1 - b.y0, 1e-9) * 1e-6;
  const key = (p) => Math.round(p[0] / tol) + ',' + Math.round(p[1] / tol);
  const seen = new Set(), out = [];
  for (const q of curves) {
    let P;
    if (q.k === 'line') P = [q.a, q.b];
    else if (q.k === 'bez') P = q.P;
    else { out.push(q); continue; }
    const fwd = P.map(key);
    if (fwd.every((k) => k === fwd[0])) continue;
    const a = fwd.join(' '), z = fwd.slice().reverse().join(' ');
    const id = q.k + (a < z ? a : z);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(q);
  }
  return out;
}

const scaled = (q, s, dx, dy) => {
  const f = (p) => [(p[0] - dx) * s, (p[1] - dy) * s];
  if (q.k === 'line') return { k: 'line', a: f(q.a), b: f(q.b) };
  if (q.k === 'bez') return { k: 'bez', P: q.P.map(f) };
  return { ...q, c: f(q.c), u: [q.u[0] * s, q.u[1] * s], v: [q.v[0] * s, q.v[1] * s] };
};

/** The curves (mm, y up, any origin) as readSvg's result: moved so the lower-left of what is drawn is (0, 0), times `scale`. */
function finish(curves, { scale, left, page }) {
  // the file's numbers carry about seven digits: 0.01 µm is past them, so 40 mm reads as 40 and not 40.0000025
  const r = (v) => Math.round(v * 1e5) / 1e5, pt = (p) => [r(p[0]), r(p[1])];
  for (const q of curves) if (q.k === 'line') { q.a = pt(q.a); q.b = pt(q.b); } else if (q.k === 'bez') q.P = q.P.map(pt);
  const kept = curves.length ? once(curves) : [];
  if (!kept.length) throw Object.assign(pdfError('nothing'), { left });
  if (kept.length > MAX_PAGE_CURVES) throw pdfError('too_many', { n: kept.length, max: MAX_PAGE_CURVES });
  const b = SVG.boundsOf(kept);
  const out = kept.map((q) => scaled(q, scale, b.x0, b.y0));
  return { curves: out, strokes: [], texts: [], textSkipped: {}, fontsNamed: [], size: { w: (b.x1 - b.x0) * scale, h: (b.y1 - b.y0) * scale }, unit: 'file',
    skipped: {}, left, count: out.length, page: page ? { w: page.w * scale, h: page.h * scale } : null, origin: [b.x0 * scale, b.y0 * scale] };
}

/** A white fill with no line that covers the page: the paper, not the drawing. */
function isPaper(s, page) {
  if (s.stroke || s.fill !== '#ffffff') return false;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const sub of s.subs) for (const o of sub.ops) { const x = o[o.length - 2], y = o[o.length - 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 - x0 >= page.w * 0.999 && y1 - y0 >= page.h * 0.999;
}

export function pageData(page, { scale = 1, clips = 0 } = {}) {
  const left = { text: page.texts?.length || 0, pictures: page.images || 0, shaded: 0, clipping: clips, background: 0 };
  const curves = [];
  const mm = (x, y) => [x * PT_MM, y * PT_MM];
  let n = 0;
  for (const s of page.shapes) {
    if (s.shade === 'sh') { left.shaded++; continue; }
    if (isPaper(s, page)) { left.background++; continue; }
    for (const sub of s.subs) {
      let start = null, cur = null;
      for (const o of sub.ops) {
        if (o[0] === 'M') { start = cur = mm(o[1], o[2]); continue; }
        if (!cur) continue;
        if (o[0] === 'L') { const p = mm(o[1], o[2]); curves.push({ k: 'line', a: cur, b: p }); cur = p; }
        else if (o[0] === 'C') { const p = mm(o[5], o[6]); curves.push({ k: 'bez', P: [cur, mm(o[1], o[2]), mm(o[3], o[4]), p] }); cur = p; }
        n++;
      }
      // a closed sub path, and the outline of a fill with no line, end where they began
      if (start && cur && (sub.closed || !s.stroke) && (cur[0] !== start[0] || cur[1] !== start[1])) curves.push({ k: 'line', a: cur, b: start });
    }
    // a page far past the cap stops being collected: the count it is refused with is what the page draws
    if (n > MAX_PAGE_CURVES * 20) throw pdfError('too_many', { n, max: MAX_PAGE_CURVES });
  }
  if (page.truncated) throw pdfError('too_many', { n: Math.max(n, MAX_PAGE_CURVES + 1), max: MAX_PAGE_CURVES });
  return finish(curves, { scale, left, page: { w: page.w * PT_MM, h: page.h * PT_MM } });
}

export function epsData(bytes, { scale = 1 } = {}) {
  let r;
  try { r = readEps(bytes); } catch { throw pdfError('bad_eps'); }
  const left = { text: r.stats.text, pictures: r.stats.images, shaded: 0, clipping: r.stats.clips, background: 0 };
  if (r.empty) throw Object.assign(pdfError('nothing'), { left });
  let data;
  try { data = SVG.readSvg(r.svg); } catch (e) {
    const n = (r.svg.match(/ d="[^"]*"/g) || []).join('').split(/[LCZ]/).length - 1;
    if (n > MAX_PAGE_CURVES) throw pdfError('too_many', { n, max: MAX_PAGE_CURVES });
    throw pdfError('nothing');
  }
  return finish(data.curves, { scale, left, page: data.page });
}
