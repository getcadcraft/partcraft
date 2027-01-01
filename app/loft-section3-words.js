/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1716 (a flat closed loop of a 3D sketch as a loft section), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

/* For translators: "loft" = a solid through a series of outlines ("sections"); "loop" = curves joined end to end into a closed outline;
   "3D sketch" = a drawing whose points are anywhere in space; "flat" = all of it lies in one plane. Lengths are in millimeters. */
export const LOFT_SECTION3_WORDS = {
  'model.loft3.gone': '{name}: a curve the section used is gone',
  'model.loft3.empty': '{name} has no curves to make a section from',
  'model.loft3.loops': '{name} holds {n} closed loops. Pick the curves of one loop as the section.',
  'model.loft3.branch': '{name}: three or more curves meet at ({at}). A section needs one loop.',
  'model.loft3.open': '{name}: the loop is open between ({a}) and ({b})',
  'model.loft3.flat': '{name}: the loop is not flat. It is {d} mm out of its plane.',
  'model.loft3.cross': '{name}: the loop crosses itself',
  'model.loft3.small': '{name}: the loop has no size',
  'model.loft3.meet': '{name}: a loop with an intersection curve cannot be a section. Draw the loop with lines, arcs or splines.',
  'model.loft3.overlap': '{name}: one curve cannot be both a section and a guide rail or the centerline',
  'model.loft3.tip_spline': 'A loft into a point cannot take a spline section',
  'ui.design.loft3.item': '{name}, {n} curves',
  'ui.design.loft3.item_one': '{name}, 1 curve',
  'ui.design.loft3.pick': 'Pick 3D sketch loop',
  'ui.design.loft3.picking': 'Click a curve of a 3D sketch in the view (Esc to stop)',
  'ui.design.loft3.armed': 'Click a curve of a flat closed loop in a 3D sketch. It becomes a section of {name}.',
  'ui.design.loft3.added': '{name}: {n} curves added as a section',
  'ui.design.loft3.nothing': 'No curve of a 3D sketch there',
  'ui.design.loft3.used': '{name}: that curve is already in use by this loft',
  'ui.design.loft3.undo': 'Add section',
};

/** The string in the page's language, else the English above; any other key goes to t(). */
export const loft3Words = (key, vars = {}) => (LOFT_SECTION3_WORDS[key] === undefined || has(key) ? t(key, vars) : fill(LOFT_SECTION3_WORDS[key], vars));
