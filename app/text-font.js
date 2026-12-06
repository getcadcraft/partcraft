/* SPDX-License-Identifier: Apache-2.0 */
/**
 * text-font.js — letters as closed outlines for the sketch Text tool (0.13 MW.7; DOM-free: the browser and Node both use it).
 *
 * Fonts: Liberation Sans, Serif and Mono 2.1.5 (Regular, Bold, Italic, Bold Italic), SIL Open Font License 1.1, in
 * assets/vendor/liberation-fonts/<version>/ (LICENSE, AUTHORS and SOURCE.txt beside them; `current` is the symlink the code reads).
 * The glyph outlines are read here from the TrueType 'glyf' table (our own reader, written from the OpenType spec: simple and
 * composite glyphs, quadratic curves flattened to a chord tolerance); the table lookups (cmap, hmtx, loca) come from report/pdf-font.js
 * readTtf, also ours. No font code from any other project.
 *
 *   loadFont(family, bold, italic) → Promise<Font>        (browser: fetch; cached) · parseFont(bytes) → Font (Node tests)
 *   layoutText(font, { text, size, align }) → loops       closed outlines in the text's own frame: [[x0, y0, x1, y1 …] …], mm
 *   makeText(sk, opts, font) / retext(rec, changes, font) record helpers (the sketch keeps the loops, sketch-text.js)
 *
 * Outer outlines come out counter-clockwise and holes clockwise (TrueType draws them the other way round), so the even-odd and
 * the non-zero rule both read the letters right.
 */
import { readTtf } from './report/pdf-font.js';
import { FAMILIES, ALIGNS, MAX_CHARS, MAX_TEXTS, textById } from './sketch-text.js';
import { newId } from './sketch.js';
import { t as tr } from './i18n.js';

export const FONT_BASE = '/assets/vendor/liberation-fonts/current/';
const FACE = { sans: 'LiberationSans', serif: 'LiberationSerif', mono: 'LiberationMono' };
const STYLE = (bold, italic) => (bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : 'Regular');
export const fontFile = (family, bold, italic) => `${FACE[family]}-${STYLE(!!bold, !!italic)}.ttf`;

// ---------------------------------------------------------------- glyph outlines

/** One glyph's contours in font units, y up: [{ pts: [[x, y, onCurve] …] }] (composites resolved). */
function glyphContours(font, gid, depth = 0) {
  const g = font.glyf(gid);
  if (g.length < 10 || depth > 6) return [];
  const v = new DataView(g.buffer, g.byteOffset, g.byteLength);
  const nc = v.getInt16(0);
  if (nc >= 0) return simple(g, v, nc);
  // composite
  const out = [];
  let p = 10;
  for (let guard = 0; guard < 64 && p + 4 <= g.length; guard++) {
    const flags = v.getUint16(p), cid = v.getUint16(p + 2);
    p += 4;
    let dx = 0, dy = 0;
    if (flags & 1) { if (flags & 2) { dx = v.getInt16(p); dy = v.getInt16(p + 2); } p += 4; }
    else { if (flags & 2) { dx = v.getInt8(p); dy = v.getInt8(p + 1); } p += 2; }
    let a = 1, b = 0, c = 0, d = 1;
    const f2 = (o) => v.getInt16(o) / 16384;
    if (flags & 8) { a = d = f2(p); p += 2; }
    else if (flags & 0x40) { a = f2(p); d = f2(p + 2); p += 4; }
    else if (flags & 0x80) { a = f2(p); b = f2(p + 2); c = f2(p + 4); d = f2(p + 6); p += 8; }
    for (const ct of glyphContours(font, cid, depth + 1)) out.push({ pts: ct.pts.map(([x, y, on]) => [a * x + c * y + dx, b * x + d * y + dy, on]) });
    if (!(flags & 0x20)) break;
  }
  return out;
}

function simple(g, v, nc) {
  if (nc === 0) return [];
  const ends = [];
  for (let i = 0; i < nc; i++) ends.push(v.getUint16(10 + 2 * i));
  const n = ends[nc - 1] + 1;
  let p = 10 + 2 * nc;
  p += 2 + v.getUint16(p);   // the instructions
  const flags = [];
  while (flags.length < n) {
    const f = g[p++];
    flags.push(f);
    if (f & 8) { let r = g[p++]; while (r-- > 0 && flags.length < n) flags.push(f); }
  }
  const coord = (short, same) => {
    const out = [];
    let x = 0;
    for (let i = 0; i < n; i++) {
      const f = flags[i];
      if (f & short) { const d = g[p++]; x += f & same ? d : -d; }
      else if (!(f & same)) { x += v.getInt16(p); p += 2; }
      out.push(x);
    }
    return out;
  };
  const xs = coord(2, 16), ys = coord(4, 32);
  const contours = [];
  let s = 0;
  for (const e of ends) {
    const pts = [];
    for (let i = s; i <= e; i++) pts.push([xs[i], ys[i], !!(flags[i] & 1)]);
    contours.push({ pts });
    s = e + 1;
  }
  return contours;
}

