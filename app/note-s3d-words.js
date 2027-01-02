/* SPDX-License-Identifier: Apache-2.0 */
/**
 * note-s3d-words.js — MW.1710: the words of notes on a 3D sketch. The English stands here until the keys are in lang/en.json
 * (a translator note stands above each); `nw` takes the language file's string as soon as it has one.
 */
import { t, has, fill } from './i18n.js';

export const NOTE_S3D_WORDS = {
  // translator: notes list: what a note is on in a 3D sketch, after the sketch's name ("3D sketch 2, point P1"); {id} = the item's code
  'notes.item.point': 'point {id}',
  // translator: notes list: a line of a 3D sketch
  'notes.item.line': 'line {id}',
  // translator: notes list: an arc of a 3D sketch
  'notes.item.arc': 'arc {id}',
  // translator: notes list: a circle of a 3D sketch
  'notes.item.circle': 'circle {id}',
  // translator: notes list: a spline of a 3D sketch
  'notes.item.spline': 'spline {id}',
  // translator: notes list: a blend curve of a 3D sketch, the curve that joins the ends of two others
  'notes.item.blend': 'blend {id}',
  // translator: notes list: a curve of a 3D sketch along which two faces of the model meet
  'notes.item.meet': 'intersection curve {id}',
  // translator: notes list: one straight side of a spline's control polygon; {n} = the side's number
  'notes.item.side': 'side {n} of spline {id}',
  // translator: hint under the 3D sketch panel while the Note command is on, pointer over nothing
  'notes.s3d.hint': 'Note: click a line, arc, circle, spline or point of the sketch.',
  // translator: the same hint with the pointer over an item; {item} = for example "arc A1"
  'notes.s3d.hint.on': 'Click to pin a note to {item}.',
  // translator: status line: a note was asked for on a 3D sketch that has not been finished yet
  'notes.s3d.unfinished': 'Finish this new 3D sketch first, then open it to pin notes to it.',
};

/** The string for key: the language file's own when it has one, else the English above. */
export const nw = (key, vars = {}) => (has(key) || NOTE_S3D_WORDS[key] === undefined ? t(key, vars) : fill(NOTE_S3D_WORDS[key], vars));
