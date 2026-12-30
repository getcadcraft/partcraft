/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-ends.js (MW.1725): how dimension lines and leaders end, DOM-free. Five kinds: arrow (filled, the shape drawings
 * always had and the default), open (two strokes), slash (a 45 degree tick through the end), dot, none. The choice can be
 * made at four levels, the first one set wins: the end of a dimension (end1, end2), the dimension (end), the sheet
 * (dimEnd / leaderEnd; sheet 1 keeps them on the drawing as s1DimEnd / s1LeaderEnd), the drawing (dimEnd / leaderEnd).
 * Absent = follow the level above. A leader reads its item's `head`, then the sheet, then the drawing.
 */
export const END_KINDS = ['arrow', 'open', 'slash', 'dot', 'none'];
export const isEnd = (v) => END_KINDS.includes(v);
/** The keys a sheet's two choices have on the drawing for sheet 1 (another sheet keeps them as dimEnd / leaderEnd). */
export const S1_KEYS = { dimEnd: 's1DimEnd', leaderEnd: 's1LeaderEnd' };

const first = (...list) => list.find(isEnd) || 'arrow';
/** The kind of one end of a dimension. own = dim.end1 or dim.end2; sheet = { dimEnd? }; drawing = { dimEnd? }. */
export const resolveEnd = (own, dim, sheet, drawing) => first(own, dim?.end, sheet?.dimEnd, drawing?.dimEnd);
/** The kind of a leader's end. head = the item's own. */
export const resolveLeader = (head, sheet, drawing) => first(head, sheet?.leaderEnd, drawing?.leaderEnd);
/** A sheet's own choices, read from the drawing → { dimEnd?, leaderEnd? }. */
export function sheetEnds(drawing, sheetId = 's1') {
  const s = sheetId === 's1' ? null : (drawing?.sheets || []).find((q) => q.id === sheetId);
  const out = {};
  for (const [k, k1] of Object.entries(S1_KEYS)) {
    const v = s ? s[k] : sheetId === 's1' ? drawing?.[k1] : undefined;
    if (isEnd(v)) out[k] = v;
  }
  return out;
}

/** Does the dimension line go on past this end when the arrows come in from outside? Only arrows need that room. */
export const needsTail = (kind) => kind === 'arrow' || kind === 'open';

const DOT_R = 0.6 / 3;   // of the arrow's length: 0.6 mm at the 3 mm arrow
const TICK_HALF = 0.5;    // half the tick, of the arrow's length

/**
 * One end. at = the point; dir = the unit direction an arrow points (into `at`); L, w = the arrow's length and half width.
 * → { fills: [{ pts }], segs: [[x1, y1, x2, y2]] }. Strokes are drawn with the pen of the line they end.
 */
export function endShape(kind, at, dir, { L = 3, w = 0.9 } = {}) {
  const [x, y] = at, [dx, dy] = dir, fills = [], segs = [];
  const back = (side) => [x - dx * L - dy * w * side, y - dy * L + dx * w * side];
  if (kind === 'arrow') fills.push({ pts: [[x, y], back(1), back(-1)] });
  else if (kind === 'open') for (const side of [1, -1]) { const p = back(side); segs.push([p[0], p[1], x, y]); }
  else if (kind === 'slash') {
    // the line turned 45 degrees; the same stroke for either direction along it, so both ends of a line are parallel
    const h = L * TICK_HALF, ux = (dx - dy) * Math.SQRT1_2, uy = (dx + dy) * Math.SQRT1_2;
    const s = ux + uy < -1e-9 || (Math.abs(ux + uy) <= 1e-9 && ux < 0) ? -h : h;   // one order of points
    segs.push([x - ux * s, y - uy * s, x + ux * s, y + uy * s]);
  } else if (kind === 'dot') {
    const r = L * DOT_R;
    fills.push({ pts: Array.from({ length: 12 }, (_, i) => [x + r * Math.cos(i * Math.PI / 6), y + r * Math.sin(i * Math.PI / 6)]) });
  }
  return { fills, segs };
}
/** endShape into the caller's lists. */
export function putEnd(fills, segs, kind, at, dir, size) {
  const s = endShape(kind, at, dir, size);
  fills.push(...s.fills);
  segs.push(...s.segs);
}

/** Does this drawing use any of the MW.1725 choices? (An older PartCraft would draw it with arrows, or refuse a leader.) */
export const usesDrawingEnds = (d) => !!(d && (d.dimEnd || d.leaderEnd || d.s1DimEnd || d.s1LeaderEnd
  || d.sheets?.some((s) => s.dimEnd || s.leaderEnd)
  || d.dims?.some((m) => m.end || m.end1 || m.end2)
  || d.items?.some((q) => q.kind === 'leader' && q.head !== 'arrow' && q.head !== 'dot' && q.head !== 'none')   // open, slash, or as the sheet (absent)
  || d.notes?.some((n) => n.head !== undefined)));
