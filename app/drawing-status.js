/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-status.js (MW.131): a drawing's status and its stamp. DOM-free.
 *
 * Saved in part.drawing, each written only when set (an older reader leaves them out):
 *   status: { key: 'work'|'review'|'released'|'obsolete'|'own', text? (own words, 40), date? (Y-m-d) }
 *   statusStamp: { on?: true, place?: 'corner' (absent = across), size?: 'small'|'large', color?: 'orange'|'green'|'blue'|'grey',
 *                  fields?: [up to three of STAMP_FIELDS] }
 * (`drawing.stamp` is something else: drawing-follow.js's remembered look of the views.)
 *
 * The status is what the person with the file typed; nothing sets or guards it.
 *
 * composeStamp() returns the stamp of one sheet apart from the sheet's own strokes and texts, so each writer (screen, PDF, DWG)
 * draws it in its colour: { place, color: { hex, rgb, aci }, outline, width, segs, texts }. Across the sheet it is pale,
 * outlined (DWG: solid) and drawn before everything else, so it lies under the views; no writer needs transparency.
 */
import { charAdvance } from './font.js';
import { t } from './i18n.js';

export const STATUS_KEYS = ['work', 'review', 'released', 'obsolete', 'own'];
export const STAMP_PLACES = ['across', 'corner'];
export const STAMP_SIZES = ['small', 'medium', 'large'];
export const STAMP_COLORS = ['red', 'orange', 'green', 'blue', 'grey'];
export const STAMP_FIELDS = ['title', 'number', 'rev', 'material', 'company', 'drawnBy', 'checkedBy', 'approvedBy', 'date'];
export const MAX_STAMP_FIELDS = 3, OWN_MAX = 40;

// `solid`: the corner box. `pale`: across the sheet. aci: the AutoCAD colour index nearest each, for DWG.
const INK = {
  red: { solid: ['#c1271f', 1], pale: ['#f0b4b0', 11] },
  orange: { solid: ['#c25e00', 30], pale: ['#f6cb9e', 31] },
  green: { solid: ['#1d7a35', 94], pale: ['#b2dcbc', 91] },
  blue: { solid: ['#1c5fb5', 150], pale: ['#b3cdee', 151] },
  grey: { solid: ['#555555', 8], pale: ['#cccccc', 9] },
};
export function stampColor(name, place) {
  const [hex, aci] = (INK[name] || INK.red)[place === 'corner' ? 'solid' : 'pale'];
  return { hex, aci, rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, OWN_MAX).trim();

/** The status from a file or the panel, cleaned, or null when there is none to keep. */
export function readStatus(s) {
  if (!s || typeof s !== 'object' || !STATUS_KEYS.includes(s.key)) return null;
  const out = { key: s.key };
  if (s.key === 'own' && typeof s.text === 'string' && clean(s.text)) out.text = clean(s.text);
  if (typeof s.date === 'string' && DATE.test(s.date)) out.date = s.date;
  return out;
}

/** The stamp's settings cleaned: only what differs from off, across, medium, red, no fields. null when nothing does. */
export function readStatusStamp(s) {
  if (!s || typeof s !== 'object') return null;
  const out = {};
  if (s.on === true) out.on = true;
  if (s.place === 'corner') out.place = 'corner';
  if (s.size === 'small' || s.size === 'large') out.size = s.size;
  if (s.color !== 'red' && STAMP_COLORS.includes(s.color)) out.color = s.color;
  if (Array.isArray(s.fields)) {
    const f = [...new Set(s.fields.filter((k) => STAMP_FIELDS.includes(k)))].slice(0, MAX_STAMP_FIELDS);
    if (f.length) out.fields = f;
  }
  return Object.keys(out).length ? out : null;
}

/** The words of a status: one of the four in the app's language, or the person's own as typed. */
export function statusWord(s) {
  if (!s || !STATUS_KEYS.includes(s.key)) return '';
  return s.key === 'own' ? s.text || '' : t('draw.maturity.word.' + s.key);
}

/** The title block label of a stamp field (also its name in the panel). */
export const fieldLabel = (k) => t('drawing.tb.' + ({ drawnBy: 'drawn', checkedBy: 'checked', approvedBy: 'approved' }[k] || k));

const width = (s, size, bold) => [...String(s)].reduce((a, ch) => a + charAdvance(ch), 0) * size / 1000 * (bold ? 1.08 : 1);

const CORNER_SIZE = { small: 5, medium: 7, large: 10 };          // mm, the status word in the corner box
const ACROSS_SHARE = { small: 0.45, medium: 0.65, large: 0.85 }; // of the room inside the border
export const ACROSS_ANGLE = 30;

/**
 * The stamp of a sheet, or null (stamp off, no status, or own words not typed yet).
 * values: { field key: the title block's own value }; margin: the border inset; top: height taken at the top right (revisions);
 * avoid: boxes [x0, y0, x1, y1] the corner box steps left past.
 */
export function composeStamp(drawing, { w: W, h: H, margin, frame = null, values = {}, top = 0, avoid = [] }) {
  const F = frame || { l: margin, r: margin, t: margin, b: margin };   // MW.1253: the border's margins
  const set = drawing?.statusStamp, status = drawing?.status;
  const word = statusWord(status);
  if (!set?.on || !word) return null;
  const place = set.place === 'corner' ? 'corner' : 'across';
  const size = set.size || 'medium';
  const color = stampColor(set.color, place);
  const main = word.toLocaleUpperCase();
  const sub = [status.date || '', ...(set.fields || []).map((k) => (values[k] ? `${fieldLabel(k)} ${values[k]}` : ''))].filter(Boolean).join(' · ');

  if (place === 'across') {
    const k = 0.28;   // the second line's size against the status word's
    const bw = Math.max(width(main, 1, true), width(sub, k, true)), bh = sub ? 1.25 : 0.75;   // the block, for a size of 1
    const a = ACROSS_ANGLE * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const S = ACROSS_SHARE[size] * Math.min((W - F.l - F.r) / (bw * c + bh * s), (H - F.t - F.b) / (bw * s + bh * c));
    // v: up from the middle of the block, square to the writing
    const at = (v, sz, text) => ({ x: W / 2 - v * S * s, y: H / 2 + v * S * c, size: sz, text, anchor: 'middle', rot: ACROSS_ANGLE, bold: true });
    const texts = sub ? [at(-0.1, S, main), at(-0.55, S * k, sub)] : [at(-0.36, S, main)];
    return { place, color, outline: true, width: Math.max(0.35, Math.min(0.9, S * 0.012)), segs: [], texts };
  }

  const S = CORNER_SIZE[size], k = Math.max(2.5, S * 0.45), pad = S * 0.45;
  const bw = Math.min(W - F.l - F.r - 6, Math.max(width(main, S, true), width(sub, k, false)) + 2 * pad);
  const bh = pad * 2 + S * 0.72 + (sub ? k + S * 0.35 : 0);
  const right = W - F.r - 3, y1 = H - F.t - 3 - top, y0 = y1 - bh;
  const hit = (x) => avoid.find((b) => b[0] < x + bw && b[2] > x && b[1] < y1 && b[3] > y0);
  let x = right - bw;
  for (let q = hit(x), n = 0; q && n < 60; q = hit(x), n++) x = q[0] - bw - 2;
  if (x < F.l + 3 || hit(x)) x = right - bw;   // no clear place along the top: the corner itself
  const cx = x + bw / 2;
  const texts = [{ x: cx, y: y1 - pad - S * 0.72, size: S, text: main, anchor: 'middle', bold: true }];
  if (sub) texts.push({ x: cx, y: y0 + pad, size: k, text: sub, anchor: 'middle' });
  const x1 = x + bw;
  return { place, color, outline: false, width: 0.7, box: [x, y0, x1, y1], segs: [[x, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x, y1], [x, y1, x, y0]], texts };
}
