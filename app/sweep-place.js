/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sweep-place.js — a Sweep whose profile is carried to the start of the path (MW.1662; DOM-free, our own construction).
 *
 *   placedFrame(frame, point, tangent, turnDeg) → { o, x, y, n }
 * The profile's sketch plane is moved so that the sketch origin sits on `point`, and turned by the smallest turn that makes it square
 * to `tangent`, so the sketch's X stays as close to its own direction as that allows (the plane may face either way along the path:
 * the side needing the smaller turn is taken). `turnDeg` then turns the profile about the path, from the sketch's X towards its Y.
 */
import * as V from './vec.js';

export function placedFrame(frame, point, tangent, turnDeg = 0) {
  let t = V.norm(tangent);
  if (V.dot(frame.n, t) < -1e-9) t = V.mul(t, -1);
  const from = V.norm(frame.n), axis = V.cross(from, t), c = V.dot(from, t);
  const turned = (v) => V.add(V.add(V.mul(v, c), V.cross(axis, v)), V.mul(axis, V.dot(axis, v) / (1 + c)));
  let x = V.norm(turned(frame.x));
  x = V.norm(V.sub(x, V.mul(t, V.dot(x, t))));
  const a = (Number(turnDeg) || 0) * Math.PI / 180;
  if (a) x = V.norm(V.add(V.mul(x, Math.cos(a)), V.mul(V.cross(t, x), Math.sin(a))));
  return { ...frame, o: [...point], x, y: V.cross(t, x), n: t };
}
