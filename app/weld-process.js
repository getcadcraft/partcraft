/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-process.js — the welding process said on a Weld step, and the surface its bead is drawn with (DOM-free). A picture of
 * the surface only: nothing is worked out about the weld itself, and no geometry changes.
 *
 * The step keeps `process` (absent = not said) and `surface: false` (only when the surface is unticked).
 */

export const WELD_PROCESSES = ['', 'stick', 'wire', 'tig', 'spot'];
export const WELD_SURFACES = ['ripples', 'bands', 'cups', 'puddles'];
export const WELD_MARKS_MOST = 400;   // marks along one bead, at most

export const cleanProcess = (v) => (WELD_PROCESSES.includes(v) ? v : '');
export const surfaceOf = (process) => ({ stick: 'ripples', wire: 'bands', tig: 'cups', spot: 'puddles' })[cleanProcess(process)] || '';

/**
 * What the pattern of one bead looks like, from its size in mm: `leg` (a fillet's leg) or, for a round bead, `width`; `length`
 * along the bead. → { kind, pitch (mm from mark to mark), depth (mm, for the shading only) } or null when not said.
 * Ripples sit about half the size apart, bands and cups the size; a short bead still has two marks, a long one at most
 * WELD_MARKS_MOST. Puddles: one for each tack or spot; a long bead has a row of them about twice the size apart.
 */
export function surfaceSpec(process, { leg, width, length }) {
  const kind = surfaceOf(process);
  const size = leg > 0 ? leg : width;
  if (!kind || !(size > 0) || !(length > 0)) return null;
  let pitch;
  if (kind === 'puddles') pitch = length / Math.min(WELD_MARKS_MOST, length > 4 * size ? Math.round(length / (2 * size)) : 1);
  else pitch = Math.min(length / 2, Math.max(length / WELD_MARKS_MOST, kind === 'ripples' ? size / 2 : size));
  return { kind, pitch, depth: Math.min(1.5, 0.12 * size) };
}
