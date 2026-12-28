/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1668 (the corners of a filleted rim), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

export const RIM_CORNER_WORDS = {
  'ui.rimcorner.label': 'Corners',
  'ui.rimcorner.handed': 'Fillet of an inside corner',
  'model.rimcorner.developer': 'This builder does not round an inside corner where two picked edges meet. Turn it off to build this Fillet.',
  'ui.rimcorner.auto': 'Mitred',
  'ui.rimcorner.swept': 'Swept inside',
  'ui.rimcorner.note': 'Where two rounded edges meet on a face. Outside corners are always mitred; Swept rounds the inside corners without a crease.',
  'xch.swm.note.rim_swept': '{name}: the swept inside corners are SolidWorks\' own to make; check them.',
  'app.rimcorner.undo': 'Fillet corners',
  'script.ts.err.part_corners': 'part.{call}: corners must be \'auto\' or \'swept\'',
  'kernel.mesh.fillet_rim_mitred': '{what}: corners mitred. Outside: {out}. Inside: {inside}.',
  'kernel.mesh.fillet_rim_swept': '{what}: outside corners mitred: {out}. Inside corners swept: {inside}.',
  'kernel.mesh.rim_swept_square': 'Swept inside needs both walls square to the rounded face. The walls at edges {a} and {b} lean. Set Corners to Mitred.',
  'kernel.mesh.rim_swept_same': 'Swept inside needs the same round on both edges at a corner; edges {a} and {b} differ. Set Corners to Mitred.',
  'kernel.mesh.round_too_big_rim': 'Edges {a} and {b}: a {size} mm round on both does not fit, the face between them is only {room} mm wide. The largest radius that works is {max} mm.',
};

/** The string in the page's language, else the English above. */
export const rimWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(RIM_CORNER_WORDS[key], vars));
