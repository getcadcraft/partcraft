/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-svg.js — 0.13 ORS4.24 (session part-13): an SVG drawing as sketch curves. Pure functions (no DOM), so the tests run
 * in Node; the canvas step (pick the file, then its outline follows the pointer: type a width, turn, flip, click) is in
 * sketch-draw-shapes.js (0.14 MW.216).
 *
 *   readSvg(text) -> { curves, size: { w, h } (mm), unit: 'file'|'px', skipped: { tag: n }, count }
 *   addSvg(sk, data, at, width, { angle, flipH, flipV }) -> { made: { line, arc, circle, spline }, size: { w, h }, loops, open }
 *   placeTransform(data, at, width, angle, flipH, flipV) -> the map [a, b, c, d, e, f] that addSvg uses
 *   outlineOf(data, { maxPts }) -> polylines of the curves in the file's mm, for the placement preview
 *
 * Exact, not traced: every SVG shape is a line, a circle, a circular arc or a Bezier, and each becomes the same curve in the
 * sketch: lines are lines; Bezier segments (C, S, Q, T) are control splines of degree 3 or 2 on their own poles; an arc or
 * ellipse that stays round after the transforms is a sketch arc or circle; one that does not is cut into pieces of at most
 * 90 degrees, each a rational quadratic control spline (weights 1, cos(half the angle), 1), which is the ellipse exactly. Affine
 * transforms (matrix, translate, scale, rotate, skewX, skewY, nested groups, <use>) map poles to poles, so nothing is lost.
 *
 * Size: the root's width / height with a unit (mm, cm, in, pt, pc, px, Q) and its viewBox give mm per user unit (the default
 * "xMidYMid meet"); without a unit, CSS pixels (96 per inch). y points down in SVG and up in a sketch: the drawing is flipped,
 * so it looks as it did in the file. Ends within a millionth of the drawing's size share one sketch point (a closed path
 * closes, so Extrude finds the loop). Not sketch geometry, skipped and counted: text, images, and what <defs>, <symbol>,
 * <clipPath>, <mask>, <pattern> and <marker> hold unless <use> draws it; hidden elements (display:none, visibility:hidden).
 */
import * as S from './sketch.js';
import { t as tr } from './i18n.js';
import { MAX_TEXTS } from './sketch-text.js';
import * as TF from './text-font.js';
import * as SP from './sketch-spline.js';

const err = (key, vars) => new Error(tr('model.sketch_svg.' + key, vars));

export const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_CURVES = 50000;
const MAX_USE_DEPTH = 8;

// ---------------------------------------------------------------- a small XML reader (elements and attributes only)

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, k) => {
  if (k[0] === '#') { const n = k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return ENT[k.toLowerCase()] ?? m;
});

/** The element tree: { name, attrs, children }. Comments, CDATA, processing instructions and the doctype are dropped. */
export function xmlTree(text) {
  const src = String(text).replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?\s*>/i, '');
  const root = { name: '#root', attrs: {}, children: [] };
  const stack = [root];
  const tag = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g;
  const attr = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m, last = 0;
  while ((m = tag.exec(src))) {
    // 0.14 MW.543: the words between tags are kept inside <text> / <tspan> only, as { name: '#text', text }
    const top = stack[stack.length - 1];
    if (m.index > last && (top.name === 'text' || top.name === 'tspan')) top.children.push({ name: '#text', attrs: {}, text: unescape(src.slice(last, m.index)), children: [] });
    last = tag.lastIndex;
    const [, close, rawName, rawAttrs, self] = m;
    const name = rawName.replace(/^[\w.-]+:/, '').toLowerCase();   // svg:path -> path
    if (close) {
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].name === name) { stack.length = i; break; }
      continue;
    }
    const attrs = {};
    let a;
    attr.lastIndex = 0;
    while ((a = attr.exec(rawAttrs))) attrs[a[1].replace(/^xlink:/, '').toLowerCase()] = unescape(a[2] ?? a[3] ?? '');
    const node = { name, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!self) stack.push(node);
  }
  return root;
}

// ---------------------------------------------------------------- numbers, units, transforms

const NUM = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;
const nums = (s) => (String(s ?? '').match(NUM) || []).map(Number);

/** mm per unit of an SVG length; null for % or an unknown unit. */
const UNIT_MM = { '': 25.4 / 96, px: 25.4 / 96, pt: 25.4 / 72, pc: 25.4 / 6, mm: 1, cm: 10, in: 25.4, q: 0.25 };
export function lengthMm(v) {
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([a-z%]*)\s*$/i.exec(String(v ?? ''));
  if (!m) return null;
  const u = UNIT_MM[m[2].toLowerCase()];
  return u === undefined ? null : { mm: +m[1] * u, unit: m[2].toLowerCase() || 'px' };
}

/** A user length (x="12", r="3px"): units other than user units are converted as CSS pixels. */
const len = (v, dflt = 0) => {
  if (v === undefined || v === '') return dflt;
  const l = lengthMm(v);
  if (!l) { const n = parseFloat(v); return Number.isFinite(n) ? n : dflt; }
  return l.unit === 'px' ? parseFloat(v) : l.mm / UNIT_MM.px;
};

// a 2D affine map [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f (SVG's order)
const ID = [1, 0, 0, 1, 0, 0];
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
const apv = (m, v) => [m[0] * v[0] + m[2] * v[1], m[1] * v[0] + m[3] * v[1]];   // a direction: no move
const rad = (deg) => deg * Math.PI / 180;

/** The transform attribute as one map (left to right, as SVG applies them). */
export function parseTransform(s) {
  let m = ID;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/gi;
  let q;
  while ((q = re.exec(String(s ?? '')))) {
    const v = nums(q[2]), k = q[1].toLowerCase();
    let n = ID;
    if (k === 'matrix' && v.length === 6) n = v;
    else if (k === 'translate' && v.length) n = [1, 0, 0, 1, v[0], v[1] ?? 0];
    else if (k === 'scale' && v.length) n = [v[0], 0, 0, v[1] ?? v[0], 0, 0];
    else if (k === 'rotate' && v.length) {
      const a = rad(v[0]), co = Math.cos(a), si = Math.sin(a);
      n = [co, si, -si, co, 0, 0];
      if (v.length >= 3) n = mul(mul([1, 0, 0, 1, v[1], v[2]], n), [1, 0, 0, 1, -v[1], -v[2]]);
    } else if (k === 'skewx' && v.length) n = [1, 0, Math.tan(rad(v[0])), 1, 0, 0];
    else if (k === 'skewy' && v.length) n = [1, Math.tan(rad(v[0])), 0, 1, 0, 0];
    m = mul(m, n);
  }
  return m;
}

const styleOf = (attrs) => {
  const out = {};
  for (const part of String(attrs.style || '').split(';')) { const i = part.indexOf(':'); if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim(); }
  return out;
};
const hidden = (attrs) => { const st = styleOf(attrs); const d = (st.display ?? attrs.display ?? '').toLowerCase(), v = (st.visibility ?? attrs.visibility ?? '').toLowerCase(); return d === 'none' || v === 'hidden' || v === 'collapse'; };

