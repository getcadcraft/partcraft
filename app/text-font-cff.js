/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — font table names and reason codes for developers; text-font.js turns the codes into words a person reads. */
/**
 * text-font-cff.js — letter outlines of an OpenType font with PostScript (CFF) outlines (0.15 MW.708; DOM-free, no library).
 * Our own reader, written from the published specifications: the OpenType 'sfnt' tables, Adobe Technical Note 5176 (the Compact Font
 * Format) and 5177 (the Type 2 charstring format). Name-keyed and CID-keyed fonts, local and global subroutines, hint masks, the flex
 * operators, the arithmetic operators and the old accented-character form of endchar.
 *
 *   sfntTables(bytes)  → Map(tag → { off, len }); throws { code: 'kind' } for anything that is not one TrueType or OpenType font
 *   readCff(bytes)     → { unitsPerEm, glyph(cp) → gid | 0, advance(gid), table(tag), contours(gid, tol) → [[[x, y] …] …] }
 *
 * `contours` gives closed polylines in font units, y up, curves flattened to `tol`, wound the TrueType way (PostScript draws the other
 * way round, so they are reversed here): text-font.js then treats both kinds of font alike.
 * A font file comes from anywhere, so every read is checked and each glyph has a ceiling on work and points.
 */

const MAX_DEPTH = 10, MAX_STEPS = 200000, MAX_GLYPH_POINTS = 40000, MAX_STACK = 513;

const fail = (code, what) => Object.assign(new Error(what || code), { code });
const damaged = (what) => fail('damaged', what);

export function sfntTables(b) {
  if (b.length < 12) throw fail('kind');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ver = v.getUint32(0);
  if (ver !== 0x00010000 && ver !== 0x74727565 && ver !== 0x4f54544f) throw fail('kind');   // TrueType, 'true', 'OTTO' (collections and web fonts are not read)
  const n = v.getUint16(4), tables = new Map();
  if (12 + 16 * n > b.length) throw damaged('table directory');
  for (let i = 0; i < n; i++) {
    const at = 12 + 16 * i, tag = String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
    const off = v.getUint32(at + 8), len = v.getUint32(at + 12);
    if (off + len > b.length) throw damaged('table ' + tag);
    tables.set(tag, { off, len });
  }
  return tables;
}

/** cmap: the full-range Unicode subtable (format 12), else the BMP one (format 4). → Map(code point → glyph id) */
function readCmap(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), subs = [];
  for (let i = 0, n = v.getUint16(2); i < n; i++) {
    const p = v.getUint16(4 + 8 * i), e = v.getUint16(6 + 8 * i), off = v.getUint32(8 + 8 * i);
    subs.push({ p, e, off, fmt: v.getUint16(off) });
  }
  const rank = (s) => (s.fmt === 12 && (s.p === 3 || s.p === 0) ? 0 : s.fmt === 4 && s.p === 3 && s.e === 1 ? 1 : s.fmt === 4 && s.p === 0 ? 2 : 9);
  const s = subs.filter((x) => rank(x) < 9).sort((a, c) => rank(a) - rank(c))[0];
  if (!s) throw damaged('no Unicode cmap');
  const map = new Map();
  if (s.fmt === 12) {
    let total = 0;
    for (let i = 0, n = v.getUint32(s.off + 12); i < n; i++) {
      const g = s.off + 16 + 12 * i, a = v.getUint32(g), z = v.getUint32(g + 4), gid = v.getUint32(g + 8);
      for (let c = a; c <= z && c <= 0x10ffff; c++) { map.set(c, gid + (c - a)); if (++total > 0x110000) throw damaged('cmap'); }
    }
    return map;
  }
  const segX2 = v.getUint16(s.off + 6), ends = s.off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
  let total = 0;
  for (let k = 0; k < segX2 / 2; k++) {
    const end = v.getUint16(ends + 2 * k), start = v.getUint16(starts + 2 * k), delta = v.getInt16(deltas + 2 * k), ro = v.getUint16(ranges + 2 * k);
    for (let c = start; c <= end && c !== 0xffff; c++) {
      if (++total > 0x20000) throw damaged('cmap');
      let gid;
      if (!ro) gid = (c + delta) & 0xffff;
      else { const gi = v.getUint16(ranges + 2 * k + ro + 2 * (c - start)); gid = gi ? (gi + delta) & 0xffff : 0; }
      if (gid) map.set(c, gid);
    }
  }
  return map;
}

