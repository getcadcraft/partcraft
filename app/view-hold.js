/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-hold.js — holding the 3D view flat on one of its six sides (0.16 MW.1249). DOM-free, import-free; view3d.js applies
 * it, view-hold-ui.js offers it. A held view cannot be turned; it can be panned, zoomed, rolled and sent to another side.
 *
 *   sideOfDir(dir)        dir = from the eye towards the model, PartCraft's world (Y up) → 'front' | 'back' | 'top' |
 *                         'bottom' | 'right' | 'left' within SIDE_TOLERANCE degrees, else null. The names are the view cube's.
 *   sideOf(view)          the same for a view { dir }
 *   hold(view, side)      view = { dir, up, persp, target, zoom } → { side, before } (before = a copy) or null without a side
 *   release(state)        → the view as it was before the hold (a copy), or null
 *   allows(action)        'orbit' no; 'pan', 'zoom', 'arrow' (the 90° arrows) and 'side' (another side) yes
 */
export const SIDE_TOLERANCE = 0.5;   // degrees

export const SIDE_DIRS = Object.freeze({
  front: Object.freeze([0, 0, -1]), back: Object.freeze([0, 0, 1]), top: Object.freeze([0, -1, 0]),
  bottom: Object.freeze([0, 1, 0]), right: Object.freeze([-1, 0, 0]), left: Object.freeze([1, 0, 0]),
});

export function sideOfDir(dir) {
  const l = Math.hypot(dir?.[0], dir?.[1], dir?.[2]);
  if (!(l > 0)) return null;
  const min = Math.cos(SIDE_TOLERANCE * Math.PI / 180);
  for (const [name, d] of Object.entries(SIDE_DIRS)) if ((dir[0] * d[0] + dir[1] * d[1] + dir[2] * d[2]) / l >= min) return name;
  return null;
}
export const sideOf = (view) => sideOfDir(view?.dir);

const copy = (v) => ({ dir: [...v.dir], up: [...v.up], persp: !!v.persp, target: [...v.target], zoom: v.zoom });

export function hold(view, side = sideOf(view)) {
  return side && SIDE_DIRS[side] ? { side, before: copy(view) } : null;
}
export function release(state) {
  return state ? copy(state.before) : null;
}
export function allows(action) {
  return action === 'pan' || action === 'zoom' || action === 'arrow' || action === 'side';
}
