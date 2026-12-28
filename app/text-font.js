/* SPDX-License-Identifier: Apache-2.0 */
/**
 * text-font.js — letters as closed outlines for the sketch Text tool (0.13 MW.7; DOM-free: the browser and Node both use it).
 *
 * Fonts: Liberation Sans, Serif and Mono 2.1.5 (Regular, Bold, Italic, Bold Italic) and, 0.15 MW.655, Varela Round, Barlow Condensed,
 * Stardos Stencil and Courgette, all SIL Open Font License 1.1, each in assets/vendor/<name>/<version>/ (LICENSE and SOURCE.txt beside
 * them; `current` is the symlink the code reads). And the fonts of this computer, where the browser can read them (queryLocalFonts,
 * asked once): TrueType outlines only. A computer font is never stored in the part; its letters are, as outlines.
 * The glyph outlines are read here from the TrueType 'glyf' table (our own reader, written from the OpenType spec: simple and
 * composite glyphs, quadratic curves flattened to a chord tolerance); the table lookups (cmap, hmtx, loca) come from report/pdf-font.js
 * readTtf, also ours. PostScript (CFF) outlines are read by text-font-cff.js (0.15 MW.708), also ours. No font code from any other
 * project. 0.15 MW.708 also brought twelve more bundled fonts and font files picked from disk (text-font-file.js), whose bytes the
 * part keeps.
 *
 *   loadFont(family, bold, italic) → Promise<Font>        (browser: fetch; cached) · parseFont(bytes) → Font (Node tests)
 *   resolveText({ font, family?, bold, italic }) → { font, fields, missing? }   which font sets a text, with the fallback (MW.655)
 *   layoutText(font, { text, size, align }) → loops       closed outlines in the text's own frame: [[x0, y0, x1, y1 …] …], mm
 *   makeText(sk, opts, font) / retext(rec, changes, font) record helpers (the sketch keeps the loops, sketch-text.js)
 *
 * Outer outlines come out counter-clockwise and holes clockwise (TrueType draws them the other way round), so the even-odd and
 * the non-zero rule both read the letters right.
 */
import { readTtf } from './report/pdf-font.js';
import { textStrokes, hasGlyph } from './strokefont.js';   // 0.16 MW.1777
import { FAMILIES, SINGLE_LINE, ALIGNS, MAX_CHARS, MAX_TEXTS, TRACKING_MIN, TRACKING_MAX, textById, cleanFamily, readPath } from './sketch-text.js';
import { curveSampler, layoutRecord, dropPath, pathIds } from './sketch-text-path.js';   // 0.16 MW.1275
import { newId } from './sketch.js';
import { readCff, sfntTables } from './text-font-cff.js';   // 0.15 MW.708
import { findFontFile, fromB64, FONT_FILE_ID } from './text-font-file.js';
import { t as tr } from './i18n.js';

