/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1660 (a Fillet's second distance), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

export const FILLET_SECOND_WORDS = {
  'app.fillet.d2': 'Second distance (mm)',
  'app.fillet.swap': 'Swap sides',
  'app.fillet.d2_note': 'The round reaches the first size onto one face and the second distance onto the other. Empty the box for one size.',
  'app.fillet.d2_circular': 'Circular is not available with a second distance: a circular arc cannot reach different distances on the two faces.',
  'app.fillet.d2_not_with': 'A second distance does not go with Size by Width, Full round or Keep the far edge.',
  'kernel.mesh.fillet_two_circular': 'Two distances need a Conic, Curvature or Tangent section: a circular arc cannot reach different distances on the two faces. Choose one of those. Nothing was changed.',
  'kernel.mesh.fillet_two_width': 'A second distance does not go with Size by Width. Set Size by to Radius, or clear the second distance.',
  'kernel.mesh.fillet_two_full': 'A second distance does not go with a Full round. Untick Full round, or clear the second distance.',
  'kernel.mesh.fillet_two_keep': 'A second distance does not go with Keep the far edge. Untick Keep the far edge, or clear the second distance.',
  'kernel.mesh.fillet_two_variable': 'A second distance does not go with a radius that changes along the edge. Give the edge one radius, or clear the second distance.',
  'kernel.mesh.fillet_two_room': 'A {size} mm distance does not fit this corner: the face next to the edge is only {room} mm wide. The largest distance that works is {max} mm.',
  'kernel.mesh.fillet_two_room_two': 'These rounds do not fit: they would take more than the {room} mm that the face between the edges has. With the distances in the same proportion, the largest of them that works is {max} mm.',
  'model.brep.fillet_shape_corner': 'On exact solids a shaped section or a second distance is not made where picked edges meet or run on into each other. Fillet one of those edges only, or use the default solid for this part.',
  'model.brep.fillet_shape_faces': 'On exact solids a shaped section or a second distance is made on a straight edge between two flat faces and on a full round rim. Use the default solid for this part, or choose another edge.',
  'model.brep.fillet_shape_end': 'On exact solids this round needs the body to end where the edge ends. Use the default solid for this part, or choose another edge.',
  'model.brep.fillet_shape_engine': 'The exact engine did not make this round ({why}). Nothing was changed.',
};

/** The string in the page's language, else the English above. */
export const secondWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(FILLET_SECOND_WORDS[key], vars));