// ---------------------------------------------------------------- CFF containers

/** An INDEX at `at`: { items: [Uint8Array …], end }. */
function readIndex(b, at) {
  if (at + 2 > b.length) throw damaged('index');
  const count = (b[at] << 8) | b[at + 1];
  if (!count) return { items: [], end: at + 2 };
  const size = b[at + 2];
  if (size < 1 || size > 4 || at + 3 + (count + 1) * size > b.length) throw damaged('index');
  const offset = (i) => { let n = 0; for (let k = 0; k < size; k++) n = n * 256 + b[at + 3 + i * size + k]; return n; };
  const base = at + 3 + (count + 1) * size - 1, items = [];
  for (let i = 0; i < count; i++) {
    const a = base + offset(i), z = base + offset(i + 1);
    if (z < a || z > b.length) throw damaged('index data');
    items.push(b.subarray(a, z));
  }
  return { items, end: base + offset(count) };
}

/** A DICT → Map(operator → [numbers]); two-byte operators are 1200 + the second byte. */
function readDict(d) {
  const out = new Map();
  let args = [];
  for (let p = 0; p < d.length;) {
    const c = d[p++];
    if (c <= 21) { const op = c === 12 ? 1200 + d[p++] : c; out.set(op, args); args = []; }
    else if (c === 28) { args.push(((d[p] << 24) | (d[p + 1] << 16)) >> 16); p += 2; }
    else if (c === 29) { args.push((d[p] << 24) | (d[p + 1] << 16) | (d[p + 2] << 8) | d[p + 3]); p += 4; }
    else if (c === 30) {   // a real number, two nibbles per byte
      let s = '';
      for (let done = false; !done && p < d.length;) {
        const byte = d[p++];
        for (const n of [byte >> 4, byte & 15]) {
          if (n === 15) { done = true; break; }
          s += n <= 9 ? String(n) : n === 10 ? '.' : n === 11 ? 'E' : n === 12 ? 'E-' : n === 14 ? '-' : '';
        }
      }
      args.push(Number(s));
    } else if (c >= 32 && c <= 246) args.push(c - 139);
    else if (c >= 247 && c <= 250) args.push((c - 247) * 256 + d[p++] + 108);
    else if (c >= 251 && c <= 254) args.push(-(c - 251) * 256 - d[p++] - 108);
    else throw damaged('dict');
    if (args.length > 48) throw damaged('dict');
  }
  return out;
}

/** The private DICT named by a font's [size, offset] pair: its local subroutines. */
function localSubrs(cff, pair) {
  if (!pair) return [];
  const [size, off] = pair;
  if (off < 0 || size < 0 || off + size > cff.length) throw damaged('private dict');
  const d = readDict(cff.subarray(off, off + size)), at = d.get(19)?.[0];
  return at === undefined ? [] : readIndex(cff, off + at).items;
}

const IDENTITY = [1, 0, 0, 1, 0, 0];
const times = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];

/** Standard Encoding → string ids, for the accented-character form of endchar (CFF appendices B and C). */
function standardSid(code) {
  if (code >= 32 && code <= 126) return code - 31;
  const high = [161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 177, 178, 179, 180, 182, 183, 184, 185, 186, 187, 188, 189, 191,
    193, 194, 195, 196, 197, 198, 199, 200, 202, 203, 205, 206, 207, 208, 225, 227, 232, 233, 234, 235, 241, 245, 248, 249, 250, 251];
  const i = high.indexOf(code);
  return i < 0 ? 0 : 96 + i;
}

