/* SPDX-License-Identifier: Apache-2.0 */
/**
 * formfill-words.js — MW.1689: the words of a form sheet on a loop of edges ("From edges" and the Form fill step).
 * The English stands here until the keys are in lang/en.json (a translator note stands beside each); `ff` takes the
 * language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const FORMFILL_WORDS = {
  // translator: the name of the history step that puts a form sheet on a loop of edges
  'model.feature.formfill': 'Form fill',
  // translator: button that starts a form from edges of the body (Form workspace)
  'formfill.start': 'From edges',
  // translator: heading of the panel where the loop of edges is picked
  'formfill.title': 'From edges',
  // translator: hint while picking the loop
  'formfill.pick': 'Click the edges of one closed loop (3 to 8 sides), or click a face for its outline. A round hole mouth is one edge.',
  // translator: the count of sides as edges are picked; {n} sides, {e} edges
  'formfill.sides': 'Edges picked: {e}. Sides: {n}.',
  // translator: the count of sides of a face outline or a surface rim; {n} sides
  'formfill.sides_loop': 'Sides of the loop: {n}.',
  // translator: the picked edges do not close yet; {e} edges, {n} sides so far
  'formfill.sides_open': 'Edges picked: {e}. Sides so far: {n}. The loop is not closed yet.',
  // translator: error; fewer than 3 or more than 8 sides; {n} sides
  'formfill.err.sides': 'This loop has {n} sides. A form sheet needs 3 to 8 sides.',
  // translator: error; the picked edges do not make a closed chain
  'formfill.err.open': 'These edges do not close into one loop.',
  // translator: error; the picked edges make more than one loop or branch; {n} loops
  'formfill.err.loops': 'These edges make {n} separate loops or branch. Pick one loop on one body.',
  // translator: error; a face with holes inside was picked
  'formfill.err.inner': 'This face has inner loops. Pick a face with one outline, or pick the edges of one loop.',
  // translator: error; an edge or face of the loop no longer exists
  'formfill.err.edge_gone': 'An edge of the loop is gone ({face}).',
  // translator: error; the face the loop came from no longer exists; {face} its name
  'formfill.err.face_gone': 'The face the loop came from ({face}) is gone.',
  // translator: error; the body has no faces borders to pick (an imported mesh with one face)
  'formfill.err.no_edges': 'This body has no edges between faces to pick (an imported mesh with one face).',
  // translator: error; the loop does not separate the skin in two
  'formfill.err.no_split': 'The faces inside the loop cannot be told apart from the rest: the loop does not cut the skin of the body in two.',
  // translator: error; the sheet passes through the body or itself; {x} {y} {z} millimeters
  'formfill.err.crosses': 'The shaped sheet passes through the part near X {x}, Y {y}, Z {z}. Move inside points so that it does not.',
  // translator: error; the join could not make a clean solid
  'formfill.err.join': 'The sheet could not be joined to the body into one clean solid.',
  // translator: error; the loop now has a different number of sides than the form was made for; {n} now, {was} before
  'formfill.err.side_count': 'The loop now has {n} sides; this form was made for {was}.',
  // translator: error; the surface body whose rim was used is gone
  'formfill.err.sheet_gone': 'The surface body whose rim was used is gone.',
  // translator: error; no body to work on
  'formfill.err.no_body': 'There is no body to work on.',
  // translator: error; the surface body does not have one rim; {n} rims
  'formfill.err.rims': 'That surface body has {n} rims. The sheet joins one rim.',
  // translator: refusal when a cage tool would move a border point
  'formfill.border_held': 'The border follows the part: it cannot be moved, added to or removed. Move inside points.',
  // translator: label for the number of cage points along each side between the corners
  'formfill.per': 'Points along each side',
  // translator: label for cage points along sides 1 and 3 of a four-sided loop
  'formfill.per_a': 'Points along sides 1 and 3',
  // translator: label for cage points along sides 2 and 4 of a four-sided loop
  'formfill.per_b': 'Points along sides 2 and 4',
  // translator: label of the Mode list
  'formfill.mode': 'Mode',
  // translator: Mode choice: the faces inside the loop are removed and the sheet takes their place
  'formfill.mode.replace': 'Replace the faces inside the loop',
  // translator: Mode choice: the sheet is left as a surface body of its own
  'formfill.mode.sheet': 'Sheet only',
  // translator: button to swap which side of the loop is taken away
  'formfill.other_side': 'Take the other side',
  // translator: what is taken away; {n} faces
  'formfill.taken': 'Faces inside the loop to be taken away: {n} (highlighted). Click a face on the other side to switch.',
  // translator: button that makes the control cage from the loop
  'formfill.make': 'Make the cage',
  // translator: button to stop setting up
  'formfill.stop': 'Cancel',
  // translator: status after the cage was made
  'formfill.made': 'Cage made on the loop. The border points are held on the part; shape the inside points, then Finish.',
  // translator: note in the setup panel
  'formfill.note': 'The border points lie on the loop and follow the part; the sheet rim is brought exactly onto the edges. With other than four sides every side gets the same number of points.',
  // translator: label of a choice to use the rim of a surface body; {name} the step
  'formfill.rim': 'Rim of surface {name}',
  // translator: row label in the panel while editing a form made from edges
  'formfill.row.loop': 'Loop',
  // translator: value beside "Loop"; {n} sides
  'formfill.row.sides': '{n} sides, border held',
  // translator: row label in the panel of the Form fill step
  'formfill.panel.body': 'Result',
  // translator: the Form fill step made one solid
  'formfill.panel.replaced': 'One solid; sheet in place of the faces inside the loop',
  // translator: the Form fill step joined a surface body
  'formfill.panel.joined': 'Sheet joined to the surface body',
  // translator: the Form fill step left a surface body
  'formfill.panel.sheet': 'Surface body (open)',
  // translator: row label: how far the smooth surface's own rim lies from the edges before it is brought onto them; value in mm
  'formfill.panel.rim': 'Smooth rim before fitting',
  // translator: note under the step panel
  'formfill.panel.note': 'The border points follow the loop of the part and the inside points keep their offsets from it. The finished rim lies on the edges.',
  // translator: error; the picked curved face goes all the way round (a whole cylinder, ball or ring) or has a hole in it
  'formfill.err.one_border': 'A form sheet needs a face with one outer border. This curved face goes all the way round or has a hole in it.',
  // translator: added after the side count when a curved face is picked; {d} a distance in millimeters
  'formfill.left': 'The cage follows the face: largest distance left {d} mm.',
  // translator: status after the cage was made on a curved face; {d} a distance in millimeters
  'formfill.made_face': 'Cage made on the face, largest distance left {d} mm. The border is held on the part; the form follows the face when the part changes.',
  // translator: button while a form is edited, saying what is hidden now; press to change
  'formfill.hide.way': 'Hiding what is in the way',
  // translator: the same button: the whole part is shown
  'formfill.hide.all': 'Showing all',
  // translator: the same button: the whole part is hidden
  'formfill.hide.part': 'Part hidden',
  // translator: status after the button was pressed
  'formfill.hide.said.way': 'Bodies in front of the form are hidden while you edit it.',
  // translator: status after the button was pressed
  'formfill.hide.said.all': 'All bodies are shown.',
  // translator: status after the button was pressed
  'formfill.hide.said.part': 'The part is hidden while you edit the form.',
  // translator: note: the Exact Solids kernel does not build this step
  'formfill.err.exact': 'This step is built by the default kernel. Turn Exact Solids off to build it.',
};

export const ff = (key, vars = {}) => (has(key) || !(key in FORMFILL_WORDS) ? t(key, vars) : fill(FORMFILL_WORDS[key], vars));
