/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-text.js — text in a sketch (0.13 MW.7; DOM-free, no font code: workers and Node read it).
 *
 * A sketch keeps its text records beside its geometry:
 *   sk.texts = [{ id, text, font: one of FAMILIES, family?, bold?, italic?, size, x, y, angle, align: 'left' | 'center' | 'right',
 *                 loops: [[x0, y0, x1, y1, …] …] }]
 *   font   a font that comes with the app. family? (0.15 MW.655): the name of a font on the computer the letters were set in; `font` is
 *          then the bundled one used when the letters are set again where that font is not (text-font.js resolveText).
 *   size   the height of a capital letter, in mm
 *   x, y   the anchor: where the first line's baseline starts (left), or its middle (center) or end (right)
 *   angle  degrees, counter-clockwise about the anchor
 *   loops  the letters' outlines as closed polylines, in the text's own frame (anchor at 0, 0; angle 0; alignment applied).
 *          They are baked when the text is made or its words, font, style, size or alignment change (text-font.js layoutText),
 *          so the profile, the kernels, the workers and the Node tests need no font file: moving or turning a text only
 *          changes x, y, angle. Outer outlines run counter-clockwise, holes (the inside of an o, a, e …) clockwise.
 *
 *   file? + fileName? (0.15 MW.708): the letters were set in a font file picked from disk; the part keeps its bytes (part.fontFiles,
 *          text-font-file.js). `font` is again the bundled stand-in. Twelve more bundled keys came with it; either says part version 80.
 *
 * kern? true, tracking? percent of size (-20 to 200), tabular? true (0.14 MW.550): pairs of letters set as the font means them (its kerning
 *          table), an amount between all letters, every digit as wide as the widest. Absent = off / 0: text made before keeps its spacing.
 *          They are baked into `loops` with the rest; a file that carries any of them says part version 44.
 *
 * stencil?  { width, count: 1 | 2, angle, height? } (0.13 MW.37, sketch-text-stencil.js): bridges across the letters' insides; textLoops()
 *          and allTextLoops() then hand out the bridged outlines, so every user of the letters follows. Absent = off. `loops` stay the
 *          plain letters; the bridged set is worked out from them (cached by record) whenever the words or the stencil change.
 *
 * color? '#rrggbb' (0.16 MW.1555): this text's own color on screen; absent = the sketch's. A bad value is dropped on reading. No export
 *          carries it, and the part version does not change (an older reader opens the part without it).
 *
 * path?  (0.16 MW.1275, sketch-text-path.js): the letters run along a curve of the sketch; `glyphs` says where each letter sits and
 *          `placed` holds them as they stand on the curve (sketch coordinates), which textLoops() then hands out.
 *          0.16 MW.1620: `curves: [ids]` (a chain, in order) in place of `curve`; `upright: true`; `fit: true` (shrink to the path).
 *
 * Single line (0.16 MW.1777): font 'single' sets the words in the app's own stroke letters (strokefont.js). Such a record has
 *   strokes [[x0, y0, x1, y1, …] …]   open polylines (two points or more) in the text's own frame, and `loops: []`: it has no area,
 *          so it never joins a profile; textStrokeLines() hands them out placed. Bold, italic, stencil and computer fonts do not apply.
 *
 * `profile()` (sketch.js) and `profileCurves()` (brep.js) add these loops to the sketch's own, so Extrude, Cut and Revolve
 * use the letters like any closed profile (even-odd: a hole is a loop inside a loop).
 */
import { t as tr } from './i18n.js';
import { stencilLoops } from './sketch-text-stencil.js';   // 0.13 MW.37
import { FONT_FILE_ID } from './text-font-file.js';   // 0.15 MW.708
import { readColor } from './sketch-color.js';   // 0.16 MW.1555

