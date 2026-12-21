/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: a file reader; the app words what it returns. */
/**
 * creo.js — the toleranced dimensions a Creo part file (.prt, "#UGC" text header) stores (MW.953). Our own reader, worked out
 * from the bytes of public test parts; what is known and what is not is written down in NOTES.md beside this file.
 *
 *   readCreoPmi(bytes) → null (not a Creo part) | { unit: 'mm' | 'inch' | '', dims, unread, gtol, datums }
 *       dims = [{ type: 'diameter' | 'radius' | 'distance' | 'angle' | 'size', value, plus?, minus?, upper?, lower? }]  (mm, degrees)
 *       unread = tolerance records that were found and could not be decoded
 * Nothing in the file is run; every offset is checked.
 */
const DICT = { 0x04: 1, 0x07: 0.001, 0x08: 0.003, 0x09: 0.005, 0x0a: 0.01, 0x0b: 0.06, 0x0c: 0.1, 0x0d: 0.25, 0x0e: 0.5, 0x0f: 1, 0x18: 0 };
const NONE = 0xe4;
const MAX_DIMS = 2000;

const dv = new DataView(new ArrayBuffer(8));
const double = (bytes) => { for (let i = 0; i < 8; i++) dv.setUint8(i, bytes[i]); return dv.getFloat64(0); };

/** One stored number at b[i] → [value | null (none), length] or null (a form we do not know). */
export function number(b, i) {
  const c = b[i];
  if (c === NONE) return [null, 1];
  if (c === 0x00) return b[i + 1] in DICT ? [DICT[b[i + 1]], 3] : null;
  if (c in DICT) return [DICT[c], 1];
  if (i + 8 > b.length) return null;
  const rest = (n) => Array.from(b.subarray(i + 1, i + 1 + n));
  if (c === 0x28 || c === 0x2d) return [double([c === 0x28 ? 0x3f : 0x40, ...rest(7)]), 8];
  if (c === 0x29 || c === 0x2e) { const [p, q] = rest(2); return [double([c === 0x29 ? 0x3f : 0x40, p, q, q, q, q, q, q]), 3]; }
  if (c === 0x2a || c === 0x2f) return [double([c === 0x2a ? 0x3f : 0x40, ...rest(2), 0, 0, 0, 0, 0]), 3];
  if (c >= 0x40 && c <= 0xdf) { const hi = 0x3f75 + c; return [double([hi >> 8, hi & 255, ...rest(6)]), 7]; }
  return null;
}

const KIND = { 0x03: 'radius', 0x04: 'diameter', 0x05: 'distance', 0x0a: 'angle' };
const clean = (v) => Number(v.toFixed(6));

export function readCreoPmi(bytes) {
  const b = bytes;
  if (!b || b.length < 64 || b[0] !== 0x23 || b[1] !== 0x55 || b[2] !== 0x47 || b[3] !== 0x43) return null;   // "#UGC"
  const text = new TextDecoder('latin1').decode(b);
  const unit = /millimeter [A-Za-z]+ Sec/.test(text) ? 'mm' : /Inch [A-Za-z]+ Sec/i.test(text) ? 'inch' : '';
  const k = unit === 'inch' ? 25.4 : 1;
  const out = { unit, dims: [], unread: 0, gtol: 0, datums: 0 };
  // A tolerance block: e3 09 <type> 83 e7, type 2 = plus/minus, 3 = limits, 4 = symmetric (1 = shown without a tolerance).
  for (let i = text.indexOf('\xe3\x09'); i >= 0 && out.dims.length < MAX_DIMS; i = text.indexOf('\xe3\x09', i + 1)) {
    const tol = b[i + 2];
    if (tol < 2 || tol > 4 || b[i + 3] !== 0x83 || b[i + 4] !== 0xe7) continue;
    const s = text.lastIndexOf('\xe2\xe2\xe1\x08', i);
    const open = s >= 0 && i - s < 80 ? text.indexOf('\x20\xe3', s) : -1;
    let got = null;
    if (open >= 0 && open < i) {
      const nom = number(b, open + 2);
      const v1 = number(b, i + 5), v2 = v1 && number(b, i + 5 + v1[1]);
      if (nom && nom[0] !== null && v1 && v1[0] !== null && v2) got = { type: KIND[b[s + 4]] || 'size', nom: nom[0], a: v1[0], c: v2[0] };
    }
    if (!got || !(Math.abs(got.nom) < 1e6) || !(Math.abs(got.a) < 1e4) || (got.c !== null && !(Math.abs(got.c) < 1e4))) { out.unread++; continue; }
    const u = got.type === 'angle' ? 1 : k, value = clean(got.nom * u);
    const d = { type: got.type, value };
    // plus/minus stores the amount below first, then the amount above
    const minus = got.a * u, plus = (got.c === null ? got.a : got.c) * u;
    if (tol === 3) { d.upper = clean(value + plus); d.lower = clean(value - minus); } else if (tol === 4) { d.plus = clean(minus); d.minus = clean(-minus); } else { d.plus = clean(plus); d.minus = clean(-minus); }
    out.dims.push(d);
  }
  return out;
}