export const FONT_BASE = '/assets/vendor/liberation-fonts/2.1.5/';
const ALL = ['Regular', 'Bold', 'Italic', 'BoldItalic'];
/** The fonts that come with the app, by the key a text record keeps. */
export const BUNDLED = {
  sans: { name: 'Liberation Sans', file: 'LiberationSans', base: FONT_BASE, styles: ALL },
  serif: { name: 'Liberation Serif', file: 'LiberationSerif', base: FONT_BASE, styles: ALL },
  mono: { name: 'Liberation Mono', file: 'LiberationMono', base: FONT_BASE, styles: ALL },
  rounded: { name: 'Varela Round', file: 'VarelaRound', base: '/assets/vendor/varela-round-font/1/', styles: ['Regular'] },
  condensed: { name: 'Barlow Condensed', file: 'BarlowCondensed', base: '/assets/vendor/barlow-condensed-font/1/', styles: ALL },
  stencil: { name: 'Stardos Stencil', file: 'StardosStencil', base: '/assets/vendor/stardos-stencil-font/1/', styles: ['Regular', 'Bold'] },
  script: { name: 'Courgette', file: 'Courgette', base: '/assets/vendor/courgette-font/1/', styles: ['Regular'] },
  // 0.15 MW.708
  humanist: { name: 'Source Sans 3', file: 'SourceSans3', base: '/assets/vendor/source-sans-font/1/', styles: ALL, ext: 'otf', names: { Italic: 'It', BoldItalic: 'BoldIt' } },
  geometric: { name: 'Poppins', file: 'Poppins', base: '/assets/vendor/poppins-font/1/', styles: ALL },
  book: { name: 'Source Serif 4', file: 'SourceSerif4', base: '/assets/vendor/source-serif-font/1/', styles: ALL, ext: 'otf', names: { Italic: 'It', BoldItalic: 'BoldIt' } },
  print: { name: 'PT Serif', file: 'PT_Serif-Web', base: '/assets/vendor/pt-serif-font/1/', styles: ALL },
  slab: { name: 'Arvo', file: 'Arvo', base: '/assets/vendor/arvo-font/1/', styles: ALL },
  poster: { name: 'Alfa Slab One', file: 'AlfaSlabOne', base: '/assets/vendor/alfa-slab-one-font/1/', styles: ['Regular'] },
  tall: { name: 'Bebas Neue', file: 'BebasNeue', base: '/assets/vendor/bebas-neue-font/1/', styles: ['Regular'] },
  retro: { name: 'Righteous', file: 'Righteous', base: '/assets/vendor/righteous-font/1/', styles: ['Regular'] },
  hand: { name: 'Patrick Hand', file: 'PatrickHand', base: '/assets/vendor/patrick-hand-font/1/', styles: ['Regular'] },
  marker: { name: 'Kalam', file: 'Kalam', base: '/assets/vendor/kalam-font/1/', styles: ['Regular', 'Bold'] },
  joined: { name: 'Pacifico', file: 'Pacifico', base: '/assets/vendor/pacifico-font/1/', styles: ['Regular'] },
  formal: { name: 'Great Vibes', file: 'GreatVibes', base: '/assets/vendor/great-vibes-font/1/', styles: ['Regular'] },
};
// 0.16 MW.1777: the single-line letters are part of the app (no file, no style but the plain one); listed last
BUNDLED[SINGLE_LINE] = { name: 'PartCraft', styles: ['Regular'], stroke: true };
const STROKE_FONT = Object.freeze({ stroke: true });
const STROKE_CAP = 9;         // strokefont.js grid: the capital height
const STROKE_GAP = 2;         // and the space between glyphs
const STROKE_LINE = 1.75;     // line advance in capital heights, about what the outline fonts give (1.2 em)

/** How many characters of `text` the single-line letters have no shape for (they are drawn as a box). */
export const strokeMissing = (text) => [...String(text)].filter((c) => !/\s/.test(c) && !hasGlyph(c)).length;

/** The strokes of `text` in the text's own frame: as layoutText, but open polylines of two points or more. */
function layoutStrokes({ text, size, align = 'left', tracking = 0 }, glyphs = null) {
  const k = size / STROKE_CAP, track = (tracking || 0) / 100 * STROKE_CAP;
  const lines = String(text).replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  const out = [];
  lines.forEach((line, li) => {
    let pen = 0, first = true, prev = null;
    const cells = [];
    for (const ch of line) {
      const g = textStrokes(ch, { h: STROKE_CAP }), adv = g.width + STROKE_GAP;
      if (!first) pen += track;
      first = false;
      const mine = g.lines.map((l) => l.map(([x, y]) => [pen + x, y]));
      if (tracking < 0 && prev && mine.length && overlapX(prev, mine)) throw new Error(tr('model.sketch.text.cross'));
      cells.push([pen, pen + adv - (ch === ' ' ? 0 : STROKE_GAP), mine]);
      prev = mine.length ? mine : prev;
      pen += adv;
    }
    const last = cells[cells.length - 1], w = last ? last[1] : 0;
    const shift = align === 'center' ? -w / 2 : align === 'right' ? -w : 0, dy = -li * STROKE_LINE * STROKE_CAP;
    for (const [x0, x1, mine] of cells) {
      let n = 0;
      for (const l of mine) {
        const flat = [];
        for (const [x, y] of l) {
          const px = r4((x + shift) * k), py = r4((y + dy) * k);
          if (flat.length && flat[flat.length - 2] === px && flat[flat.length - 1] === py) continue;
          flat.push(px, py);
        }
        if (flat.length < 4) continue;
        out.push(flat); n++;
      }
      glyphs?.push([r4((x0 + shift) * k), r4((x1 + shift) * k), n, li]);
    }
  });
  return out;
}

/** Negative letter spacing that would run one letter's strokes into the next. */
const overlapX = (A, B) => Math.max(...A.flat().map((p) => p[0])) > Math.min(...B.flat().map((p) => p[0]));

