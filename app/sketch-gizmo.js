/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-gizmo.js — the drag handles of the sketch tools Move, Copy and Rotate (DOM-free; the canvas side is
 * sketch-gizmo-ui.js). Two arrows (X, Y), a free square, a turn ring and a pivot dot sit at the pivot (the middle of the
 * selection's box until it is dragged). Sizes are fixed on the screen: every shape here is in sketch units for a given
 * screen scale `s` (pixels per sketch unit). The handles only point at what the typed `@dx, dy` and the typed angle already do.
 */
import * as S from './sketch.js';

/** Fixed screen sizes in pixels (the same sizes for every sketch scale). */
export const PX = { arrow: 84, head: 9, square: 7, squareAt: 26, ring: 58, dot: 6 };
/** The turn step in degrees. */
export const STEP = 15;

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The shapes of the handles at `pivot` for the screen scale `s` (pixels per sketch unit), in sketch units. */
export function gizmoParts(pivot, s) {
  const k = 1 / (s > 0 ? s : 1);
  return {
    pivot: [pivot[0], pivot[1]],
    x: { from: [pivot[0], pivot[1]], to: [pivot[0] + PX.arrow * k, pivot[1]], head: PX.head * k },
    y: { from: [pivot[0], pivot[1]], to: [pivot[0], pivot[1] + PX.arrow * k], head: PX.head * k },
    square: { c: [pivot[0] + PX.squareAt * k, pivot[1] + PX.squareAt * k], half: PX.square * k },
    ring: { r: PX.ring * k },
    dot: { r: PX.dot * k },
  };
}

function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const u = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
}

/** Which handle is at `p` (within `tol` sketch units): 'pivot' | 'free' | 'x' | 'y' | 'ring' | null; in that order where they overlap. */
export function hitGizmo(parts, p, tol, allow = null) {   // `allow`: the handles shown (Rotate shows only the pivot and the ring)
  const on = (k) => !allow || allow.includes(k);
  if (on('pivot') && dist(p, parts.pivot) <= parts.dot.r + tol) return 'pivot';
  const q = parts.square;
  if (on('free') && Math.abs(p[0] - q.c[0]) <= q.half + tol && Math.abs(p[1] - q.c[1]) <= q.half + tol) return 'free';
  if (on('x') && segDist(p, parts.x.from, parts.x.to) <= tol) return 'x';
  if (on('y') && segDist(p, parts.y.from, parts.y.to) <= tol) return 'y';
  if (on('ring') && Math.abs(dist(p, parts.pivot) - parts.ring.r) <= tol) return 'ring';
  return null;
}

/** The move [dx, dy] a drag of a handle from `from` to `to` makes: the X arrow only dx, the Y arrow only dy, the square both. */
export function dragMove(kind, from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  return kind === 'x' ? [dx, 0] : kind === 'y' ? [0, dy] : [dx, dy];
}

/**
 * The turn in degrees, counter-clockwise, a drag of the ring from `from` to `to` makes about `pivot`: in 15° steps unless
 * `free`. `prev` (the angle given before, degrees) keeps it continuous across ±180°: the turn goes on to 190° instead of
 * flipping to −170°.
 */
export function dragTurn(pivot, from, to, { free = false, prev = null } = {}) {
  const a0 = Math.atan2(from[1] - pivot[1], from[0] - pivot[0]), a1 = Math.atan2(to[1] - pivot[1], to[0] - pivot[0]);
  let deg = (a1 - a0) * 180 / Math.PI;
  deg -= 360 * Math.round(deg / 360);   // into [-180, 180]
  if (prev !== null && Number.isFinite(prev)) deg += 360 * Math.round((prev - deg) / 360);
  if (!free) deg = Math.round(deg / STEP) * STEP;
  return deg + 0;   // no negative zero
}

/** The point ids a selection of curves and points moves (curves bring their points; never the origin). */
export function movingPoints(sk, ids) {
  const set = new Set();
  for (const id of ids) {
    if (id === S.ORIGIN) continue;
    const e = S.byId(sk, id);
    if (!e) continue;
    if (e.type === 'point') set.add(e.id); else for (const p of S.pointsOf(e)) if (p !== S.ORIGIN) set.add(p);
  }
  return set;
}

/** The middle of the box of the selection (circles count their radius); null when nothing is selected. */
export function selMiddle(sk, ids) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y, r = 0) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
  for (const id of movingPoints(sk, ids)) { const q = S.pointXY(sk, id); add(q[0], q[1]); }
  for (const id of ids) { const e = S.byId(sk, id); if (e?.type === 'circle') { const c = S.pointXY(sk, e.c); add(c[0], c[1], e.r); } }
  return x0 === Infinity ? null : [(x0 + x1) / 2, (y0 + y1) / 2];
}

/** The ids a snap must leave out while the selection moves: the selection and its points. */
export function ownIds(sk, ids) {
  const set = movingPoints(sk, ids);
  for (const id of ids) set.add(id);
  return set;
}

/** The delta a snap point asks for: the square puts the pivot on it, an arrow its projection on the arrow's direction. */
export function snapDelta(kind, pivot, at) {
  return kind === 'x' ? [at[0] - pivot[0], 0] : kind === 'y' ? [0, at[1] - pivot[1]] : [at[0] - pivot[0], at[1] - pivot[1]];
}
