/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-round-ui.js — 0.16 MW.1526: the page's side of a sketch on a cylinder or a cone (sketch-round.js): the place a picked face
 * gives, the face's unrolled outline and seam under the sketch, the view fitted to it, and the sketch's curves wrapped for the 3D view.
 */
import { placeOf } from './emboss.js';
import { nameFeatures } from './part.js';
import { roundOutline, roundMap, wrapPolyline, arcSteps } from './sketch-round.js';
import { t } from './i18n.js';

/** The sketch place a picked face gives (a cylinder or a cone with a name), or null. The flat view's middle is where it was picked. */
export function roundRef(pick) {
  const f = pick?.info;
  if (!f || !f.name || (f.type !== 'cylinder' && f.type !== 'cone') || !f.axis) return null;
  // about the same axis sense the sketch place uses (sketch-round.js steady)
  const axis = f.type === 'cylinder' && f.axis.d.find((x) => Math.abs(x) > 1e-6) < 0 ? { o: f.axis.o, d: f.axis.d.map((x) => 0 - x) } : f.axis;
  const at = pick.point ? placeOf({ ...f, axis, k: f.surf?.k ?? f.k }, pick.point).angle : 0;
  return { kind: 'round', feature: nameFeatures(f.name)[0], face: { name: f.name, ...(Array.isArray(f.at) ? { at: f.at.map((v) => +v.toFixed(6)) } : {}) }, angle: +at.toFixed(3), shift: 0, flip: false };
}

/** The words for the flat view: its sizes. */
export function roundWords(round) {
  const { info } = roundOutline(round), n = (v) => v.toFixed(2);
  if (round.type === 'cone') return t('round.flat_cone', { inner: n(info.inner), outer: n(info.outer), angle: n(info.angle) });
  return t(round.arc ? 'round.flat_part' : 'round.flat_cylinder', { width: n(info.width), height: n(info.height) });
}

/** The unrolled outline and seam, under the sketch (canvas g; toScreen takes flat millimetres). */
export function drawRoundOutline(g, toScreen, round, colours) {
  const { loops, seams } = roundOutline(round);
  const path = (pts) => pts.forEach((p, i) => { const q = toScreen(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
  g.save();
  g.lineWidth = 1.5;
  g.strokeStyle = colours.cons;
  g.setLineDash([]);
  g.beginPath(); for (const l of loops) path(l); g.stroke();
  g.strokeStyle = colours.sel;
  g.setLineDash([10, 4, 2, 4]);
  g.beginPath(); for (const s of seams) path(s); g.stroke();
  g.setLineDash([]);
  g.fillStyle = colours.sel;
  g.font = `12px ${colours.font}`;
  g.textAlign = 'center';
  for (const [a, b] of seams) { const q = toScreen([a[0] + (b[0] - a[0]) * 0.25, a[1] + (b[1] - a[1]) * 0.25]); g.fillText(t('round.seam'), q[0], q[1] - 4); }
  g.restore();
}

/** The sketch view that shows the whole flat outline in a w × h pixel canvas, above the sketch bar that lies over its foot: { cx, cy, s }. */
export function roundView(round, w, h) {
  const pts = roundOutline(round).loops.flat(), BAR = 100;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const s = Math.max(0.01, Math.min(w / ((x1 - x0) * 1.15 || 1), Math.max(h - BAR, h / 2) / ((y1 - y0) * 1.15 || 1)));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 - Math.min(BAR, h / 2) / 2 / s, s };
}

/** World polylines of a sketch on a round face, from its flat curves: { flat } → points on the face, chord error under 0.01 mm. */
export function roundPolyline(round) {
  const map = roundMap(round);
  return (pts) => wrapPolyline(map, pts);
}
export { arcSteps };
