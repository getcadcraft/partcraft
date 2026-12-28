/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-ordinate.js (0.14 MW.188): ordinate dimensions on a drawing sheet, one number per feature from one origin.
 * DOM-free, 64-bit floats. Saved in drawing.ordinates (read and edited by drawing-dim-store.js):
 *
 *   { id:'o<n>', kind:'ordinate', view, axis:'x' (measured across) | 'y' (measured up), origin: anchor, points: [anchor…],
 *     side: +1 (above, or right of the view) | -1 (below, or left), offset (sheet mm from the view's edge to the row of
 *     numbers), dec?, basic? (MW.1244: each number in a thin box), jog?: { n: sheet mm a dragged number sits from its point along the row; n 0 = the origin }, color? }
 *
 * A number is the distance from the origin along the axis, in the view's own directions, never signed; the origin reads 0.
 * Numbers closer than their text height are moved apart along the row, with a bent witness line.
 */
import { bodyHideTest } from './drawing-body-hide.js';   // MW.1580
import { resolveRefs, anchorUv, fmtNum, textWidth, boxedRow, frameSegs } from './drawing-dims.js';
import * as DU from './drawing-units.js';
import { locale } from './i18n.js';
import { ORD_TEXT, ORD_GAP, spread } from './dim-figures.js';

export { ORD_TEXT, ORD_GAP, spread };       // MW.456: the rules live in dim-figures.js (the dimensions on the part use them too)
const START = 1, REACH = 1;                  // witness line: gap at the point; number this far past the row

/** The words of one number. */
export function ordWords(drawing, series, value, lost = false) {
  const words = ordFigure(drawing, series, value);
  return lost ? words + ' (?)' : words;
}
/** MW.1244: a basic number as boxedRow takes it (the box round the first figure only). */
function ordBox(drawing, series, value, lost) {
  const words = ordFigure(drawing, series, value), i = words.indexOf(' [');
  return { before: '', figure: i < 0 ? words : words.slice(0, i), after: [i < 0 ? '' : words.slice(i + 1), lost ? '(?)' : ''].filter(Boolean).join(' ') };
}
function ordFigure(drawing, series, value) {
  const { units } = DU.unitsOfDim(drawing, {});
  return DU.styleFigure(units ? DU.figure(value, units, { dec: series.dec }) : fmtNum(value, series.dec), DU.dimRules(drawing, locale()), !!units && DU.isInch(units) && units.style !== 'fraction');   // MW.385
}

/** The view point of one anchor of a series. An edge square to the axis is taken at its end nearer the numbers. */
function uvOf(map, series, resolved, was) {
  if (was.k !== 'l') return anchorUv(map, resolved, was);
  const q = resolved || was, j = series.axis === 'x' ? 1 : 0;
  const ends = [map.project(q.a), map.project(q.b)];
  return (ends[1][j] - ends[0][j]) * series.side > 0 ? ends[1] : ends[0];
}

/** What a series measures → { uv: [view point, the origin first], values: [mm], lostRefs: [index] } or null. */
export function measureOrdinate(series, model, map, data) {
  const refs = [series.origin, ...series.points];
  const res = resolveRefs({ view: series.view, refs }, model, map, data);
  const uv = refs.map((a, n) => uvOf(map, series, res.refs[n], a));
  if (uv.some((p) => !p)) return null;
  const i = series.axis === 'x' ? 0 : 1;
  return { uv, values: uv.map((p) => Math.abs(p[i] - uv[0][i])), lostRefs: res.lost };
}

/**
 * One series drawn → { segs, texts, numbers: [{ i, text, value, lost, box, at (place along the row), shift }], row (the
 * sheet coordinate of the row), lost, lostRefs } or null when it cannot be worked out.
 */
