/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dim-figures.js — the two small rules the drawing's ordinate dimensions (drawing-ordinate.js, MW.188) and the dimensions standing on the
 * part (part-dimensions.js, MW.456) share, in a file that imports nothing so the part file reader can use it.
 */
export const ORD_TEXT = 2.5;                 // the size the sheet's "Dimension the holes" numbers have
export const ORD_GAP = ORD_TEXT + 0.8;       // the least room between two numbers along the row (sheet mm)

/** The digits of a figure: `dec` decimals, or up to two with no trailing zeros. */
export function fmtNum(v, dec) {
  if (dec !== undefined) return v.toFixed(dec);
  return String(Number(v.toFixed(2)));
}

// ------------------------------------------------------------------------------------------------ a size's tolerance (MW.456 on the part, MW.1169 in a sketch)

export const TOL_KEYS = ['plus', 'minus', 'upper', 'lower', 'dec'];
const size = (v) => (v === undefined || v === null || v === '' ? undefined : typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e6 ? v : NaN);

/** Clean a tolerance of untrusted fields → { fields } (only what is set) or { error: language key }. */
export function tolFields(src) {
  const o = {};
  for (const k of ['plus', 'minus', 'upper', 'lower']) { const v = size(src[k]); if (Number.isNaN(v)) return { error: 'annot.err.size_number' }; if (v !== undefined) o[k] = v; }
  const pm = o.plus !== undefined || o.minus !== undefined, lim = o.upper !== undefined || o.lower !== undefined;
  if (pm && lim) return { error: 'annot.err.size_both' };
  if (lim && o.upper !== undefined && o.lower !== undefined && o.upper < o.lower) return { error: 'annot.err.size_limits' };
  if (src.dec !== undefined && src.dec !== null && src.dec !== '') { if (!Number.isInteger(src.dec) || src.dec < 0 || src.dec > 4) return { error: 'annot.err.dec' }; o.dec = src.dec; }
  return { fields: o };
}

// ------------------------------------------------------------------------------------------------ MW.1365: fit class, basic and reference
export const MARK_KEYS = ['fit', 'basic', 'ref'];
/** An ISO 286 fit class: a position letter (capital = hole, small = shaft; no I, L, O, Q, W) and a standard tolerance grade (01, 0, 1 to 18). */
const FIT = /^(A|B|C|CD|D|E|EF|F|FG|G|H|JS|J|K|M|N|P|R|S|T|U|V|X|Y|Z|ZA|ZB|ZC|a|b|c|cd|d|e|ef|f|fg|g|h|js|j|k|m|n|p|r|s|t|u|v|x|y|z|za|zb|zc)(01|0|1[0-8]|[1-9])$/;
export const isFit = (s) => typeof s === 'string' && FIT.test(s);
/** Clean the marks of untrusted fields → { fields } or { error: language key }. A basic or reference size carries no tolerance. */
export function markFields(src) {
  const o = {};
  if (src.fit !== undefined && src.fit !== null && src.fit !== '') { const f = String(src.fit).trim(); if (!isFit(f)) return { error: 'mw1365.err.fit' }; o.fit = f; }
  if (src.basic === true) o.basic = true;
  if (src.ref === true) o.ref = true;
  if (o.basic && o.ref) return { error: 'mw1365.err.both' };
  if ((o.basic || o.ref) && (o.fit || ['plus', 'minus', 'upper', 'lower'].some((k) => src[k] !== undefined && src[k] !== null && src[k] !== ''))) return { error: 'mw1365.err.marked_tol' };
  return { fields: o };
}

/** The words after a figure: "+0.1 −0.05", or "max 40.1 min 39.9"; '' without a tolerance. T = the app's t(). */
export function tolWords(a, T, n = (v) => String(Number(v.toFixed(4)))) {
  if (a.upper !== undefined || a.lower !== undefined) return [a.upper !== undefined ? T('annot.size.upper', { v: n(a.upper) }) : '', a.lower !== undefined ? T('annot.size.lower', { v: n(a.lower) }) : ''].filter(Boolean).join(' ');
  const sg = (v) => (v >= 0 ? '+' : '−') + n(Math.abs(v));
  return [a.plus !== undefined ? sg(Math.abs(a.plus)) : '', a.minus !== undefined ? sg(-Math.abs(a.minus)) : ''].filter(Boolean).join(' ');
}

/** MW.1169: a sketch dimension keeps `tol` ({ plus?, minus? } or { upper?, lower? }) and `dec`, both optional. Cleaned; anything bad is dropped. */
export function sketchTol(c) {
  const t = c && c.tol && typeof c.tol === 'object' ? c.tol : {};
  let r = tolFields({ plus: t.plus, minus: t.minus, upper: t.upper, lower: t.lower });
  if (r.error) r = { fields: {} };
  const out = {};
  if (Object.keys(r.fields).length) out.tol = r.fields;
  if (Number.isInteger(c?.dec) && c.dec >= 0 && c.dec <= 4) out.dec = c.dec;
  return out;
}

/**
 * MW.1169: a sketch dimension's tolerance as a drawing dimension holds one (drawing-dims.js: plus and minus are signed and measured
 * from the size, so limits follow the size when it is drawn). A single limit has no such form and is printed as words. null = none.
 */
export function drawingTol(c, value, T) {
  const { tol } = sketchTol(c);
  if (!tol) return null;
  if (tol.upper !== undefined || tol.lower !== undefined) {
    if (tol.upper !== undefined && tol.lower !== undefined) return { kind: 'limits', plus: tol.upper - value, minus: tol.lower - value };
    return { kind: 'fit', code: tolWords(tol, T) };
  }
  const plus = Math.abs(tol.plus || 0), minus = -Math.abs(tol.minus || 0);
  return plus && plus === -minus ? { kind: 'sym', v: plus } : { kind: 'dev', plus, minus };
}

/**
 * Places along the row. items: [{ at (where the point is), fixed? (a dragged number's own place) }] → [place] in the same
 * order, at least `gap` apart and each as near its point as that allows; a dragged number stays where it was put.
 */
export function spread(items, gap = ORD_GAP) {
  const order = items.map((q, i) => ({ i, t: q.fixed ?? q.at, w: q.fixed === undefined ? 1 : 1e9 })).sort((a, b) => a.t - b.t || a.i - b.i);
  const blocks = [];   // runs of numbers that touch: { sum, w, n, first } with first = the place of the run's first number
  for (const q of order) {
    let b = { sum: q.t * q.w, w: q.w, n: 1, ids: [q.i] };
    for (let prev = blocks.at(-1); prev && prev.sum / prev.w + prev.n * gap > b.sum / b.w + 1e-9; prev = blocks.at(-1)) {
      blocks.pop();
      b = { sum: prev.sum + b.sum - b.w * prev.n * gap, w: prev.w + b.w, n: prev.n + b.n, ids: [...prev.ids, ...b.ids] };
    }
    blocks.push(b);
  }
  const out = new Array(items.length);
  for (const b of blocks) b.ids.forEach((i, k) => { out[i] = b.sum / b.w + k * gap; });
  return out;
}
