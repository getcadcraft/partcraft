/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kicad-asm-words.js — MW.1644: the words of a circuit board opened as an assembly. The English stands here until the keys are in
 * lang/en.json (a translator note stands above each); `tp` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const BOARD_ASM_WORDS = {
  // translator: title of the small box asked when a circuit board file is opened
  'kicad.asm.ask_title': 'Open {name}',
  // translator: label above the two choices
  'kicad.asm.open_as': 'Open as:',
  // translator: choice: the board and each component as parts of an assembly
  'kicad.asm.as_assembly': 'Assembly: a Board part and one component per reference',
  // translator: choice: everything in one part
  'kicad.asm.as_part': 'One part',
  // translator: button that opens the board
  'kicad.asm.open': 'Open',
  // translator: name of the undo step that brings the board and its components in
  'kicad.asm.undo': 'Open circuit board',
  // translator: name of the undo step that places the part models
  'kicad.asm.undo_models': 'Place part models',
  // translator: limits of a board opened as an assembly, shown in the board report
  'kicad.asm.limits': 'As an assembly: the Board is its own part, each model file is one part placed once per reference, and parts without a model are boxes with a guessed height. VRML and free-form models stay triangles, and copper and mask layers are reference pictures. At most {placed} models and {tris} model triangles are placed.',
  // translator: the board has too many holes for exact faces. {n} holes and slots, {limit} the most
  'kicad.asm.many_drills': 'This board has {n} holes and slots. Above {limit} the Board part is built as triangles.',
  // translator: status line after the assembly is made
  'kicad.asm.opened': '{name}: opened as an assembly ({models} models, {boxes} boxes).',
};

/** The string for key: the language file's own when it has one, else the English above. */
export const tp = (key, vars = {}) => (has(key) || BOARD_ASM_WORDS[key] === undefined ? t(key, vars) : fill(BOARD_ASM_WORDS[key], vars));
