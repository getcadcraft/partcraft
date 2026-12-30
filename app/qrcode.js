/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels and refusals go through t(); the rest are identifiers. */
/**
 * qrcode.js — 0.15 MW.648: the QR code feature's data (DOM-free; Node tests read it too). The encoder is qr-encode.js (a copy of
 * lib/qr/qr-encode.js, tools/copies/sync.mjs); the solid is built by qrcode-mesh.js.
 *   qrcode { plane: PlaneRef (a flat face or a plane), at: [u, v] (the code's centre), angle (degrees, counter-clockwise seen from outside),
 *            text (may name a parameter or a property of the part in braces, {Serial}; filled in when the part is built), ecc 'L'|'M'|'Q'|'H', size (mm, side of the whole square, the quiet border included when on), depth (mm),
 *            op 'add' (the dark squares stand up) | 'cut' (they are sunk), quiet (keep 4 blank squares all round, inside size),
 *            nozzle (line width, mm), lines (least lines the printer lays in one square) }
 * A square narrower than nozzle × lines is refused: the printer could not make it.
 */
import { registerParamField } from './params-part.js';
import { evaluateVars } from './params.js';
import { fieldsOf, valueTextOf } from './part-props.js';
import { encodeQr, runsOf, maxBytes, MAX_VERSION } from './qr-encode.js';
import { t } from './i18n.js';

export const QR_ECC = ['L', 'M', 'Q', 'H'];
export const QR_OPS = ['add', 'cut'];
export const QR_QUIET = 4;   // blank squares of a quiet border (the QR standard's quiet zone)
export const QR_TEXT_MAX = 1000;
export const QRCODE_LABELS = { get qrcode() { return t('model.feature.qrcode'); } };
export const QRCODE_BASE = { qrcode: 'QRCode' };
export const QRCODE_DEFAULTS = { qrcode: () => ({ plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, text: 'https://example.com', ecc: 'M', size: 25, depth: 0.6, op: 'add', quiet: false, nozzle: 0.4, lines: 2 }) };
const label = (key) => ({ get label() { return t('qrcode.field.' + key); } });
registerParamField('qrcode', 'size', { ...label('size'), kind: 'length', min: 0.1, max: 1e4 });
registerParamField('qrcode', 'depth', { ...label('depth'), kind: 'length', min: 1e-3, max: 1e3 });
registerParamField('qrcode', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600 });

const R = (v) => String(+Number(v).toFixed(3));

const NAMED = /\{([\p{L}_][^{}]{0,39})\}/gu;
export const usesNames = (text) => new RegExp(NAMED.source, 'u').test(String(text));
/** The names a text writes as {name}, as qrcodeText reads them (a QR code's text, or a braille feature's). */
export const textNames = (text) => [...String(text ?? '').matchAll(NAMED)].map((m) => m[1]);
/** True when a code of the part takes words from a parameter or a property (a property change then rebuilds). */
export const codeNamesUsed = (part) => part.features.some((f) => f.type === 'qrcode' && usesNames(f.text));
/** The text with each {name} replaced: a parameter's value first, else the part property of that name (any case). → { text, missing } (the first name with no value, or null). */
export function qrcodeText(text, part) {
  let missing = null;
  if (!usesNames(text)) return { text, missing };
  const vars = part?.params ? evaluateVars(part.params).values : new Map();
  const out = String(text).replace(NAMED, (m, name) => {
    if (vars.has(name)) return String(+vars.get(name).toPrecision(12));
    const p = fieldsOf(part).find((x) => x.name.toLowerCase() === name.toLowerCase());
    const v = !p ? '' : typeof p.value === 'boolean' ? (p.value ? t('qrcode.text.yes') : t('qrcode.text.no')) : p.kind === 'formula' ? valueTextOf(part, p) : String(p.value);
    if (!v) { missing ??= name; return m; }
    return v;
  });
  return { text: out, missing };
}

let last = null;   // the latest encoding (the panel and the build ask for the same text in turn)
/** encodeQr, remembered for the same text and level. */
export function qrOf(text, ecc) {
  if (!last || last.text !== text || last.ecc !== ecc) last = { text, ecc, qr: encodeQr(text, { ecc }) };
  return last.qr;
}

