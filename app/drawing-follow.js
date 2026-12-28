/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-follow.js (0.12 ORS4.15): drawings that follow the part. DOM-free.
 *
 * The views are drawn from the part as it is every time a sheet is composed, so their lines are never old. What can fall
 * behind is what a person put on them, and their knowledge of what changed. So:
 *   - dimensions, center marks and GD&T symbols hold the named faces and edges (drawing-anchors.js) and move with them;
 *     one whose edge is gone is drawn where it was, flagged, until it is attached again;
 *   - drawing.stamp remembers how the views looked when the drawing was last accepted ("Update drawing"): after the part
 *     changes, the views that look different are named;
 *   - checkDrawing lists every problem on every sheet;
 *   - replaceModel swaps the part under the drawing for a variant of it.
 *
 *   stamp: { kernel: 'mesh'|'exact', part: hex (the front, top and right views), views: { viewId: hex } }
 */
import * as A from './drawing-anchors.js';
import { viewIds, viewSheet, addedView } from './drawing-model.js';
import { inDetail, flatSegments } from './drawing.js';
import { resolveRefs, viewSegments, measureDim, holeInfo } from './drawing-dims.js';
import { lastOf } from './drawing-dim-auto.js';

// ---------------------------------------------------------------- has the part changed?
/** A short fingerprint of line segments, whatever order or direction they come in (to 0.01 mm). */
export function hashSegments(segs) {
  const f = (v) => { const s = v.toFixed(2); return s === '-0.00' ? '0.00' : s; };
  const words = segs.map((g) => { const a = f(g[0]) + ',' + f(g[1]), b = f(g[2]) + ',' + f(g[3]); return a < b ? a + ' ' + b : b + ' ' + a; }).sort();
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  for (const w of words) for (let i = 0; i < w.length; i++) { h1 = Math.imul(h1 ^ w.charCodeAt(i), 16777619) >>> 0; h2 = Math.imul(h2 + w.charCodeAt(i), 2246822519) >>> 0; }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}
function viewHash(drawing, data, id) {
  const v = id === 'detail' ? null : addedView(drawing, id);
  const det = id === 'detail' ? drawing.detail : v?.type === 'detail' ? v : null;
  const all = (q) => [...q.visible, ...(q.hidden || []), ...(q.cut || [])];
  if (det) { const src = data.views[det.of]; return src ? hashSegments(inDetail(all(src), det)) : null; }
  if (v?.type === 'flat') return data.flat ? hashSegments(flatSegments(data.flat)) : null;
  return data.views[id] ? hashSegments(all(data.views[id])) : null;
}
const partHash = (data) => hashSegments(['front', 'top', 'right'].flatMap((k) => [...data.views[k].visible, ...(data.views[k].hidden || [])]));

export function stampOf(drawing, data) {
  const views = {};
  for (const id of viewIds(drawing)) { const h = viewHash(drawing, data, id); if (h) views[id] = h; }
  return { kernel: data.exact ? 'exact' : 'mesh', part: partHash(data), views };
}

/**
 * What changed since the drawing was last accepted → null (never accepted), { otherKernel: true } (the two kernels cannot
 * be compared line by line), or { changed, views: [ids that look different now] }. A drawing edit alone is no change.
 */
export function staleness(drawing, data) {
  const s = drawing.stamp;
  if (!s) return null;
  if (s.kernel !== (data.exact ? 'exact' : 'mesh')) return { otherKernel: true, changed: false, views: [] };
  if (s.part === partHash(data)) return { changed: false, views: [] };
  const views = viewIds(drawing).filter((id) => s.views[id] && s.views[id] !== viewHash(drawing, data, id));
  return { changed: true, views };
}

// ---------------------------------------------------------------- update drawing
/**
 * Accept the part as it is: remember how the views look, and take the current numbers into everything that is still
 * attached. What is lost keeps its old numbers and stays flagged. maps = every composed sheet's maps in one object.
 * → { attached, lost }
 */
