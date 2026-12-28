/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1625 (wrapping several bodies), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

export const DEFORM_WORDS = {
  'deform.err.bodies_need_exact': 'Wrapping separate bodies together needs Exact Solids: the standard kernel has one solid. Switch Exact Solids on, or untick the bodies to wrap the whole part.',
  'deform.err.body_gone': 'A body this wrap works on is not there any more: {name}.',
  'deform.err.bend_radius_body': '{name}: the radius of this wrap ({radius} mm) is not larger than what the body reaches towards its center ({reach} mm). Use a smaller angle. No body was changed.',
  'deform.err.bend_radius_body_by': '{name}: a radius of {radius} mm is too small, the body reaches {reach} mm towards the center. Use a larger radius. No body was changed.',
  'deform.err.not_solid_body': '{name} does not come out of this wrap as a solid. No body was changed.',
  'deform.err.after_wrap': 'This step works on a body that was wrapped together with others. Such a body cannot be worked on afterwards: move this step before the wrap.',
  'deform.ui.bodies': 'Bodies wrapped together',
  'deform.status.wrapped': '{name}: {n} bodies wrapped. Their curved faces are faceted; the other bodies stay exact.',
  'deform.ui.bodies.note': 'Tick the bodies to wrap. They start at one shared point, so they keep their places beside each other, and each stays a body of its own. With none ticked the whole part is wrapped. Needs Exact Solids.',
  'deform.ui.bodies.pick': 'Pick bodies in the view',
};

/** The string in the page's language, else the English above. */
export const deformWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(DEFORM_WORDS[key], vars));
