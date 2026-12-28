/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-map.js — between sketch coordinates and the stage, for any camera (MW.1429: a sketch drawn in a turned view).
 * No page and no three.js: plain numbers, so it is tested in Node (tools/partcraft-test/test-sketch-map.mjs).
 *
 *   frame  = { o, x, y, n }  the sketch plane (vec.js)
 *   camera = { eye, right, up, fwd (unit, the way it looks),
 *              ppu            parallel camera: CSS px per model unit, up the picture
 *              ppux           the same across it when the two differ (a canvas of fractional width); default ppu
 *              fov            perspective camera: vertical angle, degrees (then ppu is left out)
 *              offset }       [dx, dy] of the camera's picture inside the canvas drawn on (default 0, 0)
 *   w, h   = the camera's picture, CSS px
 *
 * makeMap(...) → { toScreen(u, v), toSketch(x, y), scaleAt(u, v), edgeOn(), square, tilt, view(W, H), affine(flat, size) }
 * When `square` (parallel camera looking straight at the plane, sketch x to the right) the numbers are those of
 * sketchview.js: x = w/2 + (u − cx)·s, y = h/2 − (v − cy)·s, with view() giving { cx, cy, s }.
 */
const EDGE_DEG = 5;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export function makeMap({ frame, camera, w, h }) {
  const { eye, right, up, fwd } = camera;
  const persp = camera.fov > 0;
  const f = persp ? h / 2 / Math.tan(camera.fov * Math.PI / 360) : camera.ppu;   // px per unit (at depth 1 in perspective)
  const [ox, oy] = camera.offset || [0, 0];
  const fx = persp ? f : camera.ppux || f;   // across

  function toScreen(u, v) {
    const d = sub(add(add(frame.o, frame.x, u), frame.y, v), eye);
    const k = persp ? f / Math.max(dot(d, fwd), 1e-9) : f;
    return [ox + w / 2 + dot(d, right) * (persp ? k : fx), oy + h / 2 - dot(d, up) * k];
  }

  /** Where the ray under the pointer meets the plane; null when it runs along the plane or meets it behind the eye. */
  function toSketch(x, y) {
    const a = (x - ox - w / 2) / fx, b = (h / 2 - (y - oy)) / f;
    const from = persp ? eye : add(add(eye, right, a), up, b);
    const dir = persp ? add(add(fwd, right, a), up, b) : fwd;
    const down = dot(dir, frame.n);
    if (Math.abs(down) < 1e-9 * Math.hypot(...dir)) return null;
    const t = dot(sub(frame.o, from), frame.n) / down;
    if (t < 0) return null;
    const p = sub(add(from, dir, t), frame.o);
    return [dot(p, frame.x), dot(p, frame.y)];
  }

  /** Pixels per sketch unit along u and along v at (u, v): for pick distances and snap sizes. */
  function scaleAt(u, v) {
    const e = 1e-3, len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) / (2 * e);
    return { u: len(toScreen(u - e, v), toScreen(u + e, v)), v: len(toScreen(u, v - e), toScreen(u, v + e)) };
  }

  /** The angle between the way the camera looks and the plane, degrees. */
  const tilt = Math.asin(Math.min(1, Math.abs(dot(fwd, frame.n)))) * 180 / Math.PI;
  const edgeOn = () => tilt < EDGE_DEG;

  const square = !persp && dot(fwd, frame.n) < -1 + 1e-12 && dot(right, frame.x) > 1 - 1e-9 && dot(up, frame.y) > 1 - 1e-9;

  /**
   * The { cx, cy, s } of the editor on a W × H canvas: the sketch point in its middle (null when edge-on: the caller keeps the
   * last one) and the camera's own scale, which is what a length in the plane measures where it is not foreshortened.
   */
  function view(W = w, H = h) {
    const c = edgeOn() ? null : toSketch(W / 2, H / 2);
    const s = persp ? f / Math.max(dot(sub(frame.o, eye), fwd), 1e-9) : f;
    return c ? { cx: c[0], cy: c[1], s } : { s };
  }

  /**
   * The canvas transform [a, b, c, d, e, f] that takes the square-on picture of the sketch (the old formula with `flat`
   * = { cx, cy, s } on a canvas of `size`) to this camera's picture. Parallel camera only (there it is exact): what is
   * drawn under it lies in the plane. null for a perspective camera.
   */
  function affine(flat, size) {
    if (persp) return null;
    const o = toScreen(flat.cx, flat.cy), pu = toScreen(flat.cx + 1, flat.cy), pv = toScreen(flat.cx, flat.cy + 1);
    const a = (pu[0] - o[0]) / flat.s, b = (pu[1] - o[1]) / flat.s, c = -(pv[0] - o[0]) / flat.s, d = -(pv[1] - o[1]) / flat.s;
    const mx = size.w / 2, my = size.h / 2;
    return [a, b, c, d, o[0] - a * mx - c * my, o[1] - b * mx - d * my];
  }

  return { toScreen: (u, v) => toScreen(u, v), toSketch, scaleAt, edgeOn, square, tilt, view, affine };
}

/** Distance in px from (x, y) to the polyline `pts` (screen px), with the nearest segment and how far along it: { d, i, t }. */
export function polylineNear(pts, x, y) {
  let best = { d: Infinity, i: 0, t: 0 };
  if (pts.length === 1) return { d: Math.hypot(x - pts[0][0], y - pts[0][1]), i: 0, t: 0 };
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
    const d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
    if (d < best.d) best = { d, i, t };
  }
  return best;
}
