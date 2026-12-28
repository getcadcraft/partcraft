/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English of MW.1727's new keys, used until lang/en.json holds them. */
/**
 * weld-corner-words.js: 0.16 MW.1727: the words of a structural member's corners set one by one.
 * lang/*.json is written by the translation run only, so the English stands here under the key each string will have there;
 * a key the catalog holds wins.
 */
import { t, has, fill } from './i18n.js';

export const WELD_CORNER_EN = {
  'mw1727.gap': 'Weld gap (mm)',   // field: the gap left between two members at a corner, in the part's unit
  'mw1727.clear': 'Coped clearance (mm)',   // field: how far a coped end stands off the member it fits against
  'mw1727.head': 'Corners',
  'mw1727.type': 'Type',
  'mw1727.through': 'Runs through',
  'mw1727.through_keep': 'As now',
  'mw1727.member': 'Member {n}',
  'mw1727.apply': 'Apply to ticked',
  'mw1727.tick_all': 'Tick all',
  'mw1727.tick_none': 'Tick none',
  'mw1727.reset': "Back to the frame's setting",
  'mw1727.corner': 'Corner {n}: members {a} and {b}',
  'mw1727.tee': 'T joint {n}: member {a} on member {b}',
  'mw1727.many': 'Corner {n}: members {list} (three or more ends: follows the frame and cannot be set)',
  'mw1727.from_frame': "frame's setting",
  'mw1727.from_own': 'own setting',
  'mw1727.runs': 'member {n} runs through',
  'mw1727.gap_value': 'gap {v}',
  'mw1727.clear_value': 'clearance {v}',
  'mw1727.no_miter': 'A T joint cannot be mitred: choose Butt or Coped.',
  'mw1727.applied': { one: '{n} corner set.', other: '{n} corners set.' },
  'mw1727.lost': '{names}: no longer a corner',
  'mw1727.lost_line': '{sketch}, line {line}',
  'mw1727.remove': 'Remove',
  'mw1727.gone': 'Member {n}: its sketch line is gone, so it is left out.',
  'mw1727.gusset_short': 'The gap is as long as the gusset: make the gusset larger.',
  'mw1727.slot': "Weld gaps and corners set one by one are not offered for slotted profile: its joints have rules of their own.",
  'mw1727.hint': 'Click a member near a corner in the view to tick it. Ctrl or Shift and click adds more.',
  'mw1727.status': '{corner}',
  'mw1727.err.gap_long': 'The weld gap {gap} mm is not shorter than the shorter member at that corner (members {a} and {b}: {len} mm).',
  'mw1727.undo': 'Set corners',
  'mw1727.undo_gap': 'Weld gap',
  'mw1727.undo_clear': 'Coped clearance',
  'mw1727.undo_remove': 'Remove a lost corner',
};
export const cw = (key, vars = {}) => (has(key) ? t(key, vars) : typeof WELD_CORNER_EN[key] === 'object' ? fill(WELD_CORNER_EN[key][vars.n === 1 ? 'one' : 'other'], vars) : fill(WELD_CORNER_EN[key] ?? key, vars));
