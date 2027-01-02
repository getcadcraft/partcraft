/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1662 (curvature loft ends, closed loft, sweep profile position) and MW.1748 (G3 loft ends), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';
import { fmt } from './vec.js';

/* For translators: "loft" = a solid through a series of outlines ("sections"); "closed loft" = a ring, the last section joins the first;
   "curvature" = how strongly a surface bends; "curvature change" = how fast that bend grows or shrinks going across the joint (G3); "sweep" = a solid made by carrying an outline ("profile") along a path. */
export const LOFT_RING_WORDS = {
  'ui.design.loft.cond_curvature': 'Curvature to the faces',
  'ui.design.loft.cond_G3': 'Curvature change to the faces (G3)',
  'ui.design.loft.closed': 'Closed',
  'ui.design.loft.undo_closed': 'Closed loft',
  'ui.design.loft.closed_ends': 'A closed loft is a ring: it has no ends, so Start and End do not apply.',
  'ui.design.loft.measure_start': 'Start, measured: angle {angle}°, curvature difference {dk} 1/mm.',
  'ui.design.loft.measure_end': 'End, measured: angle {angle}°, curvature difference {dk} 1/mm.',
  'ui.design.loft.measure_change': 'Curvature change difference {dk3} 1/mm².',
  'ui.design.loft.reached': 'Reached: {level}.',
  'ui.design.loft.short_guides': 'The guide curves bend the side faces at this end, so the faces beside it are followed no further.',
  'ui.design.loft.short_faces': 'The faces beside this section differ too much from one place to the next along it for the side faces to follow them further.',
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
  'model.loft.change_center': 'Curvature change to the faces cannot be used with a centerline. Choose Tangent, or clear the centerline.',
  'model.loft.change_solids': 'Curvature change to the faces needs Exact Solids',
  'model.loft.end_no_curve': 'The faces beside {section} have no curvature that can be read, so the loft cannot take it up',
  'model.loft.end_sharp': 'There is a sharp edge of the part under {section}, so there is no curvature to take up there',
  'model.loft.needs_solids': 'A closed loft and Curvature to the faces need Exact Solids',
  'model.sweep.needs_solids': 'Profile position at the start of the path needs Exact Solids',
};

/** The string in the page's language, else the English above; any other key goes to t(). */
export const loftWords = (key, vars = {}) => (LOFT_RING_WORDS[key] === undefined || has(key) ? t(key, vars) : fill(LOFT_RING_WORDS[key], vars));

/** What the panel says about a loft end as measured (loft-guided.js measureEnd): the numbers, the level reached (MW.1748) and, when that
 *  is less than the end asks for, why. `guided`: the loft has guide curves. */
export function loftEndWords(end, side, guided) {
  const change = end.dk3 !== undefined, out = [loftWords('ui.design.loft.measure_' + side, { angle: fmt(end.angle, 3), dk: fmt(end.dk, 5) })];
  if (change) out.push(loftWords('ui.design.loft.measure_change', { dk3: fmt(end.dk3, 6) }));
  out.push(loftWords('ui.design.loft.reached', { level: t('nurbs.ui.loft.reached.' + end.level) }));   // i18n-keys: nurbs.ui.loft.reached.G3 nurbs.ui.loft.reached.G2 nurbs.ui.loft.reached.G1 nurbs.ui.loft.reached.G0
  if (end.level < (change ? 'G3' : 'G2')) out.push(loftWords(guided ? 'ui.design.loft.short_guides' : 'ui.design.loft.short_faces'));
  return out.join(' ');
}