// ---------------------------------------------------------------- curves (in the coordinates they are collected in)
// { k: 'line', a, b } · { k: 'bez', P: [..] } (degree P.length - 1) · { k: 'ell', c, u, v, t0, t1 } (c + u cos t + v sin t, t0 < t1)

function mapCurve(m, q) {
  if (q.k === 'line') return { k: 'line', a: ap(m, q.a), b: ap(m, q.b) };
  if (q.k === 'bez') return { k: 'bez', P: q.P.map((p) => ap(m, p)) };
  if (q.k === 'nurbs') return { ...q, P: q.P.map((p) => ap(m, p)) };   // MW.1163: a spline with its own knots and weights (step-sketch.js)
  return { k: 'ell', c: ap(m, q.c), u: apv(m, q.u), v: apv(m, q.v), t0: q.t0, t1: q.t1 };
}

/** SVG's endpoint arc (F.6.5 of the SVG spec) as an ellipse piece; a straight line when a radius is 0. */
function arcTo(p0, rx, ry, phiDeg, large, sweep, p1) {
  if (p0[0] === p1[0] && p0[1] === p1[1]) return null;
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!(rx > 0) || !(ry > 0)) return { k: 'line', a: p0, b: p1 };
  const phi = rad(phiDeg % 360), co = Math.cos(phi), si = Math.sin(phi);
  const dx = (p0[0] - p1[0]) / 2, dy = (p0[1] - p1[1]) / 2;
  const x1 = co * dx + si * dy, y1 = -si * dx + co * dy;
  const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1, den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  let k = Math.sqrt(Math.max(0, num / den));
  if (!!large === !!sweep) k = -k;
  const cx1 = k * rx * y1 / ry, cy1 = -k * ry * x1 / rx;
  const c = [co * cx1 - si * cy1 + (p0[0] + p1[0]) / 2, si * cx1 + co * cy1 + (p0[1] + p1[1]) / 2];
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI; else if (sweep && dt < 0) dt += 2 * Math.PI;
  const u = [rx * co, rx * si], v = [-ry * si, ry * co];
  return dt >= 0 ? { k: 'ell', c, u, v, t0: t1, t1: t1 + dt } : { k: 'ell', c, u, v, t0: t1 + dt, t1 };
}

