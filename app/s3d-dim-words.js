/* SPDX-License-Identifier: Apache-2.0 */
/**
 * s3d-dim-words.js — MW.1697: the words of the 3D sketch's Diameter and Length dimensions. The English stands here until the
 * keys are in lang/en.json (a translator note stands above each); `tw` takes the language file's string as soon as it has one.
 */
import { t, has, fill } from './i18n.js';

export const S3D_DIM_WORDS = {
  // translator: 3D sketch: choice and relation list row: the dimension sizes an arc or circle by its diameter
  's3d.rel.diameter': 'Diameter',
  // translator: 3D sketch: choice and relation list row: the dimension is the length of an arc measured along the curve
  's3d.rel.arclength': 'Length',
  // translator: 3D sketch: tooltip and accessible name of the small choice of what a dimension on an arc or circle measures
  's3d.dim.kind': 'What the dimension measures',
  // translator: 3D sketch: reading for a picked arc or circle; {d} already carries the diameter sign Ø
  's3d.arc.reading_dia': '{id}: radius {r} mm, diameter {d} mm, length {len} mm',
  // translator: 3D sketch: status line for a dimension value that cannot be used
  's3d.bad_round': 'Type a size more than 0. A length along an arc whose radius or diameter is set must be less than a full turn.',
  // translator: 3D sketch: a kind change dropped the equation that drove the value
  's3d.dim.equation_dropped': 'The equation was removed: the value is now a plain number.',
  // translator: 3D sketch: the typed text is not a number and not an equation that works; {why} says what is wrong
  's3d.dim.bad_equation': 'This value could not be read: {why}',
};

/** The string for key: the language file's own when it has one, else the English above. */
export const tw = (key, vars = {}) => (has(key) || S3D_DIM_WORDS[key] === undefined ? t(key, vars) : fill(S3D_DIM_WORDS[key], vars));