const FIRST_FAMILIES = ['sans', 'serif', 'mono'];   // every PartCraft with sketch text has these
const MORE_FAMILIES = ['rounded', 'condensed', 'stencil', 'script'];   // 0.15 MW.655: four more came with the app
const NEWEST_FAMILIES = ['humanist', 'geometric', 'book', 'print', 'slab', 'poster', 'tall', 'retro', 'hand', 'marker', 'joined', 'formal'];   // 0.15 MW.708
export const SINGLE_LINE = 'single';   // 0.16 MW.1777: our own one-stroke letters
export const FAMILIES = [...FIRST_FAMILIES, ...MORE_FAMILIES, ...NEWEST_FAMILIES, SINGLE_LINE];
export const isStrokeText = (rec) => rec?.font === SINGLE_LINE;
export const FAMILY_MAX = 80;   // a computer font's family name
export const cleanFamily = (v) => String(v ?? '').replace(/[\u0000-\u001f"{}\\;|]/g, '').trim().slice(0, FAMILY_MAX);
export const ALIGNS = ['left', 'center', 'right'];
export const PATH_STARTS = ['start', 'middle', 'end'];   // 0.16 MW.1275
export const PATH_ACROSS = ['above', 'center', 'below'];
export const TRACKING_MIN = -20, TRACKING_MAX = 200;   // 0.14 MW.550: letter spacing, percent of the size
export const MAX_TEXTS = 200, MAX_CHARS = 2000, MAX_POINTS = 400000;

const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;

const stencilCache = new WeakMap();

/** The record's outlines in its own frame, flat: the bridged set when `stencil` is on (result { loops, bars, bridged, skipped, reasons }). */
export function stencilOf(rec) {
  const st = rec.stencil;
  if (!st) return null;
  const key = `${st.width}|${st.count}|${st.angle}`, hit = stencilCache.get(rec);
  if (hit && hit.loops === rec.loops && hit.key === key) return hit.res;
  const res = stencilLoops(rec.loops || [], st);
  stencilCache.set(rec, { loops: rec.loops, key, res });
  return res;
}

/** The loops of a text record placed in the sketch: [[[x, y] …] …] (angle then position applied; bridged when stencil is on). */
export function textLoops(rec) {
  if (isStrokeText(rec)) return [];   // 0.16 MW.1777: no area
  if (rec.path && rec.placed) return rec.placed.map((flat) => { const out = []; for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; });   // 0.16 MW.1275: along a curve
  const a = (rec.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const sr = stencilOf(rec);
  return (sr ? sr.loops : rec.loops || []).map((flat) => {
    const out = [];
    for (let i = 0; i + 1 < flat.length; i += 2) out.push([rec.x + flat[i] * c - flat[i + 1] * s, rec.y + flat[i] * s + flat[i + 1] * c]);
    return out;
  });
}

/** 0.16 MW.1777: the strokes of a single-line text placed in the sketch: [[[x, y] …] …] (open; empty for an outline font). */
export function textStrokeLines(rec) {
  if (!isStrokeText(rec)) return [];
  const pairs = (flat, map) => { const out = []; for (let i = 0; i + 1 < flat.length; i += 2) out.push(map(flat[i], flat[i + 1])); return out; };
  if (rec.path && rec.placed) return rec.placed.map((flat) => pairs(flat, (x, y) => [x, y]));
  const a = (rec.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return (rec.strokes || []).map((flat) => pairs(flat, (x, y) => [rec.x + x * c - y * s, rec.y + x * s + y * c]));
}

/** Every single-line stroke of a sketch: [{ id, n, line: [[x, y] …] }]. */
export function allTextStrokes(sk) {
  const out = [];
  for (const rec of sk.texts || []) textStrokeLines(rec).forEach((line, i) => out.push({ id: rec.id, n: i, line }));
  return out;
}

/** Bounding box { x0, y0, x1, y1 } of a record as placed, or null when it has no outlines. */
export function textBox(rec) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of [...textLoops(rec), ...textStrokeLines(rec)]) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return x0 <= x1 ? { x0, y0, x1, y1 } : null;
}

/** Is the sketch point p on a text's letters (inside an outline, even-odd) or within `tol` of its outlines? */
export function textHit(rec, p, tol = 0) {
  const loops = textLoops(rec);
  let inside = false, best = Infinity;
  for (const loop of loops) {
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const a = loop[i], b = loop[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
      if (tol > 0) {
        const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
        const u = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
        best = Math.min(best, Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy));
      }
    }
  }
  for (const line of textStrokeLines(rec)) for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const u = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy));
  }
  return inside || best <= tol;
}

export const textById = (sk, id) => (sk.texts || []).find((x) => x.id === id) || null;

/** Remove text records by id (the rest of the sketch is untouched). Returns how many went. */
export function removeTexts(sk, ids) {
  if (!sk.texts) return 0;
  const gone = new Set(ids), n = sk.texts.length;
  sk.texts = sk.texts.filter((x) => !gone.has(x.id));
  if (!sk.texts.length) delete sk.texts;
  return n - (sk.texts ? sk.texts.length : 0);
}

/** 0.16 MW.1555: give (or, with null, take away) the color of the texts `ids`. → how many changed; with `dry` nothing is changed. */
export function setTextColor(sk, ids, color, dry = false) {
  const c = color === null ? null : readColor(color);
  if (color !== null && !c) return 0;
  let n = 0;
  for (const r of sk.texts || []) {
    if (!ids.includes(r.id) || (r.color || null) === c) continue;
    n++;
    if (dry) continue;
    if (c) r.color = c; else delete r.color;
  }
  return n;
}

export const MAX_PATH_CURVES = 200;   // 0.16 MW.1620