const STYLE = (bold, italic) => (bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : 'Regular');
export const fontFile = (family, bold, italic) => {
  const f = BUNDLED[family], s = STYLE(!!bold, !!italic);
  return `${f.file}-${f.names?.[s] || s}.${f.ext || 'ttf'}`;
};
export const hasStyle = (family, bold, italic) => BUNDLED[family].styles.includes(STYLE(!!bold, !!italic));
/** The bold / italic a bundled font can give of what was asked: italic is given up first, then bold. */
export function fitStyle(family, bold, italic) {
  const b = !!bold, i = !!italic;
  const [bb, ii] = [[b, i], [b, false], [false, i], [false, false]].find(([x, y]) => hasStyle(family, x, y));
  return { bold: bb, italic: ii };
}

// ---------------------------------------------------------------- this computer's fonts (0.15 MW.655)

let localSource = null;   // tests hand in their own list
let localList = null;     // what the computer offered, once it did
export function setLocalFontSource(fn) { localSource = typeof fn === 'function' ? fn : null; localList = null; localParsed.clear(); }
export const canReadLocalFonts = () => !!localSource || typeof globalThis.queryLocalFonts === 'function';

/** { state, list }: ok (the list) | refused (the person said no) | ask (not allowed yet, and only a click can ask) | unsupported. */
export async function localFonts() {
  if (localList) return { state: 'ok', list: localList };
  if (!canReadLocalFonts()) return { state: 'unsupported', list: [] };
  let list;
  try { list = await (localSource || (() => globalThis.queryLocalFonts()))(); } catch (e) { return { state: e && e.name === 'SecurityError' ? 'ask' : 'refused', list: [] }; }
  if (!Array.isArray(list) || !list.length) return { state: 'refused', list: [] };
  localList = list;
  return { state: 'ok', list };
}
/** The same, but never with a permission prompt (for a file just opened). */
export async function localFontsQuietly() {
  if (localList || localSource) return localFonts();
  if (!canReadLocalFonts()) return { state: 'unsupported', list: [] };
  let granted = false;
  try { granted = (await navigator.permissions.query({ name: 'local-fonts' })).state === 'granted'; } catch { granted = false; }
  return granted ? localFonts() : { state: 'ask', list: [] };
}

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
/** A face's style words → { italic, weight: 'regular' | 'medium' | 'bold' | 'semibold' | the rest }. */
function styleOf(face) {
  const s = String(face.style || '').toLowerCase();
  const italic = /italic|oblique/.test(s);
  const w = s.replace(/italic|oblique/g, '').replace(/[\s-]+/g, '');
  return { italic, weight: /^(|regular|book|normal|roman|plain)$/.test(w) ? 'regular' : w === 'demibold' ? 'semibold' : w };
}
const WEIGHTS = { plain: ['regular', 'medium'], bold: ['bold', 'semibold'] };
/** The face of a family for a style: { face, bold, italic }, or null when the family is not in the list. A style the family lacks is
 *  given up (italic first, then bold); a family with only other weights (Light, Black …) gives its first face. */
export function pickFace(list, family, bold, italic) {
  const mine = list.filter((f) => same(cleanFamily(f.family), family));
  if (!mine.length) return null;
  const find = (b, i) => { for (const w of WEIGHTS[b ? 'bold' : 'plain']) { const f = mine.find((x) => { const s = styleOf(x); return s.italic === i && s.weight === w; }); if (f) return { face: f, bold: b, italic: i }; } return null; };
  const b = !!bold, i = !!italic;
  return find(b, i) || find(b, false) || find(false, i) || find(false, false) || { face: mine[0], bold: false, italic: styleOf(mine[0]).italic };
}
/** Which styles a computer font has: { bold, italic }. */
export const familyStyles = (list, family) => ({ bold: !!pickFace(list, family, true, false)?.bold, italic: !!pickFace(list, family, false, true)?.italic });

/** Is a computer font known to be missing here? false while this computer's fonts have not been read. */
export const knownMissing = (family) => !!localList && !pickFace(localList, family, false, false);
/** The rule for a text that names a computer font: 'local' (set in it) | 'fallback' (the bundled one, and the name is dropped) |
 *  'ask' (nothing is changed until the person allows the computer's fonts). */
export function fontRule(family, state, list) {
  if (!family) return 'bundled';
  if (state === 'ask') return 'ask';
  return state === 'ok' && pickFace(list, family, false, false) ? 'local' : 'fallback';
}