/** What the numbers make: { version, modules (squares a side), square (mm), least (mm), minSize (mm), bytes } or { tooLong: max bytes }. */
export function qrcodeFacts(f) {
  const q = qrOf(f.text, f.ecc);
  if (!q.ok) return { tooLong: q.max, bytes: new TextEncoder().encode(f.text).length };
  const across = q.size + (f.quiet ? 2 * QR_QUIET : 0), least = f.nozzle * f.lines;
  return { version: q.version, modules: q.size, across, square: f.size / across, least, minSize: across * least, bytes: q.bytes };
}

/** The one thing wrong with the numbers, as [language key, values], or null (the face and the wall are tested at build time). */
export function qrcodeProblem(f) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (typeof f.text !== 'string' || !f.text.length) return ['qrcode.err.no_text'];
  if (f.text.length > QR_TEXT_MAX || !qrOf(f.text, f.ecc).ok) return ['qrcode.err.too_long', { bytes: new TextEncoder().encode(f.text).length, max: maxBytes(MAX_VERSION, f.ecc), ecc: f.ecc }];
  if (!QR_ECC.includes(f.ecc) || !QR_OPS.includes(f.op)) return ['qrcode.err.choice'];
  if (!fin(f.size, 0.1, 1e4) || !fin(f.depth, 1e-3, 1e3)) return ['qrcode.err.positive'];
  if (!fin(f.nozzle, 0.01, 10) || !Number.isInteger(f.lines) || f.lines < 1 || f.lines > 10) return ['qrcode.err.printer'];
  if (!fin(f.angle, -3600, 3600)) return ['qrcode.err.positive'];
  const F = qrcodeFacts(f);
  if (F.square < F.least - 1e-9) return ['qrcode.err.small', { square: R(F.square), least: R(F.least), nozzle: R(f.nozzle), lines: f.lines, size: R(Math.ceil(F.minSize * 100 - 1e-7) / 100) }];
  return null;
}

/**
 * The dark squares as rectangles [a0, b0, a1, b1] in mm round the code's centre, a to the right and b up as a person reads it: one rectangle per
 * run of dark squares in a row, each grown by `grow` so that squares which meet only at a corner overlap and the solid stays one clean shell.
 */
export function qrcodeRects(f, grow = 0) {
  const q = qrOf(f.text, f.ecc), F = qrcodeFacts(f), m = F.square, h = q.size * m / 2;
  return runsOf(q.modules, q.size).map((r) => [-h + r.x * m - grow, h - (r.y + 1) * m - grow, -h + (r.x + r.w) * m + grow, h - r.y * m + grow]);
}

/** Read one qrcode from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readQrcode(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  need(typeof f.text === 'string' && f.text.length <= QR_TEXT_MAX, 'qrcode.file.bad');
  need(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => num(v, -1e9, 1e9)) && num(f.angle, -3600, 3600), 'qrcode.file.bad');
  need(QR_ECC.includes(f.ecc) && QR_OPS.includes(f.op) && typeof f.quiet === 'boolean', 'qrcode.file.bad');
  need(num(f.size, 0.1, 1e4) && num(f.depth, 1e-3, 1e3) && num(f.nozzle, 0.01, 10) && Number.isInteger(f.lines) && f.lines >= 1 && f.lines <= 10, 'qrcode.file.bad');
  let plane;
  try { plane = c.readPlane(f.plane, c.ids, c.types); } catch (e) { throw new Error(t('qrcode.file.bad_plane', { name: g.name, problem: String(e.message).replace(/\.$/, '') })); }
  Object.assign(g, { plane, at: [...f.at], angle: f.angle, text: f.text, ecc: f.ecc, size: f.size, depth: f.depth, op: f.op, quiet: f.quiet, nozzle: f.nozzle, lines: f.lines });
}

/** Feature ids a qrcode depends on: the face it stands on. */
export function qrcodeDeps(f, nameFeatures) {
  if (f.type !== 'qrcode' || f.plane?.kind !== 'face') return [];
  const d = new Set([f.plane.feature]);
  if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x));
  return [...d];
}

export const usesQrcode = (part) => part.features.some((f) => f.type === 'qrcode');
