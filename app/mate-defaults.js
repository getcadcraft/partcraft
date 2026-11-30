/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mate-defaults.js — how the standard-part templates mate, written onto the part when it is made (0.12 ORS4.16). The diameters come
 * from the standard-part tables only (shapes/parts.js): a screw or washer goes into a hole for which it is the largest size of
 * its table that is not larger than the hole (so up to, not including, the next size; the last size takes its own diameter), a
 * screw also into a tapped hole of its thread; a nut goes onto a shaft, and a bearing onto a shaft, of its own bore within SAME.
 */
import { partSizes } from './shapes/parts.js';

export const SAME = 0.05;   // mm: two diameters this close are the same size (a modeling tolerance, not a fit)
const own = { kind: 'fixed', o: [0, 0, 0], n: [0, -1, 0] };   // every template's seat face: its own base plane, facing down
const rule = (into, dmin, dmax, joint, extra = {}) => ({ into, face: { ...own, o: [...own.o], n: [...own.n] }, at: [0, 0, 0], dmin: +dmin.toFixed(4), dmax: +dmax.toFixed(4), joint, angle: 0, offset: 0, ...extra });

/** The thread or bore diameter of every size of a family, in table order. */
const diameters = (family) => partSizes(family).map((z) => ({ size: z.size, d: family === 'iso7089' ? Number(z.size) : z.d }));

export function defaultMate(family, size) {
  const list = diameters(family);
  const k = list.findIndex((z) => z.size === size);
  if (k < 0) return null;
  const d = list[k].d;
  const upTo = list[k + 1] ? list[k + 1].d - 0.001 : d + 0.001;
  switch (family) {
    case 'iso4017': case 'iso4014': case 'asme-hex-bolt': return rule('hole', d - 0.001, upTo, 'rigid', { thread: +d.toFixed(4) });
    case 'iso7089': return rule('hole', d - 0.001, upTo, 'rigid');
    case 'iso4032': case 'asme-hex-nut': return rule('shaft', d - SAME, d + SAME, 'rigid');
    case 'iso15': return rule('shaft', d - SAME, d + SAME, 'revolute');
    default: return null;
  }
}