const localParsed = new Map();   // 'family|bold|italic' → parsed font
async function parseLocal(face, family) {
  let bytes;
  try { bytes = new Uint8Array(await (await face.blob()).arrayBuffer()); } catch { throw new Error(tr('model.sketch.text.local_failed', { name: family })); }
  try { return parseFont(bytes, { overlaps: true }); } catch (e) { throw new Error(tr(e.code === 'cff2' ? 'model.sketch.text.file_cff2' : 'model.sketch.text.local_kind', { name: family })); }
}

// ---------------------------------------------------------------- font files from disk (0.15 MW.708)

const fileParsed = new Map();   // entry id → parsed font
const WHY = { cff2: 'model.sketch.text.file_cff2', variable: 'model.sketch.text.file_variable' };
/** The parsed font of a picked file's bytes; throws with the reason in words (a variable or CFF2 font, or not a font). */
export function parseFontFile(bytes, name) {
  try { return parseFont(bytes, { overlaps: true, file: true }); } catch (e) { throw new Error(tr(WHY[e.code] || 'model.sketch.text.file_kind', { name })); }
}
function fileFont(entry) {
  if (!fileParsed.has(entry.id)) fileParsed.set(entry.id, parseFontFile(fromB64(entry.data), entry.name));
  return fileParsed.get(entry.id);
}

/** The font that sets a text with these fields: { font (parsed), fields: { font, family, file, fileName, bold, italic }, missing?: the
 *  dropped name, fontFile?: the entry the part must keep }. A picked file has one style, so bold and italic are off. */
export async function resolveText({ font, family = '', file = '', fileName = '', bold = false, italic = false }) {
  if (font === SINGLE_LINE && (family || file)) font = 'sans';   // 0.16 MW.1777: a computer font or a font file is an outline font
  if (font === SINGLE_LINE) return { font: STROKE_FONT, fields: { font, family: '', file: '', fileName: '', bold: false, italic: false } };
  const entry = file ? findFontFile(file) : null;
  if (entry) return { font: fileFont(entry), fields: { font, family: '', file, fileName: entry.name, bold: false, italic: false }, fontFile: entry };
  if (family && !file) {
    const lc = await localFonts(), rule = fontRule(family, lc.state, lc.list);
    if (rule === 'ask') throw new Error(tr('model.sketch.text.local_ask', { name: family }));
    if (rule === 'local') {
      const hit = pickFace(lc.list, family, bold, italic), key = `${family}|${hit.bold}|${hit.italic}`;
      if (!localParsed.has(key)) localParsed.set(key, await parseLocal(hit.face, family));
      return { font: localParsed.get(key), fields: { font, family, file: '', fileName: '', bold: hit.bold, italic: hit.italic } };
    }
  }
  const s = fitStyle(font, bold, italic);
  const lost = file ? fileName || file : family;
  return { font: await ensureFont(font, s.bold, s.italic), fields: { font, family: '', file: '', fileName: '', ...s }, ...(lost ? { missing: lost } : {}) };
}

// ---------------------------------------------------------------- letters that overlap

let merger = null;   // manifold-3d, set by the app once it has it
export function setOutlineMerge(M) { merger = M && M.CrossSection ? M : null; }
/** Union of closed loops [[x, y] …] (non-zero): joined letters and the overlapping strokes many fonts are drawn with become one outline,
 *  outers counter-clockwise, holes clockwise. */
function merge(loops) {
  if (!merger || !loops.length) return loops;
  const cs = new merger.CrossSection(loops, 'NonZero');
  try { return cs.toPolygons(); } finally { cs.delete(); }
}

// ---------------------------------------------------------------- glyph outlines

