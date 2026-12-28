/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1662 (curvature loft ends, closed loft, sweep profile position), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

/* For translators: "loft" = a solid through a series of outlines ("sections"); "closed loft" = a ring, the last section joins the first;
   "curvature" = how strongly a surface bends; "sweep" = a solid made by carrying an outline ("profile") along a path. */
export const LOFT_RING_WORDS = {
  'ui.design.loft.cond_curvature': 'Curvature to the faces',
  'ui.design.loft.closed': 'Closed',
  'ui.design.loft.undo_closed': 'Closed loft',
  'ui.design.loft.closed_ends': 'A closed loft is a ring: it has no ends, so Start and End do not apply.',
  'ui.design.loft.measure_start': 'Start, measured: angle {angle}°, curvature difference {dk} 1/mm.',
  'ui.design.loft.measure_end': 'End, measured: angle {angle}°, curvature difference {dk} 1/mm.',
  'ui.design.sweep.profile_at': 'Profile position',
  'ui.design.sweep.profile_drawn': 'Where it is drawn',
  'ui.design.sweep.profile_start': 'At the start of the path',
  'ui.design.sweep.profile_turn': 'Turn (degrees)',
  'ui.design.sweep.undo_profile': 'Profile position',
  'ui.design.sweep.profile_note': 'The sketch origin goes to the start of the path and the profile stands square to the path there. The sketch itself does not move.',
  'model.loft.closed_three': 'A closed loft needs three or more sections',
  'model.loft.closed_point': 'A closed loft cannot have a point as a section',
  'model.loft.closed_center': 'A closed loft cannot follow a centerline. Clear the centerline or clear Closed.',
  'model.loft.closed_rail_open': '{guide} is an open curve. On a closed loft every guide curve must be closed.',
  'model.loft.closed_failed': 'The closed loft could not be made through these sections',
  'model.loft.curve_center': 'Curvature to the faces cannot be used with a centerline. Choose Tangent, or clear the centerline.',
  'model.loft.end_no_curve': 'The faces beside {section} have no curvature that can be read, so the loft cannot take it up',
  'model.loft.end_sharp': 'There is a sharp edge of the part under {section}, so there is no curvature to take up there',
  'model.loft.needs_solids': 'A closed loft and Curvature to the faces need Exact Solids',
  'model.sweep.needs_solids': 'Profile position at the start of the path needs Exact Solids',
};

/** The string in the page's language, else the English above; any other key goes to t(). */
export const loftWords = (key, vars = {}) => (LOFT_RING_WORDS[key] === undefined || has(key) ? t(key, vars) : fill(LOFT_RING_WORDS[key], vars));
