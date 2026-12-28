/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-edit-words.js — MW.1613: the messages of the `part` calls of a TypeScript script that read and change steps (DOM-free).
 * A key in the language files wins; until a translation run has added it, the English here is shown.
 */
import { t, has, fill } from './i18n.js';

export const PART_EDIT_EN = {
  'script.ts.err.part_no_step': 'there is no step "{name}"; the steps are: {names}',
  'script.ts.err.part_many_steps': 'several steps are called "{name}"; use the id ({ids})',
  'script.ts.err.part_wrong_kind': 'step "{name}" is a {kind}, not a {asked}',
  'script.ts.err.part_removed': 'step "{name}" was removed earlier in this script',
  'script.ts.err.part_move_self': 'a step cannot be moved next to itself',
  'script.ts.err.part_not_sketch': '"{name}" is not a sketch',
  'script.ts.err.part_callback': '{call} takes a function that changes the sketch: step.sketch(s => { … })',
  'script.ts.err.part_no_param': 'there is no parameter "{name}"; the parameters are: {names}',
  'script.ts.err.part_unit': '{call}: unit is mm, cm, m, in, ft, deg or rad',
  'script.ws.part.changed': 'The history was changed ({n} changes). One Undo takes them all back.',   // console line after a script changed steps
  'script.ts.err.part_changed': 'The part was changed while the script ran, so nothing of the run was applied. Run the script again.',
};

export const pt = (key, vars = {}) => (has(key) ? t(key, vars) : fill(PART_EDIT_EN[key] ?? key, vars));