export function drawOrdinate(drawing, series, model, map, data) {
  const m = measureOrdinate(series, model, map, data);
  if (!m) return null;
  const i = series.axis === 'x' ? 0 : 1, j = 1 - i, side = series.side;
  const lo = [map.x, map.y], hi = [map.x + map.w, map.y + map.h];
  const row = side > 0 ? hi[j] + series.offset : lo[j] - series.offset;
  const sheet = m.uv.map((p) => map.toSheet(...p));
  const size = series.th || drawing.textHeight || ORD_TEXT;   // MW.654: the dimension text height, when one is set
  const places = spread(sheet.map((s, n) => ({ at: s[i], ...(series.jog?.[n] !== undefined ? { fixed: s[i] + series.jog[n] } : {}) })), size + (ORD_GAP - ORD_TEXT));
  const segs = [], texts = [], numbers = [];
  const xy = (along, across) => (i === 0 ? [along, across] : [across, along]);
  const line = (a, b) => { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) segs.push([a[0], a[1], b[0], b[1]]); };
  const originLost = m.lostRefs.includes(0);
  sheet.forEach((s, n) => {
    const at = places[n], lost = originLost || m.lostRefs.includes(n);
    const start = s[j] + side * START;
    if (Math.abs(at - s[i]) < 0.005) line(xy(s[i], start), xy(at, row));
    else {   // moved apart: straight out, a short slant, then on to its number
      const knee = side > 0 ? Math.max(start, row - 5) : Math.min(start, row + 5);
      const bend = side > 0 ? Math.max(knee, row - 1.5) : Math.min(knee, row + 1.5);
      line(xy(s[i], start), xy(s[i], knee));
      line(xy(s[i], knee), xy(at, bend));
      line(xy(at, bend), xy(at, row));
    }
    const text = ordWords(drawing, series, m.values[n], lost);
    const boxed = series.basic ? boxedRow(ordBox(drawing, series, m.values[n], lost), size) : null;   // MW.1244
    const w = boxed ? boxed.w : textWidth(text, size);
    const from = side > 0 ? row + REACH : row - REACH - w;
    const half = size / 2 + 0.3;
    for (const part of boxed ? boxed.parts : [{ text, u: 0 }]) {
      const q = i === 0 ? { x: at + size * 0.36, y: from + part.u, size, text: part.text, anchor: 'start', rot: 90 }
        : { x: from + part.u, y: at - size * 0.36, size, text: part.text, anchor: 'start' };
      texts.push(part.frame ? { ...q, frame: part.frame } : q);
    }
    const box = i === 0 ? [at - half, from, at + half, from + w] : [from, at - half, from + w, at + half];
    numbers.push({ i: n, text, value: m.values[n], lost, box, at, shift: at - s[i] });
  });
  return { segs, texts, numbers, row, lost: m.lostRefs.length > 0, lostRefs: m.lostRefs };
}

/**
 * Every series that belongs on the composed sheet (`maps`, its views).
 * → { thin: [segs], colored: Map(color → segs), texts, items: [{ id, view, axis, numbers, lost, lostRefs }] }
 */
export function sheetOrdinates(drawing, maps, data, model) {
  const out = { thin: [], colored: new Map(), texts: [], items: [], boxes: new Map() };
  const hid = bodyHideTest(drawing, model);   // MW.1580: a series that holds to a hidden body is left out whole
  for (const series of drawing.ordinates || []) {
    const map = maps[series.view];
    if (!map) continue;
    if ([series.origin, ...(series.points || [])].some((a) => a && hid.ref(series.view, a))) { (out.bodyHidden ||= []).push({ id: series.id, view: series.view, kind: 'ordinate' }); continue; }
    const g = drawOrdinate(drawing, series, model, map, data);
    if (!g) { out.items.push({ id: series.id, view: series.view, axis: series.axis, numbers: [], missing: true, lost: true, lostRefs: [0] }); continue; }
    const color = series.color;
    if (color) { if (!out.colored.has(color)) out.colored.set(color, []); out.colored.get(color).push(...g.segs); }
    else out.thin.push(...g.segs);
    const boxes = frameSegs(g.texts);   // MW.1244
    if (boxes.length) out.boxes.set(color || '', [...(out.boxes.get(color || '') || []), ...boxes]);
    out.texts.push(...(color ? g.texts.map((q) => ({ ...q, color })) : g.texts));
    out.items.push({ id: series.id, view: series.view, axis: series.axis, numbers: g.numbers, row: g.row, lost: g.lost, lostRefs: g.lostRefs });
  }
  return out;
}

/** The numbers of a composed sheet as things the pointer can take hold of → [{ id:'o3#2', owner:'o3', box, lost }]. */
export const ordHandles = (sheet) => (sheet?.ordinates || []).flatMap((q) => q.numbers.map((n) => ({ id: q.id + '#' + n.i, owner: q.id, box: n.box, lost: n.lost })));

/**
 * Move by (dx, dy) sheet mm in drawing `d`. With a number n (0 = the origin) that number slides along the row; without,
 * the row moves nearer or further from its view. `sheet` is the composed sheet the move starts from.
 */
export function moveOrdinate(d, id, n, dx, dy, sheet) {
  const series = (d.ordinates || []).find((q) => q.id === id);
  if (!series) return;
  const [along, across] = series.axis === 'x' ? [dx, dy] : [dy, dx];
  const r2 = (v) => Math.round(v * 100) / 100;
  if (n === null) {
    series.offset = Math.min(3000, Math.max(0, r2(series.offset + series.side * across)));
    return;
  }
  const now = sheet.ordinates?.find((q) => q.id === id)?.numbers.find((q) => q.i === n);
  if (now && Math.abs(along) > 1e-9) series.jog = { ...(series.jog || {}), [n]: r2(now.shift + along) };
}