/** The charset: Map(string id → glyph id). Predefined charsets (offsets 0 to 2) list the ids in order. */
function readCharset(cff, at, nGlyphs) {
  const map = new Map([[0, 0]]);
  if (at <= 2) { for (let g = 1; g < nGlyphs; g++) map.set(g, g); return map; }
  const fmt = cff[at];
  let p = at + 1, g = 1;
  const u16 = () => { const v = (cff[p] << 8) | cff[p + 1]; p += 2; return v; };
  while (g < nGlyphs && p < cff.length) {
    const first = u16();
    const left = fmt === 0 ? 0 : fmt === 1 ? cff[p++] : u16();
    for (let k = 0; k <= left && g < nGlyphs; k++) map.set(first + k, g++);
  }
  return map;
}

/** CID-keyed fonts: which font dictionary each glyph uses. */
function readFdSelect(cff, at, nGlyphs) {
  const out = new Uint8Array(nGlyphs);
  if (cff[at] === 0) { for (let g = 0; g < nGlyphs; g++) out[g] = cff[at + 1 + g]; return out; }
  if (cff[at] !== 3) throw damaged('FDSelect');
  const u16 = (o) => (cff[o] << 8) | cff[o + 1];
  for (let i = 0, n = u16(at + 1); i < n; i++) {
    const r = at + 3 + 3 * i;
    out.fill(cff[r + 2], Math.min(u16(r), nGlyphs), Math.min(u16(r + 3), nGlyphs));
  }
  return out;
}

// ---------------------------------------------------------------- Type 2 charstrings

const bias = (subrs) => (subrs.length < 1240 ? 107 : subrs.length < 33900 ? 1131 : 32768);

/** A cubic as line pieces no further than `tol` from the curve (Wang's bound); the start point is not repeated. */
export function flattenCubic(p0, p1, p2, p3, tol, out) {
  const dev = Math.max(Math.hypot(p0[0] - 2 * p1[0] + p2[0], p0[1] - 2 * p1[1] + p2[1]), Math.hypot(p1[0] - 2 * p2[0] + p3[0], p1[1] - 2 * p2[1] + p3[1]));
  const n = Math.max(1, Math.min(64, Math.ceil(Math.sqrt((3 * dev) / (4 * tol)))));
  for (let k = 1; k <= n; k++) {
    const u = k / n, m = 1 - u, a = m * m * m, b = 3 * m * m * u, c = 3 * m * u * u, d = u * u * u;
    out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
  }
}