/** A path's d attribute as curves (user units of the path). */
export function pathCurves(d) {
  const out = [];
  const toks = String(d ?? '').match(/[MmLlHhVvCcSsQqTtAaZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) || [];
  let i = 0, cmd = '', cur = [0, 0], start = [0, 0], lastC = null, lastQ = null;
  const num = () => { const v = Number(toks[i++]); if (!Number.isFinite(v)) throw err('bad_path'); return v; };
  const flag = () => {   // arc flags may run together: "a1 1 0 01 5 5"
    const s = toks[i];
    if (s === '0' || s === '1') { i++; return +s; }
    if (/^[01]/.test(s)) { toks[i] = s.slice(1); return +s[0]; }
    throw err('bad_path');
  };
  const isNum = () => i < toks.length && !/^[A-Za-z]$/.test(toks[i]);
  const line = (b) => { if (b[0] !== cur[0] || b[1] !== cur[1]) out.push({ k: 'line', a: cur, b }); cur = b; };
  while (i < toks.length) {
    if (/^[A-Za-z]$/.test(toks[i])) cmd = toks[i++];
    else if (!cmd) throw err('bad_path');
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    const pt = () => { const x = num(), y = num(); return rel ? [cur[0] + x, cur[1] + y] : [x, y]; };
    if (C === 'Z') { line(start); lastC = lastQ = null; cmd = ''; continue; }
    if (C === 'M') { cur = pt(); start = cur; cmd = rel ? 'l' : 'L'; lastC = lastQ = null; continue; }
    if (C === 'L') { line(pt()); lastC = lastQ = null; }
    else if (C === 'H') { const x = num(); line([rel ? cur[0] + x : x, cur[1]]); lastC = lastQ = null; }
    else if (C === 'V') { const y = num(); line([cur[0], rel ? cur[1] + y : y]); lastC = lastQ = null; }
    else if (C === 'C' || C === 'S') {
      const p1 = C === 'C' ? pt() : (lastC ? [2 * cur[0] - lastC[0], 2 * cur[1] - lastC[1]] : cur);
      const p2 = pt(), p3 = pt();
      out.push({ k: 'bez', P: [cur, p1, p2, p3] });
      lastC = p2; lastQ = null; cur = p3;
    } else if (C === 'Q' || C === 'T') {
      const p1 = C === 'Q' ? pt() : (lastQ ? [2 * cur[0] - lastQ[0], 2 * cur[1] - lastQ[1]] : cur);
      const p2 = pt();
      out.push({ k: 'bez', P: [cur, p1, p2] });
      lastQ = p1; lastC = null; cur = p2;
    } else if (C === 'A') {
      const rx = num(), ry = num(), phi = num(), la = flag(), sw = flag(), p1 = pt();
      const q = arcTo(cur, rx, ry, phi, la, sw, p1);
      if (q) out.push(q);
      cur = p1; lastC = lastQ = null;
    } else throw err('bad_path');
    // the command repeats while numbers follow (the loop reads the next set with the same `cmd`)
    if (!isNum()) continue;
  }
  return out;
}

const ellipseWhole = (cx, cy, rx, ry) => ({ k: 'ell', c: [cx, cy], u: [rx, 0], v: [0, ry], t0: 0, t1: 2 * Math.PI });

/** One drawing element's curves in its own user units; null for an element that is not geometry. */
function shapeCurves(n) {
  const a = n.attrs;
  switch (n.name) {
    case 'path': return pathCurves(a.d);
    case 'line': return [{ k: 'line', a: [len(a.x1), len(a.y1)], b: [len(a.x2), len(a.y2)] }];
    case 'polyline': case 'polygon': {
      const v = nums(a.points), pts = [];
      for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
      if (n.name === 'polygon' && pts.length > 2) pts.push(pts[0]);
      const out = [];
      for (let i = 1; i < pts.length; i++) if (pts[i][0] !== pts[i - 1][0] || pts[i][1] !== pts[i - 1][1]) out.push({ k: 'line', a: pts[i - 1], b: pts[i] });
      return out;
    }
    case 'rect': {
      const x = len(a.x), y = len(a.y), w = len(a.width), h = len(a.height);
      if (!(w > 0) || !(h > 0)) return [];
      let rx = a.rx !== undefined ? len(a.rx) : undefined, ry = a.ry !== undefined ? len(a.ry) : undefined;
      if (rx === undefined) rx = ry ?? 0; if (ry === undefined) ry = rx;
      rx = Math.min(Math.max(0, rx), w / 2); ry = Math.min(Math.max(0, ry), h / 2);
      if (!(rx > 0) || !(ry > 0)) return pathCurves(`M${x},${y}H${x + w}V${y + h}H${x}Z`);
      return pathCurves(`M${x + rx},${y}H${x + w - rx}A${rx},${ry} 0 0 1 ${x + w},${y + ry}V${y + h - ry}A${rx},${ry} 0 0 1 ${x + w - rx},${y + h}H${x + rx}A${rx},${ry} 0 0 1 ${x},${y + h - ry}V${y + ry}A${rx},${ry} 0 0 1 ${x + rx},${y}Z`);
    }
    case 'circle': { const r = len(a.r); return r > 0 ? [ellipseWhole(len(a.cx), len(a.cy), r, r)] : []; }
    case 'ellipse': { const rx = len(a.rx), ry = len(a.ry); return rx > 0 && ry > 0 ? [ellipseWhole(len(a.cx), len(a.cy), rx, ry)] : []; }
    default: return null;
  }
}

const NOT_DRAWN = new Set(['defs', 'symbol', 'clippath', 'mask', 'pattern', 'marker', 'lineargradient', 'radialgradient', 'filter', 'style', 'script', 'title', 'desc', 'metadata']);
const SKIP_COUNT = new Set(['image', 'foreignobject', 'textpath']);

// ---------------------------------------------------------------- text (0.14 MW.543)
// Read from attributes and the style attribute of the element and its parent groups. NOT read: classes and <style> blocks,
// font shorthand, em / % font sizes, text on a path, right-to-left and vertical text, rotate= and textLength= lists.
export const MAX_SVG_TEXTS = MAX_TEXTS, MAX_LINE_CHARS = 500;
const TEXT_PROPS = ['font-size', 'font-family', 'font-weight', 'font-style', 'text-anchor', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit'];   // also what a stroke needs (MW.543)
const FAMILY_WORDS = {
  mono: ['monospace', 'mono', 'courier', 'courier new', 'consolas', 'menlo', 'monaco', 'lucida console', 'liberation mono', 'dejavu sans mono', 'source code pro', 'fira code', 'ui-monospace'],   // i18n-ignore: font family names matched against SVG font-family lists
  serif: ['serif', 'times', 'times new roman', 'georgia', 'garamond', 'palatino', 'cambria', 'book antiqua', 'liberation serif', 'dejavu serif', 'baskerville', 'bookman', 'century'],   // i18n-ignore: font family names matched against SVG font-family lists
  sans: ['sans-serif', 'sans', 'arial', 'helvetica', 'helvetica neue', 'verdana', 'tahoma', 'calibri', 'segoe ui', 'liberation sans', 'dejavu sans', 'roboto', 'open sans', 'inter', 'trebuchet ms', 'system-ui', 'ui-sans-serif', 'lucida sans'],   // i18n-ignore: font family names matched against SVG font-family lists
};
/** A font-family list → { font, named }: the first name we know, else sans with the first name given as `named`. */
export function mapFamily(list) {
  const names = String(list || '').split(',').map((x) => x.trim().replace(/^["']|["']$/g, '').toLowerCase()).filter(Boolean);
  for (const nm of names) for (const f of ['mono', 'serif', 'sans']) if (FAMILY_WORDS[f].includes(nm)) return { font: f, named: null };
  return { font: 'sans', named: names.length ? names[0] : null };
}
const textStyle = (attrs, inh) => {
  const st = styleOf(attrs), out = { ...inh };
  for (const k of TEXT_PROPS) { const v = st[k] ?? attrs[k]; if (v !== undefined && v !== '') out[k] = String(v).trim(); }
  return out;
};
/** Is the map (file user units → mm, y up) a turn and an even scale only? → { s, angle } or { why }. */
export function textMapOf(T) {
  const l1 = Math.hypot(T[0], T[1]), l2 = Math.hypot(T[2], T[3]);
  if (!(l1 > 0) || !(l2 > 0)) return { why: 'degenerate' };
  if (Math.abs(T[0] * T[2] + T[1] * T[3]) > 1e-6 * l1 * l2) return { why: 'skew' };
  if (Math.abs(l1 - l2) > 1e-6 * Math.max(l1, l2)) return { why: 'scale' };
  if (T[0] * T[3] - T[1] * T[2] > 0) return { why: 'mirror' };   // y is already flipped: a plain drawing has a negative determinant here
  return { s: l1, angle: Math.atan2(T[1], T[0]) * 180 / Math.PI };
}

/** The root's mm per user unit and the viewBox shift: [scale map, size in mm or null, how it was found]. */
function rootMap(svg) {
  const a = svg.attrs;
  const W = lengthMm(a.width), H = lengthMm(a.height);
  const vb = nums(a.viewbox);
  const hasVb = vb.length === 4 && vb[2] > 0 && vb[3] > 0;
  if (hasVb && (W || H)) {
    const wmm = W ? W.mm : H.mm * vb[2] / vb[3], hmm = H ? H.mm : W.mm * vb[3] / vb[2];
    const par = String(a.preserveaspectratio || '').trim().toLowerCase();
    let sx = wmm / vb[2], sy = hmm / vb[3], dx = 0, dy = 0;
    if (!par.startsWith('none')) {
      const slice = /\bslice\b/.test(par), s = slice ? Math.max(sx, sy) : Math.min(sx, sy);
      const al = par.split(/\s+/)[0] || 'xmidymid';
      const fx = /xmin/.test(al) ? 0 : /xmax/.test(al) ? 1 : 0.5, fy = /ymin/.test(al) ? 0 : /ymax/.test(al) ? 1 : 0.5;
      dx = (wmm - vb[2] * s) * fx; dy = (hmm - vb[3] * s) * fy; sx = sy = s;
    }
    return [[sx, 0, 0, sy, dx - vb[0] * sx, dy - vb[1] * sy], { w: wmm, h: hmm }, 'file'];
  }
  if (!hasVb && W && W.unit !== 'px') return [[UNIT_MM.px, 0, 0, UNIT_MM.px, 0, 0], null, 'file'];   // width in mm etc., no viewBox: user units are CSS px
  if (hasVb) return [[UNIT_MM.px, 0, 0, UNIT_MM.px, -vb[0] * UNIT_MM.px, -vb[1] * UNIT_MM.px], null, 'px'];
  return [[UNIT_MM.px, 0, 0, UNIT_MM.px, 0, 0], null, 'px'];
}

/** The root's page size in mm: its width and height, else its viewBox as CSS pixels; null when it names neither. */
function pageOf(svg) {
  const size = rootMap(svg)[1];
  if (size) return size;
  const vb = nums(svg.attrs.viewbox);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) return { w: vb[2] * UNIT_MM.px, h: vb[3] * UNIT_MM.px };
  const W = lengthMm(svg.attrs.width), H = lengthMm(svg.attrs.height);
  return W && H && W.mm > 0 && H.mm > 0 ? { w: W.mm, h: H.mm } : null;
}

/** Read an SVG file's text: every curve in mm, y up, the lower-left corner of what is drawn at (0, 0). */
export function readSvg(text) {
  const tree = xmlTree(text);
  const svg = (function find(n) { if (n.name === 'svg') return n; for (const c of n.children) { const f = find(c); if (f) return f; } return null; })(tree);
  if (!svg) throw err('not_svg');
  const ids = new Map();
  (function index(n) { if (n.attrs.id) ids.set(n.attrs.id, n); for (const c of n.children) index(c); })(svg);
  const [base, , unit] = rootMap(svg);
  const page = pageOf(svg);   // MW.663: the drawing's page, mm (null: the file names none)
  const flip = mul([1, 0, 0, -1, 0, 0], base);
  const curves = [], strokes = [], skipped = {}, texts = [], textSkipped = {}, fontsNamed = new Set();
  const skip = (k) => { skipped[k] = (skipped[k] || 0) + 1; };
  const tskip = (why) => { textSkipped[why] = (textSkipped[why] || 0) + 1; };
  const first = (v) => String(v ?? '').trim().split(/[\s,]+/)[0];
  // one <text>: its lines (a tspan with its own y or a dy starts a new line) → entries of `texts` in y-up units of the file
  const readText = (c, mc, inh) => {
    const st0 = textStyle(c.attrs, inh);
    const lines = [];
    let cur = null, x = len(first(c.attrs.x)), y = len(first(c.attrs.y));
    x += len(first(c.attrs.dx)); y += len(first(c.attrs.dy));
    const open = (st) => { cur = { x, y, st, str: '' }; lines.push(cur); };
    open(st0);
    const run = (n, st) => {
      for (const k of n.children) {
        if (k.name === '#text') { cur.str += k.text; continue; }
        if (k.name === 'tspan') {
          if (hidden(k.attrs)) continue;
          const ks = textStyle(k.attrs, st);
          const ax = k.attrs.x !== undefined ? len(first(k.attrs.x), null) : null, ay = k.attrs.y !== undefined ? len(first(k.attrs.y), null) : null;
          const dx = len(first(k.attrs.dx)), dy = len(first(k.attrs.dy));
          if ((ay !== null && ay !== y) || dy) { x = ax ?? x; y = (ay ?? y) + dy; x += dx; open(ks); }
          else { if (ax !== null) x = ax; x += dx; if (cur.str.trim() === '') { cur.x = x; cur.st = ks; } }
          run(k, ks);
        } else if (k.name === 'textpath') { tskip('path'); }
      }
    };
    run(c, st0);
    const T = mul(flip, mc), tm = textMapOf(T);
    for (const ln of lines) {
      const str = ln.str.replace(/\s+/g, ' ').trim();
      if (!str) continue;
      if (tm.why) { tskip(tm.why); continue; }
      if (texts.length >= MAX_SVG_TEXTS) { tskip('many'); continue; }
      const em = len(ln.st['font-size'], NaN);
      if (!(em > 0)) { tskip('size'); continue; }
      const fam = mapFamily(ln.st['font-family']);
      if (fam.named) fontsNamed.add(fam.named);
      const w = String(ln.st['font-weight'] || '').toLowerCase(), it = String(ln.st['font-style'] || '').toLowerCase();
      const anc = String(ln.st['text-anchor'] || 'start').toLowerCase();
      const at = ap(T, [ln.x, ln.y]);
      texts.push({
        text: str.slice(0, MAX_LINE_CHARS), font: fam.font, ...(w === 'bold' || w === 'bolder' || +w >= 600 ? { bold: true } : {}), ...(it === 'italic' || it === 'oblique' ? { italic: true } : {}),
        em: em * tm.s, x: at[0], y: at[1], angle: tm.angle, align: anc === 'middle' ? 'center' : anc === 'end' ? 'right' : 'left',
      });
    }
  };
  const walk = (n, m, depth, inh = {}) => {
    for (const c of n.children) {
      if (hidden(c.attrs)) continue;
      if (NOT_DRAWN.has(c.name)) continue;
      if (SKIP_COUNT.has(c.name)) { skip(c.name === 'textpath' ? 'text' : c.name); continue; }
      const mc = c.attrs.transform ? mul(m, parseTransform(c.attrs.transform)) : m;
      if (c.name === 'text') { readText(c, mc, inh); continue; }
      if (c.name === 'g' || c.name === 'a' || c.name === 'switch') { walk(c, mc, depth, textStyle(c.attrs, inh)); continue; }
      if (c.name === 'svg') {   // a nested viewport: its x, y and viewBox
        const vb = nums(c.attrs.viewbox), x = len(c.attrs.x), y = len(c.attrs.y);
        let mn = mul(mc, [1, 0, 0, 1, x, y]);
        const w = len(c.attrs.width, NaN), h = len(c.attrs.height, NaN);
        if (vb.length === 4 && vb[2] > 0 && vb[3] > 0 && w > 0 && h > 0) { const s = Math.min(w / vb[2], h / vb[3]); mn = mul(mn, [s, 0, 0, s, -vb[0] * s, -vb[1] * s]); }
        walk(c, mn, depth, textStyle(c.attrs, inh));
        continue;
      }
      if (c.name === 'use') {
        const ref = ids.get(String(c.attrs.href || '').replace(/^#/, ''));
        if (!ref || depth >= MAX_USE_DEPTH) { skip('use'); continue; }
        const mu = mul(mc, [1, 0, 0, 1, len(c.attrs.x), len(c.attrs.y)]);
        const holder = { name: 'g', attrs: {}, children: ref.name === 'symbol' ? ref.children : [ref] };
        walk(holder, mu, depth + 1, textStyle(c.attrs, inh));
        continue;
      }
      let own;
      try { own = shapeCurves(c); } catch { skip(c.name); continue; }
      if (own === null) { if (c.children.length) walk(c, mc, depth, inh); continue; }
      const from = curves.length;
      for (const q of own) {
        if (curves.length >= MAX_CURVES) throw err('too_many', { max: MAX_CURVES });
        curves.push(mapCurve(mul(flip, mc), q));
      }
      // 0.14 MW.543: a stroke with a width above zero, kept for Strokes as outlines (width in mm; an uneven scale uses its mean)
      const ss = textStyle(c.attrs, inh), Tm = mul(flip, mc);
      const sw = ss.stroke !== undefined && ss.stroke !== 'none' ? len(ss['stroke-width'] ?? '1', NaN) * Math.sqrt(Math.abs(Tm[0] * Tm[3] - Tm[1] * Tm[2])) : 0;
      if (sw > 0 && Number.isFinite(sw) && curves.length > from) {
        const cap = String(ss['stroke-linecap'] || 'butt').toLowerCase(), join = String(ss['stroke-linejoin'] || 'miter').toLowerCase();
        strokes.push({ from, to: curves.length, w: sw, cap: ['round', 'square'].includes(cap) ? cap : 'butt', join: ['round', 'bevel'].includes(join) ? join : 'miter',
          miter: Math.max(1, parseFloat(ss['stroke-miterlimit']) || 4), fill: ss.fill !== undefined && ss.fill !== 'none' && ss.fill !== 'transparent' });
      }
    }
  };
  walk(svg, ID, 0);
  if (!curves.length && !texts.length) throw err('empty');
  // the frame is the curves'; a file of words only is framed by the words (their width is a guess: 0.6 em a letter)
  const b = curves.length ? boundsOf(curves) : texts.reduce((a, t) => {
    const w = t.text.length * 0.6 * t.em, ex = t.align === 'center' ? [-w / 2, w / 2] : t.align === 'right' ? [-w, 0] : [0, w];
    const co = Math.cos(t.angle * Math.PI / 180), si = Math.sin(t.angle * Math.PI / 180);
    for (const [px, py] of [[ex[0], 0], [ex[1], 0], [ex[0], 0.72 * t.em], [ex[1], 0.72 * t.em]]) { const X = t.x + px * co - py * si, Y = t.y + px * si + py * co; a.x0 = Math.min(a.x0, X); a.x1 = Math.max(a.x1, X); a.y0 = Math.min(a.y0, Y); a.y1 = Math.max(a.y1, Y); }
    return a;
  }, { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  const shift = [1, 0, 0, 1, -b.x0, -b.y0];
  const out = curves.map((q) => mapCurve(shift, q));
  const outStrokes = strokes.map((x) => ({ ...x }));
  const outTexts = texts.map((t) => ({ ...t, x: t.x - b.x0, y: t.y - b.y0 }));
  return { curves: out, strokes: outStrokes, texts: outTexts, textSkipped, fontsNamed: [...fontsNamed], size: { w: b.x1 - b.x0, h: b.y1 - b.y0 }, unit, skipped, count: out.length, page, origin: [b.x0, b.y0] };   // origin (MW.663): add it to a point for its place from the page's top left, y up (negative)
}

// ---------------------------------------------------------------- size

const ellAt = (q, t) => [q.c[0] + q.u[0] * Math.cos(t) + q.v[0] * Math.sin(t), q.c[1] + q.u[1] * Math.cos(t) + q.v[1] * Math.sin(t)];
function bezAt(P, t) {
  let Q = P.map((p) => p.slice());
  while (Q.length > 1) Q = Q.slice(1).map((p, i) => [Q[i][0] + (p[0] - Q[i][0]) * t, Q[i][1] + (p[1] - Q[i][1]) * t]);
  return Q[0];
}
/** MW.1163: the 'nurbs' curve (poles, degree, knots or uniform, weights) as sketch-spline.js evaluates it. */
const nurbsAt = (q, n) => {
  const c = SP.controlCurve(q.P, { deg: q.deg, knots: q.knots, w: q.w });
  const a = c.knots[c.deg], b = c.knots[c.poles.length];
  return Array.from({ length: n + 1 }, (_, i) => SP.pointAt(c, a + (b - a) * i / n));
};

/** Points along a curve (for the bounding box: exact at ends and at the extremes of lines; 64 steps on curves). */
export function samples(q, n = 64) {
  if (q.k === 'line') return [q.a, q.b];
  if (q.k === 'nurbs') return nurbsAt(q, Math.max(n, 16 * q.P.length));
  const out = [];
  for (let i = 0; i <= n; i++) out.push(q.k === 'bez' ? bezAt(q.P, i / n) : ellAt(q, q.t0 + (q.t1 - q.t0) * i / n));
  if (q.k === 'ell') {   // the ellipse's own extremes inside the range
    for (const d of [0, 1]) {
      const t = Math.atan2(q.v[d], q.u[d]);
      for (let k = -4; k <= 4; k++) { const tt = t + k * Math.PI; if (tt > q.t0 && tt < q.t1) out.push(ellAt(q, tt)); }
    }
  }
  return out;
}
export function boundsOf(curves) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of curves) for (const p of samples(q)) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return { x0, y0, x1, y1 };
}

// ---------------------------------------------------------------- strokes as outlines (0.14 MW.543)
// A stroke's closed outline is built here in the file's mm (our own: lines, round joins and round caps are exact lines and arcs;
// a curved centre line is cut into short straight pieces first, within 0.2 % of the half width). Not read: dashes, markers, a
// stroke wider than the drawing is tall is still drawn as asked. Where a bend is tighter than half the width the inside would
// cross itself: that element keeps its centre line and is counted.
const TAU = 2 * Math.PI;
const MAX_FLAT = 720;

/** One curve as a run of points, cut finely enough for a half width h. */
function flatten(q, h) {
  if (q.k === 'line') return [q.a, q.b];
  if (q.k === 'bez') { const n = 48; return Array.from({ length: n + 1 }, (_, i) => bezAt(q.P, i / n)); }
  const r = Math.max(Math.hypot(...q.u), Math.hypot(...q.v)), tol = Math.max(h * 0.002, r * 1e-6);
  const step = r > tol ? 2 * Math.acos(Math.max(0, 1 - tol / r)) : Math.PI / 4;
  const n = Math.min(MAX_FLAT, Math.max(8, Math.ceil((q.t1 - q.t0) / Math.max(step, 1e-3))));
  return Array.from({ length: n + 1 }, (_, i) => ellAt(q, q.t0 + (q.t1 - q.t0) * i / n));
}

/** The run of curves [from, to) as paths: curves that end where the next starts join; { pts, smooth[], closed, whole? }. */
function pathsOf(curves, h, tol) {
  const out = [];
  for (const q of curves) {
    if (q.k === 'ell' && q.t1 - q.t0 >= TAU - 1e-12 && Math.abs(Math.hypot(...q.u) - Math.hypot(...q.v)) <= 1e-9 * Math.hypot(...q.u) && Math.abs(q.u[0] * q.v[0] + q.u[1] * q.v[1]) <= 1e-9 * Math.hypot(...q.u) ** 2) { out.push({ circle: q, closed: true }); continue; }
    const pts = flatten(q, h);
    const last = out[out.length - 1];
    const end = last && !last.circle && !last.closed ? last.pts[last.pts.length - 1] : null;
    if (end && Math.hypot(end[0] - pts[0][0], end[1] - pts[0][1]) <= tol) { last.smooth.push(false); for (let i = 1; i < pts.length; i++) { last.pts.push(pts[i]); last.smooth.push(i < pts.length - 1); } }
    else out.push({ pts: pts.slice(), smooth: pts.map((_, i) => i > 0 && i < pts.length - 1), closed: false });
  }
  for (const p of out) {
    if (p.circle || p.pts.length < 3) continue;
    const a = p.pts[0], b = p.pts[p.pts.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol) { p.closed = true; p.pts.pop(); p.smooth.pop(); }
  }
  return out;
}

/** The pieces of one side of a run of points, h to the left of the way it goes; null when a bend is tighter than the width. */
function sideOf(pts, smooth, closed, h, join, miterLimit, tol) {
  const V = [], sm = [];
  for (let i = 0; i < pts.length; i++) if (!V.length || Math.hypot(pts[i][0] - V[V.length - 1][0], pts[i][1] - V[V.length - 1][1]) > tol) { V.push(pts[i]); sm.push(smooth[i]); }
  if (closed && V.length > 1 && Math.hypot(V[0][0] - V[V.length - 1][0], V[0][1] - V[V.length - 1][1]) <= tol) { V.pop(); sm.pop(); }
  const n = V.length, ns = closed ? n : n - 1;
  if (ns < (closed ? 3 : 1)) return null;
  const seg = [];
  for (let i = 0; i < ns; i++) {
    const p = V[i], q = V[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], nn = [-d[1], d[0]];
    seg.push({ d, l, A: [p[0] + h * nn[0], p[1] + h * nn[1]], B: [q[0] + h * nn[0], q[1] + h * nn[1]] });
  }
  const mid = [];   // what lies between segment i and the next: [] (nothing), or pieces
  for (let i = 0; i < (closed ? ns : ns - 1); i++) {
    const a = seg[i], b = seg[(i + 1) % ns], v = V[(i + 1) % n];
    const cross = a.d[0] * b.d[1] - a.d[1] * b.d[0], dot = a.d[0] * b.d[0] + a.d[1] * b.d[1];
    const turn = Math.atan2(cross, dot);   // > 0 turns left (the inside of this side)
    if (Math.abs(turn) < 1e-9) { b.A = a.B; mid.push([]); continue; }
    const meet = () => {   // where the two offset lines cross
      const t = ((b.A[0] - a.A[0]) * b.d[1] - (b.A[1] - a.A[1]) * b.d[0]) / cross;
      return [a.A[0] + t * a.d[0], a.A[1] + t * a.d[1]];
    };
    if (turn > 0) {   // inside: the lines must cross within both
      const X = meet();
      const ta = (X[0] - a.A[0]) * a.d[0] + (X[1] - a.A[1]) * a.d[1], tb = (X[0] - b.A[0]) * b.d[0] + (X[1] - b.A[1]) * b.d[1];
      if (ta < -tol || ta > a.l + tol || tb < -tol || tb > b.l + tol) return null;
      a.B = X; b.A = X; mid.push([]);
      continue;
    }
    // outside
    const ratio = 1 / Math.cos(turn / 2);
    if (sm[(i + 1) % n] || (join === 'miter' && ratio <= miterLimit)) { const X = meet(); a.B = X; b.A = X; mid.push([]); }
    else if (join === 'round') {
      const t0 = Math.atan2(b.A[1] - v[1], b.A[0] - v[0]);
      mid.push([{ k: 'ell', c: v, u: [h, 0], v: [0, h], t0, t1: t0 + -turn }]);
    } else mid.push([{ k: 'line', a: a.B, b: b.A }]);   // bevel (a miter past its limit is cut the same way)
  }
  const out = [];
  for (let i = 0; i < ns; i++) {
    // a segment the neighbouring joins have eaten whole (or turned round) is a failed bend
    if ((seg[i].B[0] - seg[i].A[0]) * seg[i].d[0] + (seg[i].B[1] - seg[i].A[1]) * seg[i].d[1] < -tol) return null;
    if (Math.hypot(seg[i].B[0] - seg[i].A[0], seg[i].B[1] - seg[i].A[1]) > tol * 0.01) out.push({ k: 'line', a: seg[i].A, b: seg[i].B });
    if (i < mid.length) out.push(...mid[i]);
  }
  return { pieces: out, first: seg[0].A, last: seg[ns - 1].B, d0: seg[0].d, d1: seg[ns - 1].d, V0: V[0], V1: V[n - 1] };
}

/** Straight lines wherever the next piece does not start where the last one ended; an arc is walked from whichever end is near. → { list, end } */
const chainUp = (pieces, tol, from = null) => {
  const out = [];
  let cur = from;
  const startOf = (q) => (q.k === 'line' ? q.a : ellAt(q, q.t0)), endOf = (q) => (q.k === 'line' ? q.b : ellAt(q, q.t1));
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const q of pieces) {
    const s0 = startOf(q), e0 = endOf(q), back = cur && q.k === 'ell' && d(cur, e0) < d(cur, s0);
    const near0 = back ? e0 : s0;
    if (cur && d(cur, near0) > tol * 0.01) out.push({ k: 'line', a: cur, b: near0 });
    out.push(q); cur = back ? s0 : e0;
  }
  return { list: out, end: cur };
};

/** The closed outline of one stroked run of curves (file mm): the curves, or null when the offset fails. */
export function strokeOutline(curves, w, { cap = 'butt', join = 'miter', miter = 4 } = {}, tol = 1e-9) {
  const h = w / 2;
  const out = [];
  for (const p of pathsOf(curves, h, tol)) {
    if (p.circle) {
      const q = p.circle;
      out.push({ ...q, u: [Math.hypot(...q.u) + h, 0], v: [0, Math.hypot(...q.u) + h], c: q.c, t0: 0, t1: TAU });
      if (Math.hypot(...q.u) - h > tol) out.push({ ...q, u: [Math.hypot(...q.u) - h, 0], v: [0, Math.hypot(...q.u) - h], t0: 0, t1: TAU });
      continue;
    }
    if (p.closed) {
      const a = sideOf(p.pts, p.smooth, true, h, join, miter, tol), b = sideOf(p.pts.slice().reverse(), p.smooth.slice().reverse(), true, h, join, miter, tol);
      if (!a || !b) return null;
      out.push(...chainUp(a.pieces, tol).list, ...chainUp(b.pieces, tol).list);
      continue;
    }
    const a = sideOf(p.pts, p.smooth, false, h, join, miter, tol), b = sideOf(p.pts.slice().reverse(), p.smooth.slice().reverse(), false, h, join, miter, tol);
    if (!a || !b) return null;
    const capPieces = (E1, E2, V, d) => {   // from E1 (left of travel) round the end to E2
      if (cap === 'round') { const t0 = Math.atan2(E2[1] - V[1], E2[0] - V[0]); return [{ k: 'ell', c: V, u: [h, 0], v: [0, h], t0, t1: t0 + Math.PI }]; }
      if (cap === 'square') { const e1 = [E1[0] + h * d[0], E1[1] + h * d[1]], e2 = [E2[0] + h * d[0], E2[1] + h * d[1]]; return [{ k: 'line', a: E1, b: e1 }, { k: 'line', a: e1, b: e2 }, { k: 'line', a: e2, b: E2 }]; }
      return [];
    };
    const seq = chainUp([...a.pieces, ...capPieces(a.last, b.first, a.V1, a.d1), ...b.pieces, ...capPieces(b.last, a.first, b.V1, b.d1)], tol);
    if (Math.hypot(seq.end[0] - a.first[0], seq.end[1] - a.first[1]) > tol * 0.01) seq.list.push({ k: 'line', a: seq.end, b: a.first });
    out.push(...seq.list);
  }
  return out;
}

/** The sketch curves with every stroked element's run replaced by its outline (kept beside its fill outline when it has a fill). */
export function strokeCurves(data) {
  const tol = Math.max(data.size.w, data.size.h) * 1e-9 || 1e-9;
  const res = { curves: [], widened: 0, centerLine: 0 };
  let at = 0;
  for (const st of [...(data.strokes || [])].sort((a, b) => a.from - b.from)) {
    res.curves.push(...data.curves.slice(at, st.from));
    const run = data.curves.slice(st.from, st.to);
    let o = null;
    try { o = strokeOutline(run, st.w, st, tol); } catch { o = null; }
    if (o && o.length) { res.widened++; if (st.fill) res.curves.push(...run); res.curves.push(...o); }
    else { res.centerLine++; res.curves.push(...run); }
    at = st.to;
  }
  res.curves.push(...data.curves.slice(at));
  return res;
}

// ---------------------------------------------------------------- where it goes (0.14 MW.216: placement preview)

export const OUTLINE_PTS = 4000;
const MIN_PTS = 5;   // a closed curve thinned to this still reads as a shape

/** cos and sin of an angle in degrees; whole quarter turns are exact. */
const turn = (deg) => {
  const q = ((deg % 360) + 360) % 360;
  if (q === 0) return [1, 0]; if (q === 90) return [0, 1]; if (q === 180) return [-1, 0]; if (q === 270) return [0, -1];
  return [Math.cos(rad(q)), Math.sin(rad(q))];
};

const offsets = new WeakMap();   // data -> { key, x0, y0 }: a free angle needs every curve, so it is worked out once per angle

/**
 * The map from the file's mm to sketch coordinates: scaled to `width` mm of the drawing's own width (null = the file's size),
 * flipped (left-right, top-bottom) in its own axes, turned `angle` degrees counter-clockwise, then moved so the lower-left
 * corner of what is drawn is at `at`.
 */
export function placeTransform(data, at = [0, 0], width = null, angle = 0, flipH = false, flipV = false) {
  const s = width === null || width === undefined ? 1 : width / data.size.w;
  if (!(s > 0) || !Number.isFinite(s) || !Number.isFinite(angle)) throw err('width');
  const [co, si] = turn(angle), fx = flipH ? -1 : 1, fy = flipV ? -1 : 1;
  const L = [co * fx, si * fx, -si * fy, co * fy, 0, 0];   // turn after flip, unscaled
  const key = L.join();
  let o = offsets.get(data);
  if (!o || o.key !== key) {
    let x0, y0;
    if (data.anchor) [x0, y0] = ap(L, data.anchor);   // MW.1163: a STEP file goes by the start of its first curve, not its corner
    else if (co === 0 || si === 0) {   // quarter turns: the drawing's box stays a box
      const c = [[0, 0], [data.size.w, 0], [0, data.size.h], [data.size.w, data.size.h]].map((p) => ap(L, p));
      x0 = Math.min(...c.map((p) => p[0])); y0 = Math.min(...c.map((p) => p[1]));
    } else ({ x0, y0 } = boundsOf(data.curves.map((q) => mapCurve(L, q))));
    o = { key, x0, y0 };
    offsets.set(data, o);
  }
  return [L[0] * s, L[1] * s, L[2] * s, L[3] * s, at[0] - o.x0 * s, at[1] - o.y0 * s];
}

/** `n` points of a polyline, spread by index, both ends kept. */
const decimate = (pts, n) => (n >= pts.length ? pts : Array.from({ length: n }, (_, i) => pts[Math.round(i * (pts.length - 1) / (n - 1))]));

/**
 * The curves as polylines in the file's mm, for drawing only: joined where one starts where the last ended, and thinned to at
 * most `maxPts` points. A file with more shapes than the budget holds shows its largest ones and an even share of the rest.
 */
export function outlineOf(data, { maxPts = OUTLINE_PTS } = {}) {
  const tol = Math.max(data.size.w, data.size.h) * 1e-6;
  let lines = [];
  for (const q of data.curves) {
    let pts;
    if (q.k === 'line') pts = [q.a, q.b];
    else if (q.k === 'nurbs') pts = nurbsAt(q, Math.min(256, Math.max(16, 8 * q.P.length)));
    else {
      const n = q.k === 'bez' ? 16 : Math.max(2, Math.ceil((q.t1 - q.t0) / (2 * Math.PI) * 48));
      pts = Array.from({ length: n + 1 }, (_, i) => (q.k === 'bez' ? bezAt(q.P, i / n) : ellAt(q, q.t0 + (q.t1 - q.t0) * i / n)));
    }
    const last = lines[lines.length - 1], end = last && last[last.length - 1];
    if (end && Math.hypot(end[0] - pts[0][0], end[1] - pts[0][1]) <= tol) { for (let i = 1; i < pts.length; i++) last.push(pts[i]); }
    else lines.push(pts.slice());
  }
  const least = (l) => Math.min(l.length, MIN_PTS);
  const sum = (list, f) => list.reduce((a, l) => a + f(l), 0);
  if (sum(lines, (l) => l.length) <= maxPts) return lines;
  if (sum(lines, least) > maxPts) {
    const reach = (l) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of l) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return Math.hypot(x1 - x0, y1 - y0); };
    const keep = new Set();
    let used = 0;
    for (const l of lines.map((l) => [reach(l), l]).sort((a, b) => b[0] - a[0]).map((p) => p[1])) {
      if (used + least(l) > maxPts / 4) break;
      keep.add(l); used += least(l);
    }
    const rest = lines.filter((l) => !keep.has(l));
    const share = (maxPts - used) / sum(rest, least);
    let due = 0;
    for (const l of rest) { due += least(l) * share; if (due >= least(l) && used + least(l) <= maxPts) { keep.add(l); used += least(l); due -= least(l); } }
    lines = lines.filter((l) => keep.has(l));
  }
  const spare = maxPts - sum(lines, least), over = sum(lines, (l) => l.length - least(l));
  return lines.map((l) => decimate(l, least(l) + (over > 0 ? Math.floor(spare * (l.length - least(l)) / over) : 0)));
}

// ---------------------------------------------------------------- into the sketch

/** Points within `tol` share one id (cells of size tol; the nine around a point are searched). */
function pointMaker(sk, tol) {
  const cell = new Map();
  return (p) => {
    const i = Math.floor(p[0] / tol), j = Math.floor(p[1] / tol);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const q of cell.get((i + di) + ',' + (j + dj)) || []) if (Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) <= tol) return q.id;
    const id = S.addPoint(sk, p[0], p[1]);
    const k = i + ',' + j;
    if (!cell.has(k)) cell.set(k, []);
    cell.get(k).push({ p, id });
    return id;
  };
}

/** An ellipse piece is round when its two half axes are equal and square to each other. */
const isRound = (q, tol = 1e-9) => {
  const lu = Math.hypot(...q.u), lv = Math.hypot(...q.v), dot = q.u[0] * q.v[0] + q.u[1] * q.v[1];
  return Math.abs(lu - lv) <= tol * Math.max(lu, lv) && Math.abs(dot) <= tol * lu * lv;
};

/**
 * Put a read SVG into the sketch: scaled to `width` mm (null = the file's own size), its lower-left corner at `at`, turned and
 * flipped as placeTransform says.
 * Returns what was made, the size and how many closed loops the profile finds (null when an end is left open).
 */
export function addSvg(sk, data, at = [0, 0], width = null, { angle = 0, flipH = false, flipV = false, fonts = null, strokes = false } = {}) {
  const M = placeTransform(data, at, width, angle, flipH, flipV);   // throws on a width that is not above zero
  const s = width === null || width === undefined ? 1 : width / data.size.w;
  const span = Math.max(data.size.w, data.size.h) * s;
  const tol = Math.max(1e-9, span * 1e-6);
  const mk = pointMaker(sk, tol);
  const made = { line: 0, arc: 0, circle: 0, spline: 0 };
  const nextId = (prefix) => prefix + (sk.seq++);
  const ids = [];
  const spline = (P, w) => {
    const pts = P.map((p, i) => (i === 0 || i === P.length - 1 ? mk(p) : S.addPoint(sk, p[0], p[1])));
    if (pts[0] === pts[pts.length - 1] && P.length <= 3) return;   // a Bezier that starts and ends at one point with one pole is a dot
    const r = S.addSpline(sk, pts, { kind: 'control', deg: P.length - 1, w: w || undefined });
    ids.push(r.id); made.spline++;
  };
  const wide = strokes && (data.strokes || []).length ? strokeCurves(data) : null;   // 0.14 MW.543
  for (const q0 of wide ? wide.curves : data.curves) {
    const q = mapCurve(M, q0);
    if (q.k === 'line') {
      const p1 = mk(q.a), p2 = mk(q.b);
      if (p1 === p2) continue;
      const id = nextId('l'); sk.entities.push({ id, type: 'line', p1, p2 }); ids.push(id); made.line++;
    } else if (q.k === 'bez') {
      const P = q.P;
      const chord = Math.hypot(P[P.length - 1][0] - P[0][0], P[P.length - 1][1] - P[0][1]);
      // a Bezier whose poles lie on its chord, in order, is that straight line
      const dir = chord > 0 ? [(P[P.length - 1][0] - P[0][0]) / chord, (P[P.length - 1][1] - P[0][1]) / chord] : null;
      const flat = dir && P.every((p) => { const x = p[0] - P[0][0], y = p[1] - P[0][1]; const along = x * dir[0] + y * dir[1]; return Math.abs(-x * dir[1] + y * dir[0]) <= tol * 1e-3 && along >= -tol && along <= chord + tol; });
      if (flat && P.length === 2) { const p1 = mk(P[0]), p2 = mk(P[1]); if (p1 !== p2) { const id = nextId('l'); sk.entities.push({ id, type: 'line', p1, p2 }); ids.push(id); made.line++; } continue; }
      // a straight Bezier with its poles inside the chord traces the chord: a line, same points
      if (flat) { const p1 = mk(P[0]), p2 = mk(P[P.length - 1]); if (p1 !== p2) { const id = nextId('l'); sk.entities.push({ id, type: 'line', p1, p2 }); ids.push(id); made.line++; } continue; }
      spline(P);
    } else if (q.k === 'nurbs') {   // MW.1163: the file's own poles, degree, weights and knots
      const P = q.P, pts = P.map((p, i) => (i === 0 || i === P.length - 1 ? mk(p) : S.addPoint(sk, p[0], p[1])));
      const r = S.addSpline(sk, pts, { kind: 'control', deg: q.deg, w: q.w || undefined, knots: q.knots || undefined });
      ids.push(r.id); made.spline++;
    } else {
      const whole = q.t1 - q.t0 >= 2 * Math.PI - 1e-12;
      if (isRound(q)) {
        const r = Math.hypot(...q.u);
        if (whole) { const id = nextId('c'); sk.entities.push({ id, type: 'circle', c: S.addPoint(sk, q.c[0], q.c[1]), r }); ids.push(id); made.circle++; continue; }
        const ccw = q.u[0] * q.v[1] - q.u[1] * q.v[0] > 0;   // t growing turns counter-clockwise
        const a = ellAt(q, q.t0), b = ellAt(q, q.t1);
        const s0 = mk(ccw ? a : b), e0 = mk(ccw ? b : a);
        if (s0 === e0) continue;
        const id = nextId('a'); sk.entities.push({ id, type: 'arc', c: S.addPoint(sk, q.c[0], q.c[1]), s: s0, e: e0 }); ids.push(id); made.arc++;
        continue;
      }
      // not round: rational quadratic pieces of at most 90 degrees (exact)
      const n = Math.max(1, Math.ceil((q.t1 - q.t0) / (Math.PI / 2) - 1e-9));
      const dt = (q.t1 - q.t0) / n, w = Math.cos(dt / 2);
      for (let i = 0; i < n; i++) {
        const ta = q.t0 + dt * i, tb = ta + dt, tm = (ta + tb) / 2;
        const mid = [q.c[0] + (q.u[0] * Math.cos(tm) + q.v[0] * Math.sin(tm)) / w, q.c[1] + (q.u[1] * Math.cos(tm) + q.v[1] * Math.sin(tm)) / w];
        spline([ellAt(q, ta), mid, ellAt(q, tb)], [1, w, 1]);
      }
    }
  }
  // 0.14 MW.543: the words, as sketch texts that stay editable. `fonts(family, bold, italic)` gives a loaded font or null.
  const textsMade = [], textsLeft = {};
  const left = (why) => { textsLeft[why] = (textsLeft[why] || 0) + 1; };
  for (const t of data.texts || []) {
    const font = fonts ? fonts(t.font, !!t.bold, !!t.italic) : null;
    if (!font) { left('font'); continue; }
    const p = ap(M, [t.x, t.y]);
    const dir = apv(M, [Math.cos(rad(t.angle)), Math.sin(rad(t.angle))]);   // a mirrored drawing moves the words; the letters are not mirrored
    const size = t.em * s * font.capHeight / font.unitsPerEm;
    try {
      const rec = TF.addText(sk, { text: t.text, font: t.font, bold: !!t.bold, italic: !!t.italic, size, x: p[0], y: p[1], angle: Math.atan2(dir[1], dir[0]) * 180 / Math.PI, align: t.align }, font);
      textsMade.push(rec.id);
    } catch { left('letters'); }
  }
  let loops = null;
  const pr = S.profile(sk, 64);
  if (!pr.error) loops = pr.loops.length;
  return { made, ids, texts: textsMade, textsLeft, strokes: wide ? { widened: wide.widened, centerLine: wide.centerLine } : null, size: { w: data.size.w * s, h: data.size.h * s }, loops, scale: s };
}
