/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of Two doors, put into the catalog until the language files carry them. */
/**
 * boxlid-doors-words.js — 0.16 MW.1606: the words of Box and lid's two doors. A language file's own entry always wins.
 */
import { has, lazyStrings } from './i18n.js';

export const BOXLID_DOORS_EN = {
  'boxlid.ui.lids.doors': 'Two doors',
  'boxlid.field.door_gap': 'Gap between the doors',
  'boxlid.ui.doors_hinge_on': 'Each door hinges on its own long wall, so the hinge is switched on.',
  'boxlid.ui.doors_facts': 'Two doors, each {l} x {w} mm, {gap} mm apart. Each door swings {open} degrees.',
  'boxlid.ui.doors_magnets': 'Magnets to buy: {magnets}. Two in each door and two facing them in the end walls, beside the gap.',
  'boxlid.err.doors_gap_range': 'The gap between the doors must be {min} to {max} mm.',
  'boxlid.err.doors_hinge': 'Two doors are held by their hinges: switch the hinge on.',
  'boxlid.err.doors_latch': 'Doors cannot have a latch: there is no wall at their free edges. Use magnets.',
  'boxlid.err.doors_gap': 'The doors reach {depth} mm below their hinges and would catch on each other: make the gap at least {min} mm.',
  'boxlid.err.doors_step_deep': 'The doors reach {depth} mm below their hinges and would catch on each other even with the widest gap: make the step at most {max} mm deep.',
  'boxlid.err.doors_magnet_narrow': 'Each door needs room for its magnets beside the gap: make the box at least {min} mm wide.',
  'boxlid.err.doors_label_magnet': 'The label would thin the door too much over the magnets: make it at most {max} mm long, or the lid thicker.',
};

/** Put the English into the page's catalog. */
export function boxlidDoorStrings() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(BOXLID_DOORS_EN)) if (!has(k)) strings[k] = v;
}
