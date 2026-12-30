/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English of MW.1690's new keys, used until lang/en.json holds them. */
/**
 * weld-path-words.js: 0.16 MW.1690: the words of weld beads along a path, in a part with one body and on sheet metal.
 * lang/*.json is written by the translation run only, so the English stands here under the key each string will have there;
 * a key the catalogue holds wins.
 */
import { t, has, fill } from './i18n.js';

export const WELD_PATH_EN = {
  'mw1690.mode': 'Along a path',
  'mw1690.section': 'Section',
  'mw1690.round': 'Round',
  'mw1690.triangle': 'Triangular',
  'mw1690.d': 'Diameter (mm)',
  'mw1690.turn': 'Turn angle (degrees)',
  'mw1690.run': 'Along the path',
  'mw1690.paths': 'Paths',
  'mw1690.add_sketch': 'Add a whole sketch',
  'mw1690.add_choose': 'Choose a sketch',
  'mw1690.curve': '{sketch}: {kind}, {len} mm',
  'mw1690.lost': '{sketch}: the path is gone',
  'mw1690.lost_deleted': 'A deleted sketch: the path is gone',
  'mw1690.remove': 'Remove',
  'mw1690.remove_label': 'Remove path {n}',
  'mw1690.empty': 'No paths picked yet.',
  'mw1690.kind_line': 'line',
  'mw1690.kind_arc': 'arc',
  'mw1690.kind_circle': 'circle',
  'mw1690.kind_curve': 'curve',
  'mw1690.kind': 'Path',
  'mw1690.joint': '{n}. Path, {len} mm, {size}',
  'mw1690.joint_off': 'Path, {len} mm, {size} (not welded)',
  'mw1690.joint_tight': 'Path, {len} mm: not welded, the path bends too tightly for the section',
  'mw1690.joint_branch': 'Path, {len} mm: not welded, three or more picked curves meet at one point',
  'mw1690.size_round': 'round {d} mm',
  'mw1690.size_triangle': 'triangle, leg {d} mm',
  'mw1690.note': 'A bead along a path is tied to no joint and no face. It runs wherever the path runs. Curves that join end to end run as one bead.',
  'mw1690.sum': 'Beads: {n}. Weld length in all: {len} mm.',
  'mw1690.lost_row': 'Weld {i} (Path): not made, {why}',
  'mw1690.why_gone': 'the sketch or the curve is gone.',
  'mw1690.head': 'Path beads',
  'mw1690.needs_two': '{mode} (needs two bodies)',
  'mw1690.solid_only': '{mode} (solid bodies only)',
  'mw1690.sheet_note': 'This part is sheet metal. Found joints, plug and slot, spot, seam, projection and flare welds are for solid bodies; use Along a path or Along picked edges.',
  'mw1690.flat': 'Weld beads are left out of the flat pattern.',
  'mw1690.err_none': 'No path is picked. Pick sketch curves, or add a whole sketch.',
  'mw1690.err_missing': 'Picked paths with no bead, because the sketch or the curve is gone: {n}.',
  'mw1690.err_empty': 'The picked sketches hold no curve a bead can follow.',
  'mw1690.err_tight': 'Paths not welded, because they bend too tightly for the section: {n}.',
  'mw1690.err_branch': 'Paths where three or more curves meet at one point are not welded.',
  'mw1690.err_sheet': 'This Weld mode is for solid bodies. On sheet metal use Along a path or Along picked edges.',
};
export const wa = (key, vars = {}) => (has(key) ? t(key, vars) : fill(WELD_PATH_EN[key] ?? key, vars));