/** Run one glyph's charstring. `env` = { globals, locals, place(x, y) → font units, tol, seac(code) → { code, env } }. */
function runCharstring(code, env) {
  const contours = [], stack = [], store = [];
  let x = 0, y = 0, stems = 0, open = null, first = true, ended = false, steps = 0, points = 0;
  const close = () => {
    if (open && open.length > 2) {
      const a = open[0], z = open[open.length - 1];
      if (Math.abs(a[0] - z[0]) < 1e-9 && Math.abs(a[1] - z[1]) < 1e-9) open.pop();
      contours.push(open);
    }
    open = null;
  };
  const move = (dx, dy) => { close(); x += dx; y += dy; open = [env.place(x, y)]; };
  const count = (n) => { points += n; if (points > MAX_GLYPH_POINTS) throw damaged('glyph too complex'); };
  const line = (dx, dy) => { if (!open) open = [env.place(x, y)]; x += dx; y += dy; open.push(env.place(x, y)); count(1); };
  const curve = (dx1, dy1, dx2, dy2, dx3, dy3) => {
    if (!open) open = [env.place(x, y)];
    const p0 = open[open.length - 1];
    const x1 = x + dx1, y1 = y + dy1, x2 = x1 + dx2, y2 = y1 + dy2;
    x = x2 + dx3; y = y2 + dy3;
    const before = open.length;
    flattenCubic(p0, env.place(x1, y1), env.place(x2, y2), env.place(x, y), env.tol, open);
    count(open.length - before);
  };
  // the first operator that clears the stack may carry the glyph's width in front; hmtx has the advance, so it is dropped
  const width = (extra) => { if (first && extra) stack.shift(); first = false; };
  const pop = () => { if (!stack.length) throw damaged('stack'); return stack.pop(); };

  const run = (s, depth) => {
    if (depth > MAX_DEPTH) throw damaged('subroutines too deep');
    for (let p = 0; p < s.length && !ended;) {
      if (++steps > MAX_STEPS) throw damaged('glyph too long');
      const c = s[p++];
      if (c >= 32 || c === 28) {
        if (c === 28) { stack.push(((s[p] << 24) | (s[p + 1] << 16)) >> 16); p += 2; }
        else if (c <= 246) stack.push(c - 139);
        else if (c <= 250) stack.push((c - 247) * 256 + s[p++] + 108);
        else if (c <= 254) stack.push(-(c - 251) * 256 - s[p++] - 108);
        else { stack.push(((s[p] << 24) | (s[p + 1] << 16) | (s[p + 2] << 8) | s[p + 3]) / 65536); p += 4; }
        if (stack.length > MAX_STACK) throw damaged('stack');
        continue;
      }
      const a = stack;
      switch (c) {
        case 1: case 3: case 18: case 23: width(a.length & 1); stems += a.length >> 1; a.length = 0; break;
        case 19: case 20: width(a.length & 1); stems += a.length >> 1; a.length = 0; p += (stems + 7) >> 3; break;   // hint masks: one bit per stem
        case 21: width(a.length > 2); move(a[0] || 0, a[1] || 0); a.length = 0; break;
        case 22: width(a.length > 1); move(a[0] || 0, 0); a.length = 0; break;
        case 4: width(a.length > 1); move(0, a[0] || 0); a.length = 0; break;
        case 5: for (let i = 0; i + 1 < a.length; i += 2) line(a[i], a[i + 1]); a.length = 0; break;
        case 6: case 7: for (let i = 0; i < a.length; i++) { if ((i % 2 === 0) === (c === 6)) line(a[i], 0); else line(0, a[i]); } a.length = 0; break;
        case 8: for (let i = 0; i + 5 < a.length; i += 6) curve(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]); a.length = 0; break;
        case 24: {
          let i = 0;
          for (; i + 7 < a.length; i += 6) curve(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
          if (i + 1 < a.length) line(a[i], a[i + 1]);
          a.length = 0; break;
        }
        case 25: {
          let i = 0;
          for (; i + 7 < a.length; i += 2) line(a[i], a[i + 1]);
          if (i + 5 < a.length) curve(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
          a.length = 0; break;
        }
        case 26: {   // vvcurveto
          let i = a.length & 1, dx1 = i ? a[0] : 0;
          for (; i + 3 < a.length; i += 4) { curve(dx1, a[i], a[i + 1], a[i + 2], 0, a[i + 3]); dx1 = 0; }
          a.length = 0; break;
        }
        case 27: {   // hhcurveto
          let i = a.length & 1, dy1 = i ? a[0] : 0;
          for (; i + 3 < a.length; i += 4) { curve(a[i], dy1, a[i + 1], a[i + 2], a[i + 3], 0); dy1 = 0; }
          a.length = 0; break;
        }
        case 30: case 31: {   // vhcurveto, hvcurveto: the tangents alternate; a fifth value in the last group bends its end
          let across = c === 31;
          for (let i = 0; i + 3 < a.length; i += 4) {
            const last = a.length - i === 5, e = last ? a[i + 4] : 0;
            if (across) curve(a[i], 0, a[i + 1], a[i + 2], e, a[i + 3]);
            else curve(0, a[i], a[i + 1], a[i + 2], a[i + 3], e);
            across = !across;
          }
          a.length = 0; break;
        }
        case 10: case 29: {
          const subrs = c === 10 ? env.locals : env.globals, sub = subrs[pop() + bias(subrs)];
          if (!sub) throw damaged('subroutine number');
          run(sub, depth + 1);
          break;
        }
        case 11: return;
        case 14: {
          width(a.length === 1 || a.length === 5);
          close();
          if (a.length >= 4 && env.seac) {   // an accented letter made of two others: adx ady bchar achar
            const [adx, ady, bchar, achar] = a.slice(-4);
            for (const [code2, dx, dy] of [[bchar, 0, 0], [achar, adx, ady]]) {
              const part = env.seac(code2);
              if (part) for (const l of runCharstring(part.code, { ...part.env, seac: null, place: (px, py) => env.place(px + dx, py + dy) })) contours.push(l);
            }
          }
          a.length = 0; ended = true; break;
        }
        case 12: {
          const op = s[p++];
          switch (op) {
            case 34: curve(a[0], 0, a[1], a[2], a[3], 0); curve(a[4], 0, a[5], -a[2], a[6], 0); a.length = 0; break;   // hflex
            case 35: curve(a[0], a[1], a[2], a[3], a[4], a[5]); curve(a[6], a[7], a[8], a[9], a[10], a[11]); a.length = 0; break;   // flex
            case 36: curve(a[0], a[1], a[2], a[3], a[4], 0); curve(a[5], 0, a[6], a[7], a[8], -(a[1] + a[3] + a[7])); a.length = 0; break;   // hflex1
            case 37: {   // flex1: the last value runs along whichever way the whole bump goes
              const dx = a[0] + a[2] + a[4] + a[6] + a[8], dy = a[1] + a[3] + a[5] + a[7] + a[9], wide = Math.abs(dx) > Math.abs(dy);
              curve(a[0], a[1], a[2], a[3], a[4], a[5]);
              curve(a[6], a[7], a[8], a[9], wide ? a[10] : -dx, wide ? -dy : a[10]);
              a.length = 0; break;
            }
            case 3: { const q = pop(), r = pop(); a.push(r && q ? 1 : 0); break; }
            case 4: { const q = pop(), r = pop(); a.push(r || q ? 1 : 0); break; }
            case 5: a.push(pop() ? 0 : 1); break;
            case 9: a.push(Math.abs(pop())); break;
            case 10: { const q = pop(), r = pop(); a.push(r + q); break; }
            case 11: { const q = pop(), r = pop(); a.push(r - q); break; }
            case 12: { const q = pop(), r = pop(); a.push(q ? r / q : 0); break; }
            case 14: a.push(-pop()); break;
            case 15: { const q = pop(), r = pop(); a.push(r === q ? 1 : 0); break; }
            case 18: pop(); break;
            case 20: { const i = pop(), val = pop(); if (i >= 0 && i < 32) store[i] = val; break; }
            case 21: { const i = pop(); a.push(store[i] || 0); break; }
            case 22: { const v2 = pop(), v1 = pop(), s2 = pop(), s1 = pop(); a.push(v1 <= v2 ? s1 : s2); break; }
            case 23: a.push(0.5); break;   // "random": the same letter must come out the same every time
            case 24: { const q = pop(), r = pop(); a.push(r * q); break; }
            case 26: a.push(Math.sqrt(Math.max(0, pop()))); break;
            case 27: { const q = pop(); a.push(q, q); break; }
            case 28: { const q = pop(), r = pop(); a.push(q, r); break; }
            case 29: { const i = Math.max(0, Math.trunc(pop())); if (i >= a.length) throw damaged('index'); a.push(a[a.length - 1 - i]); break; }
            case 30: {
              const j = Math.trunc(pop()), n = Math.trunc(pop());
              if (n < 0 || n > a.length) throw damaged('roll');
              if (n) { const part = a.splice(a.length - n, n), k = ((j % n) + n) % n; a.push(...part.slice(n - k), ...part.slice(0, n - k)); }
              break;
            }
            default: a.length = 0;
          }
          break;
        }
        default: a.length = 0;
      }
    }
  };
  run(code, 0);
  close();
  return contours;
}

// ---------------------------------------------------------------- the font

export function readCff(bytes) {
  const b = ArrayBuffer.isView(bytes) ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new Uint8Array(bytes);
  try { return open(b); } catch (e) { throw e.code ? e : damaged(e.message); }
}

function open(b) {
  const tables = sfntTables(b);
  if (tables.has('CFF2')) throw fail('cff2');
  for (const tag of ['head', 'hhea', 'maxp', 'hmtx', 'cmap', 'CFF ']) if (!tables.has(tag)) throw damaged('no ' + tag + ' table');
  const table = (tag) => { const t = tables.get(tag); return t ? b.subarray(t.off, t.off + t.len) : null; };
  const view = (tag) => { const t = table(tag); return new DataView(t.buffer, t.byteOffset, t.byteLength); };
  const unitsPerEm = view('head').getUint16(18), nH = view('hhea').getUint16(34), hmtx = view('hmtx');
  if (!(unitsPerEm >= 16 && unitsPerEm <= 16384) || !nH) throw damaged('head');
  const cmap = readCmap(table('cmap'));

  const cff = table('CFF ');
  if (cff[0] !== 1) throw fail(cff[0] === 2 ? 'cff2' : 'kind');
  const names = readIndex(cff, cff[2]), tops = readIndex(cff, names.end), strings = readIndex(cff, tops.end), globals = readIndex(cff, strings.end).items;
  if (tops.items.length !== 1) throw fail('kind');
  const top = readDict(tops.items[0]);
  if ((top.get(1206)?.[0] ?? 2) !== 2) throw fail('kind');   // CharstringType
  const csAt = top.get(17)?.[0];
  if (csAt === undefined) throw damaged('no CharStrings');
  const glyphs = readIndex(cff, csAt).items, nGlyphs = glyphs.length;
  const topMatrix = top.get(1207);
  // Name-keyed: one private dictionary. CID-keyed: one per font dictionary, chosen glyph by glyph.
  let dictOf;
  if (top.has(1230)) {
    const fds = readIndex(cff, top.get(1236)?.[0] ?? 0).items.map((d) => { const f = readDict(d); return { locals: localSubrs(cff, f.get(18)), matrix: f.get(1207) }; });
    const pick = readFdSelect(cff, top.get(1237)?.[0] ?? 0, nGlyphs);
    dictOf = (g) => { const f = fds[pick[g]]; if (!f) throw damaged('FDArray'); return f; };
  } else {
    const only = { locals: localSubrs(cff, top.get(18)) };
    dictOf = () => only;
  }
  let charset = null;
  const envOf = (g, tol) => {
    const d = dictOf(g);
    const m = topMatrix || d.matrix ? times(d.matrix || IDENTITY, topMatrix || IDENTITY) : [0.001, 0, 0, 0.001, 0, 0];
    const k = m.map((v) => v * unitsPerEm);
    return { globals, locals: d.locals, tol, place: (x, y) => [k[0] * x + k[2] * y + k[4], k[1] * x + k[3] * y + k[5]] };
  };
  const contours = (g, tol) => {
    if (g < 0 || g >= nGlyphs) return [];
    const env = envOf(g, tol);
    if (!top.has(1230)) env.seac = (code) => {
      charset ||= readCharset(cff, top.get(15)?.[0] ?? 0, nGlyphs);
      const part = charset.get(standardSid(code));
      return part ? { code: glyphs[part], env: envOf(part, tol) } : null;
    };
    return runCharstring(glyphs[g], env).map((l) => l.reverse()).filter((l) => l.length >= 3);
  };
  return {
    unitsPerEm, numGlyphs: nGlyphs, contours, table,
    glyph: (cp) => cmap.get(cp) || 0,
    advance: (g) => hmtx.getUint16(4 * Math.min(g, nH - 1)),
  };
}