/** One glyph's contours in font units, y up: [{ pts: [[x, y, onCurve] …] }] (composites resolved). */
function glyphContours(font, gid, depth = 0, budget = { left: 512 }) {
  const g = font.glyf(gid);
  if (g.length < 10 || depth > 6 || budget.left-- <= 0) return [];   // the ceiling: a picked file is untrusted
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
    for (const ct of glyphContours(font, cid, depth + 1, budget)) out.push({ pts: ct.pts.map(([x, y, on]) => [a * x + c * y + dx, b * x + d * y + dy, on]) });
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
export function parseFont(bytes, { overlaps = false, file = false } = {}) {
  const tables = sfntTables(ArrayBuffer.isView(bytes) ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new Uint8Array(bytes));
  if (tables.has('CFF2')) throw Object.assign(new Error('CFF2'), { code: 'cff2' });
  if (file && tables.has('fvar')) throw Object.assign(new Error('variable font'), { code: 'variable' });   // a computer font's default shapes are still read
  const cff = tables.has('CFF ');
  const ttf = cff ? readCff(bytes) : readTtf(bytes);
  const cache = new Map();
  const upm = ttf.unitsPerEm;
  const tol = upm * 0.0012;   // chord tolerance: 0.12 % of the em (0.01 mm on a 10 mm capital)
  const outline = (cp) => {
    if (cache.has(cp)) return cache.get(cp);
    let gid = ttf.glyph(cp);
    const hit = gid !== 0;
    if (!hit) gid = 0;
    const loops = !hit ? [] : cff ? ttf.contours(gid, tol) : glyphContours(ttf, gid).map((c) => flatten(c.pts, tol)).filter((l) => l.length >= 3);
    const r = { loops, advance: ttf.advance(gid), has: hit };
    cache.set(cp, r);
    return r;
  };
  let cap = 0;
  for (const l of outline(0x48).loops) for (const [, y] of l) cap = Math.max(cap, y);   // the height of "H"
  if (!(cap > 0)) cap = upm * 0.7;
  const pairs = readKernPairs(ttf);
  const kern = (a, b) => (pairs.size ? pairs.get(ttf.glyph(a) * 65536 + ttf.glyph(b)) || 0 : 0);   // 0.14 MW.550: font units to add between two letters
  let wide = 0;
  for (let c = 0x30; c <= 0x39; c++) wide = Math.max(wide, outline(c).advance);
  return { overlaps, cff, unitsPerEm: upm, capHeight: cap, outline, has: (cp) => ttf.glyph(cp) !== 0, kern, kernPairs: pairs.size, digitWidth: wide };
}

/** The kerning pairs of a font's 'kern' table (format 0, horizontal; read here from the OpenType spec): Map(left gid * 65536 + right gid → font units). */
function readKernPairs(ttf) {
  const map = new Map(), raw = ttf.table('kern');
  if (!raw || raw.length < 4) return map;
  const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (v.getUint16(0) !== 0) return map;   // version 0 (the Windows layout) only; anything else: no pairs, letters keep their plain advances
  let at = 4;
  for (let n = v.getUint16(2); n > 0 && at + 14 <= raw.length; n--) {
    const len = v.getUint16(at + 2), cov = v.getUint16(at + 4), np = v.getUint16(at + 6);
    if ((cov >> 8) === 0 && (cov & 1) && !(cov & 4)) {   // format 0, horizontal, not "cross-stream"
      for (let i = 0, p = at + 14; i < np && p + 6 <= raw.length; i++, p += 6) {
        const key = v.getUint16(p) * 65536 + v.getUint16(p + 2), val = v.getInt16(p + 4);
        map.set(key, (cov & 8) ? val : (map.get(key) || 0) + val);   // bit 3: override; else the values add up
      }
    }
    if (len < 14) break;
    at += len;
  }
  return map;
}

const loaded = new Map();
/** Load a family/style from the vendored folder (browser; cached). Rejects with a plain message when the file cannot be read. */
export function loadFont(family, bold = false, italic = false, base = BUNDLED[family].base) {
  const key = `${family}|${!!bold}|${!!italic}`;
  if (!loaded.has(key)) {
    loaded.set(key, (async () => {
      const res = await fetch(base + fontFile(family, bold, italic));
      if (!res.ok) throw new Error(tr('model.sketch.text.font_failed', { file: fontFile(family, bold, italic) }));
      return parseFont(new Uint8Array(await res.arrayBuffer()), { overlaps: base !== FONT_BASE });
    })().catch((e) => { loaded.delete(key); throw e; }));
  }
  return loaded.get(key);
}
/** The font if it is already loaded (never waits), else null. */
export const fontIfLoaded = (family, bold, italic, local, file) => (family === SINGLE_LINE && !local && !file ? STROKE_FONT : file ? fileParsed.get(file) : local ? localParsed.get(`${local}|${!!bold}|${!!italic}`) : cachedFonts.get(`${family}|${!!bold}|${!!italic}`)) || null;
const cachedFonts = new Map();
export async function ensureFont(family, bold, italic, base) { const f = await loadFont(family, bold, italic, base); cachedFonts.set(`${family}|${!!bold}|${!!italic}`, f); return f; }

// ---------------------------------------------------------------- layout

const r4 = (v) => Math.round(v * 1e4) / 1e4;

/**
 * The outlines of `text` at `size` (the height of a capital, mm), as flat loops in the text's own frame: the first line's
 * baseline starts at (0, 0) (left), is centred on x = 0 (center) or ends there (right); further lines go down by 1.2 em.
 * Characters the font lacks are skipped (a space's width is kept); tabs are four spaces.
 */
export function layoutText(font, { text, size, align = 'left', kern = false, tracking = 0, tabular = false }, glyphs = null) {
  if (font.stroke) return layoutStrokes({ text, size, align, tracking }, glyphs);   // 0.16 MW.1777: open strokes, not outlines
  // glyphs (0.16 MW.1275, text along a curve): filled with [x0, x1, loops, line] per character, in the frame of the loops returned
  const k = size / font.capHeight, lines = String(text).replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  const out = [];
  const cps = (s) => [...s].map((ch) => ch.codePointAt(0));
  const track = (tracking || 0) / 100 * font.capHeight;   // 0.14 MW.550: font units between letters (percent of the size, which is the capital's height)
  const wide = tabular && font.digitWidth > 0 ? font.digitWidth : 0;
  lines.forEach((line, li) => {
    let pen = 0, prev = null, prevLoops = null;
    const placed = [], cells = [];
    for (const cp of cps(line)) {
      const g = font.outline(cp);
      let adv = g.has || cp === 0x20 ? g.advance : font.outline(0x20).advance;
      let inset = 0;
      if (wide && cp >= 0x30 && cp <= 0x39) { inset = (wide - adv) / 2; adv = wide; }   // equal-width figures: every digit takes the widest cell, centered in it
      if (prev !== null) {
        pen += track;
        if (kern && font.kern && !(wide && cp >= 0x30 && cp <= 0x39 && prev >= 0x30 && prev <= 0x39)) pen += font.kern(prev, cp);   // pairs of figures stay equal
      }
      const mine = g.loops.map((loop) => loop.map(([x, y]) => [pen + inset + x, y]));
      if (tracking < 0 && prevLoops && crosses(prevLoops, mine)) throw new Error(tr('model.sketch.text.cross'));
      for (const loop of mine) placed.push(loop);
      cells.push([pen, pen + adv, mine]);
      prevLoops = mine.length ? mine : prevLoops;
      pen += adv;
      prev = cp;
    }
    const w = pen, shift = align === 'center' ? -w / 2 : align === 'right' ? -w : 0, dy = -li * font.unitsPerEm * 1.2;
    // TrueType draws outer outlines clockwise: reversed, outers run counter-clockwise and holes clockwise
    const finish = (set) => {
      let mm = set.map((loop) => loop.map(([x, y]) => [(x + shift) * k, (y + dy) * k]).reverse());
      if (font.overlaps) mm = merge(mm);   // MW.655: the newer and the computer's fonts may overlap; the Liberation three never changed
      for (const loop of mm) {
        let pts = loop.map(([x, y]) => [r4(x), r4(y)]);
        pts = pts.filter((q, i) => { const p = pts[(i + pts.length - 1) % pts.length]; return q[0] !== p[0] || q[1] !== p[1]; });
        if (pts.length < 3) continue;
        if (font.overlaps && Math.abs(shoelace(pts)) < 1e-6 * size * size) continue;   // a sliver where two strokes meet (under 0.0001 mm2 at 10 mm)
        out.push(pts.flatMap(([x, y]) => [x, y]));
      }
    };
    if (!glyphs) finish(placed);
    else for (const [x0, x1, mine] of cells) {   // letter by letter, so each can be turned on its own
      const before = out.length;
      finish(mine);
      glyphs.push([r4((x0 + shift) * k), r4((x1 + shift) * k), out.length - before, li]);
    }
  });
  return out;
}

const shoelace = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };

/** Do the outlines of two neighbouring letters cross (an edge of one cuts an edge of the other)? Touching bounding boxes alone are not a crossing. */
function crosses(A, B) {
  const box = (l) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of l) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
  const ccw = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (const la of A) {
    const ba = box(la);
    for (const lb of B) {
      const bb = box(lb);
      if (ba[2] <= bb[0] || bb[2] <= ba[0] || ba[3] <= bb[1] || bb[3] <= ba[1]) continue;
      for (let i = 0; i < la.length; i++) {
        const p1 = la[i], p2 = la[(i + 1) % la.length];
        for (let j = 0; j < lb.length; j++) {
          const q1 = lb[j], q2 = lb[(j + 1) % lb.length];
          if (ccw(p1, p2, q1) * ccw(p1, p2, q2) < 0 && ccw(q1, q2, p1) * ccw(q1, q2, p2) < 0) return true;
        }
      }
    }
  }
  return false;
}

// ---------------------------------------------------------------- records

export const TEXT_DEFAULTS = { text: 'Text', font: 'sans', size: 10, x: 0, y: 0, angle: 0, align: 'left', kern: true };   // 0.14 MW.550: new text is kerned; text made before keeps its plain spacing

/** A clean set of text fields from loose input (throws Error with a plain message). */
export function checkFields(f) {
  const bad = (key, o) => new Error(tr(key, o));
  if (typeof f.text !== 'string' || !f.text.trim()) throw bad('model.sketch.text.empty');
  if (f.text.length > MAX_CHARS) throw bad('model.sketch.text.too_long', { n: MAX_CHARS });
  if (!FAMILIES.includes(f.font)) throw bad('model.sketch.text.bad_font');
  if (f.family !== undefined && f.family !== '' && !(typeof f.family === 'string' && cleanFamily(f.family) === f.family)) throw bad('model.sketch.text.bad_font');
  if (f.file !== undefined && f.file !== '' && !FONT_FILE_ID.test(f.file)) throw bad('model.sketch.text.bad_font');
  if (!(typeof f.size === 'number' && f.size > 0 && f.size <= 1e5)) throw bad('model.sketch.text.bad_size');
  if (![f.x, f.y, f.angle].every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9)) throw bad('model.sketch.text.bad_place');
  if (!ALIGNS.includes(f.align)) throw bad('model.sketch.text.bad_align');
  if (f.tracking !== undefined && !(typeof f.tracking === 'number' && f.tracking >= TRACKING_MIN && f.tracking <= TRACKING_MAX)) throw bad('model.sketch.text.bad_tracking', { min: TRACKING_MIN, max: TRACKING_MAX });
  return f;
}