export function acceptPart(drawing, data, model, maps) {
  let attached = 0, lost = 0;
  const fresh = (a, r) => (a.k === 'uv' ? a : A.stored(r));
  for (const item of [...(drawing.dims || []), ...(drawing.marks || [])]) {
    const map = maps[item.view];
    if (!map) continue;
    if (item.type === 'model') {
      const g = measureDim(item, model, map, data);
      if (g && !g.lost) { item.last = lastOf(item, g, map); attached++; } else lost++;
      continue;
    }
    const res = resolveRefs(item, model, map, data);
    item.refs = item.refs.map((a, i) => (res.refs[i] ? fresh(a, res.refs[i]) : a));
    let dirGone = false;
    if (item.type === 'along') {   // MW.1253: the edge of the direction is kept up to date too
      const d = item.dir.ref && resolveRefs({ view: item.view, refs: [item.dir.ref] }, model, map, data).refs[0];
      if (d) item.dir = { ...item.dir, ref: fresh(item.dir.ref, d) }; else dirGone = true;
    }
    if (res.lost.length || dirGone) { lost++; continue; }
    attached++;
    if (item.type === 'callout') {
      const g = measureDim(item, model, map, data, res);
      if (g?.hole) item.last = { text: g.text.replace(/\n/g, ', ') };
    }
  }
  for (const series of drawing.ordinates || []) {   // MW.188
    const map = maps[series.view];
    if (!map) continue;
    const refs = [series.origin, ...series.points];
    const res = resolveRefs({ view: series.view, refs }, model, map, data);
    const [origin, ...points] = refs.map((a, i) => (res.refs[i] ? fresh(a, res.refs[i]) : a));
    series.origin = origin; series.points = points;
    if (res.lost.length) lost++; else attached++;
  }
  for (const n of [...(drawing.notes || []), ...(drawing.items || []).filter((q) => q.kind === 'leader')]) {   // ORS4.13: leader notes hold edges too
    const map = maps[n.view];
    if (!map || !n.ref) continue;
    const r = model.ix.edges.length ? A.resolveAnchor(model.ix, n.ref, map.basis?.dir) : null;
    if (!r) { lost++; continue; }
    n.ref = A.stored(r);
    n.at = map.project(r.pt).map((v) => Math.round(v * 1e4) / 1e4);
    attached++;
  }
  drawing.stamp = stampOf(drawing, data);
  return { attached, lost };
}

// ---------------------------------------------------------------- check drawing
const boxesCross = (a, b) => a[0] < b[2] - 0.5 && a[2] > b[0] + 0.5 && a[1] < b[3] - 0.5 && a[3] > b[1] + 0.5;

/**
 * Every problem of a drawing → [{ kind, level: 'error'|'warn'|'info', id?, view?, sheet?, n?, names? }], errors first.
 * sheets = composeSheets of the same data and drawing (with the dimension model).
 */
