/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: a file reader; the app words what it returns. */
/**
 * inventor.js — the toleranced dimensions and tolerance frames an Inventor part file (.ipt) draws in its 3D annotations (MW.953).
 * Our own reader, worked out from the bytes of public test parts; what is known and what is not is written down in NOTES.md beside
 * this file.
 *
 *   readInventorPmi(bytes) → Promise<null (not such a file) | { unit, dims, unread, gtol, datums, frames, framesUnread, letters }>
 *       dims = [{ type: 'diameter' | 'radius' | 'angle' | 'size', value, plus?, minus?, upper?, lower? }]  (mm, degrees)
 *       unread = tolerance marks that were found and could not be read; gtol/datums = how many the file's browser names
 *       frames = [{ char (gdt.js CHARACTERISTICS), dia, tol (mm), mod: '' | 'M' | 'L', datums: [{ letter, mod }] }], as drawn;
 *       framesUnread = frames drawn in a form not read; letters = the datum letters, from the browser and from the frames;
 *       flags = how many of the datum flags the browser names had their letter read
 * The file is a compound file; each segment is zlib data after an 18-byte head. Nothing in it is run; sizes are capped.
 */
import { openContainer, inflate } from '../sldprt/container.js';

const MAX_SEGMENT = 64 * 1048576, MAX_DIMS = 2000, MAX_TOKENS = 100000;
const wide = new TextDecoder('utf-16le');
const latin = new TextDecoder('latin1');
/** Every run of plain UTF-16 text in b, at either byte alignment. */
const names = (b) => (latin.decode(b).match(/(?:[ -~]\0){4,}/g) || []).map((s) => s.replace(/\0/g, ''));

/** The length-prefixed text runs of the graphics segment (u32 count, UTF-16): the text the annotations draw, in file order. */
export function textRuns(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), out = [];
  for (let i = 0; i + 6 <= d.length && out.length < MAX_TOKENS;) {
    const n = v.getUint32(i, true);
    if (n > 0 && n < 80 && i + 4 + 2 * n <= d.length) {
      let ok = true;
      for (let k = i + 4; k < i + 4 + 2 * n && ok; k += 2) ok = (d[k + 1] === 0 && ((d[k] >= 32 && d[k] < 127) || d[k] === 0xb1 || d[k] === 0xb0));
      if (ok) { out.push(wide.decode(d.subarray(i + 4, i + 4 + 2 * n))); i += 4 + 2 * n; continue; }
    }
    i++;
  }
  return out;
}

const NUM = /^(\d*\.\d+|\d+)(°?)$/;
const LIMITS = /^(\d*\.\d+|\d+)(°?) - (\d*\.\d+|\d+)°?$/;
const PM = (s) => s === '`' || s === '±';   // the drafting font's plus-or-minus
const num = (s) => { const m = NUM.exec(s?.trim() ?? ''); return m ? Number(m[1]) : null; };
const clean = (v) => Number(v.toFixed(6));

/** The toleranced dimensions of the drawn text → { dims (file units), unread }. 'n' is the diameter sign of the drafting font. */
export function parseRuns(runs) {
  const t = runs.map((s) => s.trim()).filter((s) => s !== '');
  const dims = [];
  let unread = 0;
  const kind = (before, after, angle) => (angle ? 'angle' : before === 'n' || after === 'n' ? 'diameter' : before === 'R' || after === 'R' ? 'radius' : 'size');
  for (let i = 0; i < t.length && dims.length < MAX_DIMS; i++) {
    const lim = LIMITS.exec(t[i]);
    if (lim) {
      const a = Number(lim[1]), b = Number(lim[3]), upper = Math.max(a, b), lower = Math.min(a, b);
      dims.push({ type: kind(t[i - 1], null, lim[2]), value: clean((a + b) / 2), upper, lower });
      for (let skip = 0; skip < 4 && (t[i + 1] === 'n' || num(t[i + 1]) === a || num(t[i + 1]) === b); skip++) i++;   // the stacked form of the same limits
      continue;
    }
    const value = num(t[i]);
    if (value === null) continue;
    const angle = t[i].endsWith('°');
    let j = i + 1, mark = null;
    if (t[j] === 'n' || t[j] === 'R') { mark = t[j]; j++; }
    if (PM(t[j])) {
      const x = num(t[j + 1]);
      if (x === null) { unread++; continue; }
      dims.push({ type: kind(t[i - 1], mark, angle), value, plus: x, minus: -x });
      i = j + 1;
    } else if ((t[j] === '-' || t[j] === '+') && num(t[j + 1]) !== null && num(t[j + 2]) !== null && (t[j + 3] === '+' || t[j + 3] === '-') && t[j] !== t[j + 3]) {
      // drawn as: sign, its amount, the other amount, the other sign
      const x = num(t[j + 1]), y = num(t[j + 2]), minus = t[j] === '-' ? x : y, plus = t[j] === '-' ? y : x;
      dims.push({ type: kind(t[i - 1], mark, angle), value, plus, minus: -minus || 0 });
      i = j + 3;
    }
  }
  return { dims, unread };
}

// The symbol letters of the drafting font: the ones DXF and DWG files write for the same symbols.
const CHAR = { a: 'angularity', b: 'perpendicularity', c: 'flatness', d: 'profileSurface', e: 'circularity', f: 'parallelism', g: 'cylindricity', h: 'circularRunout', i: 'symmetry', j: 'position', k: 'profileLine', r: 'concentricity', t: 'totalRunout', u: 'straightness' };
const MOD = { m: 'M', l: 'L' };
const TEXT_RECORD = 0x12b;

