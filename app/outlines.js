/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * outlines.js — 0.14 MW.387: Solid from outlines (DOM-free; Node tests read it too).
 *   outlines { sketches: [sketch id] (two or three closed sketches on planes that are not parallel), op: 'add' | 'cut' | 'intersect' | 'new' }
 * Each sketch is extruded both ways along its plane normal and the extrusions are intersected; the part gets that body the way
 * Extrude does (Join, Cut, Intersect with the part, New body).
 *
 * Length rule (outlineHalf): the extrusion of a sketch reaches, on each side of its plane, as far as the farthest corner of any
 * of the outlines lies from that plane (a corner of the outlines' own boxes), plus a margin of 1 % and 1 mm, so it always covers
 * the box of the other sketches and no length has to be worked out by hand.
 * Built by the mesh kernel (outlines-mesh.js); Exact Solids builds the part with the mesh kernel for this feature (it is not in KRN_BUILT).
 */
import * as V from './vec.js';
import { t } from './i18n.js';

export const OUTLINE_MIN = 2, OUTLINE_MAX = 3;
export const OUTLINE_OPS = ['add', 'cut', 'intersect', 'new'];
export const OUTLINES_LABELS = { get outlines() { return t('model.feature.outlines'); } };
export const OUTLINES_BASE = { outlines: 'Outlines' };
export const OUTLINES_ICONS = { outlines: 'bounding-box-circles' };
export const OUTLINES_DEFAULTS = { outlines: () => ({ sketches: [], op: 'add' }) };

/** The sketch ids a feature depends on. */
export const outlinesDeps = (f) => (f.type === 'outlines' && Array.isArray(f.sketches) ? f.sketches.filter((s) => typeof s === 'string') : []);
export const usesOutlines = (part) => part.features.some((f) => f.type === 'outlines');

/** How far each side of a sketch's plane the extrusion reaches, for planes given as frames { o, n } and points in world space. */
export function outlineHalf(frames, pointsBySketch) {
  const all = pointsBySketch.flat();
  return frames.map((fr) => {
    let m = 0;
    for (const p of all) m = Math.max(m, Math.abs(V.dot(V.sub(p, fr.o), fr.n)));
    return m * 1.01 + 1;
  });
}

/**
 * What is wrong with the picks, as { key, vars } (a language key under outlines.err.*) or null.
 * `sketches` = [{ id, name, frame: { o, n }, closed: bool }].
 */
export function outlinesProblem(sketches) {
  if (sketches.length < OUTLINE_MIN || sketches.length > OUTLINE_MAX) return { key: 'outlines.err.count', vars: {} };
  for (const s of sketches) if (!s.closed) return { key: 'outlines.err.open', vars: { sketch: s.name } };
  for (let i = 0; i < sketches.length; i++) for (let j = i + 1; j < sketches.length; j++) {
    const a = sketches[i], b = sketches[j];
    if (a.id === b.id) return { key: 'outlines.err.same', vars: { sketch: a.name } };
    if (V.len(V.cross(a.frame.n, b.frame.n)) < 1e-6) return { key: 'outlines.err.parallel', vars: { a: a.name, b: b.name } };
  }
  return null;
}

export function readOutlines(f, g, c) {
  const need = (ok) => { if (!ok) throw new Error(t('outlines.file.bad', { name: g.name })); };
  need(Array.isArray(f.sketches) && f.sketches.length >= 0 && f.sketches.length <= OUTLINE_MAX);
  need(f.sketches.every((s) => typeof s === 'string' && c.ids.has(s) && c.types.get(s) === 'sketch'));
  need(OUTLINE_OPS.includes(f.op));
  Object.assign(g, { sketches: [...f.sketches], op: f.op });
}