export function checkDrawing({ drawing, data, model, sheets }) {
  const out = [];
  const add = (kind, level, more = {}) => out.push({ kind, level, ...more });
  const maps = Object.assign({}, ...sheets.map((s) => s.maps));
  const have = new Set(viewIds(drawing));
  const sheetOf = (view) => viewSheet(drawing, view);
  for (const s of sheets) {
    const where = { sheet: s.sheetId };
    for (const it of s.dims || []) {
      if (it.lost) add('dim_lost', 'error', { ...where, id: it.id, view: it.view, text: it.text });
      if (it.foreshortened) add('dim_foreshortened', 'warn', { ...where, id: it.id, view: it.view, text: it.text });
    }
    const off = (s.dims || []).filter((q) => q.box && (q.box[0] < 10 || q.box[1] < 10 || q.box[2] > s.w - 10 || q.box[3] > s.h - 10));
    for (const it of off) add('figure_off_sheet', 'warn', { ...where, id: it.id, view: it.view, text: it.text });
    for (const o of s.ordinates || []) {   // MW.188
      if (o.lost) add('ord_lost', 'error', { ...where, id: o.id, view: o.view, text: o.numbers.filter((q) => q.lost).map((q) => q.text).join(', ') });
      const out2 = o.numbers.filter((q) => q.box[0] < 10 || q.box[1] < 10 || q.box[2] > s.w - 10 || q.box[3] > s.h - 10);
      if (out2.length) add('figure_off_sheet', 'warn', { ...where, id: o.id, view: o.view, text: out2.map((q) => q.text).join(', ') });
    }
    for (const mk of s.marks || []) if (mk.lost) add('mark_lost', 'error', { ...where, id: mk.id, view: mk.view });
    for (const n of s.notes || []) {
      const note = (drawing.notes || []).find((q) => q.id === n.id);
      if (!note) continue;
      if (n.missing) add('note_no_view', 'error', { ...where, id: n.id, view: note.view });
      else if (n.lost) add('note_lost', 'error', { ...where, id: n.id, view: note.view });
      else if (!note.ref && note.dim === undefined) {   // MW.1755: a frame on a dimension is where the dimension is
        const m = s.maps[note.view];
        if (m && m.kind !== 'detail') {
          const segs = viewSegments(data, note.view, m);
          if (segs.length && !A.uvHolds(segs, note.at, 2 / m.s)) add('note_off_part', 'warn', { ...where, id: n.id, view: note.view });
        }
      }
    }
    for (const q of s.items || []) if (q.lost && q.kind === 'leader') add('note_lost', 'error', { ...where, id: q.id, view: q.view });   // ORS4.13: a leader note's edge
    for (const k of s.omitted || []) if (!data.missing?.includes(k)) add('view_no_room', 'warn', { ...where, view: k });
    if (s.holeTable?.skipped) add('holes_skipped', 'info', { ...where, view: s.holeTable.view, n: s.holeTable.skipped });
    const figs = (s.dims || []).filter((q) => q.box);
    let crossed = 0, first = null;
    for (let i = 0; i < figs.length; i++) for (let j = i + 1; j < figs.length; j++) if (boxesCross(figs[i].box, figs[j].box)) { crossed++; first ||= figs[i].id; }
    if (crossed) add('figures_overlap', 'info', { ...where, id: first, n: crossed });
  }
  for (const k of data.missing || []) {
    const of = (drawing.breakouts || []).find((b) => b.id === k)?.of || k;
    add('view_not_made', 'error', { view: of, sheet: sheetOf(of), id: k });
  }
  for (const item of [...(drawing.dims || []), ...(drawing.marks || []), ...(drawing.ordinates || [])]) {
    if (!have.has(item.view) || !maps[item.view]) add(item.id[0] === 'c' ? 'mark_no_view' : 'dim_no_view', 'error', { id: item.id, view: item.view, sheet: sheetOf(item.view) });
  }
  const seen = new Map();
  for (const m of drawing.dims || []) {
    const key = m.view + '|' + m.type + '|' + (m.src ? JSON.stringify(m.src) : JSON.stringify([...m.refs, ...(m.dir ? [m.dir.ref || {}, { k: String(!!m.dir.square) }] : [])].map((a) => [a.k, a.faces || a.face || a.uv || a.holes?.map((h) => [h.faces, h.p]), a.p, a.side])));
    if (seen.has(key)) add('dim_twice', 'warn', { id: m.id, view: m.view, sheet: sheetOf(m.view) });
    else seen.set(key, m.id);
  }
  const stale = staleness(drawing, data);
  if (stale?.changed) for (const v of stale.views) add('view_changed', 'warn', { view: v, sheet: sheetOf(v) });
  if (stale?.changed && !stale.views.length) add('part_changed', 'warn');
  // things drawn in view coordinates that no longer meet the part
  const segsOf = (k) => { const q = data.views[k]; return q ? [...q.visible, ...(q.hidden || []), ...(q.cut || [])] : null; };
  for (const v of drawing.views || []) {
    const at = { view: v.id, sheet: sheetOf(v.id) };
    if (v.type === 'section' && v.line) {
      const box = data.views[v.of]?.box;
      if (!box) continue;
      const misses = (p, q) => {
        const nx = -(q[1] - p[1]), ny = q[0] - p[0];
        const sides = [[box.u0, box.v0], [box.u1, box.v0], [box.u0, box.v1], [box.u1, box.v1]].map(([x, y]) => (x - p[0]) * nx + (y - p[1]) * ny);
        return sides.every((x) => x > 1e-6) || sides.every((x) => x < -1e-6);
      };
      // MW.193: a stepped line misses the part only when all of its legs do
      const legs = v.line.length > 3 ? v.line.flatMap((p, i) => (i % 2 ? [] : [[p, v.line[i + 1]]])) : [[v.line[0], v.line[1]]];
      if (legs.every(([p, q]) => misses(p, q))) add('section_misses', 'error', at);
    }
    if (v.type === 'aux' && v.edge) { const segs = segsOf(v.of); if (segs && !v.edge.every((p) => A.uvHolds(segs, p, 0.05))) add('aux_edge_gone', 'warn', at); }
    if (v.type === 'detail') { const segs = segsOf(v.of); if (segs && !inDetail(segs, v).length) add('detail_empty', 'error', at); }
  }
  if (drawing.detail) { const segs = segsOf(drawing.detail.of); if (segs && !inDetail(segs, drawing.detail).length) add('detail_empty', 'error', { view: 'detail', sheet: sheetOf('detail') }); }
  for (const b of drawing.breaks || []) {
    const box = data.views[b.of]?.box;
    if (box && (b.to <= box[b.axis + '0'] + 1e-6 || b.from >= box[b.axis + '1'] - 1e-6)) add('break_outside', 'warn', { view: b.of, sheet: sheetOf(b.of), id: b.id });
  }
  for (const b of drawing.breakouts || []) {
    const box = data.views[b.of]?.box;
    if (box && (b.at[0] + b.r < box.u0 || b.at[0] - b.r > box.u1 || b.at[1] + b.r < box.v0 || b.at[1] - b.r > box.v1)) add('breakout_outside', 'warn', { view: b.of, sheet: sheetOf(b.of), id: b.id });
  }
  // holes nothing on the drawing sizes (said only once a person has begun dimensioning)
  if ((drawing.dims || []).length && model.holes.length && !drawing.holeTable && !drawing.holeDims) {
    const sized = new Set((drawing.dims || []).filter((m) => m.type === 'callout').map((m) => { const r = A.resolveAnchor(model.ix, m.refs[0]), i = r && holeInfo(model, r, null); return i ? i.feature + '|' + i.callout : ''; }));
    const left = [...new Set(model.holes.map((h) => h.feature + '|' + h.callout))].filter((k) => !sized.has(k));
    if (left.length) add('holes_no_callout', 'info', { n: left.length, names: [...new Set(left.map((k) => k.split('|')[0]))] });
  }
  const tt = drawing.title || {};
  const empty = ['number', 'drawnBy'].filter((k) => !tt[k]);
  if (empty.length) add('title_empty', 'info', { names: empty });
  const rank = { error: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

// ---------------------------------------------------------------- replace model
/**
 * Put another part (a variant: a copy with other sizes or features) under this drawing. `part` is changed in place: all of
 * `other` except its drawing; this part's drawing stays. Faces are named from feature ids, so a dimension holds on to a
 * variant made from the same part and is flagged lost where the other part has no such face.
 */
export function replaceModel(part, other) {
  const drawing = part.drawing, seq = Math.max(part.seq || 1, other.seq || 1);
  for (const k of Object.keys(part)) if (!(k in other)) delete part[k];
  for (const [k, v] of Object.entries(other)) part[k] = v;
  if (drawing) part.drawing = drawing; else delete part.drawing;
  part.seq = seq;
  return part;
}
/** How much of the features of two parts is the same thing (same id and type) → { shared, total }. */
export function kinship(a, b) {
  const have = new Set(a.features.map((f) => f.id + ':' + f.type));
  return { shared: b.features.filter((f) => have.has(f.id + ':' + f.type)).length, total: b.features.length };
}
