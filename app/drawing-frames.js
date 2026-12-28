/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-frames.js (MW.1755): a tolerance frame that hangs on a dimension (note.dim), DOM-free. It is drawn after the
 * dimensions, under the dimension's figure and turned as the figure is turned, with no leader; several on one dimension
 * stand one under the other. The frame's box is added to the dimension's box, so Tidy and the view names keep clear of it.
 * While attached, the note's own `at` and `off` are not used: they hold its place for when it is let go.
 */
const GAP = 1.6;      // sheet mm between the figure and the frame
const STACK = 0.8;    // between two frames on one dimension
const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/**
 * Where the frames of one composed sheet go. notes = the drawing's notes with `dim`, items = the composed dimension items
 * (their boxes are widened), annotate = gdt.js annotationGeometry (the composeSheet option), ends = its third argument.
 * → [{ note, strokes, fills, texts, entry }] (entry = the row for sheet.notes).
 */
export function placeFrames(notes, items, annotate, ends) {
  const out = [], below = new Map();   // dimension id → how far down (in the figure's own axes) the next frame starts
  const figures = new Map(items.filter((it) => it.box).map((it) => [it.id, { it, box: [...it.box] }]));
  for (const n of notes) {
    const f = figures.get(n.dim);
    if (!f) continue;
    const { it, box } = f;
    const g = annotate({ ...n, off: [0, 0] }, [0, 0], ends);   // the anchor on the frame's own left end: no leader
    const [x0, y0, x1, y1] = g.box, wide = x1 - x0;
    const C = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
    const rot = (it.rot || 0) * Math.PI / 180, cos = Math.cos(rot), sin = Math.sin(rot);
    const top = below.get(n.dim) ?? -((it.h || 0) / 2 + 0.6 + GAP);
    // across the figure: centered; beside a leader it starts at the leader's side, so that the leader does not run through it
    let cx = 0;
    if (it.shape === 'radial' || it.shape === 'leader') cx = (it.target?.[0] ?? C[0]) <= C[0] ? (wide - (it.w || 0)) / 2 : ((it.w || 0) - wide) / 2;
    else if (it.shape === 'linear' && it.level && Math.abs(it.dir?.[1] || 0) > 0.5) cx = wide / 2 + 1;   // a level figure on an upright line: beside the line
    const dx = cx - (x0 + x1) / 2, dy = top - y1;
    const at = (x, y) => [C[0] + (x + dx) * cos - (y + dy) * sin, C[1] + (x + dx) * sin + (y + dy) * cos];
    const strokes = g.strokes.map((s) => ({ ...s, segs: s.segs.map((q) => [...at(q[0], q[1]), ...at(q[2], q[3])]) }));
    const fills = g.fills.map((q) => ({ ...q, pts: q.pts.map((p) => at(p[0], p[1])) }));
    const texts = g.texts.map((q) => { const [x, y] = at(q.x, q.y); const turn = (q.rot || 0) + (it.rot || 0); return { ...q, x, y, ...(turn ? { rot: turn } : {}) }; });
    const corners = [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
    const fbox = [Math.min(...corners.map((p) => p[0])), Math.min(...corners.map((p) => p[1])), Math.max(...corners.map((p) => p[0])), Math.max(...corners.map((p) => p[1]))];
    below.set(n.dim, top - (y1 - y0) - STACK);
    it.box = union(it.box, fbox);
    // anchor: the point of the part a let-go frame's leader runs to; place: the frame's left end, as `off` counts it
    const anchor = it.s?.[0] || it.target || it.ref;
    out.push({ note: n, strokes, fills, texts, entry: { id: n.id, kind: n.kind, onDim: n.dim, box: fbox, anchor: [...anchor], place: [fbox[0], (fbox[1] + fbox[3]) / 2] } });
  }
  return out;
}

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const clamp = (v) => r4(Math.max(-2000, Math.min(2000, v)));
/** Keep the place a composed frame has now in the note's own `at` and `off` (for letting go and for copying). */
export function keepPlace(note, entry, map) {
  if (!entry?.anchor || !map) return;
  note.at = map.fromSheet(entry.anchor[0], entry.anchor[1]).map(r4);
  note.off = [clamp(entry.place[0] - entry.anchor[0]), clamp(entry.place[1] - entry.anchor[1])];
}