/** A contour of on/off-curve points → a closed polyline [[x, y] …] (quadratic segments flattened to `tol` font units). */
function flatten(pts, tol) {
  if (pts.length < 2) return [];
  // start on an on-curve point (or the middle of two off-curve ones)
  let seq = pts;
  const first = pts.findIndex((q) => q[2]);
  if (first > 0) seq = [...pts.slice(first), ...pts.slice(0, first)];
  else if (first < 0) { const m = [(pts[0][0] + pts[pts.length - 1][0]) / 2, (pts[0][1] + pts[pts.length - 1][1]) / 2, true]; seq = [m, ...pts]; }
  const out = [[seq[0][0], seq[0][1]]];
  let cur = seq[0];
  const quad = (p0, p1, p2) => {
    const dev = Math.hypot(p0[0] - 2 * p1[0] + p2[0], p0[1] - 2 * p1[1] + p2[1]);
    const n = Math.max(1, Math.min(32, Math.ceil(Math.sqrt(dev / (4 * tol)))));
    for (let k = 1; k < n; k++) {
      const u = k / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
      out.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]]);
    }
  };
  for (let i = 1; i <= seq.length; i++) {
    const q = i === seq.length ? seq[0] : seq[i];
    if (q[2]) { if (i < seq.length) out.push([q[0], q[1]]); cur = q; continue; }
    // an off-curve control point: its end is the next on-curve point, or the middle to the next off-curve one
    const nx = i + 1 >= seq.length ? seq[0] : seq[i + 1];
    if (nx[2]) { quad(cur, q, nx); if (i + 1 < seq.length) out.push([nx[0], nx[1]]); cur = nx; i++; }
    else { const m = [(q[0] + nx[0]) / 2, (q[1] + nx[1]) / 2, true]; quad(cur, q, m); out.push([m[0], m[1]]); cur = m; }
  }
  return out;
}

// ---------------------------------------------------------------- fonts

/** A parsed font: { unitsPerEm, capHeight, lineHeight, outline(cp) → { loops, advance } } (cached per code point). */
export function parseFont(bytes) {
  const ttf = readTtf(bytes);
  const cache = new Map();
  const upm = ttf.unitsPerEm;
  const tol = upm * 0.0012;   // chord tolerance: 0.12 % of the em (0.01 mm on a 10 mm capital)
  const outline = (cp) => {
    if (cache.has(cp)) return cache.get(cp);
    let gid = ttf.glyph(cp);
    const hit = gid !== 0;
    if (!hit) gid = 0;
    const loops = hit ? glyphContours(ttf, gid).map((c) => flatten(c.pts, tol)).filter((l) => l.length >= 3) : [];
    const r = { loops, advance: ttf.advance(gid), has: hit };
    cache.set(cp, r);
    return r;
  };
  let cap = 0;
  for (const l of outline(0x48).loops) for (const [, y] of l) cap = Math.max(cap, y);   // the height of "H"
  if (!(cap > 0)) cap = upm * 0.7;
  return { unitsPerEm: upm, capHeight: cap, outline, has: (cp) => ttf.glyph(cp) !== 0 };
}

const loaded = new Map();
/** Load a family/style from the vendored folder (browser; cached). Rejects with a plain message when the file cannot be read. */
export function loadFont(family, bold = false, italic = false, base = FONT_BASE) {
  const key = `${family}|${!!bold}|${!!italic}`;
  if (!loaded.has(key)) {
    loaded.set(key, (async () => {
      const res = await fetch(base + fontFile(family, bold, italic));
      if (!res.ok) throw new Error(tr('model.sketch.text.font_failed', { file: fontFile(family, bold, italic) }));
      return parseFont(new Uint8Array(await res.arrayBuffer()));
    })().catch((e) => { loaded.delete(key); throw e; }));
  }
  return loaded.get(key);
}
/** The font if it is already loaded (never waits), else null. */
export const fontIfLoaded = (family, bold, italic) => cachedFonts.get(`${family}|${!!bold}|${!!italic}`) || null;
const cachedFonts = new Map();
export async function ensureFont(family, bold, italic, base) { const f = await loadFont(family, bold, italic, base); cachedFonts.set(`${family}|${!!bold}|${!!italic}`, f); return f; }

// ---------------------------------------------------------------- layout

const r4 = (v) => Math.round(v * 1e4) / 1e4;

/**
 * The outlines of `text` at `size` (the height of a capital, mm), as flat loops in the text's own frame: the first line's
 * baseline starts at (0, 0) (left), is centred on x = 0 (center) or ends there (right); further lines go down by 1.2 em.
 * Characters the font lacks are skipped (a space's width is kept); tabs are four spaces.
 */
