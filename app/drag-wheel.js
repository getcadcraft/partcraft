/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drag-wheel.js — 0.16 MW.1307: the mouse wheel while something other than a feature arrow is dragged or drawn (a sketch point, curve or
 * selection, the line being drawn, the turn ring of Move body, a part of an assembly, the rim, deform and bridge markers). One rule for
 * all of them: the step of handle-math.js wheelStep (the Length step and Angle step of Settings; empty = the round step for the size of
 * what is dragged; Shift ten times, Ctrl a tenth). DOM-free: Node-tested in tools/partcraft-test/test-drag-wheel.mjs.
 *
 *   setStepSource(fn)                 fn() → { lengthStep, angleStep } from the settings (partcraft.js sets it once)
 *   dragStep({ kind: 'length' | 'angle' | 'factor', size, shift, ctrl, lengthStep, angleStep }) → one notch; a factor (no unit) is 0.1
 *   alongDrag(v0, dir, notches, step) → v0 moved `notches` steps along `dir` (no direction: along the first axis)
 *   heading(from, to, min)            → the unit direction of a drag, the first axis while it has not moved `min`
 *   roundStep(v, notches, step, min)  → v moved to the next round multiple of `step` per notch (23.4: up 24, 25; down 23, 22), not below min (0.16 MW.1498)
 *   takeNotch(held, e)                → whole notches of a wheel event (up = +1); the event is taken: no zoom of the view or the page.
 *                                       `held` keeps the sum of a trackpad's small deltas
 */
import { wheelStep, wheelNotches } from './handle-math.js';

let source = () => ({});
export function setStepSource(fn) { source = fn; }

export function dragStep({ kind = 'length', size = 0, shift = false, ctrl = false, lengthStep, angleStep } = {}) {
  const set = source() || {};
  const h = kind === 'angle' ? { kind: 'revolve' } : kind === 'factor' ? { kind: 'offset', step: 0.1 } : { kind: 'extrude' };
  return wheelStep(h, size, { shift, ctrl, lengthStep: kind === 'factor' ? null : lengthStep ?? set.lengthStep ?? null, angleStep: angleStep ?? set.angleStep ?? null });
}

export function heading(from, to, min = 1e-9) {
  const d = to.map((v, i) => v - from[i]), l = Math.hypot(...d);
  return l > min ? d.map((v) => v / l) : from.map((_, i) => (i === 0 ? 1 : 0));
}

export function alongDrag(v0, dir, notches, step) {
  const d = heading(v0.map(() => 0), dir || v0.map(() => 0));
  return v0.map((v, i) => Number((v + d[i] * notches * step).toFixed(6)));
}

export function roundStep(v, notches, step, min = 0) {
  if (!notches || !(step > 0)) return v;
  const q = v / step, k = notches > 0 ? Math.floor(q + 1e-6) + notches : Math.ceil(q - 1e-6) + notches;
  return Math.max(min, Number((k * step).toFixed(6)));
}

export function takeNotch(held, e) {
  e.preventDefault();
  e.stopImmediatePropagation();
  const { n, acc } = wheelNotches(held.acc || 0, e);
  held.acc = acc;
  return n;
}