/** A clean copy of a `path` value, or null when it is damaged. One curve is `curve`, a chain `curves`; upright and fit only when on. */
export function readPath(p) {
  const id = (v) => typeof v === 'string' && !!v && v.length <= 40;
  if (!p || typeof p !== 'object' || !PATH_STARTS.includes(p.start) || ![1, -1].includes(p.side) || !PATH_ACROSS.includes(p.across) || !num(p.offset ?? 0)) return null;
  if ((p.upright !== undefined && typeof p.upright !== 'boolean') || (p.fit !== undefined && typeof p.fit !== 'boolean')) return null;
  let where;
  if (p.curves !== undefined) {
    const c = p.curves;
    if (p.curve !== undefined || !Array.isArray(c) || c.length < 1 || c.length > MAX_PATH_CURVES || !c.every(id) || new Set(c).size !== c.length) return null;
    where = c.length === 1 ? { curve: c[0] } : { curves: c.slice() };
  } else {
    if (!id(p.curve)) return null;
    where = { curve: p.curve };
  }
  return { ...where, start: p.start, side: p.side, across: p.across, offset: p.offset || 0, ...(p.upright ? { upright: true } : {}), ...(p.fit ? { fit: true } : {}) };
}

const isStrokeFlat = (l) => Array.isArray(l) && l.length % 2 === 0 && l.length >= 4 && l.length <= 200000 && l.every(num);

/** One untrusted record → a clean copy, or throws Error with a plain message. */
function readOne(r, take) {
  const bad = (key) => new Error(tr(key));
  if (!r || typeof r !== 'object') throw bad('model.sketch.text.bad');
  if (typeof r.text !== 'string' || r.text.length > MAX_CHARS) throw bad('model.sketch.text.bad_words');
  if (!FAMILIES.includes(r.font)) throw bad('model.sketch.text.bad_font');
  const single = r.font === SINGLE_LINE;
  if (single && (r.family !== undefined || r.file !== undefined || r.bold || r.italic || r.stencil !== undefined)) throw bad('model.sketch.text.bad_font');
  if (!num(r.size) || !(r.size > 0)) throw bad('model.sketch.text.bad_size');
  if (!num(r.x) || !num(r.y) || !num(r.angle ?? 0)) throw bad('model.sketch.text.bad_place');
  if (!ALIGNS.includes(r.align)) throw bad('model.sketch.text.bad_align');
  const out = { id: take(r.id), text: r.text, font: r.font };
  if (r.family !== undefined) {   // 0.15 MW.655
    if (typeof r.family !== 'string' || !r.family || cleanFamily(r.family) !== r.family) throw bad('model.sketch.text.bad_font');
    out.family = r.family;
  }
  if (r.file !== undefined) {   // 0.15 MW.708
    if (typeof r.file !== 'string' || !FONT_FILE_ID.test(r.file) || typeof r.fileName !== 'string' || !r.fileName || r.fileName.length > 120) throw bad('model.sketch.text.bad_font');
    out.file = r.file; out.fileName = r.fileName;
  }
  if (r.bold === true) out.bold = true;
  if (r.italic === true) out.italic = true;
  if (r.kern !== undefined && typeof r.kern !== 'boolean') throw bad('model.sketch.text.bad');
  if (r.tabular !== undefined && typeof r.tabular !== 'boolean') throw bad('model.sketch.text.bad');
  if (r.tracking !== undefined && !(num(r.tracking) && r.tracking >= TRACKING_MIN && r.tracking <= TRACKING_MAX)) throw bad('model.sketch.text.bad');
  if (r.kern) out.kern = true;
  if (r.tracking) out.tracking = r.tracking;
  if (r.tabular) out.tabular = true;
  out.size = r.size; out.x = r.x; out.y = r.y; out.angle = r.angle || 0; out.align = r.align;
  { const c = readColor(r.color); if (c) out.color = c; }   // 0.16 MW.1555
  if (r.stencil !== undefined) {
    const k = r.stencil;
    if (!k || typeof k !== 'object' || !num(k.width) || !(k.width > 0) || ![1, 2].includes(k.count ?? 1) || !num(k.angle ?? 0) || (k.height !== undefined && !(num(k.height) && k.height > 0))) throw bad('model.sketch.text.bad_stencil');
    out.stencil = { width: k.width, count: k.count ?? 1, angle: k.angle ?? 0 };
    if (k.height !== undefined) out.stencil.height = k.height;
  }
  if (!Array.isArray(r.loops) || r.loops.length > 20000 || (single && r.loops.length)) throw bad('model.sketch.text.bad_outlines');
  if (single) {   // 0.16 MW.1777: open polylines, two points or more
    if (!Array.isArray(r.strokes) || r.strokes.length > 20000 || !r.strokes.every(isStrokeFlat)) throw bad('model.sketch.text.bad_outlines');
    out.strokes = r.strokes.map((l) => l.slice());
  }
  out.loops = r.loops.map((l) => {
    if (!Array.isArray(l) || l.length % 2 || l.length < 6 || l.length > 200000 || !l.every(num)) throw bad('model.sketch.text.bad_outlines');
    return l.slice();
  });
  if (r.path !== undefined) {   // 0.16 MW.1275
    const p = r.path, flatList = single ? isStrokeFlat : (l) => Array.isArray(l) && l.length % 2 === 0 && l.length >= 6 && l.length <= 200000 && l.every(num);
    const clean = readPath(p);
    if (!clean) throw bad('model.sketch.text.bad_path');
    out.path = clean;
    if (r.glyphs !== undefined) {
      if (!Array.isArray(r.glyphs) || r.glyphs.length > MAX_CHARS * 4 || !r.glyphs.every((g) => Array.isArray(g) && g.length === 4 && g.every(num) && Number.isInteger(g[2]) && g[2] >= 0)) throw bad('model.sketch.text.bad_outlines');
      out.glyphs = r.glyphs.map((g) => g.slice());
    }
    if (r.placed !== undefined) {
      if (!Array.isArray(r.placed) || r.placed.length > 20000 || !r.placed.every(flatList)) throw bad('model.sketch.text.bad_outlines');
      out.placed = r.placed.map((l) => l.slice());
    }
  }
  return out;
}