/** Bake the outlines of a record from its own fields (needs the font already loaded: sync, so it runs inside one undo step). */
export function bake(rec, font) {
  if (!bakeLetters(rec, font)) throw new Error(tr('model.sketch.text.no_letters'));
  return rec;
}

/** The record's outlines (and, on a curve, where each letter sits) from its own fields. False, and nothing changed, when there are none. */
export function bakeLetters(rec, font) {
  const glyphs = rec.path ? [] : null;
  const loops = layoutText(font, rec, glyphs);
  if (!loops.length) return false;
  if (font.stroke) {   // 0.16 MW.1777: strokes and no outlines; what an outline font alone can have goes
    rec.strokes = loops; rec.loops = [];
    delete rec.stencil; delete rec.bold; delete rec.italic;
  } else { rec.loops = loops; delete rec.strokes; }
  delete rec.placed;
  if (glyphs) rec.glyphs = glyphs; else delete rec.glyphs;
  return true;
}

/** Add a text to a sketch: { id } of the record. `font` = the parsed font for opts.font / bold / italic. */
export function addText(sk, opts, font) {
  const f = checkFields({ ...TEXT_DEFAULTS, ...opts });
  if ((sk.texts || []).length >= MAX_TEXTS) throw new Error(tr('model.sketch.text.too_many', { n: MAX_TEXTS }));
  const rec = { id: newId(sk, 'text'), text: f.text, font: f.font, ...(f.family ? { family: f.family } : {}), ...(f.file ? { file: f.file, fileName: f.fileName || f.file } : {}), ...(f.bold ? { bold: true } : {}), ...(f.italic ? { italic: true } : {}), size: f.size, x: f.x, y: f.y, angle: f.angle, align: f.align, ...(f.kern ? { kern: true } : {}), ...(f.tracking ? { tracking: f.tracking } : {}), ...(f.tabular ? { tabular: true } : {}), loops: [] };
  bake(rec, font);
  (sk.texts ||= []).push(rec);
  return rec;
}

/** Change a text record. `font` is needed (loaded) when words, family, style, size or alignment change; moving and turning need none. */
/** MW.1118: the letters a text would have after changeText(sk, id, changes, font), made on a COPY: the sketch is not touched.
 *  Returns the copy's record (its loops are the letters). Same function as the edit, so a try and a choice cannot differ. */
export function previewText(sk, id, changes, font) {
  const rec = textById(sk, id);
  if (!rec) throw new Error(tr('model.sketch.text.gone'));
  const copy = JSON.parse(JSON.stringify(rec));
  const next = changeText({ texts: [copy] }, id, changes, font);
  if (next.path) layoutRecord(sk, next);   // 0.16 MW.1275: the try stands on the curve too
  return next;
}