export function layoutText(font, { text, size, align = 'left' }) {
  const k = size / font.capHeight, lines = String(text).replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  const out = [];
  const cps = (s) => [...s].map((ch) => ch.codePointAt(0));
  lines.forEach((line, li) => {
    let pen = 0;
    const placed = [];
    for (const cp of cps(line)) {
      const g = font.outline(cp);
      const adv = g.has || cp === 0x20 ? g.advance : font.outline(0x20).advance;
      for (const loop of g.loops) placed.push(loop.map(([x, y]) => [pen + x, y]));
      pen += adv;
    }
    const w = pen, shift = align === 'center' ? -w / 2 : align === 'right' ? -w : 0, dy = -li * font.unitsPerEm * 1.2;
    for (const loop of placed) {
      let pts = loop.map(([x, y]) => [r4((x + shift) * k), r4((y + dy) * k)]);
      pts = pts.filter((q, i) => { const p = pts[(i + pts.length - 1) % pts.length]; return q[0] !== p[0] || q[1] !== p[1]; });
      if (pts.length < 3) continue;
      out.push(pts.reverse().flatMap(([x, y]) => [x, y]));   // TrueType draws outer outlines clockwise: reversed, outers run counter-clockwise and holes clockwise
    }
  });
  return out;
}

// ---------------------------------------------------------------- records

export const TEXT_DEFAULTS = { text: 'Text', font: 'sans', size: 10, x: 0, y: 0, angle: 0, align: 'left' };

/** A clean set of text fields from loose input (throws Error with a plain message). */
export function checkFields(f) {
  const bad = (key, o) => new Error(tr(key, o));
  if (typeof f.text !== 'string' || !f.text.trim()) throw bad('model.sketch.text.empty');
  if (f.text.length > MAX_CHARS) throw bad('model.sketch.text.too_long', { n: MAX_CHARS });
  if (!FAMILIES.includes(f.font)) throw bad('model.sketch.text.bad_font');
  if (!(typeof f.size === 'number' && f.size > 0 && f.size <= 1e5)) throw bad('model.sketch.text.bad_size');
  if (![f.x, f.y, f.angle].every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9)) throw bad('model.sketch.text.bad_place');
  if (!ALIGNS.includes(f.align)) throw bad('model.sketch.text.bad_align');
  return f;
}

/** Bake the outlines of a record from its own fields (needs the font already loaded: sync, so it runs inside one undo step). */
export function bake(rec, font) {
  const loops = layoutText(font, rec);
  if (!loops.length) throw new Error(tr('model.sketch.text.no_letters'));
  rec.loops = loops;
  return rec;
}

/** Add a text to a sketch: { id } of the record. `font` = the parsed font for opts.font / bold / italic. */
export function addText(sk, opts, font) {
  const f = checkFields({ ...TEXT_DEFAULTS, ...opts });
  if ((sk.texts || []).length >= MAX_TEXTS) throw new Error(tr('model.sketch.text.too_many', { n: MAX_TEXTS }));
  const rec = { id: newId(sk, 'text'), text: f.text, font: f.font, ...(f.bold ? { bold: true } : {}), ...(f.italic ? { italic: true } : {}), size: f.size, x: f.x, y: f.y, angle: f.angle, align: f.align, loops: [] };
  bake(rec, font);
  (sk.texts ||= []).push(rec);
  return rec;
}

/** Change a text record. `font` is needed (loaded) when words, family, style, size or alignment change; moving and turning need none. */
export function changeText(sk, id, changes, font) {
  const rec = textById(sk, id);
  if (!rec) throw new Error(tr('model.sketch.text.gone'));
  const next = { text: rec.text, font: rec.font, bold: !!rec.bold, italic: !!rec.italic, size: rec.size, x: rec.x, y: rec.y, angle: rec.angle, align: rec.align, ...changes };
  checkFields(next);
  const reshape = ['text', 'font', 'bold', 'italic', 'size', 'align'].some((k) => next[k] !== (k === 'bold' || k === 'italic' ? !!rec[k] : rec[k]));
  if (reshape && !font) throw new Error(tr('model.sketch.text.font_wait'));
  Object.assign(rec, { text: next.text, font: next.font, size: next.size, x: next.x, y: next.y, angle: next.angle, align: next.align });
  if (next.bold) rec.bold = true; else delete rec.bold;
  if (next.italic) rec.italic = true; else delete rec.italic;
  if (reshape) bake(rec, font);
  if ('stencil' in changes) {   // 0.13 MW.37: { width, count, angle, height? } or null (off); the bridged outlines are worked out from the letters on use
    const k = changes.stencil;
    if (!k) delete rec.stencil;
    else {
      if (!(typeof k.width === 'number' && k.width > 0 && k.width <= 1e5)) throw new Error(tr('model.sketch.text.stencil_width'));
      if (k.height !== undefined && k.height !== null && !(typeof k.height === 'number' && k.height > 0 && k.height <= 1e5)) throw new Error(tr('model.sketch.text.stencil_height'));
      rec.stencil = { width: k.width, count: k.count === 2 ? 2 : 1, angle: Number.isFinite(k.angle) ? k.angle : 0 };
      if (k.height) rec.stencil.height = k.height;
    }
  }
  return rec;
}