/** The texts of untrusted sketch JSON → clean records (set on `sk`), or throws. `take(id)` claims the id in the sketch's id space. */
export function readTexts(sk, raw, take) {
  if (raw === undefined) return;
  if (!Array.isArray(raw) || raw.length > MAX_TEXTS) throw new Error(tr('model.sketch.text.bad'));
  const out = raw.map((r) => readOne(r, take));
  if (out.reduce((n, r) => n + [...r.loops, ...(r.strokes || []), ...(r.placed || [])].reduce((m, l) => m + l.length / 2, 0), 0) > 2 * MAX_POINTS) throw new Error(tr('model.sketch.text.too_big'));
  if (out.length) sk.texts = out;
}

/** The loops of every text of a sketch, as profile() wants them: [{ id, loop: [[x, y] …] }]. */
export function allTextLoops(sk) {
  const out = [];
  for (const rec of sk.texts || []) textLoops(rec).forEach((loop, i) => out.push({ id: rec.id, n: i, loop }));
  return out;
}

/** 0.14 MW.550: does a sketch text carry kerning, letter spacing or equal-width figures? An older PartCraft would draw the baked letters
 *  but edit them with its own plain spacing, so such a file says version 44 and it refuses by version. */
export const usesTextSpacing = (part) => allRecords(part).some((r) => r.kern || r.tracking || r.tabular);
/** Every text record of the part: the sketches' own and those kept in sketch blocks (0.15 MW.713). */
export const allRecords = (part) => [...part.features.flatMap((f) => (f.type === 'sketch' && f.sketch?.texts) || []), ...(part.sketchBlocks || []).flatMap((d) => d.texts || [])];

/** 0.16 MW.1777: a single-line text. An older PartCraft knows neither the font nor the strokes, so such a file says a newer version. */
export const usesTextStrokes = (part) => allRecords(part).some(isStrokeText);

/** 0.16 MW.1275: does a text run along a curve? An older PartCraft would draw it straight, so such a file says a newer part version. */
export const usesTextPath = (part) => allRecords(part).some((r) => r.path);
/** 0.16 MW.1620: a path of several curves, upright letters or shrink to fit: an older PartCraft would refuse or drop them. */
export const usesTextPath2 = (part) => allRecords(part).some((r) => r.path && (r.path.curves || r.path.upright || r.path.fit));

/** 0.15 MW.655: the sketch texts set in a computer font or in one of the four newer bundled fonts. An older PartCraft knows neither the
 *  name nor the key, so such a file says part version 62 and it refuses by version. */
export const usesTextFonts = (part) => allRecords(part).some((r) => r.family || !FIRST_FAMILIES.includes(r.font));
/** 0.15 MW.708: a text set in a font file the part keeps, or in one of the twelve newest bundled fonts. An older PartCraft would drop the
 *  file or not know the key, so such a file says part version 80 and it refuses by version. */
export const usesTextFiles = (part) => allRecords(part).some((r) => r.file || NEWEST_FAMILIES.includes(r.font));
/** The computer fonts a part's texts were set in: each name once, with the bundled font that stands in for it. */
export function partFontFamilies(part) {
  const seen = new Map();
  for (const r of allRecords(part)) if (r.family && !seen.has(r.family)) seen.set(r.family, r.font);
  return [...seen].map(([family, font]) => ({ family, font }));
}
