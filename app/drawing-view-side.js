/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-view-side.js (0.16 MW.897): views that break the projection rule. A view taken from one side of another belongs on
 * that side of it in third angle and on the opposite side in first angle; a view whose Line up was switched off can be
 * dragged to the wrong one. DOM-free; nothing is saved, it is worked out from the composed sheet (view maps, y up).
 *
 * Looked at: top and right, projected views, auxiliary views taken from an edge, and added standard top, right, left and
 * bottom views (their parent is the front view of the sheet). Not looked at: sections, details, auxiliary views taken on a
 * face, turned (free) and isometric views, flat patterns, and back views (a back view may stand at either end of the row).
 * A view the layout placed itself is left alone: it counts only when the view (or the parent it is folded out of) has a
 * place of its own.
 */
import { addedView, layoutOf, alignOf, parentOf, defaultAlign } from './drawing-model.js';
import { foldSide } from './drawing-views.js';

const STD_SIDE = { top: [0, 1], right: [1, 0], left: [-1, 0], bottom: [0, -1] };
const word = ([x, y]) => (Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'above' : 'below'));
const centre = (m) => [m.x + m.w / 2, m.y + m.h / 2];
const isFront = (d, id) => id === 'front' || (addedView(d, id)?.type === 'standard' && addedView(d, id).std === 'front');

/** { parent, n } of a view that has a side it belongs on (n: the 2D direction in the parent it is taken from), or null. */
function takenFrom(d, sheet, id) {
  if (id === 'top' || id === 'right') return { parent: 'front', n: foldSide(d, id), added: false };
  const v = addedView(d, id);
  if (!v) return null;
  if (v.type === 'proj' || (v.type === 'aux' && !v.face)) return { parent: parentOf(d, id), n: foldSide(d, id), added: false };
  if (v.type !== 'standard' || !STD_SIDE[v.std]) return null;
  const to = alignOf(d, id)?.to;
  const parent = to && sheet.maps[to] && isFront(d, to) ? to : Object.keys(sheet.maps).find((k) => isFront(d, k));
  return { parent, n: STD_SIDE[v.std], added: true };
}

/** The direction on the paper (unit vector) in which view `id` belongs from its parent, or null. */
function paperSide(d, t) {
  if (!t?.n) return null;
  const l = Math.hypot(t.n[0], t.n[1]) || 1, k = (d.projection === 'first' ? -1 : 1) / l;
  return [t.n[0] * k, t.n[1] * k];
}

/**
 * The views of the composed sheet that stand on the wrong side of the view they were taken from:
 * [{ view, parent, from: 'left'|'right'|'above'|'below' (taken from), side (where it belongs), angle: 'first'|'third' }]
 */
export function wrongSideViews(d, sheet) {
  const out = [];
  if (!d || !sheet?.maps) return out;
  for (const id of Object.keys(sheet.maps)) {
    const t = takenFrom(d, sheet, id);
    const a = paperSide(d, t);
    if (!a || !sheet.maps[t.parent]) continue;
    if (!layoutOf(d, id).at && (t.added || !layoutOf(d, t.parent).at)) continue;
    const c = centre(sheet.maps[id]), p = centre(sheet.maps[t.parent]);
    if ((c[0] - p[0]) * a[0] + (c[1] - p[1]) * a[1] > 1e-6) continue;
    out.push({ view: id, parent: t.parent, from: word(t.n), side: word(a), angle: d.projection === 'first' ? 'first' : 'third' });
  }
  return out;
}

/** The views lined up with `id`, directly or through another: they go along when it is put back. */
function carried(d, sheet, id) {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const k of Object.keys(sheet.maps)) if (!out.includes(k) && alignOf(d, k)?.to === out[i]) out.push(k);
  return out;
}

/**
 * Where "Put it back" puts the view of a finding:
 * → { move: [dx, dy] (of its middle), views: [the view and those lined up with it], align: the Line up to set, or null for
 *     the view's usual one (along its projection line) }
 * The same distance on the other side when there is room, else the nearest free room along the projection line.
 */
export function backPlace(d, sheet, f) {
  const a = paperSide(d, takenFrom(d, sheet, f.view));
  const m = sheet.maps[f.view], p = sheet.maps[f.parent];
  if (!a || !m || !p) return null;
  const c = centre(m), q = centre(p);
  const views = carried(d, sheet, f.view);
  const was = Math.abs((c[0] - q[0]) * a[0] + (c[1] - q[1]) * a[1]);
  const least = Math.abs(a[0]) * (m.w + p.w) / 2 + Math.abs(a[1]) * (m.h + p.h) / 2 + 10;
  const others = Object.keys(sheet.maps).filter((k) => !views.includes(k)).map((k) => sheet.maps[k]);
  const fits = (k) => {
    const x = q[0] + a[0] * k - m.w / 2, y = q[1] + a[1] * k - m.h / 2;
    return x >= 5 && y >= 5 && x + m.w <= sheet.w - 5 && y + m.h <= sheet.h - 5
      && !others.some((o) => x < o.x + o.w && x + m.w > o.x && y < o.y + o.h && y + m.h > o.y);
  };
  const steps = [Math.max(was, least)];
  for (let k = least; k <= Math.hypot(sheet.w, sheet.h); k += 2) steps.push(k);
  steps.sort((x, y) => Math.abs(x - was) - Math.abs(y - was));
  const k = steps.find(fits) ?? least;
  const usual = defaultAlign(d, f.view);
  return {
    move: [q[0] + a[0] * k - c[0], q[1] + a[1] * k - c[1]], views,
    align: usual ? null : { to: f.parent, axis: Math.abs(a[0]) > 0 ? 'h' : 'v' },
  };
}