/** The text records of the graphics segment, in file order: { group (the annotation it belongs to), text, x (along the line), font }. */
export function textRecords(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), out = [];
  for (let i = 0; i + 88 <= d.length && out.length < MAX_TOKENS; i++) {
    if (d[i] !== 0x2b || v.getUint32(i, true) !== TEXT_RECORD || v.getUint32(i + 4, true) !== 7) continue;
    const n = v.getUint32(i + 30, true), e = i + 34 + 2 * n;
    if (n < 1 || n > 80 || e + 52 > d.length || v.getUint16(e + 48, true) !== 9) continue;
    let x = 0;
    for (let k = 0; k < 24; k += 8) x += v.getFloat64(e + k, true) * v.getFloat64(e + 24 + k, true);   // the place, along the line's direction
    if (!Number.isFinite(x)) continue;
    out.push({ group: v.getUint32(i + 22, true), text: wide.decode(d.subarray(i + 34, e)), x, font: v.getUint16(e + 50, true) });
    i = e + 51;
  }
  return out;
}

/**
 * The tolerance frames among the text records → { frames (tol in file units), unread }. A frame is one group whose first text is one
 * symbol letter in another font than its value; its cells follow from left to right. Anything else in it, or a second row, and the
 * whole frame is unread: a frame is never read in part.
 */
export function parseFrames(records) {
  const groups = new Map(), frames = [];
  for (const r of records) if (r.text.trim()) { if (!groups.has(r.group)) groups.set(r.group, []); groups.get(r.group).push(r); }
  let unread = 0;
  for (const g of groups.values()) {
    const char = Object.hasOwn(CHAR, g[0].text) ? CHAR[g[0].text] : null, symbols = g[0].font;
    if (!char || !g.some((r) => r.font !== symbols)) {   // no frame, or one with a text before its symbol: that one is not read, but counted
      if (g.some((r, k) => k && Object.hasOwn(CHAR, r.text) && [g[k - 1], g[k + 1]].some((o) => o && o.font !== r.font))) unread++;
      continue;
    }
    const cells = g.map((r) => ({ text: r.text.trim(), symbol: r.font === symbols }));
    let i = 1;
    const symbol = (which) => cells[i]?.symbol && Object.hasOwn(which, cells[i].text) ? which[cells[i++].text] : '';
    const dia = !!symbol({ n: true }), tol = cells[i] && !cells[i].symbol && !cells[i].text.endsWith('°') ? num(cells[i++].text) : null, mod = symbol(MOD), datums = [];
    while (cells[i] && !cells[i].symbol && /^[A-Z]$/.test(cells[i].text) && datums.length < 3) datums.push({ letter: cells[i++].text, mod: symbol(MOD) });
    if (tol === null || !(tol < 1e4) || i < cells.length || g.some((r, k) => k && r.x <= g[k - 1].x) || frames.length >= MAX_DIMS) { unread++; continue; }
    frames.push({ char, dia, tol, mod, datums });
  }
  return { frames, unread };
}

/** The letters of the datum flags the browser names: the text that follows "Datum Identifier 5". */
const flagLetters = (runs) => runs.filter((s, i) => /^[A-Z]$/.test(s) && /^Datum Identifier \d+$/.test(runs[i - 1] ?? ''));

export async function readInventorPmi(bytes) {
  let box;
  try { box = openContainer(bytes); } catch { return null; }
  const segs = new Map();
  for (const name of box.names) {
    if (!name.startsWith('RSeStorage/B')) continue;
    const meta = await box.read('RSeStorage/M' + name.slice('RSeStorage/B'.length));
    const seg = meta && names(meta).map((s) => /(Pm[A-Za-z]+Segment)/.exec(s)?.[1]).find(Boolean);
    if (seg) segs.set(seg, name);
  }
  if (!segs.has('PmGraphicsSegment')) return null;
  const read = async (seg) => {
    if (!segs.has(seg)) return null;
    try { const raw = await box.read(segs.get(seg)); return raw && raw.length > 18 ? await inflate(raw.subarray(18), 'deflate', MAX_SEGMENT) : null; } catch { return null; }
  };
  const [graphics, app, browser] = [await read('PmGraphicsSegment'), await read('PmAppSegment'), await read('PmBrowserSegment')];
  if (!graphics) return { unit: '', dims: [], unread: 1, gtol: 0, datums: 0, frames: [], framesUnread: 0, letters: [], flags: 0 };
  const first = app && names(app).find((s) => /^[0-9.]+ (mm|in)$/.test(s));
  const unit = first?.endsWith(' in') ? 'inch' : first ? 'mm' : '';
  const k = unit === 'inch' ? 25.4 : 1;
  const got = parseRuns(textRuns(graphics));
  const dims = got.dims.map((d) => {
    const u = d.type === 'angle' ? 1 : k, o = { type: d.type, value: clean(d.value * u) };
    for (const key of ['plus', 'minus', 'upper', 'lower']) if (d[key] !== undefined) o[key] = clean(d[key] * u);
    return o;
  });
  const drawn = parseFrames(textRecords(graphics)), frames = drawn.frames.map((f) => ({ ...f, tol: clean(f.tol * k) }));
  const flags = browser ? flagLetters(textRuns(browser)) : [];
  const letters = [...new Set([...flags, ...frames.flatMap((f) => f.datums.map((x) => x.letter))])].sort();
  const listed = browser ? names(browser) : [];
  const count = (re) => new Set(listed.filter((s) => re.test(s))).size;
  return { unit, dims, unread: got.unread, gtol: count(/^Feature Control Frame \d+$/), datums: count(/^Datum Identifier \d+$/), frames, framesUnread: drawn.unread, letters, flags: flags.length };
}