export function changeText(sk, id, changes, font) {
  const rec = textById(sk, id);
  if (!rec) throw new Error(tr('model.sketch.text.gone'));
  const next = { text: rec.text, font: rec.font, family: rec.family || '', file: rec.file || '', fileName: rec.fileName || '', bold: !!rec.bold, italic: !!rec.italic, size: rec.size, x: rec.x, y: rec.y, angle: rec.angle, align: rec.align, kern: !!rec.kern, tracking: rec.tracking || 0, tabular: !!rec.tabular, ...changes };
  if (next.font === SINGLE_LINE && (next.family || next.file)) next.font = 'sans';   // 0.16 MW.1777: the stand-in of an outline font
  if (next.font === SINGLE_LINE) { next.bold = false; next.italic = false; }
  checkFields(next);
  const reshape = ['text', 'font', 'family', 'file', 'bold', 'italic', 'size', 'align', 'kern', 'tracking', 'tabular'].some((k) => next[k] !== (k === 'bold' || k === 'italic' || k === 'kern' || k === 'tabular' ? !!rec[k] : k === 'tracking' ? rec.tracking || 0 : k === 'family' ? rec.family || '' : k === 'file' ? rec.file || '' : rec[k]));
  if (reshape && !font) throw new Error(tr('model.sketch.text.font_wait'));
  const path = 'path' in changes ? changes.path : undefined;   // 0.16 MW.1275: { curve | curves, start, side, across, offset, upright?, fit? } or null (off the curve)
  const clean = path ? readPath(path) : null;   // 0.16 MW.1620
  if (path) {
    if (!clean || !Number.isFinite(path.offset)) throw new Error(tr('model.sketch.text.bad_path'));
    if (!curveSampler(sk, pathIds(clean))) throw new Error(tr('model.sketch.text.path_curve'));
    if (!rec.path && !font) throw new Error(tr('model.sketch.text.font_wait'));
  }
  const toPath = !!path && !rec.path;
  Object.assign(rec, { text: next.text, font: next.font, size: next.size, x: next.x, y: next.y, angle: next.angle, align: next.align });
  delete rec.pathLost;
  if (path !== undefined) delete rec.pathShort;
  if (next.bold) rec.bold = true; else delete rec.bold;
  if (next.italic) rec.italic = true; else delete rec.italic;
  const before = { family: rec.family, file: rec.file, fileName: rec.fileName, kern: rec.kern, tracking: rec.tracking, tabular: rec.tabular, loops: rec.loops, strokes: rec.strokes, stencil: rec.stencil };   // 0.14 MW.550: a refused layout (letters cross) leaves the record as it was
  if (next.family) rec.family = next.family; else delete rec.family;
  if (next.file) { rec.file = next.file; rec.fileName = next.fileName || next.file; } else { delete rec.file; delete rec.fileName; }
  if (next.kern) rec.kern = true; else delete rec.kern;
  if (next.tracking) rec.tracking = next.tracking; else delete rec.tracking;
  if (next.tabular) rec.tabular = true; else delete rec.tabular;
  const oldPath = rec.path;
  if (path) rec.path = clean;
  else if (path === null) dropPath(rec);
  if (reshape || toPath) {
    try { bake(rec, font); } catch (e) { for (const key of ['family', 'file', 'fileName', 'kern', 'tracking', 'tabular']) { if (before[key] === undefined) delete rec[key]; else rec[key] = before[key]; } rec.loops = before.loops; if (before.strokes) rec.strokes = before.strokes; else delete rec.strokes; if (before.stencil) rec.stencil = before.stencil; if (oldPath) rec.path = oldPath; else delete rec.path; throw e; }
  }
  if (rec.font === SINGLE_LINE) delete rec.stencil;
  else if ('stencil' in changes) {   // 0.13 MW.37: { width, count, angle, height? } or null (off); the bridged outlines are worked out from the letters on use
    const k = changes.stencil;
    if (!k) delete rec.stencil;
    else {
      if (!(typeof k.width === 'number' && k.width > 0 && k.width <= 1e5)) throw new Error(tr('model.sketch.text.stencil_width'));
      if (k.height !== undefined && k.height !== null && !(typeof k.height === 'number' && k.height > 0 && k.height <= 1e5)) throw new Error(tr('model.sketch.text.stencil_height'));
      rec.stencil = { width: k.width, count: k.count === 2 ? 2 : 1, angle: Number.isFinite(k.angle) ? k.angle : 0 };
      if (k.height) rec.stencil.height = k.height;
    }
  }
  if (rec.path && sk.entities) layoutRecord(sk, rec);   // 0.16 MW.1275
  return rec;
}
